// Repertório 100% original do Clube de Jazz (4 temas clássicos de estudo) + gerador de banda de quinteto:
// - Bateria de jazz (ride swing, chimbal 2 e 4, bumbo feathering, caixa conversando nos contratempos)
// - Piano comping (voicings abertos sem invadir o grave do baixo, >= F3)
// - Trompete (aberto ou surdina Harmon) e Sax alternando solos por chorus com pausas naturais e articulações humanas
// - Trombone fazendo a "cola" harmônica nos médios-graves (3ª e 7ª) sem brigar com o solista
// - Guia de baixo opcional (mudo por padrão no Clube de Jazz para deixar o espaço 100% livre ao aluno)
import { Meter, PPQ, Segment, barTicks, chordTone, fifth, mod, parseKey, pcOf, progression, segments, seventhOrSixth, third } from '../core/music';
import { Note, generateLine } from '../core/generator';
import type { DrumHit, KeyNote } from '../core/backing';
import type { TradingParticipant } from '../core/spotlightEngine';
import type { BandChannelId } from '../core/instrumentEngine';
import type { PianoRollTrackMap } from '../core/pianoRoll';
import { midiVelToNorm } from '../core/instrumentEngine';
import { isTrumpetScoopAllowed } from '../core/hornArticulation';
import { resolveGuideToneStep } from '../core/melodicGrammar';

export type HornInst = 'trumpet' | 'sax' | 'trombone';
export type HornArtic =
  | 'normal'
  | 'scoop'
  | 'slide'
  | 'slide_to'
  | 'fall'
  | 'doit'
  | 'rip'
  | 'swell'
  | 'fp_swell'
  | 'staccato'
  | 'marcato'
  | 'ghost'
  | 'vib_late';
export type HornRole = 'solo' | 'glue' | 'trading';
export type HornBackgroundMode = 'PAD' | 'PUNCH' | 'RIFF';

export interface HornEvent {
  tick: number;
  dur: number;
  midi: number;
  vel: number;
  inst: HornInst;
  artic: HornArtic;
  role: HornRole;
  bar: number;
  chord: string;
  /** Alvo MIDI de slide contínuo (`slide_to`) no Trombone — validado fisicamente por `isValidTromboneSlide`. */
  slideToMidi?: number;
  /** Modelo coerente de background (`PAD` | `PUNCH` | `RIFF`) quando `role === 'glue'`. */
  bgMode?: HornBackgroundMode;
}

export interface JazzTheme {
  id: string;
  title: string;
  subtitle: string;
  key: string;
  bpm: number;
  swing: number;
  meter: Meter;
  chart: string;
  bars: number;
  tip: string;
  style?: 'jazz' | 'gospel';
  custom?: boolean;
  /** Mapa opcional de solista por compasso (0-indexado) editado diretamente na Grade do Clube de Jazz. */
  soloMap?: Record<number, TradingParticipant>;
  /** Acompanhamento personalizado por compasso (quando ausente = "Manter o básico"). */
  soloAccompMap?: Record<number, BandChannelId[]>;
  /** Notas editadas no Piano Roll (Nível 4) por canal — têm prioridade no playback quando presentes. */
  pianoRollNotes?: PianoRollTrackMap;
}

const M44: Meter = { num: 4, den: 4 };

export const JAZZ_THEMES: JazzTheme[] = [
  {
    id: 'jazz-blues-f',
    title: 'Blues de Jazz em F',
    subtitle: '12 compassos · Cadência clássica com turnaround ii–V',
    key: 'F',
    bpm: 116,
    swing: 0.65,
    meter: M44,
    bars: 12,
    chart: 'F7 | Bb7 | F7 | Cm7 F7 | Bb7 | Bdim7 | F7 | D7 | Gm7 | C7 | F7 D7 | Gm7 C7',
    tip: 'Crave a fundamental no tempo 1 (especialmente na chegada em B♭7 no compasso 5 e Gm7 no compasso 9) e deixe o walking respirar com o prato.',
  },
  {
    id: 'standard-iivi-c',
    title: 'Standard ii–V–I em C',
    subtitle: '16 compassos · Progressão de clube com modulação passageira para o IV',
    key: 'C',
    bpm: 122,
    swing: 0.64,
    meter: M44,
    bars: 16,
    chart: 'Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | C7 | Fmaj7 | Fm7 | Em7 | A7 | Dm7 | G7 | Cmaj7 A7 | Dm7 G7',
    tip: 'Observe a virada C7 → Fmaj7 → Fm7 → Em7 nos compassos 8–11: ótimo trecho para aproximações cromáticas descendentes.',
  },
  {
    id: 'modal-dm',
    title: 'Jazz Modal em Dm',
    subtitle: '16 compassos · Forma AABA dórica subindo meio tom na ponte (E♭m7)',
    key: 'Dm',
    bpm: 112,
    swing: 0.64,
    meter: M44,
    bars: 16,
    chart: 'Dm7 | % | % | % | Dm7 | % | % | % | Ebm7 | % | % | % | Dm7 | % | Dm7 | A7',
    tip: 'Com 8 compassos no mesmo acorde (Dm7), construa arco melódico no seu walking e sinta o salto de meio tom para E♭m7 no compasso 9!',
  },
  {
    id: 'rhythm-changes-bb',
    title: 'Rhythm Changes (Estudo em B♭)',
    subtitle: '16 compassos · Turnarounds ágeis + ponte de dominantes no ciclo das quintas',
    key: 'Bb',
    bpm: 132,
    swing: 0.61,
    meter: M44,
    bars: 16,
    chart: 'Bbmaj7 G7 | Cm7 F7 | Bbmaj7 G7 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Edim7 | Bbmaj7 F7 | Bbmaj7 | D7 | % | G7 | % | C7 | % | F7 | %',
    tip: 'Na seção A há 2 acordes por compasso (use fundamental + aproximação); na ponte (compassos 9–16) cada dominante dura 2 compassos inteiros.',
  },
];

