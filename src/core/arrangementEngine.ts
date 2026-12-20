// Camada 2: ArrangementEngine (puro e testável)
// - Presets ao vivo (5 Jazz + 5 Gospel / Pentecostal) com troca quantizada na cabeça do próximo compasso
// - Regra anti-colisão Piano x Guitarra na faixa MIDI 48–64
// - Salvaguarda LH_BASS_FALLBACK (mão esquerda no piano/órgão: 1 = fundamental, 3 = quinta; HPF 80 -> 40 Hz)
// - HUMAN_TAKEOVER (muta canal virtual equivalente e ajusta papéis automaticamente)
import { Meter, PPQ, Segment, barTicks, chordTone, fifth, mod, pcOf } from './music';
import type { KeyNote } from './backing';
import type { TrumpetTimbre } from './hornArticulation';
import {
  BAND_CHANNELS,
  BandChannelId,
  BandMixerState,
  BassInstrumentMode,
  ChannelRole,
  KEYS_LH_FALLBACK_HPF_HZ,
  KeysTimbre,
  LeslieSpeed,
  StageStyle,
  effectiveChannelHpfHz,
  enforceTessitura,
  humanizeVelocity,
} from './instrumentEngine';

export type HumanInstrument =
  | 'cello'
  | 'bass'
  | 'trumpet'
  | 'trombone'
  | 'sax'
  | 'drums'
  | 'keys'
  | 'guitar'
  | 'voice';

export type BandPresetId =
  | 'jazz-cozinha'
  | 'jazz-piano-bateria'
  | 'jazz-trio-classico'
  | 'jazz-cozinha-trombone'
  | 'jazz-cozinha-sax'
  | 'jazz-cozinha-trompete'
  | 'jazz-tutti'
  | 'jazz-drum-break'
  | 'gospel-nucleo'
  | 'gospel-groove'
  | 'gospel-shout'
  | 'gospel-tribal'
  | 'gospel-altar';

export interface BandPreset {
  id: BandPresetId;
  style: StageStyle;
  name: string;
  shortDesc: string;
  roles: Record<BandChannelId, ChannelRole>;
  /** Densidade rítmica global do acompanhamento (0..1). */
  density: number;
  trumpetTimbre?: TrumpetTimbre;
  keysTimbre?: KeysTimbre;
  leslieSpeed?: LeslieSpeed;
  drumFlavor?: 'jazz-swing' | 'jazz-light' | 'jazz-break' | 'gospel-groove' | 'gospel-shout' | 'gospel-tribal' | 'none';
}

