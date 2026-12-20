// Motor de Gramática Melódica de Jazz (Regras Musicais Reais para Trombone, Sax Tenor e Trompete)
// 1. Esqueleto de Notas-Guia (3ª e 7ª) com resolução por semitom (C->B, F->E, Eb->D, A->Ab)
// 2. Enclosures (acima diatônico + abaixo cromático -> alvo) em ~1/3 dos pousos em notas-guia
// 3. Alinhamento Bebop (Barry Harris / David Baker): >= 80% dos tempos fortes em notas do acorde/cores (9, 13)
// 4. Fim da "Síndrome do Tempo 1": >= 50% fora do beat 0.0 (0.5, 1.5, 3.5) e nunca duas frases seguidas no mesmo início
// 5. Desenvolvimento Motívico + Respiração: <= 5 notas seguidas por grau conjunto na mesma direção, >= 20% silêncio
//    em blocos de 4 compassos e última nota em tempo forte = nota do acorde (1, 3, 5, 7) com dur >= 1.0 tempo + pausa
// 6. Identidade física por instrumento: Trombone (slide validado, frases cantáveis >= 35% longas, saltos 4ª/5ª/6ª),
//    Sax Tenor (colcheias swingadas, arpejos 3-5-7-9, blues b3->3, 10–20% ghost notes vel 25–45, vib_late >= 1.5 tempo),
//    Trompete (motivos 2–4 notas, notas repetidas com contraste vel >= 10, scoop >= E4, fall no fim).
import {
  Chord,
  Meter,
  PPQ,
  Segment,
  barTicks,
  chordTone,
  fifth,
  mod,
  pcOf,
  seventhOrSixth,
  third,
} from './music';
import {
  ChannelRole,
  MidiRange,
  clampMidiToRange,
  enforceTessitura,
  humanizeVelocity,
  midiVelToNorm,
  tessituraFor,
} from './instrumentEngine';
import {
  TRUMPET_MIN_SCOOP_MIDI,
  isTrumpetScoopAllowed,
  isValidTromboneSlide,
} from './hornArticulation';
import type { HornArtic, HornInst } from '../data/jazzClub';

export { isValidTromboneSlide, isTrumpetScoopAllowed, TRUMPET_MIN_SCOOP_MIDI };

export interface GrammarNote {
  tick: number;
  dur: number;
  midi: number;
  vel: number;
  midiVel: number;
  inst: HornInst;
  artic: HornArtic;
  slideToMidi?: number;
  isEnclosure?: boolean;
  isGuideLanding?: boolean;
}

function seededRand(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================================
// 1. HARMONIA: NOTAS-GUIA, ESCALA DO ACORDE, BEBOP E ENCLOSURES
// =========================================================================

/** Retorna [pc3ª, pc7ª (ou 6ª/5ª se ausente)] do acorde. */
export function guideTonePcs(chord: Chord): [number, number] {
  const pc3 = pcOf(chordTone(chord, third(chord)));
  const pc7 = pcOf(chordTone(chord, seventhOrSixth(chord) ?? fifth(chord)));
  return [pc3, pc7];
}

/** Classes de altura dos tons do acorde (1, 3, 5, 7/6). */
export function chordTonePcs(chord: Chord): number[] {
  const root = pcOf(chord.root);
  const [g3, g7] = guideTonePcs(chord);
  const pc5 = pcOf(chordTone(chord, fifth(chord)));
  return [...new Set([root, g3, pc5, g7])];
}

/** Dominante que resolve uma quinta abaixo em acorde menor (ex.: D7 -> Gm7, A7 -> Dm7). */
export function isDominantToMinor(seg: Segment, next?: Segment): boolean {
  const c = seg.chord;
  return (
    !!next &&
    c.quality === 'maj' &&
    c.degrees.includes('b7') &&
    next.chord.quality === 'min' &&
    pcOf(next.chord.root) === mod(pcOf(c.root) + 5, 12)
  );
}

/** Tons do acorde + cores permitidas (9, 13; ou b9, b13 em dominante -> menor; 11 em menor). */
export function chordAndColorPcs(chord: Chord, next?: Segment): number[] {
  const root = pcOf(chord.root);
  const pcs = new Set<number>(chordTonePcs(chord));
  const segMock = { start: 0, end: 1, chord, symbol: chord.symbol };
  if (isDominantToMinor(segMock, next)) {
    pcs.add(mod(root + 1, 12)); // b9
    pcs.add(mod(root + 8, 12)); // b13
  } else if (chord.quality === 'maj') {
    pcs.add(mod(root + 2, 12)); // 9
    pcs.add(mod(root + 9, 12)); // 13 / 6
  } else if (chord.quality === 'min') {
    pcs.add(mod(root + 2, 12)); // 9
    pcs.add(mod(root + 5, 12)); // 11
    pcs.add(mod(root + 9, 12)); // 13 (dórico)
  } else if (chord.quality === 'dim') {
    pcs.add(mod(root + 2, 12));
    pcs.add(mod(root + 5, 12));
  } else {
    pcs.add(mod(root + 2, 12));
    pcs.add(mod(root + 9, 12));
  }
  return [...pcs];
}

/** Escala diatônica base do acorde (Jônico, Mixolídio, Dórico, Frígio Dom. ou Diminuto). */
export function chordScalePcs(chord: Chord, next?: Segment): number[] {
  const root = pcOf(chord.root);
  const segMock = { start: 0, end: 1, chord, symbol: chord.symbol };
  let intervals: number[];
  if (chord.quality === 'min') {
    intervals = [0, 2, 3, 5, 7, 9, 10]; // Dórico
  } else if (chord.quality === 'dim') {
    intervals = [0, 2, 3, 5, 6, 8, 9, 11]; // Tom-Semitom
  } else if (chord.degrees.includes('b7')) {
    intervals = isDominantToMinor(segMock, next)
      ? [0, 1, 4, 5, 7, 8, 10] // Mixolídio b9 b13
      : [0, 2, 4, 5, 7, 9, 10]; // Mixolídio
  } else {
    intervals = [0, 2, 4, 5, 7, 9, 11]; // Jônico
  }
  return intervals.map(iv => mod(root + iv, 12));
}

export function isChordTone(midi: number, chord: Chord): boolean {
  return chordTonePcs(chord).includes(mod(midi, 12));
}

export function isChordOrColorTone(midi: number, chord: Chord, next?: Segment): boolean {
  return chordAndColorPcs(chord, next).includes(mod(midi, 12));
}

/** Nota MIDI mais próxima de `target` com a classe de altura `pc` dentro de `[range.min, range.max]`. */
export function nearestMidiWithPc(pc: number, target: number, range: MidiRange): number {
  let best = -1;
  let bestDist = Infinity;
  for (let m = range.min; m <= range.max; m++) {
    if (mod(m, 12) === mod(pc, 12)) {
      const d = Math.abs(m - target);
      if (d < bestDist) {
        bestDist = d;
        best = m;
      }
    }
  }
  return best >= 0 ? best : clampMidiToRange(target, range);
}

/**
 * Encontra a melhor resolução de nota-guia (3ª ou 7ª) de `fromChord` para `toChord`:
 * prioriza resolução por semitom (`|next - prev| === 1`, ex.: C->B em Dm7->G7, F->E em G7->Cmaj7,
 * Eb->D e A->Ab em F7->Bb7), escolhendo o par mais próximo de `anchorMidi` dentro da tessitura.
 */
export function resolveGuideToneStep(
  fromChord: Chord,
  toChord: Chord,
  anchorMidi: number,
  range: MidiRange,
): { fromMidi: number; targetMidi: number; semitones: number } {
  const fromGuides = guideTonePcs(fromChord);
  const toGuides = guideTonePcs(toChord);

  let bestFrom = nearestMidiWithPc(fromGuides[0], anchorMidi, range);
  let bestTo = nearestMidiWithPc(toGuides[0], bestFrom, range);
  let bestScore = Infinity;

  for (const fg of fromGuides) {
    const fMidi = nearestMidiWithPc(fg, anchorMidi, range);
    for (const tg of toGuides) {
      const tMidi = nearestMidiWithPc(tg, fMidi, range);
      const step = Math.abs(tMidi - fMidi);
      // Prioriza fortemente passo de 1 semitom (resolução clássica 7ª->3ª ou 3ª->7ª), depois 2, depois 0
      const stepPenalty = step === 1 ? 0 : step === 2 ? 3 : step === 0 ? 4 : step * 4;
      const anchorPenalty = Math.abs(fMidi - anchorMidi) * 0.25;
      const score = stepPenalty + anchorPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestFrom = fMidi;
        bestTo = tMidi;
      }
    }
  }
  return { fromMidi: bestFrom, targetMidi: bestTo, semitones: bestTo - bestFrom };
}

