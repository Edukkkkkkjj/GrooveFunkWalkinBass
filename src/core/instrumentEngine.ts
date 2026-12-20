// Camada 1: InstrumentEngine (puro e testável)
// Define os 7 canais independentes, HPF permanente, travas de tessitura MIDI (anti-lama),
// transposição apenas visual (concert pitch C4 = 60 no motor), curva monotônica de swing por BPM,
// hierarquia de bateria (Jazz e Gospel) e humanização controlada (<= ±10 ms, velocity nunca plano, rampas sem clique).
import { Meter, PPQ, barTicks, mod, pitchName, spellPc } from './music';
import type { TrumpetTimbre } from './hornArticulation';

export type BandChannelId =
  | 'trumpet'
  | 'trombone'
  | 'sax'
  | 'keys'
  | 'guitar'
  | 'bass'
  | 'drums';

export const BAND_CHANNELS: readonly BandChannelId[] = [
  'trumpet',
  'trombone',
  'sax',
  'keys',
  'guitar',
  'bass',
  'drums',
] as const;

export type ChannelRole = 'SOLO' | 'COMP' | 'BACKGROUND' | 'MUTED';
export type StageStyle = 'jazz' | 'gospel';
export type KeysTimbre = 'piano' | 'organ' | 'epiano';
export type LeslieSpeed = 'slow' | 'fast';
export type BassInstrumentMode = 'double-bass' | 'cello';

export interface MidiRange {
  min: number;
  max: number;
}

export interface ChannelSpec {
  id: BandChannelId;
  name: string;
  shortName: string;
  /** HPF permanente padrão (Hz). */
  hpfHz: number;
  /** Pan estéreo padrão (-1 esquerda .. +1 direita). */
  defaultPan: number;
  defaultVolume: number;
  /** Transposição visual em semitons (0 = concert pitch; +2 = Bb trompete; +14 = Bb sax tenor). */
  visualTransposeSemitones: number;
  transpositionLabel: string;
  /** Tessitura em concert pitch (C4 = 60) para acompanhamento e solo. */
  compRange: MidiRange;
  soloRange: MidiRange;
}

export const CHANNEL_SPECS: Record<BandChannelId, ChannelSpec> = {
  trumpet: {
    id: 'trumpet',
    name: 'Trompete (B♭)',
    shortName: 'Trompete',
    hpfHz: 200,
    defaultPan: 0.24,
    defaultVolume: 0.78,
    visualTransposeSemitones: 2,
    transpositionLabel: 'B♭ (+2 st visual)',
    compRange: { min: 60, max: 79 },
    soloRange: { min: 65, max: 84 },
  },
  trombone: {
    id: 'trombone',
    name: 'Trombone Tenor',
    shortName: 'Trombone',
    hpfHz: 100,
    defaultPan: -0.26,
    defaultVolume: 0.74,
    visualTransposeSemitones: 0,
    transpositionLabel: 'C (som real)',
    compRange: { min: 45, max: 65 },
    soloRange: { min: 53, max: 72 },
  },
  sax: {
    id: 'sax',
    name: 'Sax Tenor (B♭)',
    shortName: 'Sax Tenor',
    hpfHz: 100,
    defaultPan: 0.14,
    defaultVolume: 0.78,
    visualTransposeSemitones: 14,
    transpositionLabel: 'B♭ (+14 st visual)',
    compRange: { min: 48, max: 72 },
    soloRange: { min: 48, max: 72 },
  },
  keys: {
    id: 'keys',
    name: 'Teclado / Piano / Órgão',
    shortName: 'Teclado',
    hpfHz: 80,
    defaultPan: -0.18,
    defaultVolume: 0.7,
    visualTransposeSemitones: 0,
    transpositionLabel: 'C (som real)',
    compRange: { min: 52, max: 72 },
    soloRange: { min: 52, max: 81 },
  },
  guitar: {
    id: 'guitar',
    name: 'Guitarra',
    shortName: 'Guitarra',
    hpfHz: 90,
    defaultPan: 0.34,
    defaultVolume: 0.68,
    visualTransposeSemitones: 0,
    transpositionLabel: 'C (som real)',
    compRange: { min: 52, max: 76 },
    soloRange: { min: 55, max: 81 },
  },
  bass: {
    id: 'bass',
    name: 'Contrabaixo / Violoncelo',
    shortName: 'Baixo',
    hpfHz: 35,
    defaultPan: 0,
    defaultVolume: 0.82,
    visualTransposeSemitones: 0,
    transpositionLabel: 'C (som real)',
    compRange: { min: 28, max: 55 },
    soloRange: { min: 31, max: 55 },
  },
  drums: {
    id: 'drums',
    name: 'Bateria',
    shortName: 'Bateria',
    hpfHz: 30,
    defaultPan: 0,
    defaultVolume: 0.85,
    visualTransposeSemitones: 0,
    transpositionLabel: 'Percussão',
    compRange: { min: 35, max: 81 },
    soloRange: { min: 35, max: 81 },
  },
};

