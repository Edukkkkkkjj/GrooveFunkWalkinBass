// Camada pura e determinística do Nível 4: Piano Roll Interativo (estilo FL Studio).
// - Som real interno (concert pitch, C4 = 60) com trava de tessitura MIDI por instrumento
// - Snap em 2 (Mínima), 1 (Semínima), 0.5 (Colcheia) e 0.25 (Semicolcheia)
// - Slide / Portamento (`slideToMidi`) com validação física de vara no Trombone (`isValidTromboneSlide`)
// - Pré-preenchimento automático musical para os 7 canais a partir de qualquer tema (nunca abre vazio)
import { PPQ, barTicks, mod, pitchName, spellPc } from './music';
import {
  BAND_CHANNELS,
  BandChannelId,
  CHANNEL_SPECS,
  MidiRange,
  buildStyledGospelDrums,
  buildStyledJazzDrums,
  clampMidiToRange,
} from './instrumentEngine';
import {
  TRUMPET_MIN_SCOOP_MIDI,
  isTrumpetScoopAllowed,
  isValidTromboneSlide,
} from './hornArticulation';
import { generateIdiomaticHornSolo } from './melodicGrammar';
import { buildGuitarComping } from './arrangementEngine';
import {
  HornArtic,
  JazzTheme,
  buildGospelHornPunches,
  buildGospelKeysComping,
  buildJazzPianoComping,
  buildOptionalJazzBassGuide,
  themeSegments,
} from '../data/jazzClub';

export const PIANO_ROLL_BASE_SEED = 1;

export type BandChannel = BandChannelId;

export type PianoRollArticulation =
  | 'normal'
  | 'legato'
  | 'staccato'
  | 'accent'
  | 'ghost'
  | 'scoop'
  | 'fall'
  | 'vib_late';

export const PIANO_ROLL_ARTICULATIONS: readonly { id: PianoRollArticulation; label: string; short: string }[] = [
  { id: 'normal', label: 'Normal', short: '' },
  { id: 'legato', label: 'Legato', short: 'L' },
  { id: 'staccato', label: 'Staccato', short: '•' },
  { id: 'accent', label: 'Accent', short: '>' },
  { id: 'ghost', label: 'Ghost', short: 'g' },
  { id: 'scoop', label: 'Scoop', short: '⤴' },
  { id: 'fall', label: 'Fall', short: '⤵' },
  { id: 'vib_late', label: 'Vib. Tardio', short: '~' },
] as const;

export type PianoRollSnap = 2 | 1 | 0.5 | 0.25;

export const PIANO_ROLL_SNAPS: readonly { value: PianoRollSnap; label: string }[] = [
  { value: 2, label: 'Mínima (2)' },
  { value: 1, label: 'Semínima (1)' },
  { value: 0.5, label: 'Colcheia (0.5)' },
  { value: 0.25, label: 'Semicolcheia (0.25)' },
] as const;

export interface PianoRollNote {
  id: string;
  channel: BandChannel;
  /** Altura em som real (concert pitch, C4 = 60). */
  midi: number;
  /** Posição em tempos (beats) desde o início do tema (ex.: 0, 0.5, 1.25). */
  startBeat: number;
  /** Duração em tempos (2 = mínima, 1 = semínima, 0.5 = colcheia, 0.25 = semicolcheia). */
  durationBeats: number;
  /** Dinâmica MIDI (1–127). */
  velocity: number;
  articulation?: PianoRollArticulation;
  /** Alvo de Slide / Portamento estilo FL Studio (validado no Trombone por `isValidTromboneSlide`). */
  slideToMidi?: number;
}

export type PianoRollTrackMap = Partial<Record<BandChannel, PianoRollNote[]>>;

/** Linhas de bateria (GM standard) para edição no Piano Roll do canal `drums`. */
export const DRUM_PIANO_ROWS = [
  { midi: 51, drum: 'ride', label: 'Ride' },
  { midi: 49, drum: 'crash', label: 'Crash' },
  { midi: 46, drum: 'hat_open', label: 'Hat Aberto' },
  { midi: 42, drum: 'hat', label: 'Chimbal' },
  { midi: 48, drum: 'htom', label: 'Tom Agudo' },
  { midi: 45, drum: 'tom', label: 'Tom Médio' },
  { midi: 37, drum: 'rim', label: 'Aro (Rim)' },
  { midi: 38, drum: 'snare', label: 'Caixa' },
  { midi: 36, drum: 'kick', label: 'Bumbo' },
] as const;