/**
 * Constrói um cercamento clássico de jazz (`enclosure`):
 * `acima diatônico` + `abaixo cromático` -> `alvo`
 * Exemplos:
 * - Alvo `B` (3ª de `G7`): `C -> Bb -> B`
 * - Alvo `E` (3ª de `Cmaj7`): `F -> Eb -> E`
 * - Alvo `D` (3ª de `Bb7`): `Eb -> Db -> D`
 */
export function buildEnclosure(
  targetMidi: number,
  chord: Chord,
  range: MidiRange,
  next?: Segment,
): [number, number, number] {
  const scale = chordScalePcs(chord, next);
  let target = clampMidiToRange(targetMidi, range);

  // Encontra o grau diatônico imediatamente acima (+1 ou +2 semitons; fallback +2)
  let aboveStep = 2;
  if (scale.includes(mod(target + 1, 12))) aboveStep = 1;
  else if (scale.includes(mod(target + 2, 12))) aboveStep = 2;

  // Se o enclosure extrapolar a tessitura, desloca o alvo uma oitava antes de montar
  if (target + aboveStep > range.max && target - 12 >= range.min + 1) {
    target -= 12;
  } else if (target - 1 < range.min && target + 12 <= range.max - aboveStep) {
    target += 12;
  }

  const above = Math.min(range.max, target + aboveStep);
  const below = Math.max(range.min, target - 1);
  return [above, below, target];
}

// =========================================================================
// 2. FIM DA "SÍNDROME DO TEMPO 1", CONTORNO E RESPIRAÇÃO
// =========================================================================

/** Posições iniciais candidatas em tempos dentro do compasso (fora do beat 0.0 >= 65% do pool). */
export const PHRASE_START_OFFSETS = [0.5, 1.5, 3.5, 1.0, 2.5, 0.0] as const;

/**
 * Escolhe a posição inicial da frase garantindo:
 * - >= 50% fora do beat 0.0 (anacruse/pickup em 0.5, 1.5, 3.5 etc.)
 * - NUNCA duas frases seguidas na mesma posição inicial (`!== prevStartBeat`).
 */
export function choosePhraseStartBeat(
  prevStartBeat: number | null,
  rand: () => number,
  inst: HornInst,
): number {
  // Pesos favorecendo entradas fora do tempo 1 (0.5, 1.5, 3.5, 1.0, 2.5)
  const weighted: number[] =
    inst === 'trumpet'
      ? [0.5, 1.5, 1.5, 3.5, 1.0, 2.5, 0.0]
      : inst === 'trombone'
        ? [0.5, 0.5, 1.5, 3.5, 1.0, 0.0]
        : [0.5, 0.5, 1.5, 3.5, 2.5, 0.0];

  const pool =
    prevStartBeat === null
      ? weighted
      : weighted.filter(b => Math.abs(b - prevStartBeat) > 0.01);
  const chosenPool = pool.length ? pool : [0.5, 1.5];
  return chosenPool[Math.floor(rand() * chosenPool.length)] ?? 0.5;
}

