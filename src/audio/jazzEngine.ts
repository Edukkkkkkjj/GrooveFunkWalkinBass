// Motor de áudio do Palco Ao Vivo (Clube de Jazz & Gospel Pentecostal) no relógio único (AudioContext + Scheduler):
// Arquitetura em 3 camadas:
//   1) InstrumentEngine + BandAudioGraph: 7 canais independentes (Trompete, Trombone, Sax, Teclado, Guitarra, Baixo, Bateria)
//      com HPF permanente, pan, trava de tessitura MIDI (concert pitch C4 = 60), swing dinâmico por BPM e rampas sem clique (20-60 ms).
//   2) ArrangementEngine: 10 presets ao vivo (5 Jazz + 5 Gospel) quantizados na cabeça do próximo compasso,
//      regra anti-colisão Piano x Guitarra, salvaguarda LH_BASS_FALLBACK e HUMAN_TAKEOVER.
//   3) SpotlightEngine: "Passa a Bola" em Jazz (Trading Fours direcionado com Tempo Aberto / Stop-Time / Break Total
//      e Só Bateria com chamada no tempo 4 do comp. 4) e Gospel Spotlight (vamp 2/4 comp. com energia, Leslie, palm smear e chops).
import { PPQ, barTicks, beatTicks, mod, secPerTick, swingTick } from '../core/music';
import { Scheduler } from '../core/scheduler';
import {
  GOSPEL_THEMES,
  HornArtic,
  HornEvent,
  HornInst,
  JazzTheme,
  buildGospelHornPunches,
  buildGospelKeysComping,
  buildHornBackgroundComping,
  buildJazzHorns,
  buildJazzPianoComping,
  buildOptionalJazzBassGuide,
  selectBackgroundHorns,
  soloGaps,
  themeSegments,
} from '../data/jazzClub';
import {
  TRADING_OFF,
  TradingFoursState,
  TradingTurnInfo,
  armTradingFours,
  disarmTradingFours,
  tradingTurnAt,
} from '../core/jazzValidator';
import { TrumpetTimbre, hornArticulationPlan } from '../core/hornArticulation';
import {
  BAND_CHANNELS,
  BandChannelId,
  BandMixerState,
  BassInstrumentMode,
  ChannelRole,
  InstrumentEngineConfig,
  KeysTimbre,
  LeslieSpeed,
  StageStyle,
  buildStyledGospelDrums,
  buildStyledJazzDrums,
  computeKeysDuckingScale,
  createDefaultBandMixer,
  defaultInstrumentConfig,
  dynamicSwingRatio,
  effectiveChannelHpfHz,
  enforceTessitura,
  humanizeMicroTimingSec,
  midiVelToNorm,
  setChannelState,
} from '../core/instrumentEngine';
import {
  PIANO_ROLL_BASE_SEED,
  PianoRollArticulation,
  PianoRollNote,
  clampPianoRollMidi,
  drumNameForMidi,
  effectiveDrumMidiVelocity,
  getEffectivePianoRollNotes,
  pianoRollArticToHornArtic,
} from '../core/pianoRoll';
import {
  BandPresetId,
  HumanInstrument,
  LhBassFallbackStatus,
  QuantizedPresetState,
  applyHumanTakeover,
  applyPresetToMixer,
  armPresetChange,
  buildGuitarComping,
  buildKeysLhBassNotes,
  computeLhBassFallback,
  createPresetState,
  getPreset,
  resolvePresetAtBar,
} from '../core/arrangementEngine';
import {
  GospelSpotlightTarget,
  SpotlightSnapshot,
  SpotlightState,
  TradingAccompMode,
  TradingParticipant,
  armGospelSpotlight,
  armJazzSpotlight,
  commitGospelSpotlightIfDue,
  createSpotlightState,
  disarmGospelSpotlight,
  disarmJazzSpotlight,
  evaluateSpotlightAtBar,
  passGospelBall,
  setGospelVampBars,
  setJazzAccompMode,
  setJazzBlockBars,
  setJazzTradingOrder,
} from '../core/spotlightEngine';
import {
  RealizedBlockNote,
  RingBuffer,
  blocksFor,
  pickNonRepeating,
  realizeSymbolicBlock,
} from '../core/symbolicBlocks';
import { ControlLevel, resolveControlMode } from '../core/jazzCustomThemes';
import { engine } from './engine';
import { loadDrums, loadInstrument, midiHz, playClick, playDrum, playEPiano, playPitched } from './instruments';
import { BandAudioGraph, playGuitarNote, playOrganNote, playOrganPalmSmear } from './bandGraph';

export type { TrumpetTimbre };

// --- Compatibilidade com a API legada (usada pelos testes existentes) ---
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
  | { tick: number; kind: 'drum'; drum: string; vel: number; flavor: 'jazz' | 'gospel' | 'gospel-tribal' | 'gospel-shout'; isBandHit?: boolean; fromPianoRoll?: boolean }
  | { tick: number; kind: 'keys'; midi: number; dur: number; vel: number; layer: 'comp' | 'lh-fallback' | 'solo' | 'cue' | 'piano-roll'; palmSmear?: boolean; prArtic?: PianoRollArticulation; slideToMidi?: number; fromPianoRoll?: boolean }
  | { tick: number; kind: 'guitar'; midi: number; dur: number; vel: number; layer: 'comp' | 'solo' | 'piano-roll'; prArtic?: PianoRollArticulation; slideToMidi?: number; fromPianoRoll?: boolean }
  | { tick: number; kind: 'horn'; ev: HornEvent; layer: 'chorus' | 'spotlight' | 'bg-comp' | 'punch' | 'piano-roll'; prArtic?: PianoRollArticulation; fromPianoRoll?: boolean }
  | { tick: number; kind: 'bass'; midi: number; dur: number; vel: number; layer: 'comp' | 'solo' | 'cue' | 'piano-roll'; artic?: 'normal' | 'acento' | 'staccato'; prArtic?: PianoRollArticulation; slideToMidi?: number; fromPianoRoll?: boolean };

export interface PianoRollPlaybackEvent {
  tick: number;
  dur: number;
  channel: BandChannelId;
  midi: number;
  vel: number;
  articulation: PianoRollArticulation;
  slideToMidi?: number;
  drum?: string;
}

/**
 * Verifica se o canal deve tocar a partir da fonte única do Piano Roll:
 * - Sempre `true` no Nível 4 (Piano Roll) para qualquer canal (o que está desenhado = o que toca 1:1);
 * - Também `true` em qualquer nível quando o usuário editou aquele canal (`theme.pianoRollNotes[channel]`).
 */
export function shouldUsePianoRollForChannel(
  theme: JazzTheme | null | undefined,
  channel: BandChannelId,
  controlLevel: ControlLevel = 1,
): boolean {
  if (!theme) return false;
  if (controlLevel === 4) return true;
  return theme.pianoRollNotes?.[channel] !== undefined;
}

/**
 * Converte as notas ativas do Piano Roll de um tema em eventos agendáveis em ticks (`PPQ`),
 * prontos para receber swing dinâmico por BPM e articulações no relógio único.
 * Quando `includeAllDefaults` é `true` (Nível 4), materializa exatamente as mesmas notas
 * exibidas no editor (`getEffectivePianoRollNotes`) para os 7 canais (fonte única de verdade).
 */
export function buildPianoRollPlaybackEvents(
  theme: JazzTheme,
  opts?: { includeAllDefaults?: boolean; seed?: number },
): PianoRollPlaybackEvent[] {
  const includeAll = !!opts?.includeAllDefaults;
  const seed = opts?.seed ?? PIANO_ROLL_BASE_SEED;
  const totalTicks = theme.bars * barTicks(theme.meter);
  const out: PianoRollPlaybackEvent[] = [];

  for (const ch of BAND_CHANNELS) {
    const notes = includeAll
      ? getEffectivePianoRollNotes(theme, ch, seed)
      : theme.pianoRollNotes?.[ch];
    if (!notes) continue;
    for (const n of notes) {
      const tick = Math.round(n.startBeat * PPQ);
      if (tick < 0 || tick >= totalTicks) continue;
      const dur = Math.max(Math.round(PPQ * 0.2), Math.min(totalTicks - tick, Math.round(n.durationBeats * PPQ)));
      const midi = clampPianoRollMidi(ch, n.midi);
      const slideToMidi =
        ch !== 'drums' && n.slideToMidi !== undefined
          ? clampPianoRollMidi(ch, n.slideToMidi)
          : undefined;
      const effVel =
        ch === 'drums'
          ? midiVelToNorm(effectiveDrumMidiVelocity(n.velocity, n.articulation))
          : midiVelToNorm(n.velocity);
      out.push({
        tick,
        dur,
        channel: ch,
        midi,
        vel: effVel,
        articulation: n.articulation ?? 'normal',
        ...(slideToMidi !== undefined && slideToMidi !== midi ? { slideToMidi } : {}),
        ...(ch === 'drums' ? { drum: drumNameForMidi(midi) } : {}),
      });
    }
  }
  return out.sort((a, b) => a.tick - b.tick);
}

/** Voz com rampa suave de pitch (portamento / Slide estilo FL Studio) para Teclado, Guitarra e Baixo. */
function playPortamentoVoice(
  ctx: BaseAudioContext,
  out: AudioNode,
  channel: 'keys' | 'guitar' | 'bass',
  midi: number,
  slideToMidi: number,
  time: number,
  durSec: number,
  vel: number,
) {
  const dur = Math.max(0.12, durSec);
  const f0 = midiHz(midi);
  const f1 = midiHz(slideToMidi);
  const osc = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();

  osc.type = channel === 'bass' ? 'triangle' : channel === 'guitar' ? 'sawtooth' : 'triangle';
  osc2.type = 'sine';
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(channel === 'bass' ? 950 : channel === 'guitar' ? 2400 : 3000, time);
  filter.Q.setValueAtTime(0.8, time);

  const glideDur = Math.min(0.24, Math.max(0.075, dur * 0.45));
  const glideStart = Math.max(time + 0.02, time + dur - glideDur);
  for (const o of [osc, osc2]) {
    o.frequency.setValueAtTime(f0, time);
    o.frequency.setValueAtTime(f0, glideStart);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), time + dur);
  }

  const peak = Math.min(0.32, Math.max(0.03, vel * (channel === 'bass' ? 0.34 : 0.24)));
  const stopAt = time + dur + 0.09;
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.015);
  env.gain.linearRampToValueAtTime(peak * 0.72, time + dur);
  env.gain.linearRampToValueAtTime(0.0001, stopAt);

  const mix2 = ctx.createGain();
  mix2.gain.setValueAtTime(0.35, time);
  osc.connect(filter);
  osc2.connect(mix2).connect(filter);
  filter.connect(env).connect(out);

  osc.start(time);
  osc2.start(time);
  osc.stop(stopAt + 0.02);
  osc2.stop(stopAt + 0.02);
}