export function drumNameForMidi(midi: number): string {
  const exact = DRUM_PIANO_ROWS.find(r => r.midi === Math.round(midi));
  if (exact) return exact.drum;
  const nearest = DRUM_PIANO_ROWS.reduce((best, r) =>
    Math.abs(r.midi - midi) < Math.abs(best.midi - midi) ? r : best,
  );
  return nearest.drum;
}

export function midiForDrumName(drum: string): number {
  const hit = DRUM_PIANO_ROWS.find(r => r.drum === drum);
  return hit ? hit.midi : 38;
}

/**
 * Aplica multiplicador real de dinâmica para articulações de Bateria (`accent` × 1.25 até 127; `ghost` × 0.45 mínimo 20),
 * garantindo contraste audível mesmo sem mover manualmente o slider de velocity.
 */
export function effectiveDrumMidiVelocity(baseVelocity: number, articulation?: PianoRollArticulation): number {
  const base = Math.max(1, Math.min(127, Math.round(baseVelocity)));
  if (articulation === 'accent') return Math.min(127, Math.round(base * 1.25));
  if (articulation === 'ghost') return Math.max(20, Math.round(base * 0.45));
  return base;
}

/** Faixa de tessitura MIDI (concert pitch) permitida para edição no Piano Roll de cada canal. */
export function pianoRollRangeForChannel(channel: BandChannel): MidiRange {
  if (channel === 'drums') {
    return { min: 36, max: 51 };
  }
  const spec = CHANNEL_SPECS[channel];
  const min = Math.min(spec.compRange.min, spec.soloRange.min);
  const max = Math.max(spec.compRange.max, spec.soloRange.max);
  // Piano / Teclado nunca invade a região do baixo (< 52)
  return { min: channel === 'keys' ? Math.max(52, min) : min, max };
}

/** Faixa de teclas exibidas na barra lateral do Piano Roll (com margem visual de 3 semitons nos extremos). */
export function pianoRollDisplayRows(channel: BandChannel): { midi: number; label: string; isBlack: boolean; inRange: boolean }[] {
  if (channel === 'drums') {
    return DRUM_PIANO_ROWS.map(r => ({
      midi: r.midi,
      label: r.label,
      isBlack: false,
      inRange: true,
    }));
  }
  const range = pianoRollRangeForChannel(channel);
  const lo = Math.max(24, range.min - 3);
  const hi = Math.min(96, range.max + 3);
  const blackPcs = new Set([1, 3, 6, 8, 10]);
  const rows: { midi: number; label: string; isBlack: boolean; inRange: boolean }[] = [];
  for (let m = hi; m >= lo; m--) {
    const pc = mod(m, 12);
    rows.push({
      midi: m,
      label: pitchName(m, spellPc(pc, true)),
      isBlack: blackPcs.has(pc),
      inRange: m >= range.min && m <= range.max,
    });
  }
  return rows;
}

/** Aplica a trava de tessitura MIDI do canal no Piano Roll (para bateria, encaixa na peça mais próxima). */
export function clampPianoRollMidi(channel: BandChannel, midi: number): number {
  const m = Math.round(midi);
  if (channel === 'drums') {
    return DRUM_PIANO_ROWS.reduce((best, r) =>
      Math.abs(r.midi - m) < Math.abs(best.midi - m) ? r : best,
    ).midi;
  }
  const range = pianoRollRangeForChannel(channel);
  if (m < range.min) return range.min;
  if (m > range.max) return range.max;
  return m;
}

/** Arredonda um instante/duração em tempos para a grade de `snap`. */
export function snapBeat(beat: number, snap: PianoRollSnap): number {
  const safe = Math.max(0, beat);
  return Math.round(safe / snap) * snap;
}

export interface SlideValidation {
  valid: boolean;
  clampedTarget: number;
  warning: string | null;
}