export const BASS_WALKING_RANGE: MidiRange = { min: 31, max: 48 };
export const CELLO_RANGE: MidiRange = { min: 36, max: 64 };
export const CELLO_WITH_BASS_MIN_MIDI = 48;
export const KEYS_LH_FALLBACK_HPF_HZ = 40;
export const CELLO_HPF_HZ = 50;
export const DOUBLE_BASS_HPF_HZ = 35;

export interface BandChannelState {
  id: BandChannelId;
  volume: number;
  mute: boolean;
  pan: number;
  role: ChannelRole;
  hpfHz: number;
}

export type BandMixerState = Record<BandChannelId, BandChannelState>;

export interface InstrumentEngineConfig {
  trumpetTimbre: TrumpetTimbre;
  keysTimbre: KeysTimbre;
  leslieSpeed: LeslieSpeed;
  bassMode: BassInstrumentMode;
  /** Se verdadeiro, um baixo já está soando (virtual ou humano) — trava piano >= 52 e cello >= 48. */
  bassPresent: boolean;
  /** Se verdadeiro, LH_BASS_FALLBACK está ativo no teclado (HPF cai para 40 Hz e LH assume 1 e 5). */
  lhBassFallback: boolean;
}

export function defaultInstrumentConfig(): InstrumentEngineConfig {
  return {
    trumpetTimbre: 'harmon',
    keysTimbre: 'piano',
    leslieSpeed: 'slow',
    bassMode: 'double-bass',
    bassPresent: true,
    lhBassFallback: false,
  };
}

export function createDefaultBandMixer(bassMutedByDefault = true): BandMixerState {
  return {
    trumpet: {
      id: 'trumpet',
      volume: CHANNEL_SPECS.trumpet.defaultVolume,
      mute: false,
      pan: CHANNEL_SPECS.trumpet.defaultPan,
      role: 'SOLO',
      hpfHz: CHANNEL_SPECS.trumpet.hpfHz,
    },
    trombone: {
      id: 'trombone',
      volume: CHANNEL_SPECS.trombone.defaultVolume,
      mute: false,
      pan: CHANNEL_SPECS.trombone.defaultPan,
      role: 'BACKGROUND',
      hpfHz: CHANNEL_SPECS.trombone.hpfHz,
    },
    sax: {
      id: 'sax',
      volume: CHANNEL_SPECS.sax.defaultVolume,
      mute: false,
      pan: CHANNEL_SPECS.sax.defaultPan,
      role: 'BACKGROUND',
      hpfHz: CHANNEL_SPECS.sax.hpfHz,
    },
    keys: {
      id: 'keys',
      volume: CHANNEL_SPECS.keys.defaultVolume,
      mute: false,
      pan: CHANNEL_SPECS.keys.defaultPan,
      role: 'COMP',
      hpfHz: CHANNEL_SPECS.keys.hpfHz,
    },
    guitar: {
      id: 'guitar',
      volume: CHANNEL_SPECS.guitar.defaultVolume,
      mute: true,
      pan: CHANNEL_SPECS.guitar.defaultPan,
      role: 'MUTED',
      hpfHz: CHANNEL_SPECS.guitar.hpfHz,
    },
    bass: {
      id: 'bass',
      volume: CHANNEL_SPECS.bass.defaultVolume,
      mute: bassMutedByDefault,
      pan: CHANNEL_SPECS.bass.defaultPan,
      role: bassMutedByDefault ? 'MUTED' : 'COMP',
      hpfHz: CHANNEL_SPECS.bass.hpfHz,
    },
    drums: {
      id: 'drums',
      volume: CHANNEL_SPECS.drums.defaultVolume,
      mute: false,
      pan: CHANNEL_SPECS.drums.defaultPan,
      role: 'COMP',
      hpfHz: CHANNEL_SPECS.drums.hpfHz,
    },
  };
}