export function themeSegments(theme: JazzTheme): Segment[] {
  const { events, bars } = progression(theme.chart, theme.meter);
  return segments(events, bars, theme.meter);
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

/** Próximo acorde diferente depois do trecho `i` (a forma é circular). */
export function nextChordAfter(segs: Segment[], i: number): Segment {
  for (let k = 1; k <= segs.length; k++) {
    const s = segs[(i + k) % segs.length];
    if (s.symbol !== segs[i].symbol) return s;
  }
  return segs[i];
}

/** Dominante que resolve uma quinta abaixo num acorde menor (D7→Gm7, A7→Dm7): pede b9 e b13. */
export function resolvesToMinor(seg: Segment, next?: Segment): boolean {
  const c = seg.chord;
  return !!next && c.quality === 'maj' && c.degrees.includes('b7') &&
    next.chord.quality === 'min' && pcOf(next.chord.root) === mod(pcOf(c.root) + 5, 12);
}

/** Notas seguras (chord tones + tensões musicais sem avoid notes) para solos sobre um acorde. */
export function safeSoloPcs(seg: Segment, next?: Segment): number[] {
  const c = seg.chord;
  const root = pcOf(c.root);
  const pcs = new Set<number>(c.degrees.map(d => pcOf(chordTone(c, d))));
  // Tensões seguras conforme a qualidade (jamais avoid notes como 4ª natural em maj7/7 ou b6 em m7!)
  if (resolvesToMinor(seg, next)) {
    pcs.add(mod(root + 1, 12)); // b9
    pcs.add(mod(root + 8, 12)); // b13
  } else if (c.quality === 'maj') {
    pcs.add(mod(root + 2, 12)); // 9ª
    pcs.add(mod(root + 9, 12)); // 6ª / 13ª
  } else if (c.quality === 'min') {
    pcs.add(mod(root + 2, 12)); // 9ª
    pcs.add(mod(root + 5, 12)); // 11ª
    pcs.add(mod(root + 9, 12)); // 6ª dórica
  }
  return [...pcs];
}

/** Região do trombone: Mib3–Mi4, acima do registro do walking do aluno. */
export const BONE_RANGE: [number, number] = [51, 64];

const guidePcs = (seg: Segment) => [
  pcOf(chordTone(seg.chord, third(seg.chord))),
  pcOf(chordTone(seg.chord, seventhOrSixth(seg.chord) ?? fifth(seg.chord))),
];

/** Linha de notas-guia: a cada acorde vai para a 3ª ou 7ª mais próxima (7ª→3ª por grau conjunto). */
export function buildGuideToneLine(segs: Segment[]): number[] {
  let prev = 57;
  return segs.map(seg => {
    const options = guidePcs(seg).map(pc => nearestInRange(pc, prev, BONE_RANGE[0], BONE_RANGE[1]));
    prev = options.reduce((a, b) => (Math.abs(b - prev) < Math.abs(a - prev) ? b : a));
    return prev;
  });
}

function nearestInRange(pc: number, target: number, lo: number, hi: number): number {
  let best = -1;
  for (let m = lo; m <= hi; m++) {
    if (mod(m, 12) === pc && (best < 0 || Math.abs(m - target) < Math.abs(best - target))) best = m;
  }
  return best >= 0 ? best : target;
}

/** Trecho sem solista, em ticks: onde a caixa pode responder. */
export interface Gap { start: number; end: number }

export function soloGaps(events: HornEvent[], totalTicks: number): Gap[] {
  const out: Gap[] = [];
  let cursor = 0;
  for (const ev of events.filter(e => e.role === 'solo').sort((a, b) => a.tick - b.tick)) {
    if (ev.tick - cursor >= PPQ / 2) out.push({ start: cursor, end: ev.tick });
    cursor = Math.max(cursor, ev.tick + ev.dur);
  }
  if (totalTicks - cursor >= PPQ / 2) out.push({ start: cursor, end: totalTicks });
  return out;
}

/** Bateria de jazz humanizada: ride em swing, chimbal no 2 e 4, feathering no bumbo e caixa respondendo ao solista. */
export function buildJazzDrums(bars: number, meter: Meter, seed = 1, gaps?: Gap[]): DrumHit[] {
  const rand = prng(seed * 911 + 17);
  const out: DrumHit[] = [];
  const bar = barTicks(meter);
  const q = PPQ;
  const e = PPQ / 2;

  for (let b = 0; b < bars; b++) {
    const s = b * bar;
    for (let beat = 0; beat < 4; beat++) {
      const t = s + beat * q;
      const isBack = beat === 1 || beat === 3;
      // Ride: "ting — ting-ta-ting" com acento no 2 e 4 + microvariação de dinâmica
      out.push({ tick: t, drum: 'ride', vel: (isBack ? 0.68 : 0.54) + (rand() - 0.5) * 0.08 });
      if (isBack || rand() < 0.22) {
        out.push({ tick: t + e, drum: 'ride', vel: 0.42 + (rand() - 0.5) * 0.08 });
      }
      if (isBack) out.push({ tick: t, drum: 'hat', vel: 0.58 + (rand() - 0.5) * 0.05 });
      // Feathering: bumbo levíssimo no 1-2-3-4 (sentido mais que ouvido)
      out.push({ tick: t, drum: 'kick', vel: 0.14 + (beat === 0 ? 0.03 : 0) });
    }

    // Virada curta preparando a próxima seção de 8 compassos (ou o topo da forma)
    if (b % 8 === 7 || b === bars - 1) {
      out.push({ tick: s + 2 * q + e, drum: 'snare', vel: 0.3 });
      out.push({ tick: s + 3 * q, drum: 'snare', vel: 0.36 });
      out.push({ tick: s + 3 * q + e, drum: 'snare', vel: 0.46 });
      continue;
    }

    // Caixa nos contratempos: se o solista respira, responde dentro do espaço
    const offbeats = [0, 1, 2, 3].map(i => s + i * q + e);
    const free = gaps ? offbeats.filter(t => gaps.some(g => t >= g.start && t < g.end)) : [];
    if (free.length) {
      const first = free[Math.floor(rand() * free.length)];
      out.push({ tick: first, drum: 'snare', vel: 0.38 });
      const second = free.find(t => t > first);
      if (second !== undefined && rand() < 0.5) out.push({ tick: second, drum: 'rim', vel: 0.3 });
    } else {
      const pattern = Math.floor(rand() * 3);
      if (pattern === 0) out.push({ tick: s + q + e, drum: 'snare', vel: 0.24 });
      else if (pattern === 1) out.push({ tick: s + 3 * q + e, drum: 'rim', vel: 0.28 });
      // pattern 2: deixa o solista sozinho
    }
  }
  return out.sort((a, b) => a.tick - b.tick);
}

/** Empilha as classes de altura a partir de cada inversão possível, entre F3 e D5. */
function voicingCandidates(pcs: number[]): number[][] {
  const ordered = [...new Set(pcs)].sort((a, b) => a - b);
  const out: number[][] = [];
  for (let r = 0; r < ordered.length; r++) {
    const rot = [...ordered.slice(r), ...ordered.slice(0, r)];
    for (const base of [53, 65]) {
      const v = [base + mod(rot[0] - base, 12)];
      for (let i = 1; i < rot.length; i++) v.push(v[i - 1] + (mod(rot[i] - v[i - 1], 12) || 12));
      if (v[v.length - 1] <= 74) out.push(v);
    }
  }
  return out;
}

const voiceMotion = (a: number[], b: number[]) =>
  a.reduce((sum, m, i) => sum + Math.abs(m - b[Math.min(i, b.length - 1)]), 0);

/** Piano comping sem fundamental (3ª, 7ª, 9ª, 13ª), com condução de vozes e sempre >= F3. */
export function buildJazzPianoComping(segs: Segment[], meter: Meter, seed = 1): KeyNote[] {
  const rand = prng(seed * 613 + 7);
  const out: KeyNote[] = [];
  const q = PPQ;
  const e = PPQ / 2;
  const bar = barTicks(meter);
  let prev = [57, 60, 64];
  let lastStyle = -1;

  segs.forEach((seg, i) => {
    const c = seg.chord;
    const root = pcOf(c.root);
    const [t3, t7] = guidePcs(seg);
    const dom = c.quality === 'maj' && c.degrees.includes('b7');
    const pcs =
      c.quality === 'dim' ? [t3, pcOf(chordTone(c, fifth(c))), t7]
      : resolvesToMinor(seg, nextChordAfter(segs, i)) ? [t3, t7, mod(root + 1, 12), mod(root + 8, 12)]
      : dom ? [t3, t7, mod(root + 2, 12), mod(root + 9, 12)]
      : [t3, t7, mod(root + 2, 12)];
    // Menor movimento total a partir do acorde anterior (empate: registro central)
    const cost = (v: number[]) => voiceMotion(v, prev) + Math.abs(v[0] - 57) * 0.3;
    const voiced = voicingCandidates(pcs).reduce((a, b) => (cost(b) < cost(a) ? b : a));
    prev = voiced;

    const len = seg.end - seg.start;
    const pushChord = (tick: number, dur: number, vel: number) => {
      if (tick >= seg.end) return;
      const safeDur = Math.min(dur, seg.end - tick);
      for (const midi of voiced) out.push({ tick, dur: safeDur, midi, vel });
    };

    if (len < bar) {
      pushChord(seg.start, Math.min(q * 0.9, len), 0.42);
      if (len >= q * 1.5 && rand() < 0.65) pushChord(seg.start + q + e, e * 0.85, 0.36);
    } else {
      // Nunca repete a mesma célula rítmica em compassos seguidos
      let style = Math.floor(rand() * 4);
      if (style === lastStyle) style = (style + 1) % 4;
      lastStyle = style;
      if (style === 0) { // Charleston
        pushChord(seg.start, q * 0.85, 0.46);
        pushChord(seg.start + q + e, q * 1.1, 0.40);
      } else if (style === 1) {
        pushChord(seg.start + e, q * 1.1, 0.42);
        pushChord(seg.start + 2 * q + e, e * 0.9, 0.38);
      } else if (style === 2) {
        pushChord(seg.start + q + e, q * 1.4, 0.42);
        if (rand() < 0.5) pushChord(seg.start + 3 * q + e, e * 0.85, 0.34);
      } else { // almofada longa e discreta
        pushChord(seg.start, q * 2.6, 0.32);
      }
    }
  });
  return out.sort((a, b) => a.tick - b.tick);
}

interface Slot { at: number; dur: number; artic: HornArtic; vel: number }
const E8 = PPQ / 2;
const slot = (at: number, dur: number, artic: HornArtic, vel: number): Slot => ({ at: at * E8, dur: dur * E8, artic, vel });
/** Células de 1 compasso (posições em colcheias). Contratempos mais fortes que os tempos. */
const CELLS: Slot[][] = [
  [slot(1, 2, 'scoop', 0.8), slot(3, 1, 'ghost', 0.42), slot(4, 1, 'normal', 0.62), slot(5, 1, 'marcato', 0.9), slot(6, 1.6, 'normal', 0.66)],
  [slot(2, 3, 'swell', 0.72), slot(7, 1, 'staccato', 0.9)],
  [slot(1, 2, 'rip', 0.9), slot(4, 1, 'normal', 0.6), slot(5, 2, 'marcato', 0.86)],
  [slot(0, 1, 'normal', 0.6), slot(1, 1, 'marcato', 0.86), slot(2, 1, 'ghost', 0.4), slot(3, 1, 'normal', 0.84), slot(4, 1, 'normal', 0.62), slot(5, 1, 'normal', 0.8), slot(6, 1, 'normal', 0.6), slot(7, 1, 'staccato', 0.84)],
];
/** Fins de frase: todos terminam até o 4º tempo, deixando pelo menos 1 tempo para respirar. */
const ENDINGS: Slot[][] = [
  [slot(0, 1.6, 'normal', 0.66), slot(3, 3, 'fall', 0.82)],
  [slot(1, 1, 'marcato', 0.86), slot(2, 1, 'ghost', 0.42), slot(3, 2.6, 'doit', 0.84)],
  [slot(1, 1, 'scoop', 0.8), slot(2, 1, 'normal', 0.6), slot(3, 3, 'swell', 0.8)],
];

/**
 * Gera os sopros de um chorus:
 * - Soloista único por chorus (Trompete nos pares, Sax nos ímpares)
 * - Frases de 1 a 3 compassos, com respiração de pelo menos 1 tempo (às vezes um compasso inteiro)
 * - Linha por grau conjunto, pousando em nota do acorde nas trocas e no fim da frase
 * - Trombone na "cola": linha de notas-guia (3ª/7ª) em Mib3–Mi4
 */
export function buildJazzHorns(
  segs: Segment[],
  meter: Meter,
  chorusIndex: number,
  seed = 1,
): { soloist: 'trumpet' | 'sax'; events: HornEvent[] } {
  const soloist: 'trumpet' | 'sax' = chorusIndex % 2 === 0 ? 'trumpet' : 'sax';
  const rand = prng((seed + 1) * 1009 + chorusIndex * 313);
  const bar = barTicks(meter);
  const q = PPQ;
  const out: HornEvent[] = [];
  const [lo, hi]: [number, number] = soloist === 'trumpet' ? [62, 79] : [55, 72];
  let prev = soloist === 'trumpet' ? 69 : 62;

  const totalBars = Math.max(1, Math.round(segs[segs.length - 1].end / bar));
  const segIndexAt = (tick: number) => {
    const i = segs.findIndex(s => tick >= s.start && tick < s.end);
    return i < 0 ? segs.length - 1 : i;
  };

  const restBars = new Set<number>();
  let lastCell = -1;
  let landedSeg = -1;
  for (let b = 0; b < totalBars;) {
    const length = 1 + Math.floor(rand() * 3);
    const climb = rand() < 0.5 ? 1 : -1;
    for (let k = 0; k < length && b < totalBars; k++, b++) {
      const ending = k === length - 1 || b === totalBars - 1;
      let cell: Slot[];
      if (ending) cell = ENDINGS[Math.floor(rand() * ENDINGS.length)];
      else {
        let c = Math.floor(rand() * CELLS.length);
        if (c === lastCell) c = (c + 1) % CELLS.length;
        lastCell = c;
        cell = CELLS[c];
      }
      // Arco melódico: sobe na primeira metade da frase e volta na segunda
      const dir = k < length / 2 ? climb : -climb;

      cell.forEach((sl, n) => {
        const tick = b * bar + sl.at;
        const i = segIndexAt(tick);
        const seg = segs[i];
        const lands = i !== landedSeg || (ending && n === cell.length - 1);
        landedSeg = i;
        const pcs = lands ? guidePcs(seg) : safeSoloPcs(seg, nextChordAfter(segs, i));
        const pool: number[] = [];
        for (let m = lo; m <= hi; m++) if (pcs.includes(mod(m, 12))) pool.push(m);
        let midi: number;
        if (lands) {
          midi = pool.reduce((a, c) => (Math.abs(c - prev) < Math.abs(a - prev) ? c : a));
        } else {
          let way = dir;
          let ahead = pool.filter(m => (m - prev) * way > 0);
          if (!ahead.length) { way = -way; ahead = pool.filter(m => (m - prev) * way > 0); }
          ahead.sort((a, c) => Math.abs(a - prev) - Math.abs(c - prev));
          midi = ahead[Math.min(ahead.length - 1, rand() < 0.75 ? 0 : 1)] ?? prev;
        }
        prev = midi;
        // Respeita restrições físicas e idiomáticas por instrumento no solo do chorus
        let artic: HornArtic = sl.artic;
        let vel = sl.vel;
        const dur = Math.min(sl.dur, Math.max(E8 * 0.6, seg.end - tick - 20));
        if (soloist === 'trumpet' && artic === 'scoop' && !isTrumpetScoopAllowed(midi)) {
          artic = 'normal';
        }
        if (soloist === 'sax') {
          if (artic === 'ghost') {
            vel = Math.min(45 / 127, Math.max(25 / 127, vel * 0.72));
          } else if (dur >= Math.round(q * 1.5) && (artic === 'normal' || artic === 'swell')) {
            artic = 'vib_late';
          }
        }
        out.push({
          tick,
          // Nunca invade o acorde seguinte
          dur,
          midi, vel, inst: soloist, artic, role: 'solo', bar: b, chord: seg.symbol,
        });
      });
    }
    // Respiração longa: um compasso inteiro de silêncio do solista
    if (b < totalBars && rand() < 0.3) { restBars.add(b); b++; }
  }

  // ---- Trombone: nota-guia nas respirações do solista e em compassos alternados ----
  const line = buildGuideToneLine(segs);
  for (let b = 0; b < totalBars; b++) {
    const rest = restBars.has(b);
    if (!rest && !(b % 2 === 1 && rand() < 0.75)) continue;
    const tick = b * bar + (rest ? E8 : 2 * q + E8);
    const i = segIndexAt(tick);
    out.push({
      tick,
      dur: Math.min(rest ? q * 1.6 : q * 1.1, Math.max(E8 * 0.7, segs[i].end - tick - 20)),
      midi: line[i],
      vel: rest ? 0.66 : 0.5,
      inst: 'trombone',
      artic: rest ? 'swell' : 'normal',
      role: 'glue',
      bar: b,
      chord: segs[i].symbol,
    });
  }

  return { soloist, events: out.sort((a, b) => a.tick - b.tick) };
}

export interface HornBackgroundOptions {
  /** Modelo coerente para o ciclo inteiro ('PAD' | 'PUNCH' | 'RIFF'). Se omitido, escolhe determinísticamente por `seed`. */
  mode?: HornBackgroundMode;
  /** Lista de sopros ativos em BACKGROUND (limitada a no máximo 2 simultâneos, exceto quando `tutti === true`). */
  activeHorns?: readonly HornInst[];
  /** Se verdadeiro (ex.: preset Naipe Cheio / Tutti), libera até os 3 sopros em fundo simultaneamente. */
  tutti?: boolean;
  /** Velocity MIDI de referência do solista (padrão 96). Fundo nunca passa de `soloistMidiVel - 15`. */
  soloistMidiVel?: number;
}

/**
 * Seleciona os sopros ativos em BACKGROUND respeitando o limite máximo de 2 simultâneos
 * (exceto quando `tutti === true`, ex.: Naipe Cheio / Tutti).
 */
export function selectBackgroundHorns(
  requested: readonly HornInst[],
  tutti = false,
): HornInst[] {
  const unique = [...new Set(requested)];
  if (tutti || unique.length <= 2) return unique;
  const priority: HornInst[] = ['trombone', 'sax', 'trumpet'];
  return priority.filter(h => unique.includes(h)).slice(0, 2);
}

/** Voicing estritamente sem fundamental (rootless): [3ª, 7ª, cor 9ª/13ª/5ª], jamais contendo a fundamental. */
function rootlessBackgroundPcs(seg: Segment, next?: Segment): [number, number, number] {
  const c = seg.chord;
  const root = pcOf(c.root);
  const [g3, g7] = guidePcs(seg);
  const pc5 = pcOf(chordTone(c, fifth(c)));
  const candidates = resolvesToMinor(seg, next)
    ? [mod(root + 8, 12), pc5, mod(root + 1, 12)]
    : [mod(root + 2, 12), mod(root + 9, 12), pc5];
  const color = candidates.find(pc => pc !== root && pc !== g3 && pc !== g7) ?? pc5;
  const safe3 = g3 === root ? mod(root + 4, 12) : g3;
  const safe7 = g7 === root ? (pc5 === root ? mod(root + 10, 12) : pc5) : g7;
  const safeColor = color === root ? mod(root + 2, 12) : color;
  return [safe3, safe7, safeColor];
}

const BG_HORN_RANGES: Record<HornInst, { min: number; max: number; anchor: number }> = {
  trombone: { min: 48, max: 64, anchor: 56 },
  sax: { min: 52, max: 69, anchor: 61 },
  trumpet: { min: 64, max: 77, anchor: 70 },
};

/**
 * Gera acompanhamento vivo (`BACKGROUND` / `role: 'glue'`) usando UM modelo coerente por ciclo:
 * - `PAD` (Guide-Tone Pads com `swell` / `fp_swell`): notas longas (2–4 tempos) caminhando por semitom entre 3ª e 7ª.
 * - `PUNCH` (Hits / Charleston): ataques curtos (`staccato`, gate ~45%) nos contratempos (1.5 e 3.5 ou Charleston 0.0 e 1.5)
 *   com antecipações harmônicas no "e" do 4 (3.5).
 * - `RIFF` (Count Basie / Blues): motivo curto de 2 compassos adaptado ao acorde (`5 → 5 → b7 → 3 → 5`),
 *   `>= 45%` de silêncio e "Regra do Três" (variação de remate na 3ª/4ª repetição).
 *
 * Regras globais:
 * - Máximo 2 sopros ativos simultaneamente em fundo (exceto `Naipe Cheio / Tutti`).
 * - `velocity` sempre `<= solista - 15` (MIDI).
 * - Voicings estritamente sem fundamental (rootless).
 */
export function buildHornBackgroundComping(
  segs: Segment[],
  meter: Meter,
  seed = 1,
  opts: HornBackgroundOptions = {},
): HornEvent[] {
  const rand = prng((seed + 5) * 1217 + 41);
  const barLen = barTicks(meter);
  const q = PPQ;
  const e = PPQ / 2;
  const totalTicks = segs[segs.length - 1]?.end ?? barLen;
  const totalBars = Math.max(1, Math.round(totalTicks / barLen));

  const modes: readonly HornBackgroundMode[] = ['PAD', 'PUNCH', 'RIFF'];
  const mode: HornBackgroundMode = opts.mode ?? modes[mod(Math.abs(seed) - 1, 3)];
  const activeHorns: HornInst[] = opts.activeHorns
    ? selectBackgroundHorns(opts.activeHorns, !!opts.tutti)
    : opts.tutti === false
      ? ['trombone', 'sax']
      : ['trombone', 'sax', 'trumpet'];

  const soloistMidiVel = opts.soloistMidiVel ?? 96;
  const maxBgMidiVel = Math.max(40, soloistMidiVel - 15);
  const bgVel = (targetMidiVel: number): number => {
    const jittered = Math.round(targetMidiVel + (rand() - 0.5) * 12);
    const clamped = Math.max(38, Math.min(maxBgMidiVel, jittered));
    return midiVelToNorm(clamped);
  };

  const segIndexAt = (tick: number) => {
    const local = mod(tick, totalTicks);
    const i = segs.findIndex(s => local >= s.start && local < s.end);
    return i < 0 ? segs.length - 1 : i;
  };
  const segAt = (tick: number) => segs[segIndexAt(tick)];

  const out: HornEvent[] = [];

  if (mode === 'PAD') {
    // 1. PAD: Guide-Tone Pads longos (2–4 tempos) caminhando por semitom entre 3ª e 7ª com swell / fp_swell
    const prevMidiByInst: Record<HornInst, number> = {
      trombone: BG_HORN_RANGES.trombone.anchor,
      sax: BG_HORN_RANGES.sax.anchor,
      trumpet: BG_HORN_RANGES.trumpet.anchor,
    };

    for (let b = 0; b < totalBars; b++) {
      const barStart = b * barLen;
      // Percorre cada segmento harmônico dentro do compasso (1 acorde = 4 tempos; 2 acordes = 2 tempos cada)
      const barSegs = segs.filter(s => s.start < barStart + barLen && s.end > barStart);
      const chunks = barSegs.length
        ? barSegs.map(s => ({
            start: Math.max(barStart, s.start),
            end: Math.min(barStart + barLen, s.end),
            seg: s,
          }))
        : [{ start: barStart, end: barStart + barLen, seg: segAt(barStart) }];

      chunks.forEach((chunk, cIdx) => {
        const idx = segs.indexOf(chunk.seg);
        const prevSeg = segs[mod(idx - 1, segs.length)];
        const nextSeg = nextChordAfter(segs, Math.max(0, idx));
        const [g3, g7, color] = rootlessBackgroundPcs(chunk.seg, nextSeg);
        const span = chunk.end - chunk.start;
        // Duração de 2 a 4 tempos (sem invadir o próximo acorde)
        const dur = Math.max(q * 1.8, Math.min(q * 3.85, span - 30));
        const artic: HornArtic = (b + cIdx) % 2 === 0 ? 'fp_swell' : 'swell';

        activeHorns.forEach((inst, voiceIdx) => {
          const r = BG_HORN_RANGES[inst];
          let midi: number;
          if (voiceIdx === 0) {
            // Voz 1 (ex.: Trombone): caminha por semitom nas notas-guia 3ª <-> 7ª
            const step = resolveGuideToneStep(prevSeg.chord, chunk.seg.chord, prevMidiByInst[inst], r);
            midi = step.targetMidi;
          } else if (voiceIdx === 1) {
            // Voz 2 (ex.: Sax): nota-guia complementar (evitando duplicar voz 1 quando possível)
            const targetPc = mod(prevMidiByInst.trombone, 12) === g3 ? g7 : g3;
            midi = nearestInRange(targetPc, prevMidiByInst[inst], r.min, r.max);
          } else {
            // Voz 3 (ex.: Trompete no Tutti): cor (9ª/13ª/5ª) sem fundamental
            midi = nearestInRange(color, prevMidiByInst[inst], r.min, r.max);
          }
          // Garante estritamente sem fundamental
          if (mod(midi, 12) === pcOf(chunk.seg.chord.root)) {
            midi = nearestInRange(g3, r.anchor, r.min, r.max);
          }
          prevMidiByInst[inst] = midi;

          out.push({
            tick: chunk.start,
            dur,
            midi,
            vel: bgVel(inst === 'trumpet' ? 66 : 70),
            inst,
            artic,
            role: 'glue',
            bar: b,
            chord: chunk.seg.symbol,
            bgMode: 'PAD',
          });
        });
      });
    }
  } else if (mode === 'PUNCH') {
    // 2. PUNCH: Hits curtos (staccato, gate ~45%) nos contratempos (1.5 e 3.5) ou Charleston (0.0 e 1.5),
    // com antecipações harmônicas no "e" do 4 (3.5) mirando o acorde seguinte!
    for (let b = 0; b < totalBars; b++) {
      const s = b * barLen;
      const isCharleston = b % 2 === 0;
      const slots = isCharleston
        ? [
            { off: 0, anticipate: false, baseVel: 72 },
            { off: q + e, anticipate: false, baseVel: 66 },
            { off: 3 * q + e, anticipate: true, baseVel: 74 }, // antecipação harmônica no "e" do 4 (3.5)
          ]
        : [
            { off: q + e, anticipate: false, baseVel: 68 },
            { off: 3 * q + e, anticipate: true, baseVel: 74 },
          ];

      for (const sl of slots) {
        const tick = s + sl.off;
        // Antecipação no "e" do 4 usa a harmonia do compasso seguinte (sem fundamental)
        const harmTick = sl.anticipate ? (b + 1) * barLen : tick;
        const hi = segIndexAt(harmTick);
        const hSeg = segs[hi];
        const nextSeg = nextChordAfter(segs, hi);
        const [g3, g7, color] = rootlessBackgroundPcs(hSeg, nextSeg);
        const pcsByVoice: Record<HornInst, number> = {
          trombone: g7,
          sax: g3,
          trumpet: color,
        };
        const gateDur = Math.round(q * 0.45); // staccato gate ~45%

        for (const inst of activeHorns) {
          const r = BG_HORN_RANGES[inst];
          let midi = nearestInRange(pcsByVoice[inst], r.anchor, r.min, r.max);
          if (mod(midi, 12) === pcOf(hSeg.chord.root)) {
            midi = nearestInRange(g3, r.anchor, r.min, r.max);
          }
          out.push({
            tick,
            dur: gateDur,
            midi,
            vel: bgVel(sl.baseVel - (inst === 'trumpet' ? 4 : 0)),
            inst,
            artic: 'staccato',
            role: 'glue',
            bar: b,
            chord: hSeg.symbol,
            bgMode: 'PUNCH',
          });
        }
      }
    }
  } else {
    // 3. RIFF (Count Basie / Blues): motivo curto de 2 compassos adaptado ao acorde (5 -> 5 -> b7 -> 3 -> 5)
    // com >= 45% de silêncio e "Regra do Três" (variação do remate na 3ª/4ª repetição).
    for (let b = 0; b < totalBars; b += 2) {
      const repIdx = Math.floor(b / 2);
      const isRuleOfThree = repIdx % 4 === 2 || repIdx % 4 === 3;
      const cycleStart = b * barLen;
      const cycleEnd = Math.min(totalTicks, (b + 2) * barLen);

      // Motivo base (5 -> 5 -> b7 -> 3 -> 5) ocupa ~3.15 tempos de 8 tempos (> 60% de silêncio, >= 45% garantido!)
      // Na 3ª/4ª repetição (Regra do Três), varia o remate rítmico e melódico (5 -> 5 -> b7 -> 9/13 -> 3 com marcato/fall)
      const motifSlots: {
        beatOff: number;
        durBeats: number;
        deg: '5' | 'b7' | '3' | 'color';
        artic: HornArtic;
        vel: number;
      }[] = !isRuleOfThree
        ? [
            { beatOff: 0.5, durBeats: 0.45, deg: '5', artic: 'staccato', vel: 66 },
            { beatOff: 1.0, durBeats: 0.45, deg: '5', artic: 'normal', vel: 62 },
            { beatOff: 1.5, durBeats: 0.5, deg: 'b7', artic: 'marcato', vel: 74 },
            { beatOff: 2.5, durBeats: 0.5, deg: '3', artic: 'scoop', vel: 68 },
            { beatOff: 3.0, durBeats: 0.85, deg: '5', artic: 'normal', vel: 70 },
          ]
        : repIdx % 4 === 2
          ? [
              { beatOff: 0.5, durBeats: 0.45, deg: '5', artic: 'staccato', vel: 66 },
              { beatOff: 1.0, durBeats: 0.45, deg: '5', artic: 'normal', vel: 64 },
              { beatOff: 1.5, durBeats: 0.5, deg: 'b7', artic: 'marcato', vel: 74 },
              { beatOff: 2.5, durBeats: 0.45, deg: 'color', artic: 'staccato', vel: 76 },
              { beatOff: 3.5, durBeats: 0.9, deg: '3', artic: 'fall', vel: 72 },
            ]
          : [
              { beatOff: 0.5, durBeats: 0.45, deg: '5', artic: 'staccato', vel: 64 },
              { beatOff: 1.5, durBeats: 0.5, deg: 'b7', artic: 'marcato', vel: 72 },
              { beatOff: 2.0, durBeats: 0.5, deg: '3', artic: 'normal', vel: 68 },
              { beatOff: 3.0, durBeats: 0.45, deg: 'color', artic: 'marcato', vel: 76 },
              { beatOff: 3.5, durBeats: 0.95, deg: '5', artic: 'doit', vel: 74 },
            ];

      for (const sl of motifSlots) {
        const tick = cycleStart + Math.round(sl.beatOff * q);
        if (tick >= cycleEnd) continue;
        const si = segIndexAt(tick);
        const seg = segs[si];
        const nextSeg = nextChordAfter(segs, si);
        const root = pcOf(seg.chord.root);
        const [g3, g7, color] = rootlessBackgroundPcs(seg, nextSeg);
        const pc5 = pcOf(chordTone(seg.chord, fifth(seg.chord)));

        const leadPc =
          sl.deg === '5' ? pc5
          : sl.deg === 'b7' ? g7
          : sl.deg === '3' ? g3
          : color;
        const harmLowerPc = leadPc === g3 ? g7 : g3;
        const harmUpperPc = leadPc === color ? g3 : color;

        const pcForInst: Record<HornInst, number> = {
          sax: leadPc,
          trombone: harmLowerPc,
          trumpet: harmUpperPc,
        };
        const dur = Math.min(Math.round(sl.durBeats * q), Math.max(Math.round(e * 0.6), cycleEnd - tick - 20));

        for (const inst of activeHorns) {
          const r = BG_HORN_RANGES[inst];
          let midi = nearestInRange(pcForInst[inst], r.anchor, r.min, r.max);
          if (mod(midi, 12) === root) {
            midi = nearestInRange(g3, r.anchor, r.min, r.max);
          }
          let artic = sl.artic;
          if (inst === 'trumpet' && artic === 'scoop' && !isTrumpetScoopAllowed(midi)) {
            artic = 'normal';
          }
          out.push({
            tick,
            dur,
            midi,
            vel: bgVel(sl.vel - (inst === 'trumpet' ? 3 : 0)),
            inst,
            artic,
            role: 'glue',
            bar: Math.floor(tick / barLen),
            chord: seg.symbol,
            bgMode: 'RIFF',
          });
        }
      }
    }
  }

  return out.sort((a, b) => a.tick - b.tick);
}

/** Gera a linha de baixo de referência (walking bass) para quem ligar o botão opcional "Ouvir guia de baixo". */
export function buildOptionalJazzBassGuide(theme: JazzTheme, seed = 1): Note[] {
  const segs = themeSegments(theme);
  return generateLine(segs, {
    meter: theme.meter,
    key: parseKey(theme.key),
    version: theme.style === 'gospel' ? 'groove' : 'walking',
    seed,
  });
}

// =========================================================================
// REPERTÓRIO E GERADORES GOSPEL / PENTECOSTAL (VAMP, SHOUT, ADORAÇÃO)
// =========================================================================

export const GOSPEL_THEMES: JazzTheme[] = [
  {
    id: 'gospel-vamp-c',
    title: 'Vamp Gospel em C',
    subtitle: '8 compassos · Ciclo pentecostal I–IV–V–vi ideal para "Passa a Bola"',
    key: 'C',
    bpm: 112,
    swing: 0.5,
    meter: M44,
    bars: 8,
    chart: 'C7 | F7 | G7 | Am7 | F7 | G7 | Em7 A7 | Dm7 G7',
    tip: 'Sinta o backbeat forte no 2 e 4 e use "Passar a Bola" para revezar Órgão, Bateria Tribal, Guitarra, Baixo e Shout!',
    style: 'gospel',
  },
  {
    id: 'gospel-shout-ab',
    title: 'Shout / Praise Break em A♭',
    subtitle: '8 compassos · Vamp de clímax com walk-up cromático e punches de metais',
    key: 'Ab',
    bpm: 124,
    swing: 0.5,
    meter: M44,
    bars: 8,
    chart: 'Ab7 | % | Db7 | Ddim7 | Ab7 | F7 | Bbm7 | Eb7',
    tip: 'No Praise Break o baixo e o bumbo trabalham juntos em síncopes curtas; prepare a virada no compasso 4 e no 8.',
    style: 'gospel',
  },
  {
    id: 'gospel-altar-eb',
    title: 'Oração / Altar em E♭',
    subtitle: '8 compassos · Harmonia aberta de culto com acordes de passagem',
    key: 'Eb',
    bpm: 74,
    swing: 0.5,
    meter: M44,
    bars: 8,
    chart: 'Ebmaj7 | Abmaj7 | Cm7 | Bb7 | Abmaj7 | Fm7 | Eb/G Ab | Bb7',
    tip: 'Explore o preset "Oração / Altar" com órgão suave em Leslie lento e suba gradualmente até "Gospel Groove" e "Shout".',
    style: 'gospel',
  },
];

/** Comping de teclado/órgão Gospel (sempre >= MIDI 52 quando baixo está presente; acordes encorpados e stabs). */
export function buildGospelKeysComping(segs: Segment[], meter: Meter, seed = 1, shout = false): KeyNote[] {
  const rand = prng(seed * 521 + 19);
  const out: KeyNote[] = [];
  const barLen = barTicks(meter);
  const q = PPQ;
  const e = PPQ / 2;

  for (const seg of segs) {
    const c = seg.chord;
    const root = pcOf(c.root);
    const [t3, t7] = guidePcs(seg);
    const pcs = [root, t3, pcOf(chordTone(c, fifth(c))), t7];
    const voiced: number[] = [];
    let cursor = 55;
    for (const pc of [...new Set(pcs)]) {
      let m = cursor + mod(pc - cursor, 12);
      if (m < 52) m += 12;
      if (m > 72) m -= 12;
      voiced.push(Math.max(52, Math.min(72, m)));
      cursor = voiced[voiced.length - 1] + 2;
    }

    const push = (tick: number, dur: number, vel: number) => {
      if (tick >= seg.end) return;
      const safeDur = Math.min(dur, seg.end - tick);
      for (const midi of voiced) {
        out.push({ tick, dur: safeDur, midi, vel: Math.max(0.18, Math.min(0.95, vel + (rand() - 0.5) * 0.06)) });
      }
    };

    for (let t = seg.start; t < seg.end; t += barLen) {
      if (shout) {
        push(t, q * 0.85, 0.72);
        push(t + q + e, q * 0.65, 0.66);
        push(t + 2 * q + e, q * 0.55, 0.64);
        push(t + 3 * q + e, q * 0.45, 0.7);
      } else {
        push(t, q * 1.75, 0.56);
        push(t + 2 * q, q * 0.9, 0.52);
        push(t + 3 * q + e, e * 0.85, 0.58);
      }
    }
  }
  return out.sort((a, b) => a.tick - b.tick);
}

/** Punches de metais (Trompete, Sax Tenor e Trombone) para Shout / Clímax Gospel. */
export function buildGospelHornPunches(segs: Segment[], meter: Meter, seed = 1): HornEvent[] {
  const rand = prng(seed * 809 + 13);
  const out: HornEvent[] = [];
  const barLen = barTicks(meter);
  const q = PPQ;
  const e = PPQ / 2;
  const totalBars = Math.max(1, Math.round(segs[segs.length - 1].end / barLen));

  const segAt = (tick: number) => segs.find(s => tick >= s.start && tick < s.end) ?? segs[0];

  for (let b = 0; b < totalBars; b++) {
    const s = b * barLen;
    // Punches característicos de shout no beat 1, no "e" do 2 e no "e" do 4
    const slots = b % 2 === 0
      ? [{ off: 0, dur: q * 0.55, artic: 'marcato' as const }, { off: q + e, dur: q * 0.45, artic: 'staccato' as const }]
      : [{ off: 2 * q + e, dur: q * 0.5, artic: 'marcato' as const }, { off: 3 * q + e, dur: q * 0.45, artic: 'doit' as const }];

    for (const sl of slots) {
      const tick = s + sl.off;
      const seg = segAt(tick);
      const root = pcOf(seg.chord.root);
      const [t3, t7] = guidePcs(seg);
      const t5 = pcOf(chordTone(seg.chord, fifth(seg.chord)));
      const tptMidi = nearestInRange(root, 72, 60, 79);
      const saxMidi = nearestInRange(t3, 62, 48, 72);
      const tbnMidi = nearestInRange(t7 === t3 ? t5 : t7, 55, 45, 65);
      const dur = Math.min(sl.dur, Math.max(e * 0.6, seg.end - tick - 20));
      const baseVel = 0.8 + (rand() - 0.5) * 0.08;

      out.push(
        { tick, dur, midi: tptMidi, vel: baseVel, inst: 'trumpet', artic: sl.artic, role: 'glue', bar: b, chord: seg.symbol },
        { tick, dur, midi: saxMidi, vel: baseVel * 0.92, inst: 'sax', artic: sl.artic, role: 'glue', bar: b, chord: seg.symbol },
        { tick, dur, midi: tbnMidi, vel: baseVel * 0.9, inst: 'trombone', artic: sl.artic, role: 'glue', bar: b, chord: seg.symbol },
      );
    }
  }

  return out.sort((a, b) => a.tick - b.tick);
}
