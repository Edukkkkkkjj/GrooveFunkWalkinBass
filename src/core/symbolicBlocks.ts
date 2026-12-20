// Blocos Modulares Simbólicos Pré-Validados (Arquitetura Híbrida)
// - Relativos ao acorde (100% adaptáveis a qualquer tom e BPM, zero loops de áudio pesados)
// - Ring Buffer anti-repetição (N = 3 por instrumento)
// - Respiração obrigatória dos sopros (<= 6 s Trompete/Trombone, <= 8 s Sax, pausa >= colcheia)
import { Meter, PPQ, Segment, barTicks, chordTone, fifth, mod, pcOf, secPerTick, seventhOrSixth, third } from './music';
import {
  BandChannelId,
  BassInstrumentMode,
  ChannelRole,
  StageStyle,
  enforceTessitura,
  humanizeVelocity,
  midiVelToNorm,
} from './instrumentEngine';
import type { HornArtic } from '../data/jazzClub';
import { GrammarNote, applyHornMelodicGrammar } from './melodicGrammar';

// =========================================================================
// RING BUFFER ANTI-REPETIÇÃO (N = 3)
// =========================================================================

export class RingBuffer<T> {
  readonly capacity: number;
  private buf: T[] = [];

  constructor(capacity = 3) {
    this.capacity = Math.max(1, capacity);
  }

  push(item: T): void {
    this.buf.push(item);
    while (this.buf.length > this.capacity) {
      this.buf.shift();
    }
  }

  has(item: T): boolean {
    return this.buf.includes(item);
  }

  items(): readonly T[] {
    return [...this.buf];
  }

  clear(): void {
    this.buf = [];
  }
}

/**
 * Seleciona um bloco candidato sem repetir nenhum dos últimos `N` blocos no RingBuffer.
 * Se todos os candidatos estiverem no buffer (pool menor que N), evita ao menos o imediatamente anterior.
 */
export function pickNonRepeating<T extends { id: string }>(
  candidates: readonly T[],
  ring: RingBuffer<string>,
  rand: () => number,
): T {
  if (candidates.length === 0) {
    throw new Error('Pool de blocos simbólicos vazio.');
  }
  const fresh = candidates.filter(c => !ring.has(c.id));
  const pool = fresh.length
    ? fresh
    : candidates.filter(c => c.id !== ring.items()[ring.items().length - 1]);
  const chosenPool = pool.length ? pool : candidates;
  const chosen = chosenPool[Math.floor(rand() * chosenPool.length)] ?? candidates[0];
  ring.push(chosen.id);
  return chosen;
}

// =========================================================================
// SCHEMA JSON DE BLOCOS SIMBÓLICOS RELATIVOS AO ACORDE
// =========================================================================

export type SymbolicDegree =
  | '1'
  | '2'
  | 'b3'
  | '3'
  | '4'
  | 'b5'
  | '5'
  | '6'
  | 'b7'
  | '7'
  | '9'
  | '11'
  | '13'
  | 'guide3'
  | 'guide7'
  | 'pent1'
  | 'pent2'
  | 'pent3'
  | 'pent5'
  | 'pent6';

export interface SymbolicNoteSpec {
  /** Posição em tempos (beats) a partir do início do bloco (0 = beat 1 do comp. 1). */
  beatOffset: number;
  /** Duração em tempos (beats). */
  durBeats: number;
  /** Grau relativo ao acorde ativo no instante. */
  degree: SymbolicDegree;
  /** Deslocamento de oitava relativo ao centro da tessitura (-1, 0, +1). */
  octaveShift?: number;
  /** Velocity MIDI (1..127). */
  midiVel: number;
  /** Articulação expressiva. */
  artic?: HornArtic | 'slap' | 'double-stop' | 'palm-smear' | 'passing-chord';
  /** Se verdadeiro (ex.: double stop ou acorde de passagem), adiciona intervalo em semitons. */
  stackSemis?: number[];
}

export type SymbolicBlockKind = 'solo-2bar' | 'solo-4bar' | 'fill-1bar' | 'anacrusis-1beat';

export interface SymbolicBlock {
  id: string;
  channel: BandChannelId;
  style: StageStyle;
  kind: SymbolicBlockKind;
  bars: number;
  description: string;
  /** Para órgão gospel: adiciona palm smear chegando no tempo 1 do bloco ou do compasso indicado. */
  palmSmearAtBeat?: number;
  notes: SymbolicNoteSpec[];
}

export interface RealizedBlockNote {
  tick: number;
  dur: number;
  midi: number;
  vel: number;
  midiVel: number;
  channel: BandChannelId;
  artic: NonNullable<SymbolicNoteSpec['artic']>;
  slideToMidi?: number;
  isBandHit?: boolean;
  palmSmear?: boolean;
}

// =========================================================================
// BIBLIOTECA CURADA DE BLOCOS SIMBÓLICOS (SOLOS 2/4 COMP., FILLS 1 COMP., ANACRUSES)
// =========================================================================