/** Calcula a frequência HPF efetiva de cada canal (sempre > 0 Hz — HPF permanente). */
export function effectiveChannelHpfHz(
  channel: BandChannelId,
  cfg: Pick<InstrumentEngineConfig, 'bassMode' | 'lhBassFallback'>,
): number {
  if (channel === 'keys' && cfg.lhBassFallback) return KEYS_LH_FALLBACK_HPF_HZ;
  if (channel === 'bass') return cfg.bassMode === 'cello' ? CELLO_HPF_HZ : DOUBLE_BASS_HPF_HZ;
  return CHANNEL_SPECS[channel].hpfHz;
}

/** Mutação imutável de UM canal sem jamais afetar os outros 6 canais. */
export function setChannelState(
  mixer: BandMixerState,
  channel: BandChannelId,
  patch: Partial<Omit<BandChannelState, 'id'>>,
): BandMixerState {
  const prev = mixer[channel];
  const next: BandChannelState = {
    ...prev,
    ...patch,
    id: channel,
    volume: patch.volume !== undefined ? clamp01(patch.volume) : prev.volume,
    pan: patch.pan !== undefined ? Math.max(-1, Math.min(1, patch.pan)) : prev.pan,
    hpfHz: patch.hpfHz !== undefined ? Math.max(20, patch.hpfHz) : prev.hpfHz,
  };
  return { ...mixer, [channel]: next };
}

/** Ganho efetivo final de um canal (respeitando mute e papel musical). */
export function effectiveChannelGain(ch: BandChannelState, roleScale = 1): number {
  if (ch.mute || ch.role === 'MUTED') return 0;
  const baseRole =
    ch.role === 'SOLO' ? 1.08
    : ch.role === 'BACKGROUND' ? 0.62
    : 1;
  return clamp01(ch.volume * baseRole * roleScale);
}

/**
 * Ducking inteligente do Teclado/Piano durante solos de sopros:
 * - Trombone ou Sax Tenor em SOLO: atenua o teclado em -5 a -6 dB (fator 0.52 = -5.68 dB) para o solista cantar livre.
 * - Trompete em SOLO: atenuação suave (~ -3 dB).
 */
export function computeKeysDuckingScale(roles: Record<BandChannelId, ChannelRole>): number {
  if (roles.trombone === 'SOLO' || roles.sax === 'SOLO') return 0.52; // -5.68 dB (dentro de -5 a -6 dB)
  if (roles.trumpet === 'SOLO') return 0.7; // -3.1 dB
  return 1;
}

// =========================================================================
// TRAVA DE TESSITURA MIDI (ANTI-LAMA) & TRANSPOSIÇÃO APENAS VISUAL
// =========================================================================

export function tessituraFor(
  channel: BandChannelId,
  role: ChannelRole,
  opts?: {
    bassMode?: BassInstrumentMode;
    walking?: boolean;
    bassPresent?: boolean;
    lhBassFallback?: boolean;
  },
): MidiRange {
  if (channel === 'bass') {
    if (opts?.bassMode === 'cello') {
      const min = opts.bassPresent ? CELLO_WITH_BASS_MIN_MIDI : CELLO_RANGE.min;
      return { min, max: CELLO_RANGE.max };
    }
    return opts?.walking ? BASS_WALKING_RANGE : CHANNEL_SPECS.bass.compRange;
  }
  if (channel === 'keys') {
    if (opts?.lhBassFallback) {
      return { min: 36, max: role === 'SOLO' ? 81 : 72 };
    }
    const base = role === 'SOLO' ? CHANNEL_SPECS.keys.soloRange : CHANNEL_SPECS.keys.compRange;
    // Regra absoluta: nunca tocar < MIDI 52 com baixo ativo!
    return { min: Math.max(52, base.min), max: base.max };
  }
  const spec = CHANNEL_SPECS[channel];
  return role === 'SOLO' ? spec.soloRange : spec.compRange;
}

/**
 * Dobra oitavas (±12) para trazer qualquer nota em concert pitch (C4 = 60) para dentro da faixa [min, max].
 * Preserva a classe de altura (pitch class) sempre que possível.
 */
