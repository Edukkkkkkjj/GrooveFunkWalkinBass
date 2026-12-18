// Motor de áudio do Clube de Jazz (Quarteto / Quinteto ao vivo) no relógio único (AudioContext + Scheduler):
// - Bateria acústica real CC0 (ride swing, chimbal 2 e 4, feathering, caixa conversando)
// - Piano comping real CC0 (voicings abertos sem ocupar o grave)
// - Sopros expressivos (Trompete aberto / Harmon mute, Sax Tenor, Trombone "cola")
//   com articulações humanas: Scoop, Fall, Rip, fp/Swell, Staccato/Marcato e Ghost
// - Ambiente de Clube (volume independente, murmúrio acolhedor de barzinho em Web Audio)
// - Guia de Baixo (MUDO por padrão — espaço 100% livre para o aluno)
// - Trading Fours (4x4) agendado na virada exata do próximo compasso
import { barTicks, beatTicks, secPerTick, swingTick } from '../core/music';
import { Scheduler } from '../core/scheduler';
import {
  HornEvent, JazzTheme,
  buildJazzDrums, buildJazzHorns, buildJazzPianoComping, buildOptionalJazzBassGuide, soloGaps, themeSegments,
} from '../data/jazzClub';
import {
  TRADING_OFF, TradingFoursState, TradingTurnInfo, armTradingFours, disarmTradingFours, hornForTurn, microTimingSec, tradingTurnAt,
} from '../core/jazzValidator';
import { TrumpetTimbre, hornArticulationPlan } from '../core/hornArticulation';
import { engine } from './engine';
import { loadDrums, loadInstrument, midiHz, playClick, playDrum, playPitched } from './instruments';

export type { TrumpetTimbre };
export type JazzChannelId = 'drums' | 'piano' | 'horns' | 'ambience' | 'bassGuide';

export interface JazzChannelState {
  volume: number;
  mute: boolean;
}
export type JazzMix = Record<JazzChannelId, JazzChannelState>;

export const defaultJazzMix = (): JazzMix => ({
  drums: { volume: 0.85, mute: false },
  piano: { volume: 0.68, mute: false },
  horns: { volume: 0.78, mute: false },
  ambience: { volume: 0.25, mute: false },
  bassGuide: { volume: 0.82, mute: true }, // MUDO POR PADRÃO: espaço livre para o aluno!
});

type ClubEv =
  | { tick: number; kind: 'drum'; drum: string; vel: number }
  | { tick: number; kind: 'piano'; midi: number; dur: number; vel: number }
  | { tick: number; kind: 'horn'; ev: HornEvent }
  | { tick: number; kind: 'bass'; midi: number; dur: number; vel: number };

/** Sintetizador de sopros: transcreve o plano puro de `hornArticulationPlan` para o Web Audio. */
export function playHornNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  ev: HornEvent,
  time: number,
  durSec: number,
  trumpetMode: TrumpetTimbre,
) {
  const plan = hornArticulationPlan(ev, durSec, trumpetMode);
  const f0 = midiHz(ev.midi);
  const stopAt = time + plan.dur + plan.release + 0.04;

  const oscMain = ctx.createOscillator();
  const oscSub = ctx.createOscillator();
  const gMain = ctx.createGain();
  const gSub = ctx.createGain();
  oscMain.type = 'sawtooth';
  oscSub.type = ev.inst === 'sax' ? 'square' : 'triangle';
  gMain.gain.value = ev.inst === 'trombone' ? 0.48 : ev.inst === 'sax' ? 0.52 : 0.62;
  gSub.gain.value = ev.inst === 'trombone' ? 0.48 : ev.inst === 'sax' ? 0.22 : trumpetMode === 'open' ? 0.3 : 0.16;

  for (const o of [oscMain, oscSub]) {
    o.frequency.setValueAtTime(f0, time);
    plan.detune.forEach((p, i) =>
      i === 0 ? o.detune.setValueAtTime(p.v, time) : o.detune.linearRampToValueAtTime(p.v, time + p.t));
  }

  if (plan.vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.value = plan.vibrato.hz;
    depth.gain.setValueAtTime(0, time);
    depth.gain.linearRampToValueAtTime(plan.vibrato.cents, time + 0.25);
    lfo.connect(depth);
    depth.connect(oscMain.detune);
    depth.connect(oscSub.detune);
    lfo.start(time);
    lfo.stop(stopAt);
  }

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = plan.highpass;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(plan.lowpass * 0.65, time);
  lp.frequency.linearRampToValueAtTime(plan.lowpass, time + Math.min(0.08, plan.dur * 0.3));
  const form = ctx.createBiquadFilter();
  form.type = 'peaking';
  form.frequency.value = plan.peak.hz;
  form.Q.value = plan.peak.q;
  form.gain.value = plan.peak.db;

  const env = ctx.createGain();
  plan.gain.forEach((p, i) =>
    i === 0 ? env.gain.setValueAtTime(p.v, time) : env.gain.linearRampToValueAtTime(p.v, time + p.t));

  oscMain.connect(gMain).connect(hp);
  oscSub.connect(gSub).connect(hp);
  hp.connect(lp).connect(form).connect(env).connect(out);

  for (const o of [oscMain, oscSub]) {
    o.start(time);
    o.stop(stopAt);
  }
}