export const BAND_PRESETS: readonly BandPreset[] = [
  // ---- JAZZ — NÍVEL 2: 8 PRESETS GRADATIVOS DE ACOMPANHAMENTO (ZERO SOLO VIRTUAL — SÓ O USUÁRIO SOLA) ----
  {
    id: 'jazz-cozinha',
    style: 'jazz',
    name: 'Só Cozinha',
    shortDesc: 'Baixo + Bateria',
    roles: {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'MUTED',
      guitar: 'MUTED',
      bass: 'COMP',
      drums: 'COMP',
    },
    density: 0.78,
    keysTimbre: 'piano',
    drumFlavor: 'jazz-swing',
  },
  {
    id: 'jazz-piano-bateria',
    style: 'jazz',
    name: 'Piano + Bateria',
    shortDesc: 'Piano + Bateria (sem baixo)',
    roles: {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'COMP',
      guitar: 'MUTED',
      bass: 'MUTED',
      drums: 'COMP',
    },
    density: 0.8,
    keysTimbre: 'piano',
    drumFlavor: 'jazz-swing',
  },
  {
    id: 'jazz-trio-classico',
    style: 'jazz',
    name: 'Trio Clássico',
    shortDesc: 'Piano + Baixo + Bateria',
    roles: {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'COMP',
      guitar: 'MUTED',
      bass: 'COMP',
      drums: 'COMP',
    },
    density: 0.84,
    keysTimbre: 'piano',
    drumFlavor: 'jazz-swing',
  },
  {
    id: 'jazz-cozinha-trombone',
    style: 'jazz',
    name: 'Cozinha + Trombone',
    shortDesc: 'Trio + Trombone em acompanhamento (notas-guia)',
    roles: {
      trumpet: 'MUTED',
      trombone: 'BACKGROUND',
      sax: 'MUTED',
      keys: 'COMP',
      guitar: 'MUTED',
      bass: 'COMP',
      drums: 'COMP',
    },
    density: 0.88,
    keysTimbre: 'piano',
    drumFlavor: 'jazz-swing',
  },
  {
    id: 'jazz-cozinha-sax',
    style: 'jazz',
    name: 'Cozinha + Sax Tenor',
    shortDesc: 'Trio + Sax Tenor em acompanhamento (contracanto)',
    roles: {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'BACKGROUND',
      keys: 'COMP',
      guitar: 'MUTED',
      bass: 'COMP',
      drums: 'COMP',
    },
    density: 0.88,
    keysTimbre: 'piano',
    drumFlavor: 'jazz-swing',
  },
  {
    id: 'jazz-cozinha-trompete',
    style: 'jazz',
    name: 'Cozinha + Trompete',
    shortDesc: 'Trio + Trompete em surdina (respostas leves)',
    roles: {
      trumpet: 'BACKGROUND',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'COMP',
      guitar: 'MUTED',
      bass: 'COMP',
      drums: 'COMP',
    },
    density: 0.86,
    trumpetTimbre: 'harmon',
    keysTimbre: 'piano',
    drumFlavor: 'jazz-light',
  },
  {
    id: 'jazz-tutti',
    style: 'jazz',
    name: 'Naipe Cheio (Tutti)',
    shortDesc: 'Cozinha + Trompete + Trombone + Sax + Guitarra sem colisão',
    roles: {
      trumpet: 'BACKGROUND',
      trombone: 'BACKGROUND',
      sax: 'BACKGROUND',
      keys: 'COMP',
      guitar: 'COMP',
      bass: 'COMP',
      drums: 'COMP',
    },
    density: 1.0,
    trumpetTimbre: 'open',
    keysTimbre: 'piano',
    drumFlavor: 'jazz-swing',
  },
  {
    id: 'jazz-drum-break',
    style: 'jazz',
    name: 'Break de Bateria',
    shortDesc: 'Só Bateria acompanhando seu solo',
    roles: {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'MUTED',
      guitar: 'MUTED',
      bass: 'MUTED',
      drums: 'COMP',
    },
    density: 1.0,
    drumFlavor: 'jazz-break',
  },

  // ---- GOSPEL / PENTECOSTAL (5) ----
  {
    id: 'gospel-nucleo',
    style: 'gospel',
    name: 'Núcleo Louvor',
    shortDesc: 'Teclado/Órgão + Baixo + Bateria',
    roles: {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'COMP',
      guitar: 'MUTED',
      bass: 'COMP',
      drums: 'COMP',
    },
    density: 0.85,
    keysTimbre: 'organ',
    leslieSpeed: 'slow',
    drumFlavor: 'gospel-groove',
  },
  {
    id: 'gospel-groove',
    style: 'gospel',
    name: 'Gospel Groove',
    shortDesc: 'Núcleo + Guitarra em stabs agudos',
    roles: {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'COMP',
      guitar: 'COMP',
      bass: 'COMP',
      drums: 'COMP',
    },
    density: 0.92,
    keysTimbre: 'organ',
    leslieSpeed: 'slow',
    drumFlavor: 'gospel-groove',
  },
  {
    id: 'gospel-shout',
    style: 'gospel',
    name: 'Shout / Clímax',
    shortDesc: 'Todos + Metais em punches + Leslie rápido',
    roles: {
      trumpet: 'BACKGROUND',
      trombone: 'BACKGROUND',
      sax: 'BACKGROUND',
      keys: 'COMP',
      guitar: 'COMP',
      bass: 'COMP',
      drums: 'COMP',
    },
    density: 1.0,
    trumpetTimbre: 'open',
    keysTimbre: 'organ',
    leslieSpeed: 'fast',
    drumFlavor: 'gospel-shout',
  },
  {
    id: 'gospel-tribal',
    style: 'gospel',
    name: 'Bateria Tribal / Chops',
    shortDesc: 'Tons tribais + Gospel Chops lineares (RLK / RLRK / RLRLKK)',
    roles: {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'BACKGROUND',
      guitar: 'MUTED',
      bass: 'BACKGROUND',
      drums: 'SOLO',
    },
    density: 1.0,
    keysTimbre: 'organ',
    leslieSpeed: 'fast',
    drumFlavor: 'gospel-tribal',
  },
  {
    id: 'gospel-altar',
    style: 'gospel',
    name: 'Oração / Altar',
    shortDesc: 'Órgão/Pad suave em Leslie lento, sem bateria',
    roles: {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'COMP',
      guitar: 'MUTED',
      bass: 'BACKGROUND',
      drums: 'MUTED',
    },
    density: 0.45,
    keysTimbre: 'organ',
    leslieSpeed: 'slow',
    drumFlavor: 'none',
  },
];