/**
 * Valida o alvo de Slide / Portamento (`slideToMidi`) conforme o instrumento:
 * - Bateria: não suporta slide de altura.
 * - Trombone: valida fisicamente na 1ª..7ª posição via `isValidTromboneSlide`; se cruzar parcial, avisa claramente.
 * - Demais canais melódicos: válido dentro da tessitura e diferente da nota de origem.
 */
export function validateSlideTarget(
  channel: BandChannel,
  fromMidi: number,
  toMidi: number,
): SlideValidation {
  const from = clampPianoRollMidi(channel, fromMidi);
  if (channel === 'drums') {
    return { valid: false, clampedTarget: from, warning: 'Bateria não usa Slide de altura.' };
  }
  const clampedTarget = clampPianoRollMidi(channel, toMidi);
  if (clampedTarget === from) {
    return { valid: false, clampedTarget, warning: 'Escolha uma altura diferente para o Slide.' };
  }
  if (channel === 'trombone') {
    const ok = isValidTromboneSlide(from, clampedTarget);
    return {
      valid: ok,
      clampedTarget,
      warning: ok
        ? null
        : 'Este Slide cruza parcial da vara do Trombone — no áudio será executado como salto limpo (lip slur) ou ajuste para 1–4 semitons na mesma série.',
    };
  }
  return { valid: true, clampedTarget, warning: null };
}

/** Normaliza uma articulação respeitando restrições físicas (ex.: `scoop` bloqueado < E4 no Trompete). */
export function normalizeArticulation(
  channel: BandChannel,
  midi: number,
  articulation?: PianoRollArticulation,
): PianoRollArticulation {
  const a = articulation ?? 'normal';
  if (channel === 'drums') {
    return a === 'accent' || a === 'ghost' ? a : 'normal';
  }
  if (channel === 'trumpet' && a === 'scoop' && !isTrumpetScoopAllowed(midi)) {
    return 'normal';
  }
  return a;
}

/** Converte articulação do Piano Roll para `HornArtic` do motor de sopros. */
export function pianoRollArticToHornArtic(
  artic: PianoRollArticulation | undefined,
  hasSlide: boolean,
): HornArtic {
  if (hasSlide) return 'slide_to';
  switch (artic) {
    case 'accent':
      return 'marcato';
    case 'staccato':
      return 'staccato';
    case 'ghost':
      return 'ghost';
    case 'scoop':
      return 'scoop';
    case 'fall':
      return 'fall';
    case 'vib_late':
      return 'vib_late';
    case 'legato':
    case 'normal':
    default:
      return 'normal';
  }
}

/** Converte `HornArtic` para articulação do Piano Roll. */
export function hornArticToPianoRollArtic(artic: HornArtic): PianoRollArticulation {
  switch (artic) {
    case 'marcato':
      return 'accent';
    case 'staccato':
      return 'staccato';
    case 'ghost':
      return 'ghost';
    case 'scoop':
      return 'scoop';
    case 'fall':
      return 'fall';
    case 'vib_late':
      return 'vib_late';
    case 'slide':
    case 'slide_to':
    case 'swell':
    case 'fp_swell':
      return 'legato';
    default:
      return 'normal';
  }
}

let idCounter = 1;
export function nextPianoRollNoteId(channel: BandChannel): string {
  idCounter += 1;
  return `pr-${channel}-${idCounter}-${Math.random().toString(36).slice(2, 6)}`;
}

export function sortPianoRollNotes(notes: readonly PianoRollNote[]): PianoRollNote[] {
  return [...notes].sort((a, b) => a.startBeat - b.startBeat || a.midi - b.midi || a.id.localeCompare(b.id));
}