export function clampMidiToRange(midi: number, range: MidiRange): number {
  let m = Math.round(midi);
  while (m < range.min) m += 12;
  while (m > range.max) m -= 12;
  if (m < range.min) m = range.min;
  if (m > range.max) m = range.max;
  return m;
}

/** Aplica a trava de tessitura do canal considerando seu papel e o estado do baixo. */
export function enforceTessitura(
  channel: BandChannelId,
  midi: number,
  role: ChannelRole,
  opts?: {
    bassMode?: BassInstrumentMode;
    walking?: boolean;
    bassPresent?: boolean;
    lhBassFallback?: boolean;
  },
): number {
  return clampMidiToRange(midi, tessituraFor(channel, role, opts));
}

/** Transposição APENAS visual (concert pitch C4 = 60 -> nota escrita para o instrumentista). */
export function concertToWrittenMidi(concertMidi: number, channel: BandChannelId): number {
  return concertMidi + CHANNEL_SPECS[channel].visualTransposeSemitones;
}

/** Rótulo visual da nota escrita (para exibição de Trompete Bb / Sax Tenor Bb sem jamais alterar o áudio). */
export function writtenPitchLabel(concertMidi: number, channel: BandChannelId, preferFlat = false): string {
  const written = concertToWrittenMidi(concertMidi, channel);
  const sp = spellPc(mod(written, 12), preferFlat);
  return pitchName(written, sp);
}

// =========================================================================
// SWING DINÂMICO POR BPM (CURVA MONOTÔNICA DECRESCENTE CONTÍNUA)
// =========================================================================

/**
 * Razão de swing (ex.: 2.0 = 2:1 tercinado em 120 BPM, descendo suavemente até 1.55 = 1.55:1 em 190+ BPM).
 * Função contínua e estritamente monotônica decrescente entre 90 BPM e 220 BPM.
 */
export function dynamicSwingColonRatio(bpm: number): number {
  const clamped = Math.max(60, Math.min(240, bpm));
  // Abaixo de 120 BPM mantém ~2.04→2.00; de 120 a 190 BPM cai suavemente de 2.00 para 1.55; acima continua caindo leve até 1.48
  if (clamped <= 120) {
    const t = (clamped - 60) / 60; // 0..1
    return 2.06 - 0.06 * t; // 2.06 -> 2.00
  }
  if (clamped <= 190) {
    const t = (clamped - 120) / 70; // 0..1
    // Curva suave (smoothstep misturado com linear) garantindo derivada negativa em todo o intervalo
    const smooth = t * 0.65 + (t * t * (3 - 2 * t)) * 0.35;
    return 2.0 - 0.45 * smooth; // 2.00 -> 1.55
  }
  const t = (clamped - 190) / 50; // 0..1
  return 1.55 - 0.07 * t; // 1.55 -> 1.48
}

/** Fração de swing compatível com `swingTick(tick, ratio, meter)`: r / (r + 1) (2:1 -> 0.6667, 1.55:1 -> 0.6078). */
export function dynamicSwingRatio(bpm: number): number {
  const r = dynamicSwingColonRatio(bpm);
  return r / (r + 1);
}

// =========================================================================
// HUMANIZAÇÃO CONTROLADA (MICROTIMING <= ±10 ms, VELOCITY NUNCA PLANO, RAMPAS SEM CLIQUE)
// =========================================================================

export const MAX_MICROTIMING_SEC = 0.010; // ±10 ms

/**
 * Microtiming determinístico limitado estritamente a ±10 ms.
 * Regra inviolável: retorna exatamente 0 ms no tempo 1 de band hits (downbeat sincronizado).
 */
export function humanizeMicroTimingSec(
  channel: BandChannelId,
  tick: number,
  meter: Meter,
  opts?: { isBandHit?: boolean; drumPiece?: string },
): number {
  const barLen = barTicks(meter);
  const inBar = mod(Math.round(tick), barLen);
  const isBeatOne = inBar === 0;
  if (opts?.isBandHit && isBeatOne) return 0;

  let span = 0.006; // padrão ±6 ms
  if (channel === 'drums') {
    const p = opts?.drumPiece ?? '';
    if (p === 'kick' || p === 'hat') span = isBeatOne ? 0 : 0.002;
    else if (p === 'ride') span = 0.005;
    else if (p === 'snare' || p === 'rim') span = 0.008;
    else span = 0.007;
  } else if (channel === 'bass') {
    span = isBeatOne ? 0.002 : 0.005;
  } else if (channel === 'keys' || channel === 'guitar') {
    span = 0.007;
  } else {
    // Sopros: expressão natural até ±9 ms
    span = 0.009;
  }
  span = Math.min(span, MAX_MICROTIMING_SEC);
  if (span === 0) return 0;

  const chSeed = BAND_CHANNELS.indexOf(channel) + 1;
  const x = Math.sin((tick + 17) * 12.9898 + chSeed * 78.233) * 43758.5453;
  const frac = x - Math.floor(x); // [0, 1)
  const offset = (frac * 2 - 1) * span;
  return Math.max(-MAX_MICROTIMING_SEC, Math.min(MAX_MICROTIMING_SEC, offset));
}

