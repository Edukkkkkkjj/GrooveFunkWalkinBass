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
  buildJazzDrums, buildJazzHorns, buildJazzPianoComping, buildOptionalJazzBassGuide, themeSegments,
} from '../data/jazzClub';
import { TRADING_OFF, TradingFoursState, TradingTurnInfo, armTradingFours, tradingTurnAt } from '../core/jazzValidator';
import { engine } from './engine';
import { loadDrums, loadInstrument, midiHz, playClick, playDrum, playPitched } from './instruments';

export type TrumpetTimbre = 'open' | 'harmon';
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

/**
 * Sintetizador expressivo de sopros de jazz (Trompete aberto/Harmon mute, Sax Tenor, Trombone)
 * com pitch-bend real (Scoop, Fall, Rip), fp/Swell dinâmico e articulações staccato/marcato/ghost.
 */
export function playHornNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  ev: HornEvent,
  time: number,
  durSec: number,
  trumpetMode: TrumpetTimbre,
) {
  const baseDur = Math.max(0.08, durSec);
  const effectiveDur =
    ev.artic === 'staccato' ? Math.min(baseDur * 0.45, 0.19) :
    ev.artic === 'marcato' ? Math.min(baseDur * 0.62, 0.28) :
    baseDur * 0.94;
  const f0 = midiHz(ev.midi);

  const oscMain = ctx.createOscillator();
  const oscSub = ctx.createOscillator();
  const gMain = ctx.createGain();
  const gSub = ctx.createGain();

  if (ev.inst === 'trumpet') {
    oscMain.type = 'sawtooth';
    oscSub.type = 'triangle';
    gMain.gain.value = trumpetMode === 'harmon' ? 0.56 : 0.64;
    gSub.gain.value = trumpetMode === 'harmon' ? 0.16 : 0.30;
  } else if (ev.inst === 'sax') {
    oscMain.type = 'sawtooth';
    oscSub.type = 'square';
    gMain.gain.value = 0.52;
    gSub.gain.value = 0.22;
  } else {
    // Trombone: corpo quente nos médios-graves
    oscMain.type = 'sawtooth';
    oscSub.type = 'triangle';
    gMain.gain.value = 0.48;
    gSub.gain.value = 0.48;
  }

  // ---- Articulações de altura (pitch bend real em cents) ----
  oscMain.frequency.setValueAtTime(f0, time);
  oscSub.frequency.setValueAtTime(f0, time);

  if (ev.artic === 'scoop') {
    for (const o of [oscMain, oscSub]) {
      o.detune.setValueAtTime(-95, time);
      o.detune.exponentialRampToValueAtTime(-1, time + Math.min(0.09, effectiveDur * 0.35));
      o.detune.setValueAtTime(0, time + Math.min(0.10, effectiveDur * 0.38));
    }
  } else if (ev.artic === 'rip') {
    for (const o of [oscMain, oscSub]) {
      o.detune.setValueAtTime(-520, time);
      o.detune.linearRampToValueAtTime(0, time + Math.min(0.11, effectiveDur * 0.32));
    }
  } else if (ev.artic === 'fall') {
    const fallStart = time + effectiveDur * 0.66;
    for (const o of [oscMain, oscSub]) {
      o.detune.setValueAtTime(0, fallStart);
      o.detune.linearRampToValueAtTime(-360, time + effectiveDur + 0.08);
    }
  }

  // Vibrato humano discreto nas notas mais longas (> 0.35s)
  let lfo: OscillatorNode | null = null;
  if (effectiveDur > 0.35 && ev.artic !== 'staccato' && ev.artic !== 'ghost') {
    lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = ev.inst === 'sax' ? 5.2 : 5.6;
    lfoGain.gain.setValueAtTime(0, time);
    lfoGain.gain.linearRampToValueAtTime(ev.inst === 'trombone' ? 7 : 11, time + 0.25);
    lfo.connect(lfoGain);
    lfoGain.connect(oscMain.detune);
    lfoGain.connect(oscSub.detune);
    lfo.start(time);
    lfo.stop(time + effectiveDur + 0.18);
  }

  // ---- Modelagem de timbre / formantes ----
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  const brightCutoff =
    ev.inst === 'trumpet'
      ? (trumpetMode === 'harmon' ? 3200 : 2400)
      : ev.inst === 'sax'
        ? 1750
        : 1050;
  const cutoff = ev.artic === 'ghost' ? brightCutoff * 0.55 : brightCutoff;
  lp.frequency.setValueAtTime(cutoff * 0.65, time);
  lp.frequency.linearRampToValueAtTime(cutoff, time + Math.min(0.08, effectiveDur * 0.3));
  lp.Q.value = ev.inst === 'trumpet' && trumpetMode === 'harmon' ? 2.4 : 1.1;

  // Filtro característico de surdina Harmon (Miles Davis) ou corpo do sax/trombone
  const form = ctx.createBiquadFilter();
  if (ev.inst === 'trumpet' && trumpetMode === 'harmon') {
    form.type = 'bandpass';
    form.frequency.value = 2150;
    form.Q.value = 2.1;
  } else if (ev.inst === 'sax') {
    form.type = 'peaking';
    form.frequency.value = 880;
    form.Q.value = 1.6;
    form.gain.value = 5.0;
  } else if (ev.inst === 'trombone') {
    form.type = 'peaking';
    form.frequency.value = 460;
    form.Q.value = 1.2;
    form.gain.value = 4.5;
  } else {
    form.type = 'peaking';
    form.frequency.value = 1450;
    form.Q.value = 1.4;
    form.gain.value = 3.5;
  }

  // ---- Dinâmica (fp / swell, marcato, ghost, envelope natural) ----
  const env = ctx.createGain();
  const velScale =
    ev.artic === 'ghost' ? 0.34 :
    ev.artic === 'marcato' ? 1.18 :
    ev.inst === 'trumpet' && trumpetMode === 'harmon' ? 0.92 :
    1.0;
  const peak = Math.min(0.36, Math.max(0.03, ev.vel * 0.21 * velScale));
  const atk = ev.artic === 'marcato' || ev.artic === 'staccato' ? 0.014 : 0.042;
  const rel = ev.artic === 'fall' ? 0.14 : ev.artic === 'staccato' ? 0.05 : 0.11;

  env.gain.setValueAtTime(0.0001, time);
  if (ev.artic === 'swell') {
    // fp / swell: ataca definido, recua e cresce organicamente!
    env.gain.linearRampToValueAtTime(peak * 0.88, time + 0.03);
    env.gain.linearRampToValueAtTime(peak * 0.36, time + Math.min(0.12, effectiveDur * 0.25));
    env.gain.linearRampToValueAtTime(peak * 1.08, time + effectiveDur * 0.88);
    env.gain.exponentialRampToValueAtTime(0.0001, time + effectiveDur + rel);
  } else {
    env.gain.linearRampToValueAtTime(peak, time + atk);
    env.gain.setValueAtTime(peak * 0.88, time + Math.max(atk, effectiveDur - 0.02));
    env.gain.exponentialRampToValueAtTime(0.0001, time + effectiveDur + rel);
  }

  oscMain.connect(gMain).connect(lp);
  oscSub.connect(gSub).connect(lp);
  lp.connect(form).connect(env).connect(out);

  oscMain.start(time);
  oscSub.start(time);
  const stopAt = time + effectiveDur + rel + 0.04;
  oscMain.stop(stopAt);
  oscSub.stop(stopAt);
}