export function createPianoRollNote(
  draft: Omit<PianoRollNote, 'id'> & { id?: string },
  totalBeats: number,
  snap: PianoRollSnap = 0.5,
): PianoRollNote {
  const maxStart = Math.max(0, totalBeats - 0.25);
  const startBeat = Math.min(maxStart, snapBeat(draft.startBeat, snap));
  const maxDur = Math.max(0.25, totalBeats - startBeat);
  const rawDur = draft.durationBeats > 0 ? draft.durationBeats : snap;
  const durationBeats = Math.max(0.25, Math.min(maxDur, Math.round(rawDur / 0.25) * 0.25));
  const midi = clampPianoRollMidi(draft.channel, draft.midi);
  const velocity = Math.max(1, Math.min(127, Math.round(draft.velocity)));
  const articulation = normalizeArticulation(draft.channel, midi, draft.articulation);

  let slideToMidi: number | undefined = undefined;
  if (draft.slideToMidi !== undefined && draft.channel !== 'drums') {
    const target = clampPianoRollMidi(draft.channel, draft.slideToMidi);
    if (target !== midi) slideToMidi = target;
  }

  return {
    id: draft.id ?? nextPianoRollNoteId(draft.channel),
    channel: draft.channel,
    midi,
    startBeat,
    durationBeats,
    velocity,
    articulation,
    ...(slideToMidi !== undefined ? { slideToMidi } : {}),
  };
}

export function addPianoRollNote(
  notes: readonly PianoRollNote[],
  draft: Omit<PianoRollNote, 'id'> & { id?: string },
  totalBeats: number,
  snap: PianoRollSnap = 0.5,
): { notes: PianoRollNote[]; created: PianoRollNote } {
  const created = createPianoRollNote(draft, totalBeats, snap);
  return { notes: sortPianoRollNotes([...notes, created]), created };
}

export function movePianoRollNote(
  notes: readonly PianoRollNote[],
  id: string,
  nextStartBeat: number,
  nextMidi: number,
  totalBeats: number,
  snap: PianoRollSnap = 0.5,
): PianoRollNote[] {
  return sortPianoRollNotes(
    notes.map(n => {
      if (n.id !== id) return n;
      const maxStart = Math.max(0, totalBeats - 0.25);
      const startBeat = Math.min(maxStart, snapBeat(nextStartBeat, snap));
      const durationBeats = Math.max(0.25, Math.min(n.durationBeats, totalBeats - startBeat));
      const midi = clampPianoRollMidi(n.channel, nextMidi);
      const deltaMidi = midi - n.midi;
      const articulation = normalizeArticulation(n.channel, midi, n.articulation);
      let slideToMidi = n.slideToMidi;
      if (slideToMidi !== undefined && n.channel !== 'drums') {
        const shifted = clampPianoRollMidi(n.channel, slideToMidi + deltaMidi);
        slideToMidi = shifted !== midi ? shifted : undefined;
      }
      return {
        ...n,
        midi,
        startBeat,
        durationBeats,
        articulation,
        ...(slideToMidi !== undefined ? { slideToMidi } : { slideToMidi: undefined }),
      };
    }),
  );
}

export function resizePianoRollNote(
  notes: readonly PianoRollNote[],
  id: string,
  nextDurationBeats: number,
  totalBeats: number,
  snap: PianoRollSnap = 0.5,
): PianoRollNote[] {
  const minUnit = Math.min(snap, 0.25);
  return sortPianoRollNotes(
    notes.map(n => {
      if (n.id !== id) return n;
      const snapped = Math.max(snap, Math.round(nextDurationBeats / snap) * snap);
      const maxDur = Math.max(minUnit, totalBeats - n.startBeat);
      const durationBeats = Math.max(0.25, Math.min(maxDur, snapped));
      return { ...n, durationBeats };
    }),
  );
}