/**
 * Humanização determinística de velocity (0..1) — garante que nenhuma frase tenha velocity plano.
 * Converte ou varia suavemente dentro de ±(spread) preservando o contorno musical.
 */
export function humanizeVelocity(baseVel: number, tick: number, salt = 1, spread = 0.07): number {
  const x = Math.sin((tick + 31) * 9.137 + salt * 53.71) * 19381.47;
  const frac = (x - Math.floor(x)) * 2 - 1; // [-1, 1)
  return Math.max(0.08, Math.min(1, baseVel + frac * spread));
}

/** Converte velocity MIDI (0..127) para ganho normalizado (0..1). */
export const midiVelToNorm = (midiVel: number) => Math.max(0.05, Math.min(1, midiVel / 127));

// =========================================================================
// RAMPAS SEM CLIQUE (ZERO ATRIBUIÇÃO SECA DE .gain.value = 0)
// =========================================================================

export const GAIN_RAMP_MIN_SEC = 0.020; // 20 ms
export const GAIN_RAMP_DEFAULT_SEC = 0.035; // 35 ms (dentro de 20–60 ms)
export const GAIN_RAMP_MAX_SEC = 0.060; // 60 ms

export interface SmoothAudioParamLike {
  value: number;
  cancelScheduledValues?: (startTime: number) => unknown;
  setValueAtTime?: (value: number, startTime: number) => unknown;
  linearRampToValueAtTime: (value: number, endTime: number) => unknown;
  setTargetAtTime: (target: number, startTime: number, timeConstant: number) => unknown;
}

/**
 * Aplica transição suave de ganho entre 20 ms e 60 ms via linearRampToValueAtTime / setTargetAtTime.
 * Jamais atribui `param.value = 0` seco durante playback.
 */
export function rampGainSmooth(
  param: SmoothAudioParamLike,
  targetGain: number,
  now: number,
  durationSec = GAIN_RAMP_DEFAULT_SEC,
  mode: 'target' | 'linear' = 'linear',
): void {
  const dur = Math.max(GAIN_RAMP_MIN_SEC, Math.min(GAIN_RAMP_MAX_SEC, durationSec));
  const safeTarget = Math.max(0, Math.min(2, targetGain));
  param.cancelScheduledValues?.(now);
  if (mode === 'linear' && param.setValueAtTime) {
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(safeTarget, now + dur);
  } else {
    // timeConstant ~ dur / 3 atinge ~95% em dur segundos
    param.setTargetAtTime(safeTarget, now, dur / 3);
  }
}

// =========================================================================
// HIERARQUIA DE BATERIA POR ESTILO (JAZZ vs GOSPEL / PENTECOSTAL)
// =========================================================================

export interface StyledDrumHit {
  tick: number;
  drum: string;
  /** Velocity normalizado (0..1). */
  vel: number;
  /** Velocity em escala MIDI (0..127) para auditoria clara de hierarquia. */
  midiVel: number;
  /** True se for ataque sincronizado de banda no tempo 1 (0 ms de jitter). */
  isBandHit?: boolean;
}

function prng(seed: number) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Bateria Jazz calibrada por hierarquia MIDI:
 * - Ride dominante: vel 80–100
 * - Chimbal pé no 2 e 4: vel 70–90
 * - Bumbo feathering: vel 25–40
 * - Caixa respondendo nas pausas: vel 42–68
 */