export const SYMBOLIC_BLOCKS: readonly SymbolicBlock[] = [
  // --- TROMPETE (JAZZ — Miles Davis / Lee Morgan / Chet Baker: motivos curtos, notas repetidas com contraste >= 10, silêncio amplo, fall) ---
  {
    id: 'tpt-jazz-bebop-arch-4',
    channel: 'trumpet',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Motivos curtos Lee Morgan com notas repetidas (scoop → staccato → marcato) e fall final',
    notes: [
      { beatOffset: 0.5, durBeats: 0.5, degree: 'guide3', midiVel: 82, artic: 'scoop' },
      { beatOffset: 1.0, durBeats: 0.5, degree: 'guide3', midiVel: 96, artic: 'staccato' },
      { beatOffset: 1.5, durBeats: 1.0, degree: 'guide3', midiVel: 108, artic: 'marcato' },
      // pausa 2.5..4.5 (2 tempos de respiração)
      { beatOffset: 4.5, durBeats: 0.5, degree: '5', midiVel: 88, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 0.5, degree: '13', midiVel: 94, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 0.5, degree: 'guide7', midiVel: 102, artic: 'marcato' },
      { beatOffset: 6.0, durBeats: 1.25, degree: 'guide3', midiVel: 94, artic: 'fall' },
      // pausa 7.25..9.0
      { beatOffset: 9.0, durBeats: 0.5, degree: '9', midiVel: 84, artic: 'staccato' },
      { beatOffset: 9.5, durBeats: 1.0, degree: '9', midiVel: 98, artic: 'marcato' },
      { beatOffset: 10.5, durBeats: 0.75, degree: '5', midiVel: 90, artic: 'swell' },
      // pausa 11.25..12.5
      { beatOffset: 12.5, durBeats: 0.5, degree: 'guide7', midiVel: 96, artic: 'staccato' },
      { beatOffset: 13.0, durBeats: 1.75, degree: 'guide3', midiVel: 94, artic: 'fall' },
    ],
  },
  {
    id: 'tpt-jazz-miles-space-4',
    channel: 'trumpet',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Fraseado espaçoso estilo Miles Davis com notas repetidas e amplo silêncio',
    notes: [
      { beatOffset: 1.5, durBeats: 0.5, degree: 'guide3', midiVel: 80, artic: 'scoop' },
      { beatOffset: 2.0, durBeats: 1.25, degree: 'guide3', midiVel: 94, artic: 'swell' },
      // pausa comp. 2 até beat 5.5
      { beatOffset: 5.5, durBeats: 0.5, degree: 'guide7', midiVel: 84, artic: 'staccato' },
      { beatOffset: 6.0, durBeats: 1.5, degree: 'guide7', midiVel: 98, artic: 'marcato' },
      { beatOffset: 9.5, durBeats: 0.5, degree: '5', midiVel: 92, artic: 'marcato' },
      { beatOffset: 10.0, durBeats: 1.5, degree: 'guide3', midiVel: 88, artic: 'fall' },
      { beatOffset: 13.0, durBeats: 1.75, degree: '1', midiVel: 92, artic: 'swell' },
    ],
  },
  {
    id: 'tpt-jazz-blues-call-4',
    channel: 'trumpet',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Chamada bluesy Chet Baker / Lee Morgan começando em anacruse (beat 3.5)',
    notes: [
      { beatOffset: 3.5, durBeats: 0.5, degree: '5', midiVel: 84, artic: 'staccato' },
      { beatOffset: 4.0, durBeats: 0.5, degree: '5', midiVel: 98, artic: 'marcato' },
      { beatOffset: 4.5, durBeats: 0.5, degree: 'guide7', midiVel: 92, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 1.5, degree: 'guide3', midiVel: 96, artic: 'fall' },
      { beatOffset: 8.5, durBeats: 0.5, degree: '9', midiVel: 84, artic: 'scoop' },
      { beatOffset: 9.0, durBeats: 0.5, degree: '9', midiVel: 98, artic: 'staccato' },
      { beatOffset: 9.5, durBeats: 1.5, degree: 'guide3', midiVel: 92, artic: 'swell' },
      { beatOffset: 12.5, durBeats: 0.5, degree: '5', midiVel: 96, artic: 'staccato' },
      { beatOffset: 13.0, durBeats: 1.75, degree: 'guide7', midiVel: 94, artic: 'fall' },
    ],
  },
  {
    id: 'tpt-jazz-doubletime-2',
    channel: 'trumpet',
    style: 'jazz',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Resposta rítmica curta de 2 compassos com notas repetidas e encerramento em 3ª',
    notes: [
      { beatOffset: 1.5, durBeats: 0.5, degree: '9', midiVel: 82, artic: 'scoop' },
      { beatOffset: 2.0, durBeats: 0.5, degree: '9', midiVel: 96, artic: 'staccato' },
      { beatOffset: 2.5, durBeats: 1.0, degree: 'guide7', midiVel: 106, artic: 'marcato' },
      { beatOffset: 4.5, durBeats: 0.5, degree: '5', midiVel: 90, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 1.75, degree: 'guide3', midiVel: 96, artic: 'fall' },
    ],
  },
  {
    id: 'tpt-jazz-pickup-1beat',
    channel: 'trumpet',
    style: 'jazz',
    kind: 'anacrusis-1beat',
    bars: 1,
    description: 'Anacruse de 1 tempo no beat 4 preparando entrada',
    notes: [
      { beatOffset: 3.0, durBeats: 0.5, degree: '5', midiVel: 84, artic: 'normal' },
      { beatOffset: 3.5, durBeats: 0.45, degree: 'guide7', midiVel: 96, artic: 'marcato' },
    ],
  },

  // --- TROMBONE (JAZZ — J.J. Johnson / Curtis Fuller / Slide Hampton: >= 35% notas >= 1.0 tempo, saltos 4ª/5ª/6ª, scoop, slide/slide_to, fall; densidade 66–73%) ---
  {
    id: 'tbn-jazz-jj-slide-4',
    channel: 'trombone',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Solo melódico de trombone com slides de vara, notas longas cantáveis (>= 1.0) e saltos expressivos',
    notes: [
      // 0.5..3.5 (3.0) + resp. 3.5..4.5 + 4.5..7.25 (2.75) + resp. 7.25..8.5 + 8.5..11.5 (3.0) + resp. 11.5..12.5 + 12.5..15.0 (2.5) = 11.25 / 16 = 70.3%
      { beatOffset: 0.5, durBeats: 1.5, degree: 'guide3', midiVel: 96, artic: 'scoop' },
      { beatOffset: 2.0, durBeats: 1.0, degree: 'guide7', midiVel: 92, artic: 'slide_to' },
      { beatOffset: 3.0, durBeats: 0.5, degree: '6', midiVel: 98, artic: 'marcato' },
      { beatOffset: 4.5, durBeats: 1.5, degree: '9', midiVel: 98, artic: 'slide' },
      { beatOffset: 6.0, durBeats: 1.25, degree: '5', midiVel: 92, artic: 'swell' },
      { beatOffset: 8.5, durBeats: 1.0, degree: '1', midiVel: 92, artic: 'scoop' },
      { beatOffset: 9.5, durBeats: 0.5, degree: '5', midiVel: 98, artic: 'marcato' },
      { beatOffset: 10.0, durBeats: 1.5, degree: 'guide3', midiVel: 96, artic: 'swell' },
      { beatOffset: 12.5, durBeats: 0.5, degree: 'guide7', midiVel: 94, artic: 'normal' },
      { beatOffset: 13.0, durBeats: 2.0, degree: 'guide3', midiVel: 98, artic: 'fall' },
    ],
  },
  {
    id: 'tbn-jazz-punch-4',
    channel: 'trombone',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Frases cantáveis Curtis Fuller com salto de 5ª, glissandos de vara e fall final',
    notes: [
      // 1.5..4.0 (2.5) + 4.5..7.5 (3.0) + 8.5..11.5 (3.0) + 12.5..15.0 (2.5) = 11.0 / 16 = 68.75%
      { beatOffset: 1.5, durBeats: 1.0, degree: 'guide7', midiVel: 94, artic: 'scoop' },
      { beatOffset: 2.5, durBeats: 1.5, degree: 'guide3', midiVel: 100, artic: 'slide' },
      { beatOffset: 4.5, durBeats: 0.5, degree: '1', midiVel: 88, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 1.0, degree: '5', midiVel: 98, artic: 'marcato' },
      { beatOffset: 6.0, durBeats: 1.5, degree: 'guide7', midiVel: 96, artic: 'fall' },
      { beatOffset: 8.5, durBeats: 1.5, degree: '9', midiVel: 96, artic: 'slide_to' },
      { beatOffset: 10.0, durBeats: 0.5, degree: 'guide7', midiVel: 90, artic: 'normal' },
      { beatOffset: 10.5, durBeats: 1.0, degree: 'guide3', midiVel: 100, artic: 'marcato' },
      { beatOffset: 12.5, durBeats: 0.5, degree: '5', midiVel: 94, artic: 'scoop' },
      { beatOffset: 13.0, durBeats: 2.0, degree: 'guide3', midiVel: 98, artic: 'fall' },
    ],
  },
  {
    id: 'tbn-jazz-ballad-2',
    channel: 'trombone',
    style: 'jazz',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Linha expressiva Slide Hampton de 2 compassos com slide de vara e nota longa',
    notes: [
      // 0.0..3.0 (3.0) + 4.5..7.0 (2.5) = 5.5 / 8 = 68.75%
      { beatOffset: 0.0, durBeats: 1.5, degree: 'guide7', midiVel: 94, artic: 'slide' },
      { beatOffset: 1.5, durBeats: 0.5, degree: '5', midiVel: 88, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 1.0, degree: 'guide3', midiVel: 96, artic: 'scoop' },
      { beatOffset: 4.5, durBeats: 0.5, degree: '5', midiVel: 92, artic: 'marcato' },
      { beatOffset: 5.0, durBeats: 2.0, degree: 'guide7', midiVel: 98, artic: 'fall' },
    ],
  },
  {
    id: 'tbn-jazz-growl-4',
    channel: 'trombone',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Solo blues-jazz de trombone com entrada em anacruse (beat 3.5), saltos de 5ª/6ª e slides',
    notes: [
      // 3.5..7.25 (3.75) + 8.0..11.5 (3.5) + 12.0..15.25 (3.25) = 10.5 / 16 = 65.6%
      { beatOffset: 3.5, durBeats: 0.5, degree: '5', midiVel: 94, artic: 'scoop' },
      { beatOffset: 4.0, durBeats: 1.25, degree: 'guide3', midiVel: 98, artic: 'slide' },
      { beatOffset: 5.25, durBeats: 0.5, degree: '6', midiVel: 90, artic: 'normal' },
      { beatOffset: 5.75, durBeats: 1.5, degree: 'guide7', midiVel: 96, artic: 'swell' },
      { beatOffset: 8.0, durBeats: 1.0, degree: '1', midiVel: 94, artic: 'marcato' },
      { beatOffset: 9.0, durBeats: 1.0, degree: '5', midiVel: 96, artic: 'slide_to' },
      { beatOffset: 10.0, durBeats: 1.5, degree: 'guide3', midiVel: 98, artic: 'swell' },
      { beatOffset: 12.0, durBeats: 1.0, degree: '5', midiVel: 92, artic: 'scoop' },
      { beatOffset: 13.0, durBeats: 2.25, degree: 'guide7', midiVel: 96, artic: 'fall' },
    ],
  },

  // --- SAX TENOR (JAZZ — Dexter Gordon / Sonny Rollins / Hank Mobley: colcheias swingadas, arpejos 3-5-7-9, blues b3->3, 10–20% ghost notes vel 25–45 no contratempo, vib_late >= 1.5 tempo; densidade 66–74%) ---
  {
    id: 'sax-jazz-dexter-4',
    channel: 'sax',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Linha fluida Dexter Gordon com arpejo 3-5-7-9, ghost notes no contratempo e vib_late',
    notes: [
      // 0.5..3.5 (3.0) + 4.5..7.5 (3.0) + 8.5..11.5 (3.0) + 12.5..15.0 (2.5) = 11.5 / 16 = 71.9% (16 notas, 3 ghosts = 18.75%)
      { beatOffset: 0.5, durBeats: 0.5, degree: 'b3', midiVel: 88, artic: 'scoop' },
      { beatOffset: 1.0, durBeats: 0.5, degree: 'guide3', midiVel: 96, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 0.5, degree: '5', midiVel: 34, artic: 'ghost' },
      { beatOffset: 2.0, durBeats: 0.5, degree: 'guide7', midiVel: 100, artic: 'marcato' },
      { beatOffset: 2.5, durBeats: 1.0, degree: '9', midiVel: 94, artic: 'normal' },
      { beatOffset: 4.5, durBeats: 0.5, degree: '13', midiVel: 36, artic: 'ghost' },
      { beatOffset: 5.0, durBeats: 0.5, degree: '5', midiVel: 98, artic: 'marcato' },
      { beatOffset: 5.5, durBeats: 0.5, degree: '6', midiVel: 92, artic: 'normal' },
      { beatOffset: 6.0, durBeats: 1.5, degree: 'guide7', midiVel: 96, artic: 'vib_late' },
      { beatOffset: 8.5, durBeats: 0.5, degree: 'guide3', midiVel: 94, artic: 'scoop' },
      { beatOffset: 9.0, durBeats: 0.5, degree: '5', midiVel: 88, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 0.5, degree: 'guide7', midiVel: 35, artic: 'ghost' },
      { beatOffset: 10.0, durBeats: 1.5, degree: '9', midiVel: 100, artic: 'vib_late' },
      { beatOffset: 12.5, durBeats: 0.5, degree: 'b3', midiVel: 90, artic: 'normal' },
      { beatOffset: 13.0, durBeats: 2.0, degree: 'guide3', midiVel: 98, artic: 'vib_late' },
    ],
  },
  {
    id: 'sax-jazz-hank-4',
    channel: 'sax',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Colcheias swingadas Hank Mobley começando no beat 1.5 com blues b3→3, ghost notes e vib_late',
    notes: [
      // 1.5..4.0 (2.5) + 4.5..7.5 (3.0) + 8.5..11.5 (3.0) + 12.5..15.0 (2.5) = 11.0 / 16 = 68.75% (14 notas, 2 ghosts = 14.3%)
      { beatOffset: 1.5, durBeats: 0.5, degree: 'guide3', midiVel: 94, artic: 'scoop' },
      { beatOffset: 2.0, durBeats: 0.5, degree: '5', midiVel: 90, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 0.5, degree: 'guide7', midiVel: 36, artic: 'ghost' },
      { beatOffset: 3.0, durBeats: 1.0, degree: '9', midiVel: 100, artic: 'marcato' },
      { beatOffset: 4.5, durBeats: 0.5, degree: 'b3', midiVel: 88, artic: 'scoop' },
      { beatOffset: 5.0, durBeats: 0.5, degree: 'guide3', midiVel: 96, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 0.5, degree: '5', midiVel: 92, artic: 'normal' },
      { beatOffset: 6.0, durBeats: 1.5, degree: 'guide7', midiVel: 96, artic: 'vib_late' },
      { beatOffset: 8.5, durBeats: 0.5, degree: '1', midiVel: 90, artic: 'normal' },
      { beatOffset: 9.0, durBeats: 0.5, degree: '9', midiVel: 94, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 0.5, degree: 'guide3', midiVel: 34, artic: 'ghost' },
      { beatOffset: 10.0, durBeats: 1.5, degree: '5', midiVel: 100, artic: 'vib_late' },
      { beatOffset: 12.5, durBeats: 0.5, degree: '6', midiVel: 92, artic: 'normal' },
      { beatOffset: 13.0, durBeats: 2.0, degree: 'guide7', midiVel: 96, artic: 'vib_late' },
    ],
  },
  {
    id: 'sax-jazz-sonny-2',
    channel: 'sax',
    style: 'jazz',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Motivo swingado Sonny Rollins de 2 compassos com ghost note no contratempo e vib_late',
    notes: [
      // 0.0..3.0 (3.0) + 4.5..7.0 (2.5) = 5.5 / 8 = 68.75% (8 notas, 1 ghost = 12.5%)
      { beatOffset: 0.0, durBeats: 0.5, degree: 'guide3', midiVel: 94, artic: 'staccato' },
      { beatOffset: 0.5, durBeats: 0.5, degree: '5', midiVel: 35, artic: 'ghost' },
      { beatOffset: 1.0, durBeats: 0.5, degree: 'guide7', midiVel: 100, artic: 'marcato' },
      { beatOffset: 1.5, durBeats: 0.5, degree: '9', midiVel: 92, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 1.0, degree: 'guide3', midiVel: 96, artic: 'normal' },
      { beatOffset: 4.5, durBeats: 0.5, degree: 'b3', midiVel: 90, artic: 'scoop' },
      { beatOffset: 5.0, durBeats: 0.5, degree: 'guide3', midiVel: 96, artic: 'marcato' },
      { beatOffset: 5.5, durBeats: 1.5, degree: 'guide7', midiVel: 96, artic: 'vib_late' },
    ],
  },
  {
    id: 'sax-jazz-coltrane-4',
    channel: 'sax',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Arpejos 3-5-7-9 com entrada em anacruse (beat 3.5), ghost notes e notas longas vib_late',
    notes: [
      // 3.5..7.5 (4.0) + 8.0..11.5 (3.5) + 12.0..15.0 (3.0) = 10.5 / 16 = 65.6% (15 notas, 2 ghosts = 13.3%)
      { beatOffset: 3.5, durBeats: 0.5, degree: 'guide3', midiVel: 92, artic: 'scoop' },
      { beatOffset: 4.0, durBeats: 0.5, degree: '5', midiVel: 94, artic: 'normal' },
      { beatOffset: 4.5, durBeats: 0.5, degree: 'guide7', midiVel: 34, artic: 'ghost' },
      { beatOffset: 5.0, durBeats: 0.5, degree: '9', midiVel: 102, artic: 'marcato' },
      { beatOffset: 5.5, durBeats: 0.5, degree: '13', midiVel: 92, artic: 'normal' },
      { beatOffset: 6.0, durBeats: 1.5, degree: '5', midiVel: 96, artic: 'vib_late' },
      { beatOffset: 8.0, durBeats: 0.5, degree: 'b3', midiVel: 88, artic: 'scoop' },
      { beatOffset: 8.5, durBeats: 0.5, degree: 'guide3', midiVel: 96, artic: 'normal' },
      { beatOffset: 9.0, durBeats: 0.5, degree: '5', midiVel: 92, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 0.5, degree: '6', midiVel: 36, artic: 'ghost' },
      { beatOffset: 10.0, durBeats: 1.5, degree: 'guide7', midiVel: 98, artic: 'vib_late' },
      { beatOffset: 12.0, durBeats: 0.5, degree: '9', midiVel: 94, artic: 'normal' },
      { beatOffset: 12.5, durBeats: 0.5, degree: '5', midiVel: 90, artic: 'normal' },
      { beatOffset: 13.0, durBeats: 2.0, degree: 'guide3', midiVel: 98, artic: 'vib_late' },
    ],
  },

  // --- TECLADO / ÓRGÃO (GOSPEL — 4 blocos com runs, palm smear e acordes de passagem) ---
  {
    id: 'keys-gospel-smear-run-4',
    channel: 'keys',
    style: 'gospel',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Órgão gospel com palm smear no tempo 1, acordes de passagem e run pentatônico',
    palmSmearAtBeat: 0,
    notes: [
      { beatOffset: 0.0, durBeats: 1.5, degree: '1', midiVel: 104, artic: 'palm-smear', stackSemis: [4, 7, 10] },
      { beatOffset: 2.0, durBeats: 0.75, degree: '2', midiVel: 92, artic: 'passing-chord', stackSemis: [3, 7] },
      { beatOffset: 3.0, durBeats: 0.75, degree: 'guide3', midiVel: 98, artic: 'passing-chord', stackSemis: [3, 8] },
      { beatOffset: 4.0, durBeats: 1.5, degree: '4', midiVel: 100, artic: 'normal', stackSemis: [4, 7] },
      // Run rápido gospel no comp. 2-3
      { beatOffset: 6.0, durBeats: 0.25, degree: 'pent1', midiVel: 94, artic: 'normal' },
      { beatOffset: 6.25, durBeats: 0.25, degree: 'pent2', midiVel: 96, artic: 'normal' },
      { beatOffset: 6.5, durBeats: 0.25, degree: 'pent3', midiVel: 100, artic: 'normal' },
      { beatOffset: 6.75, durBeats: 0.25, degree: 'pent5', midiVel: 104, artic: 'normal' },
      { beatOffset: 7.0, durBeats: 0.25, degree: 'pent6', midiVel: 106, artic: 'normal' },
      { beatOffset: 7.25, durBeats: 0.75, degree: '1', octaveShift: 1, midiVel: 112, artic: 'marcato' },
      { beatOffset: 8.0, durBeats: 2.0, degree: '5', midiVel: 102, artic: 'swell', stackSemis: [4, 7, 10] },
      { beatOffset: 11.0, durBeats: 0.75, degree: 'b7', midiVel: 96, artic: 'passing-chord', stackSemis: [4, 7] },
      { beatOffset: 12.0, durBeats: 2.5, degree: '1', midiVel: 108, artic: 'marcato', stackSemis: [4, 7, 14] },
    ],
  },
  {
    id: 'keys-gospel-walkup-2',
    channel: 'keys',
    style: 'gospel',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Walk-up de acordes de passagem gospel com palm smear de chegada',
    palmSmearAtBeat: 0,
    notes: [
      { beatOffset: 0.0, durBeats: 1.0, degree: '1', midiVel: 102, artic: 'palm-smear', stackSemis: [4, 7] },
      { beatOffset: 1.5, durBeats: 0.5, degree: '2', midiVel: 92, artic: 'passing-chord', stackSemis: [3, 7] },
      { beatOffset: 2.0, durBeats: 1.0, degree: 'guide3', midiVel: 98, artic: 'passing-chord', stackSemis: [3, 8] },
      { beatOffset: 3.5, durBeats: 0.5, degree: '4', midiVel: 104, artic: 'passing-chord', stackSemis: [4, 7] },
      { beatOffset: 4.0, durBeats: 1.5, degree: '5', midiVel: 106, artic: 'marcato', stackSemis: [4, 7, 10] },
      { beatOffset: 6.0, durBeats: 1.5, degree: '1', midiVel: 100, artic: 'swell', stackSemis: [4, 7] },
    ],
  },
  {
    id: 'keys-gospel-pent-cascade-2',
    channel: 'keys',
    style: 'gospel',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Cascata pentatônica descendente de órgão gospel',
    palmSmearAtBeat: 0,
    notes: [
      { beatOffset: 0.0, durBeats: 0.75, degree: '1', octaveShift: 1, midiVel: 108, artic: 'palm-smear' },
      { beatOffset: 1.0, durBeats: 0.25, degree: 'pent6', midiVel: 100, artic: 'normal' },
      { beatOffset: 1.25, durBeats: 0.25, degree: 'pent5', midiVel: 96, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 0.25, degree: 'pent3', midiVel: 94, artic: 'normal' },
      { beatOffset: 1.75, durBeats: 0.25, degree: 'pent2', midiVel: 92, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 1.5, degree: 'pent1', midiVel: 102, artic: 'swell', stackSemis: [4, 7] },
      { beatOffset: 4.5, durBeats: 0.75, degree: 'guide3', midiVel: 98, artic: 'passing-chord', stackSemis: [4, 9] },
      { beatOffset: 5.5, durBeats: 2.0, degree: '5', midiVel: 106, artic: 'marcato', stackSemis: [4, 7] },
    ],
  },
  {
    id: 'keys-gospel-shout-fill-1',
    channel: 'keys',
    style: 'gospel',
    kind: 'fill-1bar',
    bars: 1,
    description: 'Fill de 1 compasso em acordes diminutos de passagem',
    palmSmearAtBeat: 0,
    notes: [
      { beatOffset: 0.0, durBeats: 0.75, degree: '1', midiVel: 106, artic: 'palm-smear', stackSemis: [4, 7] },
      { beatOffset: 1.5, durBeats: 0.5, degree: 'b3', midiVel: 98, artic: 'passing-chord', stackSemis: [3, 6] },
      { beatOffset: 2.5, durBeats: 0.5, degree: '4', midiVel: 102, artic: 'passing-chord', stackSemis: [4, 7] },
      { beatOffset: 3.5, durBeats: 0.45, degree: '5', midiVel: 110, artic: 'marcato', stackSemis: [4, 7] },
    ],
  },

  // --- GUITARRA (GOSPEL — 4 blocos de double stops e pentatônica) ---
  {
    id: 'gtr-gospel-doublestop-4',
    channel: 'guitar',
    style: 'gospel',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Double stops em quartas/terças + frase pentatônica gospel',
    notes: [
      { beatOffset: 0.5, durBeats: 0.75, degree: 'pent3', midiVel: 96, artic: 'double-stop', stackSemis: [5] },
      { beatOffset: 1.5, durBeats: 0.5, degree: 'pent5', midiVel: 92, artic: 'double-stop', stackSemis: [4] },
      { beatOffset: 2.5, durBeats: 1.0, degree: 'pent6', midiVel: 100, artic: 'double-stop', stackSemis: [3] },
      { beatOffset: 4.5, durBeats: 0.5, degree: 'pent1', midiVel: 90, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 0.5, degree: 'pent2', midiVel: 94, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 0.5, degree: 'pent3', midiVel: 98, artic: 'marcato' },
      { beatOffset: 6.0, durBeats: 1.25, degree: 'pent5', midiVel: 102, artic: 'double-stop', stackSemis: [5] },
      { beatOffset: 8.5, durBeats: 0.5, degree: 'pent6', midiVel: 96, artic: 'normal' },
      { beatOffset: 9.0, durBeats: 0.5, degree: 'pent5', midiVel: 92, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 1.5, degree: 'pent3', midiVel: 100, artic: 'double-stop', stackSemis: [4] },
      { beatOffset: 12.5, durBeats: 0.5, degree: 'pent2', midiVel: 90, artic: 'normal' },
      { beatOffset: 13.0, durBeats: 1.8, degree: 'pent1', midiVel: 104, artic: 'double-stop', stackSemis: [7] },
    ],
  },
  {
    id: 'gtr-gospel-pent-lick-2',
    channel: 'guitar',
    style: 'gospel',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Lick pentatônico ágil de 2 compassos',
    notes: [
      { beatOffset: 0.5, durBeats: 0.25, degree: 'pent5', midiVel: 94, artic: 'normal' },
      { beatOffset: 0.75, durBeats: 0.25, degree: 'pent6', midiVel: 98, artic: 'normal' },
      { beatOffset: 1.0, durBeats: 0.5, degree: 'pent1', octaveShift: 1, midiVel: 104, artic: 'marcato' },
      { beatOffset: 1.75, durBeats: 0.5, degree: 'pent6', midiVel: 92, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 1.0, degree: 'pent5', midiVel: 98, artic: 'double-stop', stackSemis: [5] },
      { beatOffset: 4.5, durBeats: 0.5, degree: 'pent3', midiVel: 96, artic: 'double-stop', stackSemis: [4] },
      { beatOffset: 5.5, durBeats: 1.5, degree: 'pent1', midiVel: 102, artic: 'normal' },
    ],
  },
  {
    id: 'gtr-gospel-stabs-2',
    channel: 'guitar',
    style: 'gospel',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Stabs sincopados agudos em double stops',
    notes: [
      { beatOffset: 0.75, durBeats: 0.35, degree: 'pent3', midiVel: 100, artic: 'double-stop', stackSemis: [5] },
      { beatOffset: 1.5, durBeats: 0.35, degree: 'pent5', midiVel: 94, artic: 'double-stop', stackSemis: [4] },
      { beatOffset: 2.75, durBeats: 0.45, degree: 'pent6', midiVel: 104, artic: 'double-stop', stackSemis: [3] },
      { beatOffset: 4.5, durBeats: 0.35, degree: 'pent5', midiVel: 96, artic: 'double-stop', stackSemis: [5] },
      { beatOffset: 5.75, durBeats: 0.5, degree: 'pent3', midiVel: 102, artic: 'double-stop', stackSemis: [4] },
      { beatOffset: 6.5, durBeats: 0.8, degree: 'pent1', midiVel: 98, artic: 'double-stop', stackSemis: [7] },
    ],
  },
  {
    id: 'gtr-gospel-climb-2',
    channel: 'guitar',
    style: 'gospel',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Subida pentatônica em semicolcheias',
    notes: [
      { beatOffset: 0.5, durBeats: 0.5, degree: 'pent1', midiVel: 90, artic: 'normal' },
      { beatOffset: 1.0, durBeats: 0.5, degree: 'pent2', midiVel: 94, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 0.5, degree: 'pent3', midiVel: 98, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 1.0, degree: 'pent5', midiVel: 104, artic: 'double-stop', stackSemis: [5] },
      { beatOffset: 4.5, durBeats: 0.5, degree: 'pent6', midiVel: 98, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 2.0, degree: 'pent1', octaveShift: 1, midiVel: 106, artic: 'double-stop', stackSemis: [4] },
    ],
  },

  // --- BAIXO (GOSPEL — 4 blocos: groove pesado, slap, running bass) ---
  {
    id: 'bass-gospel-slap-2',
    channel: 'bass',
    style: 'gospel',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Groove pesado / slap oitavado gospel',
    notes: [
      { beatOffset: 0.0, durBeats: 0.6, degree: '1', midiVel: 112, artic: 'slap' },
      { beatOffset: 0.75, durBeats: 0.25, degree: '1', octaveShift: 1, midiVel: 104, artic: 'slap' },
      { beatOffset: 1.5, durBeats: 0.4, degree: 'b7', midiVel: 98, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 0.6, degree: '1', midiVel: 108, artic: 'slap' },
      { beatOffset: 2.75, durBeats: 0.25, degree: '5', midiVel: 96, artic: 'normal' },
      { beatOffset: 3.5, durBeats: 0.45, degree: 'b7', midiVel: 102, artic: 'slap' },
      { beatOffset: 4.0, durBeats: 0.75, degree: '1', midiVel: 114, artic: 'slap' },
      { beatOffset: 5.0, durBeats: 0.5, degree: 'guide3', midiVel: 98, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 0.5, degree: '4', midiVel: 100, artic: 'normal' },
      { beatOffset: 6.0, durBeats: 0.5, degree: 'b5', midiVel: 104, artic: 'normal' },
      { beatOffset: 6.5, durBeats: 0.5, degree: '5', midiVel: 108, artic: 'slap' },
      { beatOffset: 7.25, durBeats: 0.5, degree: 'b7', midiVel: 102, artic: 'normal' },
    ],
  },
  {
    id: 'bass-gospel-running-2',
    channel: 'bass',
    style: 'gospel',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Running bass gospel em semicolcheias/colcheias caminheiro',
    notes: [
      { beatOffset: 0.0, durBeats: 0.5, degree: '1', midiVel: 110, artic: 'normal' },
      { beatOffset: 0.5, durBeats: 0.5, degree: '2', midiVel: 96, artic: 'normal' },
      { beatOffset: 1.0, durBeats: 0.5, degree: 'guide3', midiVel: 102, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 0.5, degree: '4', midiVel: 98, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 0.5, degree: '5', midiVel: 108, artic: 'marcato' },
      { beatOffset: 2.5, durBeats: 0.5, degree: '6', midiVel: 96, artic: 'normal' },
      { beatOffset: 3.0, durBeats: 0.5, degree: 'b7', midiVel: 102, artic: 'normal' },
      { beatOffset: 3.5, durBeats: 0.5, degree: '5', midiVel: 94, artic: 'normal' },
      { beatOffset: 4.0, durBeats: 0.75, degree: '1', midiVel: 112, artic: 'marcato' },
      { beatOffset: 5.0, durBeats: 0.5, degree: '5', midiVel: 100, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 0.5, degree: '6', midiVel: 98, artic: 'normal' },
      { beatOffset: 6.0, durBeats: 0.5, degree: 'b7', midiVel: 104, artic: 'normal' },
      { beatOffset: 6.5, durBeats: 0.5, degree: '1', octaveShift: 1, midiVel: 108, artic: 'slap' },
      { beatOffset: 7.0, durBeats: 0.5, degree: 'b7', midiVel: 96, artic: 'normal' },
      { beatOffset: 7.5, durBeats: 0.45, degree: '5', midiVel: 102, artic: 'normal' },
    ],
  },
  {
    id: 'bass-gospel-pocket-2',
    channel: 'bass',
    style: 'gospel',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Pocket pesado sincronizado com bumbo gospel',
    notes: [
      { beatOffset: 0.0, durBeats: 0.9, degree: '1', midiVel: 114, artic: 'marcato' },
      { beatOffset: 1.5, durBeats: 0.45, degree: '5', midiVel: 100, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 0.7, degree: '1', midiVel: 108, artic: 'normal' },
      { beatOffset: 2.75, durBeats: 0.5, degree: 'guide3', midiVel: 98, artic: 'normal' },
      { beatOffset: 3.5, durBeats: 0.45, degree: '5', midiVel: 104, artic: 'slap' },
      { beatOffset: 4.0, durBeats: 0.9, degree: '1', midiVel: 114, artic: 'marcato' },
      { beatOffset: 5.5, durBeats: 0.45, degree: 'b7', midiVel: 102, artic: 'normal' },
      { beatOffset: 6.0, durBeats: 0.5, degree: '6', midiVel: 96, artic: 'normal' },
      { beatOffset: 6.5, durBeats: 0.5, degree: '5', midiVel: 104, artic: 'normal' },
      { beatOffset: 7.5, durBeats: 0.45, degree: '5', midiVel: 108, artic: 'slap' },
    ],
  },
  {
    id: 'bass-gospel-shout-walk-2',
    channel: 'bass',
    style: 'gospel',
    kind: 'solo-2bar',
    bars: 2,
    description: 'Walk-up pentecostal de shout em 2 compassos',
    notes: [
      { beatOffset: 0.0, durBeats: 0.5, degree: '1', midiVel: 112, artic: 'marcato' },
      { beatOffset: 1.0, durBeats: 0.5, degree: 'guide3', midiVel: 104, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 0.5, degree: '4', midiVel: 106, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 0.5, degree: 'b5', midiVel: 108, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 0.5, degree: '5', midiVel: 110, artic: 'slap' },
      { beatOffset: 3.5, durBeats: 0.45, degree: '6', midiVel: 102, artic: 'normal' },
      { beatOffset: 4.0, durBeats: 0.75, degree: '1', midiVel: 114, artic: 'marcato' },
      { beatOffset: 5.0, durBeats: 0.5, degree: 'b7', midiVel: 104, artic: 'normal' },
      { beatOffset: 6.0, durBeats: 0.75, degree: '5', midiVel: 108, artic: 'slap' },
      { beatOffset: 7.0, durBeats: 0.75, degree: '1', midiVel: 110, artic: 'normal' },
    ],
  },

  // --- PIANO / TECLADO (JAZZ SOLO — para Rodízio Livre e Mapa de Solos) ---
  {
    id: 'keys-jazz-bill-evans-4',
    channel: 'keys',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Solo lírico de piano jazz com 9ª, 13ª e condução em terças',
    notes: [
      { beatOffset: 0.5, durBeats: 0.5, degree: 'guide3', midiVel: 86, artic: 'normal' },
      { beatOffset: 1.0, durBeats: 0.5, degree: '5', midiVel: 82, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 1.0, degree: '9', midiVel: 92, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 1.0, degree: 'guide7', midiVel: 88, artic: 'normal' },
      { beatOffset: 4.5, durBeats: 0.5, degree: '13', midiVel: 94, artic: 'marcato' },
      { beatOffset: 5.0, durBeats: 0.5, degree: '5', midiVel: 80, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 1.5, degree: 'guide3', midiVel: 88, artic: 'normal' },
      { beatOffset: 8.5, durBeats: 0.5, degree: '9', midiVel: 90, artic: 'normal' },
      { beatOffset: 9.0, durBeats: 0.5, degree: 'guide3', midiVel: 84, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 1.5, degree: '5', midiVel: 92, artic: 'normal', stackSemis: [4] },
      { beatOffset: 12.5, durBeats: 0.5, degree: 'guide7', midiVel: 94, artic: 'staccato' },
      { beatOffset: 13.0, durBeats: 1.8, degree: '9', midiVel: 88, artic: 'normal', stackSemis: [3] },
    ],
  },
  {
    id: 'keys-jazz-wynton-kelly-4',
    channel: 'keys',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Fraseado swingado estilo Wynton Kelly em contratempos',
    notes: [
      { beatOffset: 0.5, durBeats: 0.5, degree: '5', midiVel: 92, artic: 'marcato' },
      { beatOffset: 1.5, durBeats: 0.5, degree: 'guide7', midiVel: 88, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 0.5, degree: '9', midiVel: 84, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 1.0, degree: 'guide3', midiVel: 96, artic: 'marcato' },
      { beatOffset: 4.5, durBeats: 0.5, degree: '1', octaveShift: 1, midiVel: 94, artic: 'staccato' },
      { beatOffset: 5.5, durBeats: 1.5, degree: '13', midiVel: 90, artic: 'normal' },
      { beatOffset: 8.5, durBeats: 0.5, degree: '5', midiVel: 88, artic: 'normal' },
      { beatOffset: 9.0, durBeats: 0.5, degree: 'guide3', midiVel: 84, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 1.5, degree: 'guide7', midiVel: 94, artic: 'normal' },
      { beatOffset: 12.5, durBeats: 0.5, degree: '9', midiVel: 96, artic: 'marcato' },
      { beatOffset: 13.5, durBeats: 1.5, degree: 'guide3', midiVel: 90, artic: 'normal' },
    ],
  },
  {
    id: 'keys-jazz-red-garland-4',
    channel: 'keys',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Block chords sincopados estilo Red Garland',
    notes: [
      { beatOffset: 0.5, durBeats: 1.0, degree: 'guide3', midiVel: 90, artic: 'normal', stackSemis: [5] },
      { beatOffset: 2.5, durBeats: 0.75, degree: '5', midiVel: 94, artic: 'marcato', stackSemis: [4] },
      { beatOffset: 4.5, durBeats: 1.5, degree: 'guide7', midiVel: 88, artic: 'normal', stackSemis: [4] },
      { beatOffset: 8.5, durBeats: 0.75, degree: '9', midiVel: 92, artic: 'staccato', stackSemis: [3] },
      { beatOffset: 10.0, durBeats: 1.25, degree: 'guide3', midiVel: 90, artic: 'normal', stackSemis: [5] },
      { beatOffset: 13.0, durBeats: 1.8, degree: '5', midiVel: 92, artic: 'normal', stackSemis: [4] },
    ],
  },
  {
    id: 'keys-jazz-bud-powell-4',
    channel: 'keys',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Linhas bebop de mão direita com pousos em 3ª e 7ª',
    notes: [
      { beatOffset: 0.5, durBeats: 0.5, degree: '1', midiVel: 88, artic: 'normal' },
      { beatOffset: 1.0, durBeats: 0.5, degree: '9', midiVel: 84, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 0.5, degree: 'guide3', midiVel: 94, artic: 'marcato' },
      { beatOffset: 2.0, durBeats: 0.5, degree: '5', midiVel: 86, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 1.0, degree: 'guide7', midiVel: 92, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 0.5, degree: '13', midiVel: 90, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 1.5, degree: '5', midiVel: 94, artic: 'normal' },
      { beatOffset: 8.5, durBeats: 0.5, degree: 'guide3', midiVel: 92, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 1.5, degree: '9', midiVel: 96, artic: 'marcato' },
      { beatOffset: 12.5, durBeats: 2.0, degree: 'guide7', midiVel: 90, artic: 'normal' },
    ],
  },

  // --- GUITARRA (JAZZ SOLO — estilo Wes Montgomery / Grant Green) ---
  {
    id: 'gtr-jazz-wes-octaves-4',
    channel: 'guitar',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Frase melódica de guitarra archtop com acentos sincopados',
    notes: [
      { beatOffset: 0.5, durBeats: 1.0, degree: 'guide3', midiVel: 92, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 0.5, degree: '5', midiVel: 86, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 1.0, degree: 'guide7', midiVel: 96, artic: 'marcato' },
      { beatOffset: 4.5, durBeats: 0.5, degree: '9', midiVel: 90, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 0.5, degree: 'guide3', midiVel: 84, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 1.5, degree: '5', midiVel: 94, artic: 'normal' },
      { beatOffset: 8.5, durBeats: 1.0, degree: '13', midiVel: 92, artic: 'normal' },
      { beatOffset: 10.0, durBeats: 1.0, degree: 'guide7', midiVel: 88, artic: 'normal' },
      { beatOffset: 12.5, durBeats: 0.5, degree: '9', midiVel: 94, artic: 'staccato' },
      { beatOffset: 13.0, durBeats: 1.8, degree: 'guide3', midiVel: 92, artic: 'normal' },
    ],
  },
  {
    id: 'gtr-jazz-grant-green-4',
    channel: 'guitar',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Linha blues-bebop de guitarra jazz com respiração natural',
    notes: [
      { beatOffset: 0.5, durBeats: 0.5, degree: '5', midiVel: 94, artic: 'marcato' },
      { beatOffset: 1.0, durBeats: 0.5, degree: 'guide7', midiVel: 86, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 1.5, degree: '1', octaveShift: 1, midiVel: 98, artic: 'normal' },
      { beatOffset: 4.5, durBeats: 0.5, degree: 'guide7', midiVel: 90, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 1.5, degree: 'guide3', midiVel: 94, artic: 'normal' },
      { beatOffset: 8.5, durBeats: 0.5, degree: '9', midiVel: 92, artic: 'normal' },
      { beatOffset: 9.0, durBeats: 0.5, degree: '5', midiVel: 88, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 1.5, degree: 'guide3', midiVel: 96, artic: 'marcato' },
      { beatOffset: 12.5, durBeats: 2.0, degree: '5', midiVel: 90, artic: 'normal' },
    ],
  },
  {
    id: 'gtr-jazz-jim-hall-4',
    channel: 'guitar',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Motivo espaçoso de guitarra com double stops suaves',
    notes: [
      { beatOffset: 1.0, durBeats: 1.5, degree: 'guide3', midiVel: 88, artic: 'normal', stackSemis: [5] },
      { beatOffset: 4.5, durBeats: 1.0, degree: '9', midiVel: 92, artic: 'normal' },
      { beatOffset: 6.0, durBeats: 1.25, degree: 'guide7', midiVel: 90, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 1.5, degree: '5', midiVel: 94, artic: 'normal', stackSemis: [4] },
      { beatOffset: 13.0, durBeats: 1.8, degree: 'guide3', midiVel: 90, artic: 'normal' },
    ],
  },
  {
    id: 'gtr-jazz-joe-pass-4',
    channel: 'guitar',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Arpejo descendente jazz com pouso na terça',
    notes: [
      { beatOffset: 0.5, durBeats: 0.5, degree: '9', midiVel: 92, artic: 'normal' },
      { beatOffset: 1.0, durBeats: 0.5, degree: 'guide7', midiVel: 88, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 0.5, degree: '5', midiVel: 94, artic: 'marcato' },
      { beatOffset: 2.0, durBeats: 0.5, degree: 'guide3', midiVel: 86, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 1.0, degree: '1', midiVel: 90, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 1.5, degree: 'guide7', midiVel: 92, artic: 'normal' },
      { beatOffset: 8.5, durBeats: 0.5, degree: '13', midiVel: 96, artic: 'marcato' },
      { beatOffset: 9.5, durBeats: 1.5, degree: 'guide3', midiVel: 90, artic: 'normal' },
      { beatOffset: 13.0, durBeats: 1.8, degree: '9', midiVel: 92, artic: 'normal' },
    ],
  },

  // --- CONTRABAIXO (JAZZ SOLO — estilo Ray Brown / Paul Chambers) ---
  {
    id: 'bass-jazz-ray-brown-4',
    channel: 'bass',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Solo melódico de contrabaixo swingado no registro médio',
    notes: [
      { beatOffset: 0.0, durBeats: 1.0, degree: '1', midiVel: 102, artic: 'marcato' },
      { beatOffset: 1.5, durBeats: 0.5, degree: 'guide3', midiVel: 94, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 0.5, degree: '5', midiVel: 90, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 1.0, degree: 'guide7', midiVel: 98, artic: 'marcato' },
      { beatOffset: 4.5, durBeats: 0.5, degree: '9', midiVel: 96, artic: 'normal' },
      { beatOffset: 5.0, durBeats: 0.5, degree: '1', octaveShift: 1, midiVel: 100, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 1.5, degree: 'guide7', midiVel: 94, artic: 'normal' },
      { beatOffset: 8.5, durBeats: 1.0, degree: '5', midiVel: 96, artic: 'marcato' },
      { beatOffset: 10.0, durBeats: 1.0, degree: 'guide3', midiVel: 92, artic: 'normal' },
      { beatOffset: 12.5, durBeats: 0.5, degree: '5', midiVel: 98, artic: 'normal' },
      { beatOffset: 13.0, durBeats: 2.0, degree: '1', midiVel: 104, artic: 'marcato' },
    ],
  },
  {
    id: 'bass-jazz-chambers-4',
    channel: 'bass',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Linha cantante de contrabaixo com aproximações por grau conjunto',
    notes: [
      { beatOffset: 0.5, durBeats: 1.0, degree: '5', midiVel: 96, artic: 'normal' },
      { beatOffset: 2.0, durBeats: 0.5, degree: '6', midiVel: 90, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 1.0, degree: 'guide7', midiVel: 98, artic: 'marcato' },
      { beatOffset: 4.5, durBeats: 1.5, degree: 'guide3', midiVel: 96, artic: 'normal' },
      { beatOffset: 8.0, durBeats: 0.5, degree: '1', midiVel: 100, artic: 'normal' },
      { beatOffset: 8.5, durBeats: 0.5, degree: '9', midiVel: 92, artic: 'normal' },
      { beatOffset: 9.0, durBeats: 0.5, degree: 'guide3', midiVel: 96, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 1.5, degree: '5', midiVel: 102, artic: 'marcato' },
      { beatOffset: 12.5, durBeats: 2.0, degree: 'guide3', midiVel: 96, artic: 'normal' },
    ],
  },
  {
    id: 'bass-jazz-ron-carter-4',
    channel: 'bass',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Solo espaçoso com saltos de quinta e resposta no contratempo',
    notes: [
      { beatOffset: 0.0, durBeats: 1.5, degree: '1', midiVel: 100, artic: 'normal' },
      { beatOffset: 2.5, durBeats: 1.0, degree: '5', midiVel: 96, artic: 'marcato' },
      { beatOffset: 4.5, durBeats: 0.5, degree: 'guide7', midiVel: 94, artic: 'normal' },
      { beatOffset: 5.5, durBeats: 1.5, degree: 'guide3', midiVel: 98, artic: 'normal' },
      { beatOffset: 9.0, durBeats: 1.0, degree: '9', midiVel: 96, artic: 'normal' },
      { beatOffset: 10.5, durBeats: 1.0, degree: '5', midiVel: 92, artic: 'normal' },
      { beatOffset: 13.0, durBeats: 1.8, degree: '1', midiVel: 102, artic: 'marcato' },
    ],
  },
  {
    id: 'bass-jazz-pc-blues-4',
    channel: 'bass',
    style: 'jazz',
    kind: 'solo-4bar',
    bars: 4,
    description: 'Frase blues no contrabaixo com 7ª e resolução na fundamental',
    notes: [
      { beatOffset: 0.5, durBeats: 0.5, degree: 'guide7', midiVel: 98, artic: 'marcato' },
      { beatOffset: 1.0, durBeats: 0.5, degree: '5', midiVel: 90, artic: 'normal' },
      { beatOffset: 1.5, durBeats: 1.5, degree: 'guide3', midiVel: 96, artic: 'normal' },
      { beatOffset: 4.5, durBeats: 1.0, degree: '1', midiVel: 100, artic: 'marcato' },
      { beatOffset: 6.0, durBeats: 1.0, degree: '5', midiVel: 92, artic: 'normal' },
      { beatOffset: 8.5, durBeats: 0.5, degree: '6', midiVel: 94, artic: 'normal' },
      { beatOffset: 9.0, durBeats: 0.5, degree: 'guide7', midiVel: 98, artic: 'normal' },
      { beatOffset: 9.5, durBeats: 1.5, degree: '1', octaveShift: 1, midiVel: 102, artic: 'marcato' },
      { beatOffset: 13.0, durBeats: 1.8, degree: '5', midiVel: 96, artic: 'normal' },
    ],
  },
];