export function updatePianoRollNote(
  notes: readonly PianoRollNote[],
  id: string,
  patch: Partial<Pick<PianoRollNote, 'velocity' | 'articulation' | 'slideToMidi' | 'midi' | 'startBeat' | 'durationBeats'>>,
  totalBeats: number,
): PianoRollNote[] {
  return sortPianoRollNotes(
    notes.map(n => {
      if (n.id !== id) return n;
      const midi = patch.midi !== undefined ? clampPianoRollMidi(n.channel, patch.midi) : n.midi;
      const startBeat =
        patch.startBeat !== undefined
          ? Math.max(0, Math.min(Math.max(0, totalBeats - 0.25), Math.round(patch.startBeat / 0.25) * 0.25))
          : n.startBeat;
      const durationBeats =
        patch.durationBeats !== undefined
          ? Math.max(0.25, Math.min(totalBeats - startBeat, Math.round(patch.durationBeats / 0.25) * 0.25))
          : Math.min(n.durationBeats, Math.max(0.25, totalBeats - startBeat));
      const velocity =
        patch.velocity !== undefined ? Math.max(1, Math.min(127, Math.round(patch.velocity))) : n.velocity;
      const articulation = normalizeArticulation(
        n.channel,
        midi,
        patch.articulation !== undefined ? patch.articulation : n.articulation,
      );
      let slideToMidi = 'slideToMidi' in patch ? patch.slideToMidi : n.slideToMidi;
      if (slideToMidi !== undefined) {
        if (n.channel === 'drums') {
          slideToMidi = undefined;
        } else {
          const clamped = clampPianoRollMidi(n.channel, slideToMidi);
          slideToMidi = clamped !== midi ? clamped : undefined;
        }
      }
      const next: PianoRollNote = {
        ...n,
        midi,
        startBeat,
        durationBeats,
        velocity,
        articulation,
      };
      if (slideToMidi !== undefined) next.slideToMidi = slideToMidi;
      else delete next.slideToMidi;
      return next;
    }),
  );
}

export function removePianoRollNote(notes: readonly PianoRollNote[], id: string): PianoRollNote[] {
  return notes.filter(n => n.id !== id);
}

export function clonePianoRollTrackMap(map: PianoRollTrackMap | undefined): PianoRollTrackMap | undefined {
  if (!map) return undefined;
  const out: PianoRollTrackMap = {};
  for (const ch of BAND_CHANNELS) {
    const list = map[ch];
    if (list !== undefined) {
      out[ch] = list.map(n => ({ ...n }));
    }
  }
  return Object.keys(out).length ? out : undefined;
}

/** Transpõe todas as notas melódicas salvas no Piano Roll (jamais transpõe bateria), mantendo a tessitura. */
export function transposePianoRollTrackMap(
  map: PianoRollTrackMap | undefined,
  semitones: number,
): PianoRollTrackMap | undefined {
  if (!map) return undefined;
  const shift = Math.round(semitones);
  const out: PianoRollTrackMap = {};
  for (const ch of BAND_CHANNELS) {
    const list = map[ch];
    if (list === undefined) continue;
    if (ch === 'drums' || shift === 0) {
      out[ch] = list.map(n => ({ ...n }));
      continue;
    }
    const range = pianoRollRangeForChannel(ch);
    out[ch] = list.map(n => {
      const midi = clampMidiToRange(n.midi + shift, range);
      const slideToMidi =
        n.slideToMidi !== undefined ? clampMidiToRange(n.slideToMidi + shift, range) : undefined;
      const artic = normalizeArticulation(ch, midi, n.articulation);
      const next: PianoRollNote = { ...n, midi, articulation: artic };
      if (slideToMidi !== undefined && slideToMidi !== midi) next.slideToMidi = slideToMidi;
      else delete next.slideToMidi;
      return next;
    });
  }
  return Object.keys(out).length ? out : undefined;
}

/** Aparagem limpa de notas quando compassos são removidos da grade. */
export function trimPianoRollTrackMap(
  map: PianoRollTrackMap | undefined,
  maxBeats: number,
): PianoRollTrackMap | undefined {
  if (!map) return undefined;
  const out: PianoRollTrackMap = {};
  for (const ch of BAND_CHANNELS) {
    const list = map[ch];
    if (list === undefined) continue;
    out[ch] = list
      .filter(n => n.startBeat < maxBeats)
      .map(n => ({
        ...n,
        durationBeats: Math.max(0.25, Math.min(n.durationBeats, maxBeats - n.startBeat)),
      }));
  }
  return Object.keys(out).length ? out : undefined;
}

// =========================================================================
// PRÉ-PREENCHIMENTO AUTOMÁTICO MUSICAL (NUNCA ABRE VAZIO!)
// =========================================================================

/**
 * Materializa automaticamente notas iniciais musicais para qualquer um dos 7 canais
 * a partir da progressão/blocos reais do tema (walking bass, comping de piano/guitarra,
 * frases idiomáticas de trompete/trombone/sax ou padrão de bateria).
 */