/**
 * Mede a fração real de silêncio/respiração `[0..1]` em uma janela `[windowStart, windowEnd]`.
 */
export function measureSilenceRatio(
  notes: readonly { tick: number; dur: number }[],
  windowStart: number,
  windowEnd: number,
): number {
  const total = Math.max(1, windowEnd - windowStart);
  const intervals = notes
    .map(n => [Math.max(windowStart, n.tick), Math.min(windowEnd, n.tick + n.dur)] as [number, number])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);

  let sounding = 0;
  let curStart = -1;
  let curEnd = -1;
  for (const [s, e] of intervals) {
    if (s > curEnd) {
      if (curEnd > curStart) sounding += curEnd - curStart;
      curStart = s;
      curEnd = e;
    } else {
      curEnd = Math.max(curEnd, e);
    }
  }
  if (curEnd > curStart) sounding += curEnd - curStart;
  return Math.max(0, 1 - sounding / total);
}

/**
 * Limita corridas escalares consecutivas na mesma direção por grau conjunto (`1..2` semitons)
 * a no máximo `maxRun` notas seguidas (padrão = 5), invertendo direção ou inserindo salto de nota do acorde.
 */
export function enforceMaxStepwiseRun<T extends { tick: number; midi: number }>(
  notes: T[],
  chordAt: (tick: number) => Chord,
  range: MidiRange,
  maxRun = 5,
): T[] {
  if (notes.length <= maxRun) return notes;
  const out = notes.map(n => ({ ...n }));
  let dir = 0;
  let run = 1;

  for (let i = 1; i < out.length; i++) {
    const diff = out[i].midi - out[i - 1].midi;
    const abs = Math.abs(diff);
    const stepDir = diff > 0 ? 1 : diff < 0 ? -1 : 0;

    if (stepDir !== 0 && abs <= 2 && (dir === 0 || stepDir === dir)) {
      dir = stepDir;
      run++;
      if (run > maxRun) {
        // Quebra o movimento escalar monótono: inverte direção para uma nota do acorde (salto de 3ª/4ª/5ª)
        const chord = chordAt(out[i].tick);
        const pcs = chordTonePcs(chord);
        const reverseTarget = out[i - 1].midi - dir * 4;
        let candidate = nearestMidiWithPc(pcs[0], reverseTarget, range);
        for (const pc of pcs) {
          const m = nearestMidiWithPc(pc, reverseTarget, range);
          if ((m - out[i - 1].midi) * dir < 0 && Math.abs(m - reverseTarget) < Math.abs(candidate - reverseTarget)) {
            candidate = m;
          }
        }
        out[i].midi = clampMidiToRange(candidate, range);
        dir = out[i].midi > out[i - 1].midi ? 1 : out[i].midi < out[i - 1].midi ? -1 : 0;
        run = 1;
      }
    } else {
      dir = abs <= 2 ? stepDir : 0;
      run = 1;
    }
  }
  return out;
}

// =========================================================================
// 3. PÓS-PROCESSADOR GRAMATICAL PARA BLOCOS REALIZADOS DOS 3 SOPROS
// =========================================================================

export interface RefineHornOptions {
  segs: Segment[];
  startTick: number;
  bars: number;
  meter: Meter;
  role: ChannelRole;
  seed?: number;
  prevStartBeat?: number | null;
}

/**
 * Aplica todas as regras de gramática melódica e restrições físicas de cada sopro
 * sobre uma sequência de notas realizadas (`GrammarNote[]`).
 */