export function blocksFor(
  channel: BandChannelId,
  style: StageStyle,
  kind?: SymbolicBlockKind,
): SymbolicBlock[] {
  return SYMBOLIC_BLOCKS.filter(
    b => b.channel === channel && b.style === style && (!kind || b.kind === kind),
  );
}

// =========================================================================
// RESOLUÇÃO DE GRAU RELATIVO AO ACORDE + RESPIRAÇÃO DOS SOPROS
// =========================================================================

function resolveDegreePc(seg: Segment, degree: SymbolicDegree): number {
  const c = seg.chord;
  const root = pcOf(c.root);
  const isMinor = c.quality === 'min' || c.quality === 'dim';
  switch (degree) {
    case '1':
    case 'pent1':
      return root;
    case '2':
    case '9':
    case 'pent2':
      return mod(root + 2, 12);
    case 'b3':
      return mod(root + 3, 12);
    case '3':
      return mod(root + 4, 12);
    case 'guide3':
      return pcOf(chordTone(c, third(c)));
    case 'pent3':
      return isMinor ? mod(root + 3, 12) : mod(root + 4, 12);
    case '4':
    case '11':
      return isMinor ? mod(root + 5, 12) : mod(root + 2, 12); // evita avoid-note 4ª natural em acorde maior
    case 'b5':
      return mod(root + 6, 12);
    case '5':
    case 'pent5':
      return pcOf(chordTone(c, fifth(c)));
    case '6':
    case '13':
    case 'pent6':
      return mod(root + 9, 12);
    case 'b7':
      return mod(root + 10, 12);
    case '7':
      return mod(root + 11, 12);
    case 'guide7':
      return pcOf(chordTone(c, seventhOrSixth(c) ?? fifth(c)));
  }
}