export function buildStyledJazzDrums(
  bars: number,
  meter: Meter,
  seed = 1,
  gaps?: { start: number; end: number }[],
  density = 1,
): StyledDrumHit[] {
  const rand = prng(seed * 911 + 17);
  const out: StyledDrumHit[] = [];
  const bar = barTicks(meter);
  const q = PPQ;
  const e = PPQ / 2;

  const push = (tick: number, drum: string, midiVel: number, isBandHit = false) => {
    const mv = Math.round(Math.max(12, Math.min(127, midiVel)));
    out.push({ tick, drum, midiVel: mv, vel: midiVelToNorm(mv), isBandHit });
  };

  for (let b = 0; b < bars; b++) {
    const s = b * bar;
    for (let beat = 0; beat < 4; beat++) {
      const t = s + beat * q;
      const isBack = beat === 1 || beat === 3;
      // Ride dominante (80–100)
      const rideMv = (isBack ? 94 : 84) + (rand() - 0.5) * 10;
      push(t, 'ride', Math.max(80, Math.min(100, rideMv)));
      if (isBack || (density > 0.6 && rand() < 0.22 * density)) {
        const skipMv = 82 + (rand() - 0.5) * 6;
        push(t + e, 'ride', Math.max(80, Math.min(92, skipMv)));
      }
      // Chimbal pé no 2 e 4 (70–90)
      if (isBack) {
        const hatMv = 80 + (rand() - 0.5) * 14;
        push(t, 'hat', Math.max(70, Math.min(90, hatMv)));
      }
      // Bumbo feathering (25–40)
      const kickMv = (beat === 0 ? 35 : 30) + (rand() - 0.5) * 8;
      push(t, 'kick', Math.max(25, Math.min(40, kickMv)), beat === 0);
    }

    if (density <= 0.35) continue;

    // Virada curta preparando a próxima seção de 8 compassos
    if (b % 8 === 7 || b === bars - 1) {
      push(s + 2 * q + e, 'snare', 50 + rand() * 8);
      push(s + 3 * q, 'snare', 56 + rand() * 8);
      push(s + 3 * q + e, 'snare', 66 + rand() * 8);
      continue;
    }

    // Caixa respondendo nas pausas do solista
    const offbeats = [0, 1, 2, 3].map(i => s + i * q + e);
    const free = gaps ? offbeats.filter(t => gaps.some(g => t >= g.start && t < g.end)) : [];
    if (free.length) {
      const first = free[Math.floor(rand() * free.length)];
      push(first, 'snare', 54 + rand() * 12);
      const second = free.find(t => t > first);
      if (second !== undefined && rand() < 0.5 * density) {
        push(second, 'rim', 44 + rand() * 10);
      }
    } else if (rand() < 0.65 * density) {
      const p = Math.floor(rand() * 2);
      push(s + (p === 0 ? q + e : 3 * q + e), p === 0 ? 'snare' : 'rim', 42 + rand() * 10);
    }
  }
  return out.sort((a, b) => a.tick - b.tick);
}

/** Células lineares de Gospel Chops (RLK, RLRK, RLRLKK). */
export type GospelChopCellId = 'RLK' | 'RLRK' | 'RLRLKK';

export const GOSPEL_CHOP_CELLS: Record<GospelChopCellId, { piece: 'snare' | 'htom' | 'tom' | 'kick'; vel: number }[]> = {
  RLK: [
    { piece: 'htom', vel: 106 },
    { piece: 'snare', vel: 96 },
    { piece: 'kick', vel: 112 },
  ],
  RLRK: [
    { piece: 'snare', vel: 108 },
    { piece: 'htom', vel: 98 },
    { piece: 'tom', vel: 104 },
    { piece: 'kick', vel: 114 },
  ],
  RLRLKK: [
    { piece: 'snare', vel: 110 },
    { piece: 'htom', vel: 100 },
    { piece: 'tom', vel: 106 },
    { piece: 'snare', vel: 102 },
    { piece: 'kick', vel: 114 },
    { piece: 'kick', vel: 118 },
  ],
};

/**
 * Bateria Gospel / Pentecostal calibrada por hierarquia MIDI:
 * - Bumbo e Caixa no 2 e 4 dominantes: vel 100–118
 * - Ghost notes de caixa: vel 35–55
 * - Tons (tribal) e células lineares (gospel chops: RLK, RLRK, RLRLKK)
 */