export function applyHornMelodicGrammar(
  rawNotes: GrammarNote[],
  inst: HornInst,
  opts: RefineHornOptions,
): GrammarNote[] {
  if (rawNotes.length === 0) return [];
  const { segs, startTick, bars, meter, role } = opts;
  const rand = seededRand((opts.seed ?? 1) * 1973 + (inst === 'trumpet' ? 11 : inst === 'trombone' ? 23 : 37));
  const barLen = barTicks(meter);
  const blockEnd = startTick + bars * barLen;
  const totalFormTicks = segs.length ? segs[segs.length - 1].end : barLen;
  const range = tessituraFor(inst, role);

  const segIndexAt = (absTick: number): number => {
    const local = mod(absTick, totalFormTicks);
    const idx = segs.findIndex(s => local >= s.start && local < s.end);
    return idx < 0 ? 0 : idx;
  };
  const segAt = (absTick: number): Segment => segs[segIndexAt(absTick)];
  const nextSegAt = (absTick: number): Segment => {
    const idx = segIndexAt(absTick);
    return segs[(idx + 1) % segs.length] ?? segs[idx];
  };

  let notes = rawNotes
    .filter(n => n.tick >= startTick && n.tick < blockEnd)
    .sort((a, b) => a.tick - b.tick)
    .map(n => ({ ...n, midi: clampMidiToRange(n.midi, range) }));

  if (notes.length === 0) return [];

  // 1) Fim da "Síndrome do Tempo 1": se começar na mesma posição da frase anterior, desloca o início
  if (opts.prevStartBeat !== undefined && opts.prevStartBeat !== null) {
    const firstBeatInBar = mod(notes[0].tick - startTick, barLen) / PPQ;
    if (Math.abs(firstBeatInBar - opts.prevStartBeat) < 0.05) {
      const targetBeat = choosePhraseStartBeat(opts.prevStartBeat, rand, inst);
      const deltaTicks = Math.round((targetBeat - firstBeatInBar) * PPQ);
      // Desloca apenas a 1ª nota se couber sem colidir com a 2ª
      const secondTick = notes[1]?.tick ?? blockEnd;
      const shiftedTick = notes[0].tick + deltaTicks;
      if (shiftedTick >= startTick && shiftedTick + Math.round(PPQ * 0.35) <= secondTick) {
        notes[0].tick = shiftedTick;
        notes[0].dur = Math.min(notes[0].dur, Math.max(Math.round(PPQ * 0.35), secondTick - shiftedTick - 20));
      }
    }
  }

  // 2) Esqueleto de Notas-Guia nas trocas de acorde (tempo forte ou antecipação em 0.5 tempo) + Enclosures em ~1/3 dos pousos
  let lastSegIdx = -1;
  let guideLandingCount = 0;
  for (let i = 0; i < notes.length; i++) {
    const cur = notes[i];
    const sIdx = segIndexAt(cur.tick);
    const seg = segs[sIdx];
    const nextSeg = nextSegAt(cur.tick);
    const isStrongBeat = mod(cur.tick - startTick, PPQ) === 0;
    const isAnticipation =
      mod(cur.tick - startTick, PPQ) === PPQ / 2 &&
      segIndexAt(cur.tick + PPQ / 2) !== sIdx &&
      (!notes[i + 1] || notes[i + 1].tick > cur.tick + PPQ / 2);

    if (isAnticipation) {
      // Antecipação harmônica de 0.5 tempo resolvendo por semitom para a nota-guia do acorde seguinte
      const targetSeg = segs[segIndexAt(cur.tick + PPQ / 2)];
      const prevMidi = i > 0 ? notes[i - 1].midi : cur.midi;
      const res = resolveGuideToneStep(seg.chord, targetSeg.chord, prevMidi, range);
      cur.midi = res.targetMidi;
      cur.isGuideLanding = true;
      guideLandingCount++;
      lastSegIdx = segIndexAt(cur.tick + PPQ / 2);
      continue;
    }

    if (sIdx !== lastSegIdx && lastSegIdx >= 0) {
      const prevSeg = segs[lastSegIdx];
      const prevMidi = i > 0 ? notes[i - 1].midi : Math.round((range.min + range.max) / 2);
      const res = resolveGuideToneStep(prevSeg.chord, seg.chord, prevMidi, range);

      // Pousa na nota-guia resolvida por semitom no primeiro ataque do novo acorde (tempo forte ou próximo)
      if (isStrongBeat || Math.abs(res.semitones) === 1) {
        cur.midi = res.targetMidi;
        cur.isGuideLanding = true;
        guideLandingCount++;

        // ~1/3 dos pousos em nota-guia recebem enclosure (acima diatônico + abaixo cromático -> alvo)
        // se houver 2 notas curtas imediatamente anteriores disponíveis
        if (guideLandingCount % 3 === 1 && i >= 2) {
          const nPrev2 = notes[i - 2];
          const nPrev1 = notes[i - 1];
          const gap1 = cur.tick - nPrev1.tick;
          const gap2 = nPrev1.tick - nPrev2.tick;
          if (gap1 <= PPQ && gap2 <= PPQ && !nPrev1.isGuideLanding) {
            const [above, below, target] = buildEnclosure(cur.midi, seg.chord, range, nextSeg);
            nPrev2.midi = above;
            nPrev2.isEnclosure = true;
            nPrev1.midi = below;
            nPrev1.isEnclosure = true;
            cur.midi = target;
          }
        }
      }
    } else if (isStrongBeat && !cur.isEnclosure) {
      // 3) Alinhamento Bebop (Barry Harris / David Baker): tempos fortes em notas do acorde ou cores (9, 13)
      if (!isChordOrColorTone(cur.midi, seg.chord, nextSeg)) {
        const pool = chordAndColorPcs(seg.chord, nextSeg);
        let best = nearestMidiWithPc(pool[0], cur.midi, range);
        for (const pc of pool) {
          const m = nearestMidiWithPc(pc, cur.midi, range);
          if (Math.abs(m - cur.midi) < Math.abs(best - cur.midi)) best = m;
        }
        cur.midi = best;
      }
    }
    lastSegIdx = sIdx;
  }

  // Garante que >= 80% das notas em tempos fortes estejam em notas do acorde ou cores (9, 13)
  const strongBeats = notes.filter(n => mod(n.tick - startTick, PPQ) === 0);
  if (strongBeats.length > 0) {
    const aligned = strongBeats.filter(n => isChordOrColorTone(n.midi, segAt(n.tick).chord, nextSegAt(n.tick)));
    if (aligned.length / strongBeats.length < 0.8) {
      for (const n of strongBeats) {
        const seg = segAt(n.tick);
        const nxt = nextSegAt(n.tick);
        if (!isChordOrColorTone(n.midi, seg.chord, nxt)) {
          const pool = chordAndColorPcs(seg.chord, nxt);
          let best = nearestMidiWithPc(pool[0], n.midi, range);
          for (const pc of pool) {
            const m = nearestMidiWithPc(pc, n.midi, range);
            if (Math.abs(m - n.midi) < Math.abs(best - n.midi)) best = m;
          }
          n.midi = best;
        }
      }
    }
  }

  // 4) Limite de contorno: no máximo 5 notas seguidas na mesma direção por grau conjunto
  notes = enforceMaxStepwiseRun(notes, t => segAt(t).chord, range, 5);

  // 5) Última nota em tempo forte sempre nota do acorde (1, 3, 5, 7) com duração >= 1.0 tempo seguida de pausa
  const last = notes[notes.length - 1];
  const lastOffset = last.tick - startTick;
  const maxAllowedEnd = blockEnd - PPQ / 2; // garante pausa >= colcheia no fim
  if (mod(lastOffset, PPQ) !== 0) {
    // Encaixa no tempo forte mais próximo sem colidir com a penúltima nota
    const prevEnd = notes.length >= 2 ? notes[notes.length - 2].tick + Math.round(PPQ * 0.35) : startTick;
    const snapDown = startTick + Math.floor(lastOffset / PPQ) * PPQ;
    const snapUp = startTick + Math.ceil(lastOffset / PPQ) * PPQ;
    if (snapUp + PPQ <= maxAllowedEnd) {
      last.tick = snapUp;
    } else if (snapDown >= prevEnd) {
      last.tick = snapDown;
    }
  }
  const lastSeg = segAt(last.tick);
  if (!isChordTone(last.midi, lastSeg.chord)) {
    const ct = chordTonePcs(lastSeg.chord);
    let best = nearestMidiWithPc(ct[0], last.midi, range);
    for (const pc of ct) {
      const m = nearestMidiWithPc(pc, last.midi, range);
      if (Math.abs(m - last.midi) < Math.abs(best - last.midi)) best = m;
    }
    last.midi = best;
  }
  if (last.dur < PPQ) {
    last.dur = Math.min(Math.round(PPQ * 1.5), Math.max(PPQ, maxAllowedEnd - last.tick));
  }
  if (last.tick + last.dur > maxAllowedEnd) {
    last.dur = Math.max(PPQ, maxAllowedEnd - last.tick);
    if (last.tick + last.dur > maxAllowedEnd) {
      // Recua 1 tempo forte se não coube
      const earlier = last.tick - PPQ;
      const prevEnd = notes.length >= 2 ? notes[notes.length - 2].tick + Math.round(PPQ * 0.3) : startTick;
      if (earlier >= prevEnd) {
        last.tick = earlier;
        last.dur = Math.min(Math.round(PPQ * 1.5), maxAllowedEnd - last.tick);
      }
    }
  }

  // 6) Regras físicas e idiomáticas por instrumento
  if (inst === 'trombone') {
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      const next = notes[i + 1];
      if (n.artic === 'slide_to') {
        if (next && next.tick - (n.tick + n.dur) <= PPQ * 0.35 && isValidTromboneSlide(n.midi, next.midi)) {
          n.slideToMidi = next.midi;
        } else {
          n.artic = 'normal'; // lip slur limpo
          delete n.slideToMidi;
        }
      } else if (
        n.artic === 'normal' &&
        next &&
        next.tick - (n.tick + n.dur) <= PPQ * 0.15 &&
        n.dur >= PPQ * 0.5 &&
        isValidTromboneSlide(n.midi, next.midi) &&
        i % 3 === 1
      ) {
        n.artic = 'slide_to';
        n.slideToMidi = next.midi;
      }
    }
  } else if (inst === 'sax') {
    // Ghost notes reais (vel 25–45 no contratempo antes de acento) + vib_late em notas longas (>= 1.5 tempo)
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      const isOffbeat = mod(n.tick - startTick, PPQ) === PPQ / 2;
      if (n.artic === 'ghost') {
        if (!isOffbeat && i < notes.length - 1) {
          n.artic = 'normal';
        } else {
          n.midiVel = Math.max(25, Math.min(45, n.midiVel));
          n.vel = midiVelToNorm(n.midiVel);
          // Garante que a próxima nota seja um acento contrastante
          if (notes[i + 1] && notes[i + 1].midiVel < 92) {
            notes[i + 1].midiVel = Math.max(94, notes[i + 1].midiVel);
            notes[i + 1].vel = midiVelToNorm(notes[i + 1].midiVel);
          }
        }
      } else if (n.dur >= Math.round(PPQ * 1.5) && (n.artic === 'normal' || n.artic === 'swell')) {
        n.artic = 'vib_late';
      }
    }
  } else if (inst === 'trumpet') {
    // Bloqueia scoop abaixo de E4 (MIDI 64) e garante contraste >= 10 pontos em notas repetidas no mesmo pitch
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      if (n.artic === 'scoop' && !isTrumpetScoopAllowed(n.midi)) {
        n.artic = 'normal';
      }
      if (i > 0 && notes[i - 1].midi === n.midi) {
        const prevVel = notes[i - 1].midiVel;
        if (Math.abs(n.midiVel - prevVel) < 10) {
          const bumped = prevVel >= 92 ? Math.max(66, prevVel - 14) : Math.min(114, prevVel + 14);
          n.midiVel = bumped;
          n.vel = midiVelToNorm(bumped);
        }
      }
    }
  }

  // 7) Garante monofonia (sem sobreposição), tessitura final, revalidação de slide_to e >= 20% de silêncio em blocos de 4 compassos
  for (let i = 0; i < notes.length; i++) {
    const n = notes[i];
    n.midi = enforceTessitura(inst, n.midi, role);
    if (inst === 'trumpet' && n.artic === 'scoop' && n.midi < TRUMPET_MIN_SCOOP_MIDI) {
      n.artic = 'normal';
    }
    if (i < notes.length - 1 && n.tick + n.dur > notes[i + 1].tick) {
      n.dur = Math.max(Math.round(PPQ * 0.25), notes[i + 1].tick - n.tick);
    }
  }
  if (inst === 'trombone') {
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      if (n.artic === 'slide_to') {
        const next = notes[i + 1];
        if (!next || !isValidTromboneSlide(n.midi, next.midi)) {
          n.artic = 'normal';
          delete n.slideToMidi;
        } else {
          n.slideToMidi = next.midi;
        }
      }
    }
  }
  if (bars >= 4 && measureSilenceRatio(notes, startTick, blockEnd) < 0.20) {
    // Abre espaço de respiração antes da nota final (preservando duração >= 1.0 da última nota)
    for (let i = notes.length - 2; i >= 0 && measureSilenceRatio(notes, startTick, blockEnd) < 0.22; i--) {
      if (notes[i].dur > Math.round(PPQ * 0.5)) {
        notes[i].dur = Math.round(notes[i].dur * 0.65);
      }
    }
  }

  return notes;
}