const MAX_WIND_PHRASE_SEC: Partial<Record<BandChannelId, number>> = {
  trumpet: 6.0,
  trombone: 6.0,
  sax: 8.0,
};

/**
 * Garante a regra fisiológica de respiração dos sopros:
 * - Trompete / Trombone: frase contínua <= 6 s
 * - Sax Tenor: frase contínua <= 8 s
 * - Pausa real >= colcheia (PPQ / 2) entre frases contínuas.
 */
export function enforceWindBreathing<T extends { tick: number; dur: number }>(
  events: T[],
  channel: BandChannelId,
  bpm: number,
  meter: Meter,
): T[] {
  const maxSec = MAX_WIND_PHRASE_SEC[channel];
  if (!maxSec || events.length === 0) return events;

  const spt = secPerTick(bpm, meter);
  const minRestTicks = PPQ / 2; // colcheia
  const sorted = [...events].sort((a, b) => a.tick - b.tick).map(e => ({ ...e }));

  let phraseStart = sorted[0].tick;
  let prevEnd = sorted[0].tick;
  const maxTicks = Math.floor(maxSec / spt);

  for (let i = 0; i < sorted.length; i++) {
    const ev = sorted[i];
    if (i > 0 && ev.tick - prevEnd >= minRestTicks) {
      phraseStart = ev.tick;
    }
    const maxEndTick = phraseStart + maxTicks;
    if (ev.tick + ev.dur > maxEndTick) {
      const prev = i > 0 ? sorted[i - 1] : null;
      if (prev && ev.tick >= maxEndTick - minRestTicks) {
        // Abre a respiração real (>= colcheia) ANTES desta nota, encurtando a nota anterior se preciso
        const targetPrevEnd = Math.min(prev.tick + prev.dur, Math.min(maxEndTick, ev.tick) - minRestTicks);
        prev.dur = Math.max(Math.floor(PPQ * 0.2), targetPrevEnd - prev.tick);
        if (ev.tick < prev.tick + prev.dur + minRestTicks) {
          ev.tick = prev.tick + prev.dur + minRestTicks;
        }
        phraseStart = ev.tick;
        // Garante que a própria nota isolada também não ultrapasse maxTicks
        if (ev.dur > maxTicks) ev.dur = maxTicks;
      } else {
        // Encurta a nota atual para terminar dentro de maxEndTick e abrir pausa real antes da próxima
        const nextEv = sorted[i + 1];
        const cutTo = nextEv
          ? Math.min(maxEndTick, nextEv.tick - minRestTicks)
          : maxEndTick;
        ev.dur = Math.max(Math.floor(PPQ * 0.2), Math.min(ev.dur, cutTo - ev.tick));
        if (nextEv && nextEv.tick < ev.tick + ev.dur + minRestTicks) {
          nextEv.tick = ev.tick + ev.dur + minRestTicks;
        }
        phraseStart = nextEv ? nextEv.tick : ev.tick + ev.dur + minRestTicks;
      }
    }
    prevEnd = ev.tick + ev.dur;
  }

  return sorted;
}