export function generateDefaultPianoRollChannel(
  theme: JazzTheme,
  channel: BandChannel,
  seed = PIANO_ROLL_BASE_SEED,
): PianoRollNote[] {
  const segs = themeSegments(theme);
  const isGospel = theme.style === 'gospel';
  const barLen = barTicks(theme.meter);
  const beatsPerBar = Math.max(1, Math.round(barLen / PPQ));
  const totalBeats = theme.bars * beatsPerBar;
  const out: PianoRollNote[] = [];

  if (channel === 'trumpet' || channel === 'trombone' || channel === 'sax') {
    if (isGospel) {
      const punches = buildGospelHornPunches(segs, theme.meter, seed).filter(e => e.inst === channel);
      punches.forEach((h, idx) => {
        const sb = Math.round((h.tick / PPQ) * 4) / 4;
        const dur = Math.max(0.25, Math.round((h.dur / PPQ) * 4) / 4);
        if (sb >= totalBeats) return;
        const midi = clampPianoRollMidi(channel, h.midi);
        out.push({
          id: `pr-def-gospel-${channel}-${idx}`,
          channel,
          midi,
          startBeat: sb,
          durationBeats: Math.min(dur, totalBeats - sb),
          velocity: Math.max(40, Math.min(122, Math.round(h.vel * 127))),
          articulation: normalizeArticulation(channel, midi, hornArticToPianoRollArtic(h.artic)),
        });
      });
      return sortPianoRollNotes(out);
    }

    let prevStartBeat: number | null = null;
    for (let b = 0; b < theme.bars; b += 4) {
      const spanBars = Math.min(4, theme.bars - b);
      const { notes, startBeat } = generateIdiomaticHornSolo(channel, segs, b, spanBars, theme.meter, {
        seed: seed + b * 7,
        prevStartBeat,
        role: 'SOLO',
      });
      prevStartBeat = startBeat;
      notes.forEach((n, idx) => {
        const sb = Math.round((n.tick / PPQ) * 4) / 4;
        const dur = Math.max(0.25, Math.round((n.dur / PPQ) * 4) / 4);
        if (sb >= totalBeats) return;
        const midi = clampPianoRollMidi(channel, n.midi);
        const artic = normalizeArticulation(channel, midi, hornArticToPianoRollArtic(n.artic));
        const item: PianoRollNote = {
          id: `pr-def-${channel}-${b}-${idx}`,
          channel,
          midi,
          startBeat: sb,
          durationBeats: Math.min(dur, totalBeats - sb),
          velocity: Math.max(1, Math.min(127, n.midiVel)),
          articulation: artic,
        };
        if (n.slideToMidi !== undefined && n.slideToMidi !== midi) {
          item.slideToMidi = clampPianoRollMidi(channel, n.slideToMidi);
        }
        out.push(item);
      });
    }
    return sortPianoRollNotes(out);
  }

  if (channel === 'keys') {
    const piano = isGospel
      ? buildGospelKeysComping(segs, theme.meter, seed, false)
      : buildJazzPianoComping(segs, theme.meter, seed);
    piano.forEach((k, idx) => {
      const sb = Math.round((k.tick / PPQ) * 4) / 4;
      const dur = Math.max(0.25, Math.round((k.dur / PPQ) * 4) / 4);
      if (sb >= totalBeats) return;
      out.push({
        id: `pr-def-keys-${idx}`,
        channel: 'keys',
        midi: clampPianoRollMidi('keys', k.midi),
        startBeat: sb,
        durationBeats: Math.min(dur, totalBeats - sb),
        velocity: Math.max(24, Math.min(115, Math.round(k.vel * 127))),
        articulation: 'normal',
      });
    });
    return sortPianoRollNotes(out);
  }

  if (channel === 'guitar') {
    const piano = isGospel
      ? buildGospelKeysComping(segs, theme.meter, seed, false)
      : buildJazzPianoComping(segs, theme.meter, seed);
    const guitar = buildGuitarComping(segs, theme.meter, theme.style ?? 'jazz', piano, true, seed);
    guitar.forEach((g, idx) => {
      const sb = Math.round((g.tick / PPQ) * 4) / 4;
      const dur = Math.max(0.25, Math.round((g.dur / PPQ) * 4) / 4);
      if (sb >= totalBeats) return;
      out.push({
        id: `pr-def-guitar-${idx}`,
        channel: 'guitar',
        midi: clampPianoRollMidi('guitar', g.midi),
        startBeat: sb,
        durationBeats: Math.min(dur, totalBeats - sb),
        velocity: Math.max(24, Math.min(115, Math.round(g.vel * 127))),
        articulation: dur <= 0.5 ? 'staccato' : 'normal',
      });
    });
    return sortPianoRollNotes(out);
  }

  if (channel === 'bass') {
    const walking = buildOptionalJazzBassGuide(theme, seed);
    walking.forEach((bNote, idx) => {
      const sb = Math.round((bNote.tick / PPQ) * 4) / 4;
      const dur = Math.max(0.25, Math.round((bNote.dur / PPQ) * 4) / 4);
      if (sb >= totalBeats) return;
      const artic: PianoRollArticulation =
        bNote.artic === 'acento' ? 'accent'
        : bNote.artic === 'staccato' ? 'staccato'
        : bNote.artic === 'ghost' ? 'ghost'
        : bNote.artic === 'slide' ? 'legato'
        : 'normal';
      out.push({
        id: `pr-def-bass-${idx}`,
        channel: 'bass',
        midi: clampPianoRollMidi('bass', bNote.midi),
        startBeat: sb,
        durationBeats: Math.min(dur, totalBeats - sb),
        velocity: Math.max(30, Math.min(120, Math.round(bNote.vel * 127))),
        articulation: artic,
      });
    });
    return sortPianoRollNotes(out);
  }

  // Bateria (drums): usa gerador Gospel em temas Gospel e Jazz em temas Jazz
  const drums = isGospel
    ? buildStyledGospelDrums(theme.bars, theme.meter, seed, { tribal: false, shout: false, energy: 3 })
    : buildStyledJazzDrums(theme.bars, theme.meter, seed);
  drums.forEach((d, idx) => {
    const sb = Math.round((d.tick / PPQ) * 4) / 4;
    if (sb >= totalBeats) return;
    out.push({
      id: `pr-def-drums-${idx}`,
      channel: 'drums',
      midi: midiForDrumName(d.drum),
      startBeat: sb,
      durationBeats: 0.25,
      velocity: Math.max(15, Math.min(127, d.midiVel)),
      articulation: d.midiVel >= 100 ? 'accent' : d.midiVel <= 42 ? 'ghost' : 'normal',
    });
  });
  return sortPianoRollNotes(out);
}