// =========================================================================
// 4. GERADOR IDIOMÁTICO DE SOLOS POR INSTRUMENTO (2 OU 4 COMPASSOS)
// =========================================================================

export interface GenerateSoloOptions {
  seed?: number;
  prevStartBeat?: number | null;
  role?: ChannelRole;
}

/**
 * Gera uma frase de solo idiomática completa para Trombone, Sax Tenor ou Trompete
 * aplicando todas as regras musicais reais da gramática melódica de jazz.
 */
export function generateIdiomaticHornSolo(
  inst: HornInst,
  segs: Segment[],
  startBar: number,
  bars: number,
  meter: Meter,
  opts: GenerateSoloOptions = {},
): { notes: GrammarNote[]; startBeat: number } {
  const role: ChannelRole = opts.role ?? 'SOLO';
  const rand = seededRand((opts.seed ?? 1) * 2657 + startBar * 131 + (inst === 'trumpet' ? 3 : inst === 'trombone' ? 7 : 13));
  const barLen = barTicks(meter);
  const startTick = startBar * barLen;
  const totalBeats = bars * 4;
  const totalFormTicks = segs.length ? segs[segs.length - 1].end : barLen;
  const range = tessituraFor(inst, role);

  const segIndexAt = (absTick: number): number => {
    const local = mod(absTick, totalFormTicks);
    const idx = segs.findIndex(s => local >= s.start && local < s.end);
    return idx < 0 ? 0 : idx;
  };
  const segAt = (absTick: number): Segment => segs[segIndexAt(absTick)];
  const nextSegAt = (absTick: number): Segment => {
    const idx = segIndexAt(absTick);
    return segs[(idx + 1) % segs.length] ?? segs[idx];
  };

  const startBeat = choosePhraseStartBeat(opts.prevStartBeat ?? null, rand, inst);
  const center = Math.round((range.min + range.max) / 2);
  let curMidi = nearestMidiWithPc(guideTonePcs(segAt(startTick).chord)[0], center, range);

  const raw: GrammarNote[] = [];
  const push = (
    beatOffset: number,
    durBeats: number,
    midi: number,
    midiVel: number,
    artic: HornArtic,
    extra?: Partial<GrammarNote>,
  ) => {
    if (beatOffset < 0 || beatOffset >= totalBeats - 0.25) return;
    const clampedMidi = clampMidiToRange(midi, range);
    const mv = Math.max(20, Math.min(118, Math.round(midiVel)));
    const vel = artic === 'ghost' ? midiVelToNorm(mv) : humanizeVelocity(midiVelToNorm(mv), startTick + beatOffset * PPQ, raw.length + 1, 0.04);
    const finalMv = artic === 'ghost' ? Math.max(25, Math.min(45, mv)) : Math.round(vel * 127);
    raw.push({
      tick: startTick + Math.round(beatOffset * PPQ),
      dur: Math.max(Math.round(PPQ * 0.35), Math.round(durBeats * PPQ)),
      midi: clampedMidi,
      vel: midiVelToNorm(finalMv),
      midiVel: finalMv,
      inst,
      artic,
      ...extra,
    });
    curMidi = clampedMidi;
  };

  if (inst === 'trombone') {
    // J.J. Johnson / Curtis Fuller / Slide Hampton:
    // >= 35% notas com dur >= 1.0 tempo, saltos expressivos de 4ª/5ª/6ª, scoop 2-3 st (80-150ms), slide_to validado, fall
    const phraseStarts =
      bars >= 4
        ? startBeat >= 3.0
          ? [startBeat, 8.5, 12.5]
          : [startBeat, 4.5, 8.5, 12.5]
        : startBeat >= 3.0
          ? [startBeat]
          : [startBeat, 4.5];

    phraseStarts.forEach((pStart, pIdx) => {
      const isLastPhrase = pIdx === phraseStarts.length - 1;
      const seg = segAt(startTick + Math.round(pStart * PPQ));
      const [g3, g7] = guideTonePcs(seg.chord);
      const pc5 = pcOf(chordTone(seg.chord, fifth(seg.chord)));
      const pc9 = mod(pcOf(seg.chord.root) + 2, 12);

      if (isLastPhrase) {
        // Fechamento cantável com salto de 4ª/5ª e nota final longa em tempo forte + fall
        const b1 = Math.min(totalBeats - 3.5, pStart);
        const m1 = nearestMidiWithPc(g7, curMidi, range);
        push(b1, 0.5, m1, 90, 'scoop');
        // Salto expressivo de 4ª ou 5ª para nota-guia
        const leapTarget = clampMidiToRange(m1 + (m1 + 7 <= range.max ? 7 : -5), range);
        const m2 = nearestMidiWithPc(pc5, leapTarget, range);
        push(b1 + 0.5, 0.5, m2, 96, 'marcato');
        const finalBeat = Math.floor(b1 + 1.5);
        const fSeg = segAt(startTick + finalBeat * PPQ);
        const fg = guideTonePcs(fSeg.chord)[0];
        const mFinal = nearestMidiWithPc(fg, m2, range);
        push(finalBeat, 1.5, mFinal, 98, 'fall');
      } else {
        const m1 = nearestMidiWithPc(pIdx % 2 === 0 ? g3 : g7, curMidi, range);
        push(pStart, 1.25, m1, 96, pIdx === 0 ? 'scoop' : 'slide');
        // Nota seguinte: tenta criar um slide_to fisicamente válido de 1..3 semitons, ou salto de 5ª/6ª
        const nextTick = startTick + Math.round((pStart + 1.25) * PPQ);
        const nSeg = segAt(nextTick);
        const scale = chordScalePcs(nSeg.chord, nextSegAt(nextTick));
        const slideCandidates = [-1, -2, -3, 1, 2].map(d => m1 + d).filter(m => m >= range.min && m <= range.max && isValidTromboneSlide(m1, m) && scale.includes(mod(m, 12)));
        if (slideCandidates.length && pIdx % 2 === 0) {
          const targetSlide = slideCandidates[0];
          raw[raw.length - 1].artic = 'slide_to';
          raw[raw.length - 1].slideToMidi = targetSlide;
          push(pStart + 1.25, 0.75, targetSlide, 92, 'normal');
          // Salto expressivo de 5ª ou 6ª (7..9 semitons)
          const leapGoal = targetSlide + (targetSlide + 7 <= range.max ? 7 : -7);
          const m3 = nearestMidiWithPc(pc9, leapGoal, range);
          push(pStart + 2.0, 1.0, m3, 98, 'swell');
        } else {
          // Salto expressivo de 4ª/5ª/6ª
          const leapGoal = m1 + (m1 + 7 <= range.max ? 7 : -5);
          const m2 = nearestMidiWithPc(pc5, leapGoal, range);
          push(pStart + 1.25, 0.75, m2, 94, 'marcato');
          const m3 = nearestMidiWithPc(g7, m2, range);
          push(pStart + 2.0, 1.0, m3, 96, 'normal');
        }
      }
    });
  } else if (inst === 'sax') {
    // Dexter Gordon / Sonny Rollins / Hank Mobley / Lester Young:
    // Colcheias swingadas, arpejos 3-5-7-9, inflexões de blues (b3 -> 3), 10–20% ghost notes (vel 25-45 no contratempo antes de acento), vib_late >= 1.5 tempo
    const isPickupBar1 = startBeat >= 3.0;
    const firstEnd = isPickupBar1 ? Math.min(totalBeats - 1.5, startBeat + 3.0) : Math.min(3.5, startBeat + 3.0);
    // Frase 1: arpejo 3-5-7-9 com ghost note no contratempo antes do acento + inflexão de blues b3->3
    const b0 = startBeat;
    const s0 = segAt(startTick + Math.round(b0 * PPQ));
    const [g3, g7] = guideTonePcs(s0.chord);
    const pc5 = pcOf(chordTone(s0.chord, fifth(s0.chord)));
    const pc9 = mod(pcOf(s0.chord.root) + 2, 12);
    const pcB3 = mod(pcOf(s0.chord.root) + 3, 12);

    const m3 = nearestMidiWithPc(g3, curMidi, range);
    const m5 = nearestMidiWithPc(pc5, m3 + 3, range);
    const m7 = nearestMidiWithPc(g7, m5 + 3, range);
    const m9 = nearestMidiWithPc(pc9, m7 + 3, range);

    let cursor = b0;
    // Inflexão de blues (b3 -> 3) em acorde maior/dominante na entrada
    if (s0.chord.quality === 'maj') {
      const mBlue = nearestMidiWithPc(pcB3, m3 - 1, range);
      push(cursor, 0.5, mBlue, 86, 'scoop');
      cursor += 0.5;
    }
    const arpSeq = [m3, m5, m7, m9, m7];
    arpSeq.forEach((m, idx) => {
      if (cursor >= firstEnd) return;
      const isOff = Math.abs((cursor % 1) - 0.5) < 0.05;
      // Coloca ghost note (vel 34) no contratempo exatamente antes de um acento (marcato)
      if (isOff && idx === 2) {
        push(cursor, 0.5, m, 34, 'ghost');
      } else {
        push(cursor, 0.5, m, idx === 3 ? 102 : 90, idx === 3 ? 'marcato' : 'normal');
      }
      cursor += 0.5;
    });

    if (bars >= 4) {
      if (!isPickupBar1) {
        // Frase 2 (comp. 2): pickup + enclosure alinhado (encHi em 5.0 -> encLo cromático no contratempo 5.5 -> encTgt no tempo forte 6.0 com vib_late)
        const s2 = segAt(startTick + Math.round(5.0 * PPQ));
        const [g3_2] = guideTonePcs(s2.chord);
        const pc5_2 = pcOf(chordTone(s2.chord, fifth(s2.chord)));
        const [encHi, encLo, encTgt] = buildEnclosure(nearestMidiWithPc(g3_2, curMidi, range), s2.chord, range, nextSegAt(startTick + 6 * PPQ));
        push(4.5, 0.5, nearestMidiWithPc(pc5_2, encHi, range), 88, 'normal');
        push(5.0, 0.5, encHi, 90, 'normal', { isEnclosure: true });
        push(5.5, 0.5, encLo, 84, 'normal', { isEnclosure: true });
        push(6.0, 1.5, encTgt, 96, 'vib_late', { isGuideLanding: true });
      }

      // Frase 3 (comp. 3): linha swingada com 2ª ghost note no contratempo + arpejo 3-5-7-9
      const s3 = segAt(startTick + Math.round(8.5 * PPQ));
      const [g3_3, g7_3] = guideTonePcs(s3.chord);
      const pc5_3 = pcOf(chordTone(s3.chord, fifth(s3.chord)));
      const pc9_3 = mod(pcOf(s3.chord.root) + 2, 12);
      const a3 = nearestMidiWithPc(g3_3, curMidi, range);
      const a5 = nearestMidiWithPc(pc5_3, a3 + 3, range);
      const a7 = nearestMidiWithPc(g7_3, a5 + 3, range);
      const a9 = nearestMidiWithPc(pc9_3, a7 + 3, range);
      push(8.5, 0.5, a3, 92, 'scoop');
      push(9.0, 0.5, a5, 88, 'normal');
      push(9.5, 0.5, a7, 36, 'ghost'); // ghost note no contratempo antes do acento no tempo forte!
      push(10.0, 0.5, a9, 102, 'marcato');
      push(10.5, 1.0, a7, 94, 'normal');

      // Frase 4 (comp. 4): resolução em nota longa vib_late no tempo forte + pausa
      const s4 = segAt(startTick + Math.round(12.5 * PPQ));
      const pcB3_4 = mod(pcOf(s4.chord.root) + 3, 12);
      const g3_4 = guideTonePcs(s4.chord)[0];
      const mTarget4 = nearestMidiWithPc(g3_4, curMidi, range);
      push(12.5, 0.5, s4.chord.quality === 'maj' ? nearestMidiWithPc(pcB3_4, mTarget4 - 1, range) : nearestMidiWithPc(pcOf(chordTone(s4.chord, fifth(s4.chord))), mTarget4, range), 90, 'normal');
      push(13.0, 2.0, mTarget4, 98, 'vib_late');
    } else if (!isPickupBar1) {
      // 2 compassos: fechamento com vib_late em tempo forte + pausa
      const s2 = segAt(startTick + Math.round(4.5 * PPQ));
      const g7_2 = guideTonePcs(s2.chord)[1];
      const mTgt = nearestMidiWithPc(g7_2, curMidi, range);
      push(4.5, 0.5, mTgt + 2 <= range.max ? mTgt + 2 : mTgt - 2, 36, 'ghost');
      push(5.0, 1.75, mTgt, 98, 'vib_late');
    } else {
      // 2 compassos com pickup em 3.5: fecha com nota longa vib_late no beat 6.0
      const s2 = segAt(startTick + Math.round(6.0 * PPQ));
      const g7_2 = guideTonePcs(s2.chord)[1];
      const mTgt = nearestMidiWithPc(g7_2, curMidi, range);
      push(6.0, 1.5, mTgt, 98, 'vib_late');
    }
  } else {
    // Trompete (Miles Davis / Lee Morgan / Chet Baker):
    // Motivos rítmicos curtos (2–4 notas), notas repetidas no mesmo pitch com contraste obrigatório >= 10 vel
    // e articulação (scoop -> staccato -> marcato), amplo silêncio (>= 30%), scoop bloqueado < E4 (64), fall no fim.
    const isPickupBar1 = startBeat >= 3.0;
    const s0 = segAt(startTick + Math.round(startBeat * PPQ));
    const [g3] = guideTonePcs(s0.chord);
    const repeatPitch = nearestMidiWithPc(g3, Math.max(TRUMPET_MIN_SCOOP_MIDI + 4, center), range);

    // Motivo 1: 3 notas repetidas no mesmo pitch com scoop -> staccato -> marcato e contraste >= 12 MIDI vel
    push(startBeat, 0.5, repeatPitch, 82, repeatPitch >= TRUMPET_MIN_SCOOP_MIDI ? 'scoop' : 'normal');
    push(startBeat + 0.5, 0.5, repeatPitch, 96, 'staccato');
    push(startBeat + 1.0, 1.0, repeatPitch, 108, 'marcato');

    if (bars >= 4) {
      if (!isPickupBar1) {
        // Motivo 2 (comp. 2): espaço amplo + resposta com enclosure mirando nota-guia
        const s2 = segAt(startTick + Math.round(5.0 * PPQ));
        const [g3_2] = guideTonePcs(s2.chord);
        const [eHi, eLo, eTgt] = buildEnclosure(nearestMidiWithPc(g3_2, repeatPitch, range), s2.chord, range, nextSegAt(startTick + 6 * PPQ));
        push(5.0, 0.5, eHi, 88, 'normal', { isEnclosure: true });
        push(5.5, 0.5, eLo, 96, 'staccato', { isEnclosure: true });
        push(6.0, 1.25, eTgt, 102, 'swell', { isGuideLanding: true });
      }

      // Motivo 3 (comp. 3): 2 notas repetidas + contraste
      const s3 = segAt(startTick + Math.round(9.5 * PPQ));
      const pc9_3 = mod(pcOf(s3.chord.root) + 2, 12);
      const p3 = nearestMidiWithPc(pc9_3, curMidi + 2, range);
      push(9.5, 0.5, p3, 84, 'staccato');
      push(10.0, 1.0, p3, 100, 'marcato');

      // Motivo 4 (comp. 4): resolução em nota do acorde no tempo forte + fall + pausa
      const s4 = segAt(startTick + Math.round(13.0 * PPQ));
      const mFinal = nearestMidiWithPc(guideTonePcs(s4.chord)[0], p3, range);
      push(12.5, 0.5, nearestMidiWithPc(pcOf(chordTone(s4.chord, fifth(s4.chord))), mFinal, range), 88, 'staccato');
      push(13.0, 1.75, mFinal, 98, 'fall');
    } else {
      const finBeat = isPickupBar1 ? 6.0 : 5.0;
      const s2 = segAt(startTick + Math.round(finBeat * PPQ));
      const mFinal = nearestMidiWithPc(guideTonePcs(s2.chord)[1], repeatPitch, range);
      push(finBeat, 1.5, mFinal, 96, 'fall');
    }
  }

  const refined = applyHornMelodicGrammar(raw, inst, {
    segs,
    startTick,
    bars,
    meter,
    role,
    seed: opts.seed,
    prevStartBeat: opts.prevStartBeat,
  });

  const actualStartBeat = refined.length ? mod(refined[0].tick - startTick, barLen) / PPQ : startBeat;
  return { notes: refined, startBeat: actualStartBeat };
}