export function getPreset(id: BandPresetId): BandPreset {
  return BAND_PRESETS.find(p => p.id === id) ?? BAND_PRESETS[2];
}

export function presetsForStyle(style: StageStyle): BandPreset[] {
  return BAND_PRESETS.filter(p => p.style === style);
}

// =========================================================================
// QUANTIZAÇÃO DE TROCA DE PRESET NA CABEÇA DO PRÓXIMO COMPASSO
// =========================================================================

export interface QuantizedPresetState {
  activePresetId: BandPresetId;
  pendingPresetId: BandPresetId | null;
  effectiveBar: number;
}

export function createPresetState(initial: BandPresetId = 'jazz-tutti'): QuantizedPresetState {
  return { activePresetId: initial, pendingPresetId: null, effectiveBar: -1 };
}

/** Agenda troca de preset estritamente na cabeça do próximo compasso ainda não agendado. */
export function armPresetChange(
  state: QuantizedPresetState,
  nextPresetId: BandPresetId,
  currentUnrolledTick: number,
  barLengthTicks: number,
  scheduledTo = 0,
): QuantizedPresetState {
  if (nextPresetId === state.activePresetId && state.pendingPresetId === null) return state;
  const audibleNext = Math.floor(Math.max(0, currentUnrolledTick) / barLengthTicks) + 1;
  const effectiveBar = Math.max(audibleNext, Math.ceil(scheduledTo / barLengthTicks));
  return {
    ...state,
    pendingPresetId: nextPresetId,
    effectiveBar,
  };
}

/** Resolve o preset ativo para um compasso absoluto (unrolledBar). */
export function resolvePresetAtBar(state: QuantizedPresetState, unrolledBar: number): {
  presetId: BandPresetId;
  justSwitched: boolean;
  nextState: QuantizedPresetState;
} {
  if (state.pendingPresetId && unrolledBar >= state.effectiveBar) {
    return {
      presetId: state.pendingPresetId,
      justSwitched: true,
      nextState: { activePresetId: state.pendingPresetId, pendingPresetId: null, effectiveBar: -1 },
    };
  }
  return {
    presetId: state.activePresetId,
    justSwitched: false,
    nextState: state,
  };
}

/** Aplica papéis e mutes de um preset sobre o mixer, preservando volumes e pans do usuário. */
export function applyPresetToMixer(
  mixer: BandMixerState,
  preset: BandPreset,
  opts?: { keepBassMutedForStudent?: boolean; bassMode?: BassInstrumentMode; lhBassFallback?: boolean },
): BandMixerState {
  const next = { ...mixer };
  for (const id of BAND_CHANNELS) {
    let role = preset.roles[id];
    let mute = role === 'MUTED';
    if (id === 'bass' && opts?.keepBassMutedForStudent && preset.roles.bass !== 'MUTED') {
      mute = true;
      role = 'MUTED';
    }
    const hpfHz = effectiveChannelHpfHz(id, {
      bassMode: opts?.bassMode ?? 'double-bass',
      lhBassFallback: opts?.lhBassFallback ?? false,
    });
    next[id] = { ...mixer[id], role, mute, hpfHz };
  }
  return next;
}

// =========================================================================
// SALVAGUARDA LH_BASS_FALLBACK & HUMAN_TAKEOVER
// =========================================================================

export interface LhBassFallbackStatus {
  active: boolean;
  keysHpfHz: number;
  reason: string;
}

/**
 * Salvaguarda LH_BASS_FALLBACK:
 * Se o baixo virtual for mutado manualmente E o usuário NÃO estiver tocando baixo/violoncelo,
 * a mão esquerda do Piano/Órgão assume fundamentais no tempo 1 e quintas no tempo 3,
 * baixando o HPF do teclado para 40 Hz.
 */
export function computeLhBassFallback(
  mixer: BandMixerState,
  humanPlaysBass: boolean,
): LhBassFallbackStatus {
  const virtualBassOff = mixer.bass.mute || mixer.bass.role === 'MUTED';
  const keysActive = !mixer.keys.mute && mixer.keys.role !== 'MUTED';
  const active = virtualBassOff && !humanPlaysBass && keysActive;
  return {
    active,
    keysHpfHz: active ? KEYS_LH_FALLBACK_HPF_HZ : 80,
    reason: active
      ? 'LH_BASS_FALLBACK ativo: baixo virtual mudo sem baixista humano — mão esquerda do teclado assume 1 e 5 (HPF 40 Hz).'
      : 'Teclado rootless (>= MIDI 52, HPF 80 Hz).',
  };
}