/** Cria um loop sutil de "Clima de Barzinho / Clube de Jazz" 100% em Web Audio (zero direitos autorais). */
function startClubAmbience(ctx: AudioContext, dest: AudioNode): () => void {
  // Ruído marrom/rosa filtrado + modulação lenta simulando conversa distante e sala acolhedora de madeira
  const seconds = 8;
  const len = ctx.sampleRate * seconds;
  const fade = Math.floor(ctx.sampleRate * 0.25);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  const raw = new Float32Array(len + fade);
  let last = 0;
  let seed = 4242;
  for (let i = 0; i < len + fade; i++) {
    seed = (seed * 16807) % 2147483647;
    const white = (seed / 2147483647) * 2 - 1;
    last = (last + 0.03 * white) / 1.03;
    raw[i] = last * 2.2;
  }
  // Modulações com número inteiro de ciclos no loop + crossfade na emenda (sem clique)
  const w = (2 * Math.PI) / seconds;
  for (let i = 0; i < len; i++) {
    const x = i < fade ? raw[i] * (i / fade) + raw[len + i] * (1 - i / fade) : raw[i];
    const s = i / ctx.sampleRate;
    data[i] = x * (0.65 + 0.35 * Math.sin(w * 2 * s)) * (0.75 + 0.25 * Math.sin(w * 4 * s + 1.2));
  }

  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;

  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 540;
  bp.Q.value = 0.65;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1450;

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 280; // deixa o grave livre para o baixo do aluno

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.8);

  src.connect(bp).connect(hp).connect(lp).connect(g).connect(dest);
  src.start();

  return () => {
    try {
      const now = ctx.currentTime;
      g.gain.setTargetAtTime(0.0001, now, 0.08);
      src.stop(now + 0.35);
      setTimeout(() => { src.disconnect(); bp.disconnect(); hp.disconnect(); lp.disconnect(); g.disconnect(); }, 450);
    } catch { /* já parado */ }
  };
}

const LOOKAHEAD = 0.32;

export interface JazzClubPosition {
  playing: boolean;
  tick: number;
  unrolledTick: number;
  bar: number;
  unrolledBar: number;
  beat: number;
  chorus: number;
  soloist: 'trumpet' | 'sax';
  trading: TradingTurnInfo;
}

export class JazzClubEngine {
  private gains: Record<JazzChannelId, GainNode> | null = null;
  private bus: Record<JazzChannelId, GainNode> | null = null;
  private worker: Worker | null = null;
  private sched = new Scheduler<ClubEv>();
  private stopAmbience: (() => void) | null = null;

  private theme: JazzTheme | null = null;
  private mix: JazzMix = defaultJazzMix();
  private bpm = 116;
  private trumpetMode: TrumpetTimbre = 'harmon';
  private tradingState: TradingFoursState = TRADING_OFF;
  private chorus = 0;
  private soloist: 'trumpet' | 'sax' = 'trumpet';
  private seed = 1;
  private token = 0;
  private uiTimers: number[] = [];
  playing = false;

  onChorusComplete: ((finishedChorus: number) => void) | null = null;