export function buildStyledGospelDrums(
  bars: number,
  meter: Meter,
  seed = 1,
  opts?: { tribal?: boolean; shout?: boolean; energy?: number },
): StyledDrumHit[] {
  const rand = prng(seed * 733 + 29);
  const out: StyledDrumHit[] = [];
  const bar = barTicks(meter);
  const q = PPQ;
  const s16 = PPQ / 4;
  const tribal = !!opts?.tribal;
  const shout = !!opts?.shout;
  const energy = Math.max(1, Math.min(5, opts?.energy ?? (shout ? 5 : tribal ? 4 : 3)));

  const push = (tick: number, drum: string, midiVel: number, isBandHit = false) => {
    const mv = Math.round(Math.max(18, Math.min(127, midiVel)));
    out.push({ tick, drum, midiVel: mv, vel: midiVelToNorm(mv), isBandHit });
  };

  const chopKeys: GospelChopCellId[] = ['RLK', 'RLRK', 'RLRLKK'];

  for (let b = 0; b < bars; b++) {
    const s = b * bar;
    const isFillBar = b % 4 === 3 || b === bars - 1;

    if (tribal) {
      // Levada tribal nos tons + bumbo pesado no 1 e 3 + chops lineares
      push(s, 'kick', 112 + (rand() - 0.5) * 6, true);
      push(s + 2 * q, 'kick', 108 + (rand() - 0.5) * 6);
      push(s + 2 * q + 2 * s16, 'kick', 104 + (rand() - 0.5) * 6);
      // Backbeat de caixa dominante (100–118)
      push(s + q, 'snare', 110 + (rand() - 0.5) * 8);
      push(s + 3 * q, 'snare', 114 + (rand() - 0.5) * 6);

      // Padrão tribal nos tons
      const tomSteps = [0, 2, 3, 6, 8, 10, 11, 14];
      for (const st of tomSteps) {
        if (st === 4 || st === 12) continue;
        const piece = st % 3 === 0 ? 'tom' : 'htom';
        push(s + st * s16, piece, 82 + (rand() - 0.5) * 14);
      }
      // Ghost notes de caixa (35–55)
      push(s + 7 * s16, 'snare', 42 + (rand() - 0.5) * 10);
      push(s + 15 * s16, 'snare', 46 + (rand() - 0.5) * 10);
    } else {
      // Groove Gospel / Pentecostal padrão ou Shout
      // Chimbal / prato conduzindo em colcheias ou semicolcheias
      const hiPiece = shout ? 'ride' : 'hat';
      for (let st = 0; st < 8; st++) {
        const t = s + st * (PPQ / 2);
        const accent = st % 2 === 0;
        push(t, st === 0 && shout && b % 2 === 0 ? 'crash' : hiPiece, (accent ? 78 : 62) + (rand() - 0.5) * 10);
      }

      // Bumbo dominante (100–118)
      push(s, 'kick', 112 + (rand() - 0.5) * 8, true);
      push(s + 2 * q, 'kick', 106 + (rand() - 0.5) * 8);
      push(s + 2 * q + 3 * s16, 'kick', 104 + (rand() - 0.5) * 6);
      if (shout || energy >= 4) {
        push(s + 3 * q + 2 * s16, 'kick', 108 + (rand() - 0.5) * 6);
      }

      // Caixa no 2 e 4 dominante (100–118)
      push(s + q, 'snare', 110 + (rand() - 0.5) * 10);
      push(s + 3 * q, 'snare', 114 + (rand() - 0.5) * 8);

      // Ghost notes de caixa (35–55)
      push(s + 3 * s16, 'snare', 42 + (rand() - 0.5) * 10);
      push(s + 7 * s16, 'snare', 48 + (rand() - 0.5) * 10);
      push(s + 9 * s16, 'snare', 40 + (rand() - 0.5) * 8);
      if (energy >= 3) push(s + 15 * s16, 'snare', 46 + (rand() - 0.5) * 10);
    }

    // Gospel Chops lineares (RLK, RLRK, RLRLKK) no final do bloco ou quando tribal/shout
    if (isFillBar || (tribal && b % 2 === 1)) {
      const chopId = chopKeys[(b + seed) % chopKeys.length];
      const cell = GOSPEL_CHOP_CELLS[chopId];
      const startStep = Math.max(8, 16 - cell.length);
      cell.forEach((hit, idx) => {
        const mv = Math.max(92, Math.min(118, hit.vel + (rand() - 0.5) * 6));
        push(s + (startStep + idx) * s16, hit.piece, mv);
      });
    }
  }

  return out.sort((a, b) => a.tick - b.tick);
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}