/** Gera as notas de mão esquerda (fundamental no tempo 1, quinta no tempo 3) quando LH_BASS_FALLBACK está ativo. */
export function buildKeysLhBassNotes(segs: Segment[], meter: Meter): KeyNote[] {
  const out: KeyNote[] = [];
  const barLen = barTicks(meter);
  const totalTicks = segs.length ? segs[segs.length - 1].end : barLen;
  const totalBars = Math.max(1, Math.round(totalTicks / barLen));

  const segAt = (t: number) => segs.find(s => t >= s.start && t < s.end) ?? segs[0];
  const clampLh = (pc: number) => {
    let m = 36 + mod(pc, 12);
    if (m > 48) m -= 12;
    return Math.max(36, Math.min(50, m));
  };

  for (let b = 0; b < totalBars; b++) {
    const s = b * barLen;
    const seg1 = segAt(s);
    const rootMidi = clampLh(pcOf(seg1.chord.bass ?? seg1.chord.root));
    out.push({
      tick: s,
      dur: Math.round(PPQ * 1.85),
      midi: rootMidi,
      vel: humanizeVelocity(0.56, s, 11, 0.04),
    });

    const t3 = s + 2 * PPQ;
    const seg3 = segAt(t3);
    const fifthMidi = clampLh(pcOf(chordTone(seg3.chord, fifth(seg3.chord))));
    out.push({
      tick: t3,
      dur: Math.round(PPQ * 1.75),
      midi: fifthMidi,
      vel: humanizeVelocity(0.48, t3, 13, 0.04),
    });
  }
  return out;
}

const HUMAN_TO_CHANNEL: Partial<Record<HumanInstrument, BandChannelId>> = {
  cello: 'bass',
  bass: 'bass',
  trumpet: 'trumpet',
  trombone: 'trombone',
  sax: 'sax',
  drums: 'drums',
  keys: 'keys',
  guitar: 'guitar',
};

/**
 * Aplica HUMAN_TAKEOVER no mixer:
 * - Muta automaticamente o canal virtual equivalente ao instrumento do usuário.
 * - Se o usuário não toca baixo/cello (ex.: humano no Trompete), liga o Baixo virtual automaticamente
 *   e coloca outros sopros (Sax/Trombone) em BACKGROUND para não brigar com o humano.
 */
export function applyHumanTakeover(
  mixer: BandMixerState,
  humanInstrument: HumanInstrument,
  bassMode: BassInstrumentMode = 'double-bass',
): { mixer: BandMixerState; humanPlaysBass: boolean; mutedChannel: BandChannelId | null } {
  const mutedChannel = HUMAN_TO_CHANNEL[humanInstrument] ?? null;
  const humanPlaysBass = humanInstrument === 'cello' || humanInstrument === 'bass';
  const next = { ...mixer };

  if (mutedChannel) {
    next[mutedChannel] = { ...next[mutedChannel], mute: true, role: 'MUTED' };
  }

  if (!humanPlaysBass) {
    // Usuário não está no baixo -> garante baixo virtual ligado!
    next.bass = {
      ...next.bass,
      mute: false,
      role: 'COMP',
      hpfHz: effectiveChannelHpfHz('bass', { bassMode, lhBassFallback: false }),
    };
  }

  // Se humano está em um sopro (trompete, sax ou trombone), rebaixa outros sopros para BACKGROUND
  if (humanInstrument === 'trumpet' || humanInstrument === 'sax' || humanInstrument === 'trombone') {
    for (const horn of ['trumpet', 'trombone', 'sax'] as const) {
      if (horn !== mutedChannel && !next[horn].mute) {
        next[horn] = { ...next[horn], role: 'BACKGROUND' };
      }
    }
  }

  // Recalcula HPF do teclado conforme LH_BASS_FALLBACK
  const fb = computeLhBassFallback(next, humanPlaysBass);
  next.keys = { ...next.keys, hpfHz: fb.keysHpfHz };

  return { mixer: next, humanPlaysBass, mutedChannel };
}

// =========================================================================
// REGRA ANTI-COLISÃO PIANO x GUITARRA (FAIXA MIDI 48–64)
// =========================================================================

export const PIANO_GUITAR_COLLISION_LOW = 48;
export const PIANO_GUITAR_COLLISION_HIGH = 64;

/**
 * Gera comping de guitarra (Jazz ou Gospel) respeitando a regra anti-colisão com o Piano:
 * - Quando piano e guitarra estão ambos ativos em COMP, evita colisões na faixa MIDI 48–64:
 *   se piano ocupa o médio-grave (< 64), guitarra sobe para tríades agudas (>= MIDI 64, até 76)
 *   e alterna subdivisões (contratempos/stabs onde o piano respira).
 */