  private async ensureAudio(): Promise<AudioContext> {
    await engine.init();
    const ctx = engine.ctx!;
    if (!this.gains) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -10;
      comp.ratio.value = 3;
      comp.connect(ctx.destination);
      const ids: JazzChannelId[] = ['drums', 'piano', 'horns', 'ambience', 'bassGuide'];
      this.gains = Object.fromEntries(ids.map(id => {
        const g = ctx.createGain();
        g.connect(comp);
        return [id, g];
      })) as Record<JazzChannelId, GainNode>;
      this.setMix(this.mix);
      const src = 'let t;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),25)}';
      this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      this.worker.onmessage = () => this.schedule();
    }
    await Promise.all([
      loadDrums(ctx, ['ride', 'hat', 'kick', 'snare', 'rim']),
      loadInstrument(ctx, 'piano'),
      loadInstrument(ctx, 'cello'),
    ]);
    return ctx;
  }

  setMix(mix: JazzMix) {
    this.mix = mix;
    const ctx = engine.ctx;
    if (!ctx || !this.gains) return;
    for (const id of Object.keys(this.gains) as JazzChannelId[]) {
      const ch = mix[id];
      this.gains[id].gain.setTargetAtTime(ch.mute ? 0 : ch.volume, ctx.currentTime, 0.025);
    }
  }

  setTrumpetTimbre(mode: TrumpetTimbre) {
    this.trumpetMode = mode;
  }

  setBpm(nextBpm: number) {
    this.bpm = Math.max(52, Math.min(210, Math.round(nextBpm)));
    if (this.playing && this.theme) {
      this.sched.update(this.buildPlanForChorus(this.theme, this.chorus), beatTicks(this.theme.meter));
    }
  }

  /** Dispara ou encerra o modo Conversa (Trading Fours 4x4) na virada de um compasso ainda não agendado. */
  toggleTradingFours(): TradingFoursState {
    if (!this.theme || !this.playing) return TRADING_OFF;
    const { unrolledTick } = this.position();
    const bar = barTicks(this.theme.meter);
    const state = this.tradingState;
    const ending = state.endBar !== undefined && Math.floor(unrolledTick / bar) < state.endBar;
    this.tradingState = state.enabled && state.endBar === undefined
      ? disarmTradingFours(state, unrolledTick, bar, this.sched.scheduledTo)
      : ending
        ? { enabled: true, startBar: state.startBar } // desiste de encerrar
        : armTradingFours(unrolledTick, bar, this.sched.scheduledTo);
    return this.tradingState;
  }

  /** Só arma (gesto do punho): nunca encerra uma conversa em andamento. */
  armTradingFoursNow(): TradingFoursState {
    if (this.tradingState.enabled && this.tradingState.endBar === undefined) return this.tradingState;
    return this.toggleTradingFours();
  }

  getTradingState(): TradingFoursState {
    return this.tradingState;
  }

  /** Posição (ticks desenrolados, negativos na contagem) que o aluno ouvia há `delaySec` segundos. */
  unrolledTickAt(delaySec: number): number {
    const ctx = engine.ctx;
    if (!this.playing || !ctx) return 0;
    const t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - delaySec;
    const t0 = this.sched.timeOf(0);
    return t < t0 && this.sched.pass === 0 ? (t - t0) / this.sched.tempo : this.sched.unrolledAt(t);
  }

  private newBus(ctx: AudioContext) {
    if (this.bus) {
      const old = this.bus;
      for (const g of Object.values(old)) g.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      setTimeout(() => Object.values(old).forEach(g => g.disconnect()), 150);
    }
    const ids: JazzChannelId[] = ['drums', 'piano', 'horns', 'ambience', 'bassGuide'];
    this.bus = Object.fromEntries(ids.map(id => {
      const g = ctx.createGain();
      g.connect(this.gains![id]);
      return [id, g];
    })) as Record<JazzChannelId, GainNode>;
  }

  private buildPlanForChorus(theme: JazzTheme, chorusIdx: number) {
    const segs = themeSegments(theme);
    const { soloist, events: hornEvs } = buildJazzHorns(segs, theme.meter, chorusIdx, this.seed);
    const gaps = soloGaps(hornEvs, theme.bars * barTicks(theme.meter));
    const drumHits = buildJazzDrums(theme.bars, theme.meter, this.seed + chorusIdx, gaps);
    const pianoNotes = buildJazzPianoComping(segs, theme.meter, this.seed + chorusIdx);
    const bassNotes = buildOptionalJazzBassGuide(theme, this.seed + chorusIdx);
    this.soloist = soloist;

    const events: ClubEv[] = [
      ...drumHits.map(d => ({ tick: d.tick, kind: 'drum' as const, drum: d.drum, vel: d.vel })),
      ...pianoNotes.map(k => ({ tick: k.tick, kind: 'piano' as const, midi: k.midi, dur: k.dur, vel: k.vel })),
      ...hornEvs.map(h => ({ tick: h.tick, kind: 'horn' as const, ev: h })),
      ...bassNotes.map(b => ({ tick: b.tick, kind: 'bass' as const, midi: b.midi, dur: b.dur, vel: b.vel })),
    ].sort((a, b) => a.tick - b.tick);

    return { events, spt: secPerTick(this.bpm, theme.meter) };
  }

  async start(theme: JazzTheme, bpm: number, countIn = true): Promise<void> {
    engine.stopPreview();
    if (engine.playing) engine.stop();
    this.stop();

    const my = this.token;
    const ctx = await this.ensureAudio();
    if (my !== this.token) return;

    this.theme = theme;
    this.bpm = bpm;
    this.chorus = 0;
    this.tradingState = TRADING_OFF;
    this.seed = (this.seed % 997) + 1;

    this.newBus(ctx);
    this.stopAmbience = startClubAmbience(ctx, this.bus!.ambience);

    const bar = barTicks(theme.meter);
    const totalTicks = theme.bars * bar;
    const spt = secPerTick(this.bpm, theme.meter);
    const now = ctx.currentTime + 0.08;

    if (countIn) {
      // Contagem jazz: 1 · 2 · 3 · 4 no aro/clique
      for (let i = 0; i < 4; i++) {
        playClick(ctx, this.bus!.drums, i === 0 ? 'um' : 'tempo', now + i * beatTicks(theme.meter) * spt);
      }
    }
    const startAt = now + (countIn ? bar * spt : 0);

    this.sched.loop = true;
    this.sched.loopStart = 0;
    this.sched.loopEnd = totalTicks;
    this.sched.onBoundary = (pass, audibleAt) => {
      const finished = pass - 1;
      const delayMs = Math.max(0, (audibleAt - ctx.currentTime) * 1000);
      this.uiTimers.push(window.setTimeout(() => {
        if (this.playing) this.onChorusComplete?.(finished);
      }, delayMs));
      this.chorus = pass;
      return this.buildPlanForChorus(theme, pass);
    };
    this.sched.start(this.buildPlanForChorus(theme, 0), 0, startAt);
    this.playing = true;
    this.schedule();
    this.worker!.postMessage(1);
  }

  stop() {
    this.token++;
    this.playing = false;
    this.tradingState = TRADING_OFF;
    this.worker?.postMessage(0);
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers = [];
    this.stopAmbience?.();
    this.stopAmbience = null;
    if (engine.ctx && this.bus) this.newBus(engine.ctx);
  }

  position(): JazzClubPosition {
    if (!this.playing || !this.theme || !engine.ctx) {
      return {
        playing: false,
        tick: 0,
        unrolledTick: 0,
        bar: 0,
        unrolledBar: 0,
        beat: 1,
        chorus: 0,
        soloist: this.soloist,
        trading: tradingTurnAt(0, this.tradingState),
      };
    }
    const latency = engine.ctx.outputLatency || engine.ctx.baseLatency || 0;
    const now = engine.ctx.currentTime - latency;
    const unrolledTick = this.sched.unrolledAt(now);
    const tick = this.sched.positionAt(now);
    const barLen = barTicks(this.theme.meter);
    const bt = beatTicks(this.theme.meter);
    const bar = Math.max(0, Math.min(this.theme.bars - 1, Math.floor(tick / barLen)));
    const unrolledBar = Math.floor(unrolledTick / barLen);
    const beat = Math.floor((tick % barLen) / bt) + 1;
    const chorus = Math.floor(unrolledTick / (this.theme.bars * barLen));
    return {
      playing: true,
      tick,
      unrolledTick,
      bar,
      unrolledBar,
      beat,
      chorus,
      soloist: chorus % 2 === 0 ? 'trumpet' : 'sax',
      trading: tradingTurnAt(unrolledBar, this.tradingState),
    };
  }

  private schedule() {
    if (!this.playing || !this.theme || !engine.ctx || !this.bus) return;
    const ctx = engine.ctx;
    const theme = this.theme;
    const barLen = barTicks(theme.meter);
    const horizon = ctx.currentTime + LOOKAHEAD;

    this.sched.advance(horizon, ({ ev, at, time, spt }) => {
      const swung = time + (swingTick(ev.tick, theme.swing, theme.meter) - ev.tick) * spt;
      const when = Math.max(ctx.currentTime, swung);
      const unrolledBar = Math.floor(at / barLen);
      const trade = tradingTurnAt(unrolledBar, this.tradingState);

      if (ev.kind === 'drum') {
        // Na vez do aluno em Trading Fours, bateria mantém swing suave e limpo
        const vel = trade.phase === 'student' && ev.drum === 'snare' ? ev.vel * 0.55 : ev.vel;
        playDrum(ctx, this.bus!.drums, ev.drum, Math.max(ctx.currentTime, when + microTimingSec(ev.drum, at)), vel);
      } else if (ev.kind === 'piano') {
        const vel = trade.phase === 'student' ? ev.vel * 0.62 : ev.vel;
        playPitched(ctx, this.bus!.piano, 'piano', ev.midi, when, ev.dur * spt, vel * 0.6);
      } else if (ev.kind === 'horn') {
        // Vez do aluno: sopros abrem o palco. Vez da banda: um só responde (trompete → sax → trombone)
        const horn = hornForTurn(ev.ev, trade);
        if (horn) playHornNote(ctx, this.bus!.horns, horn, when, horn.dur * spt, this.trumpetMode);
      } else if (ev.kind === 'bass') {
        playPitched(ctx, this.bus!.bassGuide, 'cello', ev.midi, when, ev.dur * spt, ev.vel);
      }
    });
  }
}

export const jazzEngine = new JazzClubEngine();