/** Realiza um bloco simbólico sobre os segmentos harmônicos de um trecho, respeitando concert pitch, tessitura e gramática melódica dos sopros. */
export function realizeSymbolicBlock(
  block: SymbolicBlock,
  segs: Segment[],
  startBar: number,
  meter: Meter,
  role: ChannelRole,
  bpm: number,
  opts?: {
    bassMode?: BassInstrumentMode;
    bassPresent?: boolean;
    lhBassFallback?: boolean;
    salt?: number;
    prevStartBeat?: number | null;
  },
): RealizedBlockNote[] {
  const barLen = barTicks(meter);
  const startTick = startBar * barLen;
  const totalFormTicks = segs.length ? segs[segs.length - 1].end : barLen;
  const segAt = (absTick: number): Segment => {
    const local = mod(absTick, totalFormTicks);
    return segs.find(s => local >= s.start && local < s.end) ?? segs[0];
  };

  const centerByChannel: Record<BandChannelId, number> = {
    trumpet: role === 'SOLO' ? 74 : 69,
    trombone: role === 'SOLO' ? 62 : 55,
    sax: 60,
    keys: 62,
    guitar: 67,
    bass: opts?.bassMode === 'cello' ? 48 : 40,
    drums: 60,
  };
  const center = centerByChannel[block.channel];

  const out: RealizedBlockNote[] = [];
  for (let i = 0; i < block.notes.length; i++) {
    const spec = block.notes[i];
    const tick = startTick + Math.round(spec.beatOffset * PPQ);
    const dur = Math.max(Math.round(PPQ * 0.2), Math.round(spec.durBeats * PPQ));
    const seg = segAt(tick);
    const pc = resolveDegreePc(seg, spec.degree);
    const shift = (spec.octaveShift ?? 0) * 12;

    // Escolhe a oitava mais próxima do centro + shift
    const rawBase = Math.round((center + shift - pc) / 12) * 12 + pc;
    const midi = enforceTessitura(block.channel, rawBase, role, {
      bassMode: opts?.bassMode,
      bassPresent: opts?.bassPresent,
      lhBassFallback: opts?.lhBassFallback,
    });

    const artic = spec.artic ?? 'normal';
    const normVel =
      artic === 'ghost'
        ? midiVelToNorm(Math.max(25, Math.min(45, spec.midiVel)))
        : humanizeVelocity(midiVelToNorm(spec.midiVel), tick, (opts?.salt ?? 1) + i, 0.05);
    const mv = Math.round(normVel * 127);
    const isPalmSmear =
      artic === 'palm-smear' ||
      (block.palmSmearAtBeat !== undefined && Math.abs(spec.beatOffset - block.palmSmearAtBeat) < 0.01);

    out.push({
      tick,
      dur,
      midi,
      vel: normVel,
      midiVel: mv,
      channel: block.channel,
      artic,
      isBandHit: mod(tick, barLen) === 0,
      palmSmear: isPalmSmear,
    });

    if (spec.stackSemis?.length) {
      for (const semi of spec.stackSemis) {
        const stacked = enforceTessitura(block.channel, midi + semi, role, {
          bassMode: opts?.bassMode,
          bassPresent: opts?.bassPresent,
          lhBassFallback: opts?.lhBassFallback,
        });
        if (stacked !== midi) {
          out.push({
            tick,
            dur,
            midi: stacked,
            vel: Math.max(0.15, normVel * 0.92),
            midiVel: Math.round(Math.max(0.15, normVel * 0.92) * 127),
            channel: block.channel,
            artic,
            isBandHit: mod(tick, barLen) === 0,
          });
        }
      }
    }
  }

  // Aplica a gramática melódica real de jazz para solos dos 3 sopros (Trombone, Sax Tenor, Trompete)
  if (
    block.style === 'jazz' &&
    block.kind !== 'anacrusis-1beat' &&
    (block.channel === 'trumpet' || block.channel === 'trombone' || block.channel === 'sax')
  ) {
    const inst = block.channel;
    const grammarInput: GrammarNote[] = out.map(n => ({
      tick: n.tick,
      dur: n.dur,
      midi: n.midi,
      vel: n.vel,
      midiVel: n.midiVel,
      inst,
      artic: (n.artic === 'slap' || n.artic === 'double-stop' || n.artic === 'palm-smear' || n.artic === 'passing-chord'
        ? 'normal'
        : n.artic) as HornArtic,
    }));
    const refined = applyHornMelodicGrammar(grammarInput, inst, {
      segs,
      startTick,
      bars: block.bars,
      meter,
      role,
      seed: opts?.salt ?? 1,
      prevStartBeat: opts?.prevStartBeat,
    });
    const realizedRefined: RealizedBlockNote[] = refined.map(n => ({
      tick: n.tick,
      dur: n.dur,
      midi: n.midi,
      vel: n.vel,
      midiVel: n.midiVel,
      channel: inst,
      artic: n.artic,
      slideToMidi: n.slideToMidi,
      isBandHit: mod(n.tick, barLen) === 0,
    }));
    return enforceWindBreathing(realizedRefined, block.channel, bpm, meter);
  }

  return enforceWindBreathing(out, block.channel, bpm, meter);
}