export function buildGuitarComping(
  segs: Segment[],
  meter: Meter,
  style: StageStyle,
  pianoEvents: KeyNote[],
  pianoActiveInComp: boolean,
  seed = 1,
): KeyNote[] {
  const out: KeyNote[] = [];
  const barLen = barTicks(meter);
  const q = PPQ;
  const e = PPQ / 2;

  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const c = seg.chord;
    const pcs = c.degrees
      .filter(d => d !== '1' || c.degrees.length <= 3)
      .slice(0, 3)
      .map(d => pcOf(chordTone(c, d)));
    const uniquePcs = [...new Set(pcs.length ? pcs : [pcOf(c.root)])];

    // Se piano está ativo em COMP, guitarra sobe para tríades agudas >= 64 (até 76)
    const minMidi = pianoActiveInComp ? 64 : 52;
    const voicing = buildTriadInRange(uniquePcs, minMidi, 76);

    const pushStab = (tick: number, dur: number, baseVel: number) => {
      if (tick >= seg.end) return;
      const safeDur = Math.min(dur, seg.end - tick);
      for (let v = 0; v < voicing.length; v++) {
        const midi = enforceTessitura('guitar', voicing[v], 'COMP');
        out.push({
          tick,
          dur: safeDur,
          midi,
          vel: humanizeVelocity(baseVel, tick, seed + i * 7 + v, 0.05),
        });
      }
    };

    const len = seg.end - seg.start;
    if (style === 'gospel') {
      // Stabs gospel sincopados nos contratempos (2e, 4e) alternando com piano
      for (let t = seg.start; t < seg.end; t += barLen) {
        pushStab(t + q + e, q * 0.45, 0.54);
        pushStab(t + 3 * q + e, q * 0.45, 0.58);
        if ((i + seed) % 2 === 0 && t + 2 * q + Math.round(q * 0.75) < seg.end) {
          pushStab(t + 2 * q + Math.round(q * 0.75), q * 0.3, 0.48);
        }
      }
    } else {
      // Jazz comping leve em Freddie Green / contratempos agudos
      if (len < barLen) {
        pushStab(seg.start + e, q * 0.6, 0.44);
      } else {
        pushStab(seg.start + q, q * 0.55, 0.46);
        pushStab(seg.start + 2 * q + e, q * 0.65, 0.42);
        pushStab(seg.start + 3 * q, q * 0.45, 0.44);
      }
    }
  }

  return resolvePianoGuitarCollision(pianoEvents, out, pianoActiveInComp);
}

/**
 * Pós-validação determinística anti-colisão Piano × Guitarra:
 * Se ambos estão ativos em COMP e alguma nota de guitarra está na faixa 48–64 (especialmente
 * coincidindo com piano no médio-grave), eleva a nota da guitarra em +12 (para >= 64, <= 76)
 * e desloca subdivisão se ainda coincidir exatamente no tick com piano no médio-grave.
 */
export function resolvePianoGuitarCollision(
  pianoEvents: KeyNote[],
  guitarEvents: KeyNote[],
  bothActiveInComp: boolean,
): KeyNote[] {
  if (!bothActiveInComp) return guitarEvents;

  const pianoMidLowAt = (tick: number) =>
    pianoEvents.some(
      p =>
        p.midi >= PIANO_GUITAR_COLLISION_LOW &&
        p.midi < PIANO_GUITAR_COLLISION_HIGH &&
        tick >= p.tick &&
        tick < p.tick + p.dur,
    );

  return guitarEvents.map(g => {
    let midi = g.midi;
    if (midi >= PIANO_GUITAR_COLLISION_LOW && midi < PIANO_GUITAR_COLLISION_HIGH) {
      midi = Math.min(76, midi + 12);
    }
    if (pianoMidLowAt(g.tick) && midi < 64) {
      midi = Math.min(76, midi + 12);
    }
    return { ...g, midi };
  });
}

function buildTriadInRange(pcs: number[], minMidi: number, maxMidi: number): number[] {
  const sorted = [...pcs];
  const notes: number[] = [];
  let cursor = minMidi;
  for (let i = 0; i < sorted.length; i++) {
    let m = cursor + mod(sorted[i] - cursor, 12);
    if (i > 0 && m <= notes[i - 1]) m += 12;
    while (m > maxMidi) m -= 12;
    if (m < minMidi) m += 12;
    notes.push(Math.min(maxMidi, Math.max(minMidi, m)));
    cursor = notes[notes.length - 1];
  }
  return [...new Set(notes)].sort((a, b) => a - b);
}