const breathNoiseCache = new WeakMap<BaseAudioContext, AudioBuffer>();
function getBreathNoise(ctx: BaseAudioContext): AudioBuffer {
  let buf = breathNoiseCache.get(ctx);
  if (!buf) {
    const len = Math.max(1024, Math.floor(ctx.sampleRate * 0.12));
    buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let seed = 7919;
    for (let i = 0; i < len; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
    breathNoiseCache.set(ctx, buf);
  }
  return buf;
}

/** Sintetizador orgânico de sopros: transcreve o plano puro de `hornArticulationPlan` para o Web Audio. */
export function playHornNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  ev: HornEvent,
  time: number,
  durSec: number,
  trumpetMode: TrumpetTimbre,
  beatSec = 0.5,
) {
  const plan = hornArticulationPlan(ev, durSec, trumpetMode, beatSec);
  const f0 = midiHz(ev.midi);
  const stopAt = time + plan.dur + plan.release + 0.05;

  const oscMain = ctx.createOscillator();
  const oscWarm = ctx.createOscillator();
  const oscSub = ctx.createOscillator();
  const gMain = ctx.createGain();
  const gWarm = ctx.createGain();
  const gSub = ctx.createGain();

  // Trombone: corpo predominantemente triangular + serra suavizada (tira a cara de onda sintética crua)
  oscMain.type = 'sawtooth';
  oscWarm.type = ev.inst === 'trombone' ? 'triangle' : 'sawtooth';
  oscSub.type = ev.inst === 'sax' ? 'triangle' : 'sine';

  if (ev.inst === 'trombone') {
    // Brilho metálico quente e presente (sem excesso de abafamento)
    gMain.gain.setValueAtTime(0.46, time);
    gWarm.gain.setValueAtTime(0.40, time);
    gSub.gain.setValueAtTime(0.26, time);
  } else if (ev.inst === 'sax') {
    gMain.gain.setValueAtTime(0.52, time);
    gWarm.gain.setValueAtTime(0.28, time);
    gSub.gain.setValueAtTime(0.24, time);
  } else {
    gMain.gain.setValueAtTime(0.48, time);
    gWarm.gain.setValueAtTime(trumpetMode === 'open' ? 0.24 : 0.16, time);
    gSub.gain.setValueAtTime(trumpetMode === 'open' ? 0.24 : 0.14, time);
  }

  // Micro-desafinação acústica entre camadas (±3 cents) para calor orgânico de metal
  const detuneBias = [-2.8, 2.8, 0];
  [oscMain, oscWarm, oscSub].forEach((o, idx) => {
    o.frequency.setValueAtTime(f0, time);
    const bias = detuneBias[idx];
    plan.detune.forEach((p, i) =>
      i === 0 ? o.detune.setValueAtTime(p.v + bias, time) : o.detune.linearRampToValueAtTime(p.v + bias, time + p.t),
    );
  });

  // Vibrato tardio leve em notas longas (>= 1.5 tempos; no Sax Tenor `vib_late` entra reto e floresce após 55–60%)
  if (plan.vibrato) {
    const lfo = ctx.createOscillator();
    const depth = ctx.createGain();
    lfo.frequency.setValueAtTime(plan.vibrato.hz, time);
    const onset = time + plan.vibrato.delaySec;
    const ramp = Math.min(0.24, Math.max(0.06, (plan.dur - plan.vibrato.delaySec) * 0.55));
    depth.gain.setValueAtTime(0, time);
    depth.gain.setValueAtTime(0, onset);
    depth.gain.linearRampToValueAtTime(plan.vibrato.cents, Math.min(stopAt - 0.02, onset + ramp));
    lfo.connect(depth);
    depth.connect(oscMain.detune);
    depth.connect(oscWarm.detune);
    depth.connect(oscSub.detune);
    lfo.start(time);
    lfo.stop(stopAt);
  }

  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(plan.highpass, time);
  hp.Q.setValueAtTime(0.7, time);

  // Envelope dinâmico de filtro (brass brightness abrindo em 30–60 ms proporcional à velocity)
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.setValueAtTime(ev.inst === 'trombone' ? 0.65 : 0.9, time);
  plan.lowpassEnv.forEach((p, i) =>
    i === 0 ? lp.frequency.setValueAtTime(p.v, time) : lp.frequency.linearRampToValueAtTime(p.v, time + p.t),
  );

  // Roll-off suave preservando brilho metálico quente do trombone até ~3,8–4,2 kHz
  const tbnRollOff = ctx.createBiquadFilter();
  tbnRollOff.type = 'lowpass';
  tbnRollOff.frequency.setValueAtTime(ev.inst === 'trombone' ? 4200 : 6200, time);
  tbnRollOff.Q.setValueAtTime(0.65, time);

  // Corpo quente em 180–350 Hz (especialmente Trombone)
  const warmth = ctx.createBiquadFilter();
  warmth.type = 'peaking';
  warmth.frequency.setValueAtTime(plan.warmth.hz, time);
  warmth.Q.setValueAtTime(plan.warmth.q, time);
  warmth.gain.setValueAtTime(plan.warmth.db, time);

  // Formante característico do metal/surdina
  const form = ctx.createBiquadFilter();
  form.type = 'peaking';
  form.frequency.setValueAtTime(plan.peak.hz, time);
  form.Q.setValueAtTime(plan.peak.q, time);
  form.gain.setValueAtTime(plan.peak.db, time);

  const env = ctx.createGain();
  plan.gain.forEach((p, i) =>
    i === 0 ? env.gain.setValueAtTime(p.v, time) : env.gain.linearRampToValueAtTime(p.v, time + p.t),
  );

  oscMain.connect(gMain).connect(hp);
  oscWarm.connect(gWarm).connect(hp);
  oscSub.connect(gSub).connect(hp);
  hp.connect(lp).connect(tbnRollOff).connect(warmth).connect(form).connect(env).connect(out);

  // Toque orgânico de ar/embocadura apenas no transiente de ataque (15–30 ms)
  if (plan.breath.gain > 0.005) {
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = getBreathNoise(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(plan.breath.freq, time);
    bp.Q.setValueAtTime(plan.breath.q, time);
    const bEnv = ctx.createGain();
    const bPeakAt = time + Math.min(0.006, plan.breath.dur * 0.3);
    const bEndAt = time + plan.breath.dur;
    bEnv.gain.setValueAtTime(0.0001, time);
    bEnv.gain.linearRampToValueAtTime(plan.breath.gain, bPeakAt);
    bEnv.gain.linearRampToValueAtTime(0.0001, bEndAt);
    noiseSrc.connect(bp).connect(bEnv).connect(out);
    noiseSrc.start(time);
    noiseSrc.stop(bEndAt + 0.01);
  }

  for (const o of [oscMain, oscWarm, oscSub]) {
    o.start(time);
    o.stop(stopAt);
  }
}

/** Cria um loop sutil de "Clima de Barzinho / Clube de Jazz" 100% em Web Audio (zero direitos autorais). */
function startClubAmbience(ctx: AudioContext, dest: AudioNode): () => void {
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
  hp.frequency.value = 280;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, ctx.currentTime);
  g.gain.linearRampToValueAtTime(0.18, ctx.currentTime + 0.8);

  src.connect(bp).connect(hp).connect(lp).connect(g).connect(dest);
  src.start();

  return () => {
    try {
      const now = ctx.currentTime;
      g.gain.setTargetAtTime(0.0001, now, 0.025);
      src.stop(now + 0.25);
      setTimeout(() => {
        src.disconnect();
        bp.disconnect();
        hp.disconnect();
        lp.disconnect();
        g.disconnect();
      }, 350);
    } catch {
      /* já parado */
    }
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
  style: StageStyle;
  bpm: number;
  swingRatio: number;
  presetState: QuantizedPresetState;
  spotlight: SpotlightSnapshot;
  lhFallback: LhBassFallbackStatus;
}

function seededRand(seed: number) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class JazzClubEngine {
  private graph: BandAudioGraph | null = null;
  private worker: Worker | null = null;
  private sched = new Scheduler<ClubEv>();
  private stopAmbience: (() => void) | null = null;

  private theme: JazzTheme | null = null;
  private style: StageStyle = 'jazz';
  private bandMixer: BandMixerState = createDefaultBandMixer(true);
  private ambienceState: JazzChannelState = { volume: 0.25, mute: false };
  private instConfig: InstrumentEngineConfig = defaultInstrumentConfig();
  private humanPlaysBass = true;
  private presetState: QuantizedPresetState = createPresetState('jazz-tutti');
  private spotlightState: SpotlightState = createSpotlightState('jazz');
  private tradingState: TradingFoursState = TRADING_OFF;
  private controlLevel: ControlLevel = 1;

  private ringBuffers: Record<BandChannelId, RingBuffer<string>> = {
    trumpet: new RingBuffer<string>(3),
    trombone: new RingBuffer<string>(3),
    sax: new RingBuffer<string>(3),
    keys: new RingBuffer<string>(3),
    guitar: new RingBuffer<string>(3),
    bass: new RingBuffer<string>(3),
    drums: new RingBuffer<string>(3),
  };

  private bpm = 116;
  private chorus = 0;
  private soloist: 'trumpet' | 'sax' = 'trumpet';
  private seed = 1;
  private token = 0;
  private uiTimers: number[] = [];
  private lastAppliedBar = -1;
  playing = false;

  onChorusComplete: ((finishedChorus: number) => void) | null = null;
  onStateChange: (() => void) | null = null;

  private async ensureAudio(): Promise<AudioContext> {
    await engine.init();
    const ctx = engine.ctx!;
    if (!this.graph) {
      this.graph = new BandAudioGraph(ctx, this.bandMixer, this.ambienceState.mute ? 0 : this.ambienceState.volume);
      const src = 'let t;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),25)}';
      this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      this.worker.onmessage = () => this.schedule();
    }
    await Promise.all([
      loadDrums(ctx, ['ride', 'hat', 'hat_open', 'kick', 'snare', 'rim', 'tom', 'htom', 'crash']),
      loadInstrument(ctx, 'piano'),
      loadInstrument(ctx, 'double-bass'),
      loadInstrument(ctx, 'cello'),
    ]);
    return ctx;
  }

  // =========================================================================
  // CONTROLES DO MIXER DE 7 CANAIS INDEPENDENTES + CONFIGURAÇÕES
  // =========================================================================

  getBandMixer(): BandMixerState {
    return this.bandMixer;
  }

  getInstrumentConfig(): InstrumentEngineConfig {
    return this.instConfig;
  }

  getAmbience(): JazzChannelState {
    return this.ambienceState;
  }

  getHumanPlaysBass(): boolean {
    return this.humanPlaysBass;
  }

  getPresetState(): QuantizedPresetState {
    return this.presetState;
  }

  getSpotlightState(): SpotlightState {
    return this.spotlightState;
  }

  getControlLevel(): ControlLevel {
    return this.controlLevel;
  }

  getTheme(): JazzTheme | null {
    return this.theme;
  }

  /** Expõe o AudioContext e o nó master do BandAudioGraph para gravação sincronizada de stems. */
  async getRecordingTap(): Promise<{ ctx: AudioContext; bandMaster: AudioNode }> {
    const ctx = await this.ensureAudio();
    return { ctx, bandMaster: this.graph!.master };
  }

  /**
   * Alterna entre os 4 Níveis de Controle exclusivos do Clube de Jazz:
   * - Nível 1: Passa a Bola (automático)
   * - Nível 2: Combinações Rápidas (desarma Passa a Bola automático para não conflitar com o preset)
   * - Nível 3: Grade & Solos Manual (desarma Passa a Bola automático para executar o Mapa de Solos)
   * - Nível 4: Piano Roll (em breve)
   */
  setControlLevel(level: ControlLevel) {
    this.controlLevel = level;
    const mode = resolveControlMode(level);
    if (mode.disarmAutoTradingOnEnter && this.tradingState.enabled && this.tradingState.endBar === undefined) {
      if (this.playing && this.theme) {
        const { unrolledTick } = this.position();
        const bar = barTicks(this.theme.meter);
        this.tradingState = disarmTradingFours(this.tradingState, unrolledTick, bar, this.sched.scheduledTo);
        this.spotlightState = disarmJazzSpotlight(this.spotlightState, unrolledTick, bar, this.sched.scheduledTo);
      } else {
        this.tradingState = TRADING_OFF;
        this.spotlightState = {
          ...this.spotlightState,
          jazz: { ...this.spotlightState.jazz, enabled: false, startBar: -1, endBar: undefined },
        };
      }
    }
    // No Nível 2, nenhum canal virtual fica em SOLO — apenas acompanhamento para o usuário solar!
    if (level === 2) {
      for (const id of BAND_CHANNELS) {
        if (this.bandMixer[id].role === 'SOLO') {
          this.bandMixer = setChannelState(this.bandMixer, id, {
            role: id === 'trumpet' || id === 'trombone' || id === 'sax' ? 'BACKGROUND' : 'COMP',
          });
        }
      }
      this.syncFallbackAndGraph();
    }
    // Atualiza o agendador ao vivo ao entrar ou sair do Nível 4 (sem precisar dar Stop/Play!)
    if (this.playing && this.theme) {
      const barLen = barTicks(this.theme.meter);
      this.sched.loopEnd = this.theme.bars * barLen;
      this.sched.update(this.buildPlanForChorus(this.theme, this.chorus), beatTicks(this.theme.meter));
    }
    this.onStateChange?.();
  }

  getLhFallbackStatus(): LhBassFallbackStatus {
    return computeLhBassFallback(this.bandMixer, this.humanPlaysBass);
  }

  private syncFallbackAndGraph(onlyChannel?: BandChannelId) {
    const fb = computeLhBassFallback(this.bandMixer, this.humanPlaysBass);
    const bassPresent = !this.bandMixer.bass.mute || this.humanPlaysBass;
    this.instConfig = { ...this.instConfig, bassPresent, lhBassFallback: fb.active };

    const keysHpf = effectiveChannelHpfHz('keys', this.instConfig);
    const bassHpf = effectiveChannelHpfHz('bass', this.instConfig);
    if (this.bandMixer.keys.hpfHz !== keysHpf) {
      this.bandMixer = setChannelState(this.bandMixer, 'keys', { hpfHz: keysHpf });
      this.graph?.applyChannel('keys', this.bandMixer.keys);
    }
    if (this.bandMixer.bass.hpfHz !== bassHpf) {
      this.bandMixer = setChannelState(this.bandMixer, 'bass', { hpfHz: bassHpf });
      this.graph?.applyChannel('bass', this.bandMixer.bass);
    }
    if (onlyChannel) {
      this.graph?.applyChannel(onlyChannel, this.bandMixer[onlyChannel]);
    } else {
      this.graph?.applyMix(this.bandMixer);
    }
  }

  /** Altera apenas 1 canal dos 7 de forma 100% independente (com rampa suave 20-60 ms). */
  setBandChannel(channel: BandChannelId, patch: Partial<Omit<BandMixerState[BandChannelId], 'id'>>): BandMixerState {
    this.bandMixer = setChannelState(this.bandMixer, channel, patch);
    this.syncFallbackAndGraph(channel);
    this.onStateChange?.();
    return this.bandMixer;
  }

  setBandMixer(next: BandMixerState) {
    this.bandMixer = next;
    this.syncFallbackAndGraph();
    this.onStateChange?.();
  }

  setAmbience(patch: Partial<JazzChannelState>) {
    this.ambienceState = { ...this.ambienceState, ...patch };
    this.graph?.setAmbience(this.ambienceState.volume, this.ambienceState.mute);
    this.onStateChange?.();
  }

  setHumanPlaysBass(playsBass: boolean) {
    this.humanPlaysBass = playsBass;
    this.syncFallbackAndGraph();
    this.onStateChange?.();
  }

  applyHumanInstrument(humanInstrument: HumanInstrument) {
    // No Nível 2 (Combinações Rápidas), nunca força auto-mute sobre o preset escolhido pelo usuário!
    if (this.controlLevel === 2) {
      this.humanPlaysBass = humanInstrument === 'cello' || humanInstrument === 'bass';
      this.syncFallbackAndGraph();
      this.onStateChange?.();
      return;
    }
    const res = applyHumanTakeover(this.bandMixer, humanInstrument, this.instConfig.bassMode);
    this.humanPlaysBass = res.humanPlaysBass;
    this.bandMixer = res.mixer;
    this.syncFallbackAndGraph();
    this.onStateChange?.();
  }

  /** Compatibilidade com a API legada `setMix(JazzMix)`. */
  setMix(mix: JazzMix) {
    this.bandMixer = setChannelState(this.bandMixer, 'drums', { volume: mix.drums.volume, mute: mix.drums.mute });
    this.bandMixer = setChannelState(this.bandMixer, 'keys', { volume: mix.piano.volume, mute: mix.piano.mute });
    this.bandMixer = setChannelState(this.bandMixer, 'trumpet', { volume: mix.horns.volume, mute: mix.horns.mute });
    this.bandMixer = setChannelState(this.bandMixer, 'trombone', { volume: mix.horns.volume, mute: mix.horns.mute });
    this.bandMixer = setChannelState(this.bandMixer, 'sax', { volume: mix.horns.volume, mute: mix.horns.mute });
    this.bandMixer = setChannelState(this.bandMixer, 'bass', { volume: mix.bassGuide.volume, mute: mix.bassGuide.mute });
    this.ambienceState = { ...mix.ambience };
    this.graph?.setAmbience(mix.ambience.volume, mix.ambience.mute);
    this.syncFallbackAndGraph();
  }

  setTrumpetTimbre(mode: TrumpetTimbre) {
    this.instConfig = { ...this.instConfig, trumpetTimbre: mode };
    this.onStateChange?.();
  }

  setKeysTimbre(timbre: KeysTimbre) {
    this.instConfig = { ...this.instConfig, keysTimbre: timbre };
    this.onStateChange?.();
  }

  setLeslieSpeed(speed: LeslieSpeed) {
    this.instConfig = { ...this.instConfig, leslieSpeed: speed };
    this.onStateChange?.();
  }

  setBassMode(mode: BassInstrumentMode) {
    this.instConfig = { ...this.instConfig, bassMode: mode };
    this.syncFallbackAndGraph('bass');
    this.onStateChange?.();
  }

  setBpm(nextBpm: number) {
    this.bpm = Math.max(52, Math.min(220, Math.round(nextBpm)));
    if (this.playing && this.theme) {
      this.sched.update(this.buildPlanForChorus(this.theme, this.chorus), beatTicks(this.theme.meter));
    }
    this.onStateChange?.();
  }

  // =========================================================================
  // PRESETS AO VIVO (QUANTIZADOS NA CABEÇA DO PRÓXIMO COMPASSO)
  // =========================================================================

  armPreset(presetId: BandPresetId): QuantizedPresetState {
    if (!this.playing || !this.theme) {
      this.presetState = { activePresetId: presetId, pendingPresetId: null, effectiveBar: -1 };
      this.applyPresetImmediately(presetId);
      return this.presetState;
    }
    const { unrolledTick } = this.position();
    const barLen = barTicks(this.theme.meter);
    this.presetState = armPresetChange(this.presetState, presetId, unrolledTick, barLen, this.sched.scheduledTo);
    this.onStateChange?.();
    return this.presetState;
  }

  private applyPresetImmediately(presetId: BandPresetId) {
    const preset = getPreset(presetId);
    // No Nível 2 (Combinações Rápidas), respeita 100% a formação do preset escolhido (sem auto-mute forçado!)
    const keepBassMuted = this.controlLevel !== 2 && this.humanPlaysBass && this.bandMixer.bass.mute;
    this.bandMixer = applyPresetToMixer(this.bandMixer, preset, {
      keepBassMutedForStudent: keepBassMuted,
      bassMode: this.instConfig.bassMode,
      lhBassFallback: false,
    });
    if (preset.trumpetTimbre) this.instConfig = { ...this.instConfig, trumpetTimbre: preset.trumpetTimbre };
    if (preset.keysTimbre) this.instConfig = { ...this.instConfig, keysTimbre: preset.keysTimbre };
    if (preset.leslieSpeed) this.instConfig = { ...this.instConfig, leslieSpeed: preset.leslieSpeed };
    this.syncFallbackAndGraph();
    this.onStateChange?.();
  }

  // =========================================================================
  // PASSA A BOLA (SPOTLIGHT ENGINE — JAZZ & GOSPEL)
  // =========================================================================

  setJazzTradingOrder(order: TradingParticipant[]) {
    this.spotlightState = setJazzTradingOrder(this.spotlightState, order);
    this.onStateChange?.();
  }

  setJazzBlockBars(blockBars: 4 | 8) {
    this.spotlightState = setJazzBlockBars(this.spotlightState, blockBars);
    this.onStateChange?.();
  }

  setJazzAccompMode(mode: TradingAccompMode) {
    this.spotlightState = setJazzAccompMode(this.spotlightState, mode);
    this.onStateChange?.();
  }

  /** Atualiza o tema em edição (acordes, tom ou mapa de solos) ao vivo sem quebrar o pulso. */
  updateThemeLive(nextTheme: JazzTheme) {
    this.theme = nextTheme;
    if (this.playing) {
      const barLen = barTicks(nextTheme.meter);
      this.sched.loopEnd = nextTheme.bars * barLen;
      this.sched.update(this.buildPlanForChorus(nextTheme, this.chorus), beatTicks(nextTheme.meter));
    }
    this.onStateChange?.();
  }

  /** Toca uma nota recebida de um teclado MIDI USB ao vivo no canal de teclado do motor. */
  async playLiveMidiNote(midi: number, velocity = 0.8) {
    const ctx = await this.ensureAudio();
    const out = this.graph!.channels.keys.input;
    const now = ctx.currentTime;
    const dur = 0.55;
    if (this.instConfig.keysTimbre === 'organ') {
      playOrganNote(ctx, out, midi, now, dur, velocity, this.instConfig.leslieSpeed);
    } else if (this.instConfig.keysTimbre === 'epiano') {
      playEPiano(ctx, out, midi, now, dur, velocity);
    } else {
      playPitched(ctx, out, 'piano', midi, now, dur, velocity * 0.78);
    }
  }

  /** Preview curto de uma nota clicada ou arrastada no Piano Roll (Nível 4) no timbre real do canal. */
  async previewPianoRollNote(note: PianoRollNote) {
    const ctx = await this.ensureAudio();
    const ch = note.channel;
    const out = this.bandMixer[ch].mute ? this.graph!.master : this.graph!.channels[ch].input;
    const now = ctx.currentTime + 0.01;
    const beatSec = 60 / Math.max(52, this.bpm);
    const durSec = Math.max(0.16, Math.min(0.65, note.durationBeats * beatSec));
    const vel = midiVelToNorm(note.velocity);
    const midi = clampPianoRollMidi(ch, note.midi);

    if (ch === 'drums') {
      const drumVel = midiVelToNorm(effectiveDrumMidiVelocity(note.velocity, note.articulation));
      playDrum(ctx, out, drumNameForMidi(midi), now, Math.min(1.15, drumVel));
      return;
    }
    if (ch === 'trumpet' || ch === 'trombone' || ch === 'sax') {
      const hornEv: HornEvent = {
        tick: 0,
        dur: Math.round(note.durationBeats * PPQ),
        midi,
        vel,
        inst: ch,
        artic: pianoRollArticToHornArtic(note.articulation, note.slideToMidi !== undefined),
        slideToMidi: note.slideToMidi,
        role: 'solo',
        bar: 0,
        chord: '',
      };
      playHornNote(ctx, out, hornEv, now, durSec, this.instConfig.trumpetTimbre, beatSec);
      return;
    }
    if (note.slideToMidi !== undefined && note.slideToMidi !== midi) {
      playPortamentoVoice(ctx, out, ch, midi, note.slideToMidi, now, durSec, vel);
      return;
    }
    if (ch === 'keys') {
      if (this.instConfig.keysTimbre === 'organ') {
        playOrganNote(ctx, out, midi, now, durSec, vel, this.instConfig.leslieSpeed);
      } else if (this.instConfig.keysTimbre === 'epiano') {
        playEPiano(ctx, out, midi, now, durSec, vel);
      } else {
        playPitched(ctx, out, 'piano', midi, now, durSec, vel * 0.72);
      }
      return;
    }
    if (ch === 'guitar') {
      playGuitarNote(ctx, out, midi, now, durSec, vel, this.style);
      return;
    }
    const sampleInst = this.instConfig.bassMode === 'cello' ? 'cello' : 'double-bass';
    const bassArtic = note.articulation === 'accent' ? 'acento' : note.articulation === 'staccato' ? 'staccato' : 'normal';
    playPitched(ctx, out, sampleInst, midi, now, durSec, vel, bassArtic);
  }

  setGospelVampBars(vampBars: 2 | 4) {
    this.spotlightState = setGospelVampBars(this.spotlightState, vampBars);
    this.onStateChange?.();
  }

  /** Dispara ou encerra o Passa a Bola (Trading Fours no Jazz, Gospel Spotlight no Gospel) na cabeça do próximo compasso. */
  toggleTradingFours(): TradingFoursState {
    if (!this.theme || !this.playing) return TRADING_OFF;
    const { unrolledTick } = this.position();
    const bar = barTicks(this.theme.meter);

    if (this.style === 'gospel') {
      if (this.spotlightState.gospel.enabled && this.spotlightState.gospel.endBar === undefined) {
        this.spotlightState = disarmGospelSpotlight(this.spotlightState, unrolledTick, bar, this.sched.scheduledTo);
      } else {
        this.spotlightState = armGospelSpotlight(this.spotlightState, unrolledTick, bar, this.sched.scheduledTo);
      }
      this.onStateChange?.();
      return TRADING_OFF;
    }

    const state = this.tradingState;
    const ending = state.endBar !== undefined && Math.floor(unrolledTick / bar) < state.endBar;
    if (state.enabled && state.endBar === undefined) {
      this.tradingState = disarmTradingFours(state, unrolledTick, bar, this.sched.scheduledTo);
      this.spotlightState = disarmJazzSpotlight(this.spotlightState, unrolledTick, bar, this.sched.scheduledTo);
    } else if (ending) {
      this.tradingState = { enabled: true, startBar: state.startBar };
      this.spotlightState = {
        ...this.spotlightState,
        jazz: { ...this.spotlightState.jazz, enabled: true, endBar: undefined },
      };
    } else {
      this.tradingState = armTradingFours(unrolledTick, bar, this.sched.scheduledTo);
      this.spotlightState = armJazzSpotlight(this.spotlightState, unrolledTick, bar, this.sched.scheduledTo);
    }
    this.onStateChange?.();
    return this.tradingState;
  }

  /** Só arma (gesto do punho): nunca encerra uma conversa em andamento. */
  armTradingFoursNow(): TradingFoursState {
    if (this.style === 'gospel') {
      this.passGospelSpotlight();
      return TRADING_OFF;
    }
    if (this.tradingState.enabled && this.tradingState.endBar === undefined) return this.tradingState;
    return this.toggleTradingFours();
  }

  /** Botão "Passar a Bola" no Gospel: arma o próximo (ou alvo escolhido) na cabeça do próximo bloco de vamp. */
  passGospelSpotlight(target?: GospelSpotlightTarget): SpotlightState {
    if (!this.theme || !this.playing) return this.spotlightState;
    const { unrolledTick } = this.position();
    const bar = barTicks(this.theme.meter);
    this.spotlightState = passGospelBall(this.spotlightState, unrolledTick, bar, this.sched.scheduledTo, target);
    this.onStateChange?.();
    return this.spotlightState;
  }

  stopGospelSpotlight(): SpotlightState {
    if (!this.theme || !this.playing) return this.spotlightState;
    const { unrolledTick } = this.position();
    const bar = barTicks(this.theme.meter);
    this.spotlightState = disarmGospelSpotlight(this.spotlightState, unrolledTick, bar, this.sched.scheduledTo);
    this.onStateChange?.();
    return this.spotlightState;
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

  // =========================================================================
  // CONSTRUÇÃO DO PLANO DO CHORUS (HÍBRIDO: ALGORÍTMICO + BLOCOS SIMBÓLICOS)
  // =========================================================================

  private buildSpotlightBlocksForChorus(theme: JazzTheme, chorusIdx: number): ClubEv[] {
    const segs = themeSegments(theme);
    const style: StageStyle = theme.style ?? 'jazz';
    const rand = seededRand((this.seed + 3) * 1427 + chorusIdx * 401);
    const out: ClubEv[] = [];
    const blockStep = style === 'gospel' ? 2 : 4;

    const channelsToBuild: BandChannelId[] =
      style === 'gospel'
        ? ['keys', 'guitar', 'bass']
        : ['trumpet', 'trombone', 'sax', 'keys', 'guitar', 'bass'];

    const barLen = barTicks(theme.meter);
    for (const ch of channelsToBuild) {
      const pool = blocksFor(ch, style).filter(b => b.kind === 'solo-4bar' || b.kind === 'solo-2bar');
      if (!pool.length) continue;

      let prevStartBeat: number | null = null;
      for (let b = 0; b < theme.bars;) {
        const block = pickNonRepeating(pool, this.ringBuffers[ch], rand);
        const realized: RealizedBlockNote[] = realizeSymbolicBlock(block, segs, b, theme.meter, 'SOLO', this.bpm, {
          bassMode: this.instConfig.bassMode,
          bassPresent: this.instConfig.bassPresent,
          lhBassFallback: false,
          salt: chorusIdx * 31 + b,
          prevStartBeat,
        });
        if (realized.length > 0) {
          prevStartBeat = mod(realized[0].tick - b * barLen, barLen) / PPQ;
        }
        for (const n of realized) {
          if (n.tick >= theme.bars * barLen) continue;
          if (ch === 'trumpet' || ch === 'trombone' || ch === 'sax') {
            const artic: HornArtic =
              n.artic === 'scoop' || n.artic === 'slide' || n.artic === 'slide_to' || n.artic === 'fall' || n.artic === 'doit' ||
              n.artic === 'rip' || n.artic === 'swell' || n.artic === 'fp_swell' || n.artic === 'staccato' ||
              n.artic === 'marcato' || n.artic === 'ghost' || n.artic === 'vib_late'
                ? n.artic
                : 'normal';
            out.push({
              tick: n.tick,
              kind: 'horn',
              layer: 'spotlight',
              ev: {
                tick: n.tick,
                dur: n.dur,
                midi: n.midi,
                vel: n.vel,
                inst: ch,
                artic,
                slideToMidi: n.slideToMidi,
                role: 'trading',
                bar: Math.floor(n.tick / barLen),
                chord: segs[0]?.symbol ?? '',
              },
            });
          } else if (ch === 'keys') {
            out.push({
              tick: n.tick,
              kind: 'keys',
              midi: n.midi,
              dur: n.dur,
              vel: n.vel,
              layer: 'solo',
              palmSmear: n.palmSmear,
            });
          } else if (ch === 'guitar') {
            out.push({
              tick: n.tick,
              kind: 'guitar',
              midi: n.midi,
              dur: n.dur,
              vel: n.vel,
              layer: 'solo',
            });
          } else if (ch === 'bass') {
            out.push({
              tick: n.tick,
              kind: 'bass',
              midi: n.midi,
              dur: n.dur,
              vel: n.vel,
              layer: 'solo',
              artic: n.artic === 'slap' ? 'acento' : 'normal',
            });
          }
        }
        // Avança exatamente o tamanho do bloco gerado (elimina compassos em branco quando bloco tem 2 compassos!)
        b += Math.max(1, block.bars);
      }
    }

    return out;
  }

  private buildDrumSoloReturnCues(theme: JazzTheme): ClubEv[] {
    // Chamada no tempo 4 de todo compasso (filtrada no schedule apenas para barInBlock === 4 do turno Só Bateria)
    const segs = themeSegments(theme);
    const barLen = barTicks(theme.meter);
    const out: ClubEv[] = [];
    for (let b = 0; b < theme.bars; b++) {
      const tick = b * barLen + 3 * PPQ; // tempo 4
      const seg = segs.find(s => tick >= s.start && tick < s.end) ?? segs[0];
      const rootPc = seg ? mod(seg.chord.root.letter === 0 ? 0 : 0, 12) : 0;
      void rootPc;
      const bassNotes = buildKeysLhBassNotes([seg], theme.meter);
      const cueBassMidi = enforceTessitura('bass', bassNotes[0]?.midi ?? 40, 'COMP', {
        bassMode: this.instConfig.bassMode,
      });
      const cueKeyMidi = enforceTessitura('keys', cueBassMidi + 24, 'COMP');
      out.push(
        { tick, kind: 'bass', midi: cueBassMidi, dur: Math.round(PPQ * 0.45), vel: 0.78, layer: 'cue', artic: 'acento' },
        { tick, kind: 'keys', midi: cueKeyMidi, dur: Math.round(PPQ * 0.45), vel: 0.7, layer: 'cue' },
        { tick, kind: 'keys', midi: enforceTessitura('keys', cueKeyMidi + 4, 'COMP'), dur: Math.round(PPQ * 0.45), vel: 0.65, layer: 'cue' },
      );
    }
    return out;
  }

  private buildPlanForChorus(theme: JazzTheme, chorusIdx: number) {
    const segs = themeSegments(theme);
    const style: StageStyle = theme.style ?? 'jazz';
    const totalTicks = theme.bars * barTicks(theme.meter);

    const { soloist, events: hornEvs } = buildJazzHorns(segs, theme.meter, chorusIdx, this.seed);
    this.soloist = soloist;
    const gaps = soloGaps(hornEvs, totalTicks);

    // Bateria calibrada por hierarquia de estilo
    const jazzDrums = buildStyledJazzDrums(theme.bars, theme.meter, this.seed + chorusIdx, gaps, 1);
    const gospelGrooveDrums = buildStyledGospelDrums(theme.bars, theme.meter, this.seed + chorusIdx, {
      tribal: false,
      shout: false,
      energy: 3,
    });
    const gospelTribalDrums = buildStyledGospelDrums(theme.bars, theme.meter, this.seed + chorusIdx + 17, {
      tribal: true,
      shout: false,
      energy: 4,
    });
    const gospelShoutDrums = buildStyledGospelDrums(theme.bars, theme.meter, this.seed + chorusIdx + 31, {
      tribal: false,
      shout: true,
      energy: 5,
    });

    // Teclado (rootless >= 52) + camada LH_BASS_FALLBACK (tocada só quando fallback estiver ativo)
    const keysComp =
      style === 'gospel'
        ? buildGospelKeysComping(segs, theme.meter, this.seed + chorusIdx, false)
        : buildJazzPianoComping(segs, theme.meter, this.seed + chorusIdx);
    const keysLh = buildKeysLhBassNotes(segs, theme.meter);

    // Guitarra com regra anti-colisão Piano x Guitarra na faixa 48–64
    const guitarComp = buildGuitarComping(segs, theme.meter, style, keysComp, true, this.seed + chorusIdx);

    // Baixo algorítmico adaptável em tempo real
    const bassNotes = buildOptionalJazzBassGuide(theme, this.seed + chorusIdx).map(n => ({
      ...n,
      midi: enforceTessitura('bass', n.midi, 'COMP', {
        bassMode: this.instConfig.bassMode,
        walking: style === 'jazz',
        bassPresent: false,
      }),
    }));

    // Punches de metais para Gospel Shout + acompanhamento vivo BACKGROUND coerente (PAD / PUNCH / RIFF) no Jazz
    const gospelPunches = style === 'gospel' ? buildGospelHornPunches(segs, theme.meter, this.seed + chorusIdx) : [];
    const hornBgComp =
      style === 'jazz'
        ? buildHornBackgroundComping(segs, theme.meter, this.seed + chorusIdx, { tutti: true })
        : [];

    // Blocos simbólicos pré-validados com Ring Buffer anti-repetição (N = 3)
    const spotlightBlocks = this.buildSpotlightBlocksForChorus(theme, chorusIdx);

    // Chamadas de devolução (Só Bateria comp. 4 tempo 4)
    const returnCues = this.buildDrumSoloReturnCues(theme);

    const drumEvents: ClubEv[] =
      style === 'gospel'
        ? [
            ...gospelGrooveDrums.map(d => ({ tick: d.tick, kind: 'drum' as const, drum: d.drum, vel: d.vel, flavor: 'gospel' as const, isBandHit: d.isBandHit })),
            ...gospelTribalDrums.map(d => ({ tick: d.tick, kind: 'drum' as const, drum: d.drum, vel: d.vel, flavor: 'gospel-tribal' as const, isBandHit: d.isBandHit })),
            ...gospelShoutDrums.map(d => ({ tick: d.tick, kind: 'drum' as const, drum: d.drum, vel: d.vel, flavor: 'gospel-shout' as const, isBandHit: d.isBandHit })),
          ]
        : jazzDrums.map(d => ({ tick: d.tick, kind: 'drum' as const, drum: d.drum, vel: d.vel, flavor: 'jazz' as const, isBandHit: d.isBandHit }));

    // Eventos do Piano Roll (Nível 4 = fonte única de verdade para todos os 7 canais; demais níveis = canais editados)
    const barLen = barTicks(theme.meter);
    const prRaw = buildPianoRollPlaybackEvents(theme, {
      includeAllDefaults: this.controlLevel === 4,
      seed: PIANO_ROLL_BASE_SEED,
    });
    const pianoRollEvents: ClubEv[] = prRaw.map(ev => {
      if (ev.channel === 'drums') {
        return {
          tick: ev.tick,
          kind: 'drum' as const,
          drum: ev.drum ?? drumNameForMidi(ev.midi),
          vel: ev.vel,
          flavor: style === 'gospel' ? ('gospel' as const) : ('jazz' as const),
          isBandHit: mod(ev.tick, barLen) === 0,
          fromPianoRoll: true,
        };
      }
      if (ev.channel === 'trumpet' || ev.channel === 'trombone' || ev.channel === 'sax') {
        return {
          tick: ev.tick,
          kind: 'horn' as const,
          layer: 'piano-roll' as const,
          prArtic: ev.articulation,
          fromPianoRoll: true,
          ev: {
            tick: ev.tick,
            dur: ev.dur,
            midi: ev.midi,
            vel: ev.vel,
            inst: ev.channel,
            artic: pianoRollArticToHornArtic(ev.articulation, ev.slideToMidi !== undefined),
            slideToMidi: ev.slideToMidi,
            role: 'solo',
            bar: Math.floor(ev.tick / barLen),
            chord: '',
          },
        };
      }
      if (ev.channel === 'keys') {
        return {
          tick: ev.tick,
          kind: 'keys' as const,
          midi: ev.midi,
          dur: ev.dur,
          vel: ev.vel,
          layer: 'piano-roll' as const,
          prArtic: ev.articulation,
          slideToMidi: ev.slideToMidi,
          fromPianoRoll: true,
        };
      }
      if (ev.channel === 'guitar') {
        return {
          tick: ev.tick,
          kind: 'guitar' as const,
          midi: ev.midi,
          dur: ev.dur,
          vel: ev.vel,
          layer: 'piano-roll' as const,
          prArtic: ev.articulation,
          slideToMidi: ev.slideToMidi,
          fromPianoRoll: true,
        };
      }
      return {
        tick: ev.tick,
        kind: 'bass' as const,
        midi: ev.midi,
        dur: ev.dur,
        vel: ev.vel,
        layer: 'piano-roll' as const,
        artic: ev.articulation === 'accent' ? ('acento' as const) : ev.articulation === 'staccato' ? ('staccato' as const) : ('normal' as const),
        prArtic: ev.articulation,
        slideToMidi: ev.slideToMidi,
        fromPianoRoll: true,
      };
    });

    const keysLhEvents: ClubEv[] = keysLh.map(k => ({
      tick: k.tick,
      kind: 'keys' as const,
      midi: k.midi,
      dur: k.dur,
      vel: k.vel,
      layer: 'lh-fallback' as const,
    }));

    const events: ClubEv[] =
      this.controlLevel === 4
        ? [...pianoRollEvents, ...keysLhEvents].sort((a, b) => a.tick - b.tick)
        : [
            ...drumEvents,
            ...keysComp.map(k => ({ tick: k.tick, kind: 'keys' as const, midi: k.midi, dur: k.dur, vel: k.vel, layer: 'comp' as const })),
            ...keysLhEvents,
            ...guitarComp.map(g => ({ tick: g.tick, kind: 'guitar' as const, midi: g.midi, dur: g.dur, vel: g.vel, layer: 'comp' as const })),
            ...hornEvs.map(h => ({ tick: h.tick, kind: 'horn' as const, ev: h, layer: 'chorus' as const })),
            ...hornBgComp.map(h => ({ tick: h.tick, kind: 'horn' as const, ev: h, layer: 'bg-comp' as const })),
            ...gospelPunches.map(h => ({ tick: h.tick, kind: 'horn' as const, ev: h, layer: 'punch' as const })),
            ...bassNotes.map(b => ({ tick: b.tick, kind: 'bass' as const, midi: b.midi, dur: b.dur, vel: b.vel, layer: 'comp' as const })),
            ...spotlightBlocks,
            ...returnCues,
            ...pianoRollEvents,
          ].sort((a, b) => a.tick - b.tick);

    return { events, spt: secPerTick(this.bpm, theme.meter) };
  }

  /**
   * Inspeção determinística dos eventos ativos que serão agendados para o tema atual
   * (respeitando Nível 4, overrides do Piano Roll e mute explícito da Mesa de Som).
   */
  inspectActivePlanEvents(theme: JazzTheme, chorusIdx = 0): {
    channel: BandChannelId;
    tick: number;
    dur: number;
    midi: number;
    vel: number;
    fromPianoRoll: boolean;
    slideToMidi?: number;
  }[] {
    const plan = this.buildPlanForChorus(theme, chorusIdx);
    const out: {
      channel: BandChannelId;
      tick: number;
      dur: number;
      midi: number;
      vel: number;
      fromPianoRoll: boolean;
      slideToMidi?: number;
    }[] = [];

    for (const ev of plan.events) {
      const ch: BandChannelId = ev.kind === 'horn' ? ev.ev.inst : ev.kind === 'drum' ? 'drums' : ev.kind;
      if (this.bandMixer[ch].mute) continue;
      if (ev.kind === 'keys' && ev.layer === 'lh-fallback') {
        if (!this.instConfig.lhBassFallback) continue;
        out.push({
          channel: 'keys',
          tick: ev.tick,
          dur: ev.dur,
          midi: ev.midi,
          vel: ev.vel,
          fromPianoRoll: false,
        });
        continue;
      }
      const usePr = shouldUsePianoRollForChannel(theme, ch, this.controlLevel);
      if (usePr && !ev.fromPianoRoll) continue;
      if (!usePr && ev.fromPianoRoll) continue;
      if (ev.kind === 'horn') {
        out.push({
          channel: ch,
          tick: ev.tick,
          dur: ev.ev.dur,
          midi: ev.ev.midi,
          vel: ev.ev.vel,
          fromPianoRoll: !!ev.fromPianoRoll,
          slideToMidi: ev.ev.slideToMidi,
        });
      } else if (ev.kind === 'drum') {
        out.push({
          channel: 'drums',
          tick: ev.tick,
          dur: Math.round(PPQ * 0.25),
          midi: 38,
          vel: ev.vel,
          fromPianoRoll: !!ev.fromPianoRoll,
        });
      } else {
        out.push({
          channel: ch,
          tick: ev.tick,
          dur: ev.dur,
          midi: ev.midi,
          vel: ev.vel,
          fromPianoRoll: !!ev.fromPianoRoll,
          slideToMidi: ev.slideToMidi,
        });
      }
    }
    return out;
  }

  // =========================================================================
  // TRANSPORTE (START / STOP / POSITION / LOOKAHEAD SCHEDULER)
  // =========================================================================

  async start(theme: JazzTheme, bpm: number, countIn = true): Promise<void> {
    engine.stopPreview();
    if (engine.playing) engine.stop();
    this.stop();

    const my = this.token;
    const ctx = await this.ensureAudio();
    if (my !== this.token) return;

    this.theme = theme;
    this.style = theme.style ?? 'jazz';
    this.bpm = Math.max(52, Math.min(220, Math.round(bpm)));
    this.chorus = 0;
    this.tradingState = TRADING_OFF;
    this.spotlightState = { ...createSpotlightState(this.style), jazz: { ...this.spotlightState.jazz, enabled: false, startBar: -1, endBar: undefined }, gospel: { ...this.spotlightState.gospel, enabled: false, startBar: -1, endBar: undefined, pendingIndex: null, pendingEffectiveBar: -1 } };
    this.lastAppliedBar = -1;
    this.seed = (this.seed % 997) + 1;

    // Garante que o preset ativo combina com o estilo do tema
    const currentPreset = getPreset(this.presetState.activePresetId);
    if (currentPreset.style !== this.style) {
      const defPreset: BandPresetId = this.style === 'gospel' ? 'gospel-groove' : 'jazz-tutti';
      this.presetState = createPresetState(defPreset);
      this.applyPresetImmediately(defPreset);
    }

    this.graph!.resetSessionInputs();
    this.syncFallbackAndGraph();
    this.stopAmbience = startClubAmbience(ctx, this.graph!.ambienceInput);

    const bar = barTicks(theme.meter);
    const totalTicks = theme.bars * bar;
    const spt = secPerTick(this.bpm, theme.meter);
    const now = ctx.currentTime + 0.08;

    if (countIn) {
      for (let i = 0; i < 4; i++) {
        playClick(ctx, this.graph!.channels.drums.input, i === 0 ? 'um' : 'tempo', now + i * beatTicks(theme.meter) * spt);
      }
    }
    const startAt = now + (countIn ? bar * spt : 0);

    this.sched.loop = true;
    this.sched.loopStart = 0;
    this.sched.loopEnd = totalTicks;
    this.sched.onBoundary = (pass, audibleAt) => {
      const finished = pass - 1;
      const delayMs = Math.max(0, (audibleAt - ctx.currentTime) * 1000);
      this.uiTimers.push(
        window.setTimeout(() => {
          if (this.playing) this.onChorusComplete?.(finished);
        }, delayMs),
      );
      this.chorus = pass;
      // Lê SEMPRE a referência viva `this.theme` (jamais o closure antigo) para refletir edições do Piano Roll!
      const liveTheme = this.theme ?? theme;
      this.sched.loopEnd = liveTheme.bars * barTicks(liveTheme.meter);
      return this.buildPlanForChorus(liveTheme, pass);
    };
    this.sched.start(this.buildPlanForChorus(this.theme, 0), 0, startAt);
    this.playing = true;
    this.schedule();
    this.worker!.postMessage(1);
    this.onStateChange?.();
  }

  stop() {
    this.token++;
    this.playing = false;
    this.tradingState = TRADING_OFF;
    this.spotlightState = {
      ...this.spotlightState,
      jazz: { ...this.spotlightState.jazz, enabled: false, startBar: -1, endBar: undefined },
      gospel: { ...this.spotlightState.gospel, enabled: false, startBar: -1, endBar: undefined, pendingIndex: null, pendingEffectiveBar: -1 },
    };
    this.presetState = { ...this.presetState, pendingPresetId: null, effectiveBar: -1 };
    this.worker?.postMessage(0);
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers = [];
    this.stopAmbience?.();
    this.stopAmbience = null;
    if (engine.ctx && this.graph) {
      this.graph.silenceAllSmooth(0.03);
    }
    this.onStateChange?.();
  }

  position(): JazzClubPosition {
    const activePreset = getPreset(this.presetState.activePresetId);
    const swing = this.style === 'gospel' ? 0.5 : dynamicSwingRatio(this.bpm);
    const lhFallback = this.getLhFallbackStatus();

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
        style: this.style,
        bpm: this.bpm,
        swingRatio: swing,
        presetState: this.presetState,
        spotlight: evaluateSpotlightAtBar(0, this.spotlightState, activePreset.roles),
        lhFallback,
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
    const resolvedPreset = resolvePresetAtBar(this.presetState, unrolledBar);
    const baseRoles = getPreset(resolvedPreset.presetId).roles;
    const mode = resolveControlMode(this.controlLevel);
    const spotlight =
      this.controlLevel === 2
        ? evaluateSpotlightAtBar(unrolledBar, createSpotlightState(this.style), this.getAccompOnlyMixerRoles())
        : this.controlLevel === 4
          ? evaluateSpotlightAtBar(unrolledBar, createSpotlightState(this.style), this.getEffectiveMixerRoles())
          : evaluateSpotlightAtBar(
              unrolledBar,
              this.spotlightState,
              baseRoles,
              mode.allowManualSoloMap
                ? {
                    barInForm: bar,
                    totalBars: this.theme.bars,
                    soloMap: this.theme.soloMap,
                    soloAccompMap: this.theme.soloAccompMap,
                  }
                : undefined,
            );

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
      style: this.style,
      bpm: this.bpm,
      swingRatio: swing,
      presetState: this.presetState,
      spotlight,
      lhFallback,
    };
  }

  private schedule() {
    if (!this.playing || !this.theme || !engine.ctx || !this.graph) return;
    const ctx = engine.ctx;
    const theme = this.theme;
    const barLen = barTicks(theme.meter);
    const horizon = ctx.currentTime + LOOKAHEAD;
    const style: StageStyle = theme.style ?? 'jazz';
    const swingRatio = style === 'gospel' ? theme.swing : dynamicSwingRatio(this.bpm);

    this.sched.advance(horizon, ({ ev, at, time, spt }) => {
      const unrolledBar = Math.floor(at / barLen);
      const inBar = mod(Math.round(at), barLen);
      const isDownbeat = inBar === 0;

      // Efetiva trocas de preset e spotlight estritamente na cabeça do compasso
      if (unrolledBar !== this.lastAppliedBar) {
        this.lastAppliedBar = unrolledBar;
        const resolved = resolvePresetAtBar(this.presetState, unrolledBar);
        if (resolved.justSwitched) {
          this.presetState = resolved.nextState;
          this.applyPresetImmediately(resolved.presetId);
        }
        const prevSpot = this.spotlightState;
        this.spotlightState = commitGospelSpotlightIfDue(this.spotlightState, unrolledBar);
        if (this.spotlightState !== prevSpot) {
          this.onStateChange?.();
        }
      }

      const activePreset = getPreset(this.presetState.activePresetId);
      const barInForm = mod(unrolledBar, Math.max(1, theme.bars));
      const mode = resolveControlMode(this.controlLevel);
      // No Nível 2 (Combinações Rápidas) e Nível 4 (Piano Roll), o SpotlightEngine fica 100% desligado!
      const spot =
        this.controlLevel === 2
          ? evaluateSpotlightAtBar(unrolledBar, createSpotlightState(style), activePreset.roles)
          : this.controlLevel === 4
            ? evaluateSpotlightAtBar(unrolledBar, createSpotlightState(style), this.getEffectiveMixerRoles())
            : evaluateSpotlightAtBar(
                unrolledBar,
                this.spotlightState,
                activePreset.roles,
                mode.allowManualSoloMap
                  ? {
                      barInForm,
                      totalBars: theme.bars,
                      soloMap: theme.soloMap,
                      soloAccompMap: theme.soloAccompMap,
                    }
                  : undefined,
              );
      const effRoles = this.controlLevel === 2
        ? this.getAccompOnlyMixerRoles()
        : this.controlLevel === 4
          ? this.getEffectiveMixerRoles()
          : spot.active
            ? spot.roles
            : this.getEffectiveMixerRoles();
      const lhFallbackActive = this.instConfig.lhBassFallback;
      const leslie: LeslieSpeed = spot.active && style === 'gospel' ? spot.leslieSpeed : this.instConfig.leslieSpeed;

      const swung = time + (swingTick(ev.tick, swingRatio, theme.meter) - ev.tick) * spt;
      const baseWhen = Math.max(ctx.currentTime, swung);

      // ---- 1. BATERIA ----
      if (ev.kind === 'drum') {
        if (this.bandMixer.drums.mute) return;
        const drumsPr = shouldUsePianoRollForChannel(theme, 'drums', this.controlLevel);
        if (drumsPr) {
          if (!ev.fromPianoRoll) return;
          const jitter = humanizeMicroTimingSec('drums', at, theme.meter, {
            isBandHit: ev.isBandHit || isDownbeat,
            drumPiece: ev.drum,
          });
          playDrum(ctx, this.graph!.channels.drums.input, ev.drum, Math.max(ctx.currentTime, baseWhen + jitter), Math.min(1.15, ev.vel));
          return;
        }
        if (ev.fromPianoRoll || effRoles.drums === 'MUTED') return;
        const desiredFlavor: 'jazz' | 'gospel' | 'gospel-tribal' | 'gospel-shout' =
          style === 'jazz'
            ? 'jazz'
            : spot.active && spot.gospelTarget === 'drums'
              ? 'gospel-tribal'
              : spot.active && spot.gospelTarget === 'shout'
                ? 'gospel-shout'
                : activePreset.drumFlavor === 'gospel-tribal'
                  ? 'gospel-tribal'
                  : activePreset.drumFlavor === 'gospel-shout'
                    ? 'gospel-shout'
                    : 'gospel';
        if (ev.flavor !== desiredFlavor) return;

        // Stop-Time: apenas hit no tempo 1 (kick/ride/crash)
        if (spot.stopTime && !isDownbeat) return;
        // Tempo Aberto: reduz caixa para densidade <= 50%
        if (spot.active && spot.rhythmDensityCap <= 0.5 && (ev.drum === 'snare' || ev.drum === 'rim') && (inBar / PPQ) % 2 !== 0) {
          return;
        }
        const scale = effRoles.drums === 'SOLO' ? 1.08 : spot.rhythmSectionScale;
        const jitter = humanizeMicroTimingSec('drums', at, theme.meter, {
          isBandHit: ev.isBandHit || isDownbeat,
          drumPiece: ev.drum,
        });
        playDrum(ctx, this.graph!.channels.drums.input, ev.drum, Math.max(ctx.currentTime, baseWhen + jitter), Math.min(1.15, ev.vel * scale));
        return;
      }

      // ---- 2. TECLADO / PIANO / ÓRGÃO ----
      if (ev.kind === 'keys') {
        if (this.bandMixer.keys.mute) return;
        const keysPr = shouldUsePianoRollForChannel(theme, 'keys', this.controlLevel);
        if (keysPr) {
          // Permite também a camada grave LH_BASS_FALLBACK (< MIDI 52, HPF 40 Hz) no Nível 4 quando baixo está mudo sem baixista!
          if (ev.layer === 'lh-fallback') {
            if (!lhFallbackActive) return;
            const durSec = Math.max(0.08, ev.dur * spt);
            const when = Math.max(ctx.currentTime, baseWhen);
            if (this.instConfig.keysTimbre === 'organ') {
              playOrganNote(ctx, this.graph!.channels.keys.input, ev.midi, when, durSec, ev.vel, leslie);
            } else if (this.instConfig.keysTimbre === 'epiano') {
              playEPiano(ctx, this.graph!.channels.keys.input, ev.midi, when, durSec, ev.vel);
            } else {
              playPitched(ctx, this.graph!.channels.keys.input, 'piano', ev.midi, when, durSec, ev.vel * 0.78);
            }
            return;
          }
          if (!ev.fromPianoRoll) return;
          const gate = ev.prArtic === 'staccato' ? 0.45 : ev.prArtic === 'legato' ? 1.04 : 0.94;
          const velBoost = ev.prArtic === 'accent' ? 1.12 : ev.prArtic === 'ghost' ? 0.45 : 1;
          const durSec = Math.max(0.06, ev.dur * spt * gate);
          const vel = Math.min(1, ev.vel * velBoost);
          const midi = clampPianoRollMidi('keys', ev.midi);
          const when = Math.max(ctx.currentTime, baseWhen);
          if (ev.slideToMidi !== undefined && ev.slideToMidi !== midi) {
            playPortamentoVoice(ctx, this.graph!.channels.keys.input, 'keys', midi, ev.slideToMidi, when, durSec, vel);
          } else if (this.instConfig.keysTimbre === 'organ') {
            playOrganNote(ctx, this.graph!.channels.keys.input, midi, when, durSec, vel, leslie);
          } else if (this.instConfig.keysTimbre === 'epiano') {
            playEPiano(ctx, this.graph!.channels.keys.input, midi, when, durSec, vel);
          } else {
            playPitched(ctx, this.graph!.channels.keys.input, 'piano', midi, when, durSec, vel * 0.72);
          }
          return;
        }
        if (ev.fromPianoRoll) return;

        const keysSoloing =
          spot.active &&
          ((style === 'gospel' && spot.gospelTarget === 'keys') ||
            (style === 'jazz' && spot.jazzParticipant === 'keys'));
        if (ev.layer === 'cue') {
          if (!spot.drumSoloReturnCueBar) return;
        } else {
          if (effRoles.keys === 'MUTED' || spot.muteHarmonyAndBass) return;
          if (ev.layer === 'lh-fallback' && !lhFallbackActive) return;
          if (ev.layer === 'solo' && !keysSoloing) return;
          if (ev.layer === 'comp' && keysSoloing) return;
          if (spot.stopTime && !isDownbeat) return;
          if (spot.active && spot.rhythmDensityCap <= 0.5 && !isDownbeat && ev.layer === 'comp' && inBar > PPQ * 2) return;
        }

        const keysDuck = computeKeysDuckingScale(effRoles);
        const roleScale =
          (effRoles.keys === 'SOLO' ? 1.0 : effRoles.keys === 'BACKGROUND' ? 0.62 : spot.rhythmSectionScale) *
          (effRoles.keys === 'SOLO' ? 1.0 : keysDuck);
        const midi = ev.layer === 'lh-fallback'
          ? ev.midi
          : enforceTessitura('keys', ev.midi, effRoles.keys, { lhBassFallback: false });
        const durSec = spot.stopTime ? Math.min(0.22, ev.dur * spt) : ev.dur * spt;
        const jitter = humanizeMicroTimingSec('keys', at, theme.meter, { isBandHit: isDownbeat });
        const when = Math.max(ctx.currentTime, baseWhen + jitter);
        const vel = Math.min(1, ev.vel * roleScale);

        if (this.instConfig.keysTimbre === 'organ' || (style === 'gospel' && ev.layer === 'solo')) {
          if (ev.palmSmear && isDownbeat) {
            playOrganPalmSmear(ctx, this.graph!.channels.keys.input, midi, when, vel, leslie);
          }
          playOrganNote(ctx, this.graph!.channels.keys.input, midi, when, durSec, vel, leslie);
        } else if (this.instConfig.keysTimbre === 'epiano') {
          playEPiano(ctx, this.graph!.channels.keys.input, midi, when, durSec, vel);
        } else {
          playPitched(ctx, this.graph!.channels.keys.input, 'piano', midi, when, durSec, vel * 0.68);
        }
        return;
      }

      // ---- 3. GUITARRA ----
      if (ev.kind === 'guitar') {
        if (this.bandMixer.guitar.mute) return;
        const guitarPr = shouldUsePianoRollForChannel(theme, 'guitar', this.controlLevel);
        if (guitarPr) {
          if (!ev.fromPianoRoll) return;
          const gate = ev.prArtic === 'staccato' ? 0.45 : ev.prArtic === 'legato' ? 1.04 : 0.94;
          const velBoost = ev.prArtic === 'accent' ? 1.12 : ev.prArtic === 'ghost' ? 0.45 : 1;
          const durSec = Math.max(0.06, ev.dur * spt * gate);
          const midi = clampPianoRollMidi('guitar', ev.midi);
          const when = Math.max(ctx.currentTime, baseWhen);
          if (ev.slideToMidi !== undefined && ev.slideToMidi !== midi) {
            playPortamentoVoice(ctx, this.graph!.channels.guitar.input, 'guitar', midi, ev.slideToMidi, when, durSec, Math.min(1, ev.vel * velBoost));
          } else {
            playGuitarNote(ctx, this.graph!.channels.guitar.input, midi, when, durSec, Math.min(1, ev.vel * velBoost), style);
          }
          return;
        }
        if (ev.fromPianoRoll || effRoles.guitar === 'MUTED' || spot.muteHarmonyAndBass) return;
        const guitarSoloing =
          spot.active &&
          ((style === 'gospel' && spot.gospelTarget === 'guitar') ||
            (style === 'jazz' && spot.jazzParticipant === 'guitar'));
        if (ev.layer === 'solo' && !guitarSoloing) return;
        if (ev.layer === 'comp' && guitarSoloing) return;
        if (spot.stopTime && !isDownbeat) return;
        if (spot.active && spot.rhythmDensityCap <= 0.5 && ev.layer === 'comp' && inBar > PPQ * 2) return;

        const roleScale = effRoles.guitar === 'SOLO' ? 1.05 : effRoles.guitar === 'BACKGROUND' ? 0.6 : spot.rhythmSectionScale;
        const midi = enforceTessitura('guitar', ev.midi, effRoles.guitar);
        const jitter = humanizeMicroTimingSec('guitar', at, theme.meter, { isBandHit: isDownbeat });
        const durSec = spot.stopTime ? Math.min(0.2, ev.dur * spt) : ev.dur * spt;
        playGuitarNote(ctx, this.graph!.channels.guitar.input, midi, Math.max(ctx.currentTime, baseWhen + jitter), durSec, ev.vel * roleScale, style);
        return;
      }

      // ---- 4. SOPROS (TROMPETE, TROMBONE, SAX — CANAIS 100% INDEPENDENTES) ----
      if (ev.kind === 'horn') {
        const ch = ev.ev.inst; // 'trumpet' | 'trombone' | 'sax'
        const role = effRoles[ch];
        if (this.bandMixer[ch].mute) return;
        const hornPr = shouldUsePianoRollForChannel(theme, ch, this.controlLevel);
        if (hornPr) {
          if (!ev.fromPianoRoll) return;
          const midi = clampPianoRollMidi(ch, ev.ev.midi);
          const gate = ev.prArtic === 'legato' ? 1.04 : 1;
          const boost = ch === 'trombone' ? 1.18 : ch === 'sax' ? 1.16 : 1.05;
          const hornEv: HornEvent = { ...ev.ev, midi, vel: Math.min(1, ev.ev.vel * boost) };
          const beatSec = 60 / Math.max(40, this.bpm);
          playHornNote(
            ctx,
            this.graph!.channels[ch].input,
            hornEv,
            Math.max(ctx.currentTime, baseWhen),
            Math.max(0.06, hornEv.dur * spt * gate),
            this.instConfig.trumpetTimbre,
            beatSec,
          );
          return;
        }
        if (ev.fromPianoRoll || role === 'MUTED') return;

        if (style === 'gospel') {
          if (ev.layer !== 'punch') return;
        } else if (this.controlLevel === 2) {
          // Nível 2 (Combinações Rápidas): sopros tocam exclusivamente acompanhamento vivo (BACKGROUND), nunca solo!
          if (ev.layer !== 'bg-comp') return;
        } else if (spot.active) {
          if (role === 'SOLO') {
            if (ev.layer !== 'spotlight') return;
          } else if (role === 'BACKGROUND') {
            if (ev.layer !== 'bg-comp') return;
          } else {
            return;
          }
        } else {
          if (role === 'BACKGROUND') {
            if (ev.layer !== 'bg-comp') return;
          } else if (role === 'SOLO') {
            if (ev.layer !== 'chorus') return;
          } else {
            if (ev.layer !== 'bg-comp') return;
          }
        }

        if (role === 'BACKGROUND' && style === 'jazz') {
          // Máximo 2 sopros ativos em BACKGROUND simultaneamente (exceto Naipe Cheio / Tutti)
          const bgRequested: HornInst[] = (['trombone', 'sax', 'trumpet'] as const).filter(
            h => !this.bandMixer[h].mute && effRoles[h] === 'BACKGROUND',
          );
          const isTutti = this.presetState.activePresetId === 'jazz-tutti';
          const allowedBg = selectBackgroundHorns(bgRequested, isTutti);
          if (!allowedBg.includes(ch)) return;
        }

        const midi = enforceTessitura(ch, ev.ev.midi, role);
        const subtleHalfScale = spot.secondHalfSupport && role === 'BACKGROUND' ? 0.56 : 0.78;
        const soloBoost = ch === 'trombone' ? 1.24 : ch === 'sax' ? 1.22 : 1.08;
        const scale = role === 'SOLO' ? soloBoost : role === 'BACKGROUND' ? subtleHalfScale : 0.92;
        const jitter = humanizeMicroTimingSec(ch, at, theme.meter, { isBandHit: isDownbeat });
        const hornEv: HornEvent = { ...ev.ev, midi, vel: Math.min(1, ev.ev.vel * scale) };
        const beatSec = 60 / Math.max(40, this.bpm);
        playHornNote(
          ctx,
          this.graph!.channels[ch].input,
          hornEv,
          Math.max(ctx.currentTime, baseWhen + jitter),
          hornEv.dur * spt,
          this.instConfig.trumpetTimbre,
          beatSec,
        );
        return;
      }

      // ---- 5. CONTRABAIXO / VIOLONCELO ----
      if (ev.kind === 'bass') {
        if (this.bandMixer.bass.mute) return;
        const bassPr = shouldUsePianoRollForChannel(theme, 'bass', this.controlLevel);
        if (bassPr) {
          if (!ev.fromPianoRoll) return;
          const gate = ev.prArtic === 'staccato' ? 0.45 : ev.prArtic === 'legato' ? 1.04 : 0.94;
          const velBoost = ev.prArtic === 'accent' ? 1.12 : ev.prArtic === 'ghost' ? 0.45 : 1;
          const durSec = Math.max(0.06, ev.dur * spt * gate);
          const midi = clampPianoRollMidi('bass', ev.midi);
          const when = Math.max(ctx.currentTime, baseWhen);
          if (ev.slideToMidi !== undefined && ev.slideToMidi !== midi) {
            playPortamentoVoice(ctx, this.graph!.channels.bass.input, 'bass', midi, ev.slideToMidi, when, durSec, Math.min(1, ev.vel * velBoost));
          } else {
            const sampleInst = this.instConfig.bassMode === 'cello' ? 'cello' : 'double-bass';
            playPitched(ctx, this.graph!.channels.bass.input, sampleInst, midi, when, durSec, Math.min(1, ev.vel * velBoost), ev.artic ?? 'normal');
          }
          return;
        }
        if (ev.fromPianoRoll) return;

        const bassSoloing =
          spot.active &&
          ((style === 'gospel' && spot.gospelTarget === 'bass') ||
            (style === 'jazz' && spot.jazzParticipant === 'bass'));
        if (ev.layer === 'cue') {
          if (!spot.drumSoloReturnCueBar) return;
        } else {
          if (effRoles.bass === 'MUTED' || spot.muteHarmonyAndBass) return;
          if (ev.layer === 'solo' && !bassSoloing) return;
          if (ev.layer === 'comp' && bassSoloing) return;
          if (spot.stopTime && !isDownbeat) return;
        }

        const roleScale = effRoles.bass === 'SOLO' ? 1.08 : effRoles.bass === 'BACKGROUND' ? 0.72 : spot.rhythmSectionScale;
        const sampleInst = this.instConfig.bassMode === 'cello' ? 'cello' : 'double-bass';
        const midi = enforceTessitura('bass', ev.midi, effRoles.bass, {
          bassMode: this.instConfig.bassMode,
          walking: style === 'jazz' && ev.layer === 'comp',
          bassPresent: false,
        });
        const jitter = humanizeMicroTimingSec('bass', at, theme.meter, { isBandHit: isDownbeat });
        const durSec = spot.stopTime ? Math.min(0.24, ev.dur * spt) : ev.dur * spt;
        playPitched(
          ctx,
          this.graph!.channels.bass.input,
          sampleInst,
          midi,
          Math.max(ctx.currentTime, baseWhen + jitter),
          durSec,
          Math.min(1, ev.vel * roleScale),
          ev.artic ?? 'normal',
        );
      }
    });
  }

  private getEffectiveMixerRoles(): Record<BandChannelId, ChannelRole> {
    const out = {} as Record<BandChannelId, ChannelRole>;
    for (const id of BAND_CHANNELS) {
      out[id] = this.bandMixer[id].mute ? 'MUTED' : this.bandMixer[id].role;
    }
    return out;
  }

  /** No Nível 2 (Combinações Rápidas), nenhum canal virtual entra em SOLO — apenas acompanhamento! */
  private getAccompOnlyMixerRoles(): Record<BandChannelId, ChannelRole> {
    const out = {} as Record<BandChannelId, ChannelRole>;
    for (const id of BAND_CHANNELS) {
      if (this.bandMixer[id].mute || this.bandMixer[id].role === 'MUTED') {
        out[id] = 'MUTED';
      } else if (this.bandMixer[id].role === 'SOLO') {
        out[id] = id === 'trumpet' || id === 'trombone' || id === 'sax' ? 'BACKGROUND' : 'COMP';
      } else {
        out[id] = this.bandMixer[id].role;
      }
    }
    return out;
  }
}

export const jazzEngine = new JazzClubEngine();
export { GOSPEL_THEMES };