/** Verifica se o canal possui edição personalizada no Piano Roll deste tema. */
export function hasPianoRollOverride(theme: JazzTheme, channel: BandChannel): boolean {
  return theme.pianoRollNotes?.[channel] !== undefined;
}

/** Retorna as notas ativas no editor do Piano Roll para o canal (editadas ou pré-preenchidas automaticamente). */
export function getEffectivePianoRollNotes(
  theme: JazzTheme,
  channel: BandChannel,
  seed = PIANO_ROLL_BASE_SEED,
): PianoRollNote[] {
  const custom = theme.pianoRollNotes?.[channel];
  if (custom !== undefined) return sortPianoRollNotes(custom);
  return generateDefaultPianoRollChannel(theme, channel, seed);
}

/** Atualiza apenas um canal no mapa `pianoRollNotes` do tema de forma imutável (nunca muta o tema original). */
export function setThemePianoRollChannel(
  theme: JazzTheme,
  channel: BandChannel,
  notes: PianoRollNote[] | undefined,
): JazzTheme {
  const nextMap: PianoRollTrackMap = { ...(clonePianoRollTrackMap(theme.pianoRollNotes) ?? {}) };
  if (notes === undefined) {
    delete nextMap[channel];
  } else {
    nextMap[channel] = sortPianoRollNotes(notes).map(n => ({ ...n }));
  }
  return {
    ...theme,
    pianoRollNotes: Object.keys(nextMap).length ? nextMap : undefined,
  };
}

/** Restaura um canal para o padrão gerado originalmente (remove o override do Piano Roll daquele canal). */
export function restoreThemePianoRollChannel(theme: JazzTheme, channel: BandChannel): JazzTheme {
  return setThemePianoRollChannel(theme, channel, undefined);
}

export { TRUMPET_MIN_SCOOP_MIDI };