/** Cria um loop sutil de "Clima de Barzinho / Clube de Jazz" 100% em Web Audio (zero direitos autorais). */
function startClubAmbience(ctx: AudioContext, dest: AudioNode): () => void {
  // Ruído marrom/rosa filtrado + modulação lenta simulando conversa distante e sala acolhedora de madeira
  const len = ctx.sampleRate * 4;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  let seed = 4242;
  for (let i = 0; i < len; i++) {
    seed = (seed * 16807) % 2147483647;
    const white = (seed / 2147483647) * 2 - 1;
    last = (last + 0.03 * white) / 1.03;
    // Envelope de murmúrio orgânico suave
    const mod1 = 0.65 + 0.35 * Math.sin((i / ctx.sampleRate) * 1.4);
    const mod2 = 0.75 + 0.25 * Math.sin((i / ctx.sampleRate) * 3.1 + 1.2);
    data[i] = last * 2.2 * mod1 * mod2;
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

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.8);

  src.connect(bp).connect(lp).connect(g).connect(dest);
  src.start();

  return () => {
    try {
      const now = ctx.currentTime;
      g.gain.setTargetAtTime(0.0001, now, 0.08);
      src.stop(now + 0.35);
      setTimeout(() => { src.disconnect(); bp.disconnect(); lp.disconnect(); g.disconnect(); }, 450);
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

  /** Dispara ou encerra o modo Conversa (Trading Fours 4x4) exatamente na virada do próximo compasso! */
  toggleTradingFours(): TradingFoursState {
    if (!this.theme) return TRADING_OFF;
    if (this.tradingState.enabled) {
      this.tradingState = TRADING_OFF;
      return this.tradingState;
    }
    const pos = this.position();
    this.tradingState = armTradingFours(pos.unrolledTick, barTicks(this.theme.meter));
    return this.tradingState;
  }

  armTradingFoursNow(): TradingFoursState {
    if (!this.theme) return TRADING_OFF;
    if (this.tradingState.enabled) return this.tradingState;
    const pos = this.position();
    this.tradingState = armTradingFours(pos.unrolledTick, barTicks(this.theme.meter));
    return this.tradingState;
  }

  getTradingState(): TradingFoursState {
    return this.tradingState;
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
    const drumHits = buildJazzDrums(theme.bars, theme.meter, this.seed + chorusIdx);
    const pianoNotes = buildJazzPianoComping(segs, theme.meter, this.seed + chorusIdx);
    const { soloist, events: hornEvs } = buildJazzHorns(segs, theme.meter, chorusIdx, this.seed);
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
      window.setTimeout(() => {
        if (this.playing) this.onChorusComplete?.(finished);
      }, delayMs);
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
        playDrum(ctx, this.bus!.drums, ev.drum, when, vel);
      } else if (ev.kind === 'piano') {
        const vel = trade.phase === 'student' ? ev.vel * 0.62 : ev.vel;
        playPitched(ctx, this.bus!.piano, 'piano', ev.midi, when, ev.dur * spt, vel * 0.6);
      } else if (ev.kind === 'horn') {
        // Durante os 4 compassos do aluno no Trading Fours, os sopros abrem 100% o palco!
        if (trade.phase === 'student') return;
        const boosted = trade.phase === 'band' ? { ...ev.ev, vel: Math.min(1, ev.ev.vel * 1.12) } : ev.ev;
        playHornNote(ctx, this.bus!.horns, boosted, when, ev.ev.dur * spt, this.trumpetMode);
      } else if (ev.kind === 'bass') {
        playPitched(ctx, this.bus!.bassGuide, 'cello', ev.midi, when, ev.dur * spt, ev.vel);
      }
    });
  }
}

export const jazzEngine = new JazzClubEngine();
