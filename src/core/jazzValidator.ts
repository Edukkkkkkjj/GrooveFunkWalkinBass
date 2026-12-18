// Validador Harmônico e de Orquestração do Clube de Jazz + Máquina de Trading Fours (4x4)
// + Avaliador ao vivo da "Prova Final" com microfone YIN.
// 100% puro e testável (sem dependências de DOM/AudioContext).
import { Segment, barTicks, beatTicks, chordTone, fifth, mod, pcOf, seventhOrSixth, third } from './music';
import type { HornEvent, JazzTheme } from '../data/jazzClub';
import { buildGuideToneLine, nextChordAfter, resolvesToMinor, themeSegments } from '../data/jazzClub';
import type { KeyNote } from './backing';

// =========================================================================
// 1. VALIDADOR HARMÔNICO E DE ORQUESTRAÇÃO
// =========================================================================

/** Classes de altura evitadas (avoid notes) contra o acorde atual (choque de b9 sobre nota do acorde). */
export function avoidPcsForChord(seg: Segment, next?: Segment): number[] {
  const c = seg.chord;
  const root = pcOf(c.root);
  const chordPcs = new Set(c.degrees.map(d => pcOf(chordTone(c, d))));
  const avoids = new Set<number>();

  if (c.quality === 'maj') {
    const isDom = c.degrees.includes('b7');
    avoids.add(mod(root + 5, 12)); // 4ª natural choca b9 contra a 3ª maior!
    if (!isDom) {
      avoids.add(mod(root + 1, 12)); // b9 sobre acorde maior
      avoids.add(mod(root + 8, 12)); // b6 sobre acorde maior
    } else {
      avoids.add(mod(root + 11, 12)); // 7ª maior sustentada contra b7 dominante
    }
  } else if (c.quality === 'min') {
    avoids.add(mod(root + 1, 12)); // b2
    avoids.add(mod(root + 4, 12)); // 3ª maior contra b3 menor
    avoids.add(mod(root + 8, 12)); // b6 contra 5ª justa no modo dórico
  } else if (c.quality === 'dim') {
    // Em diminuto, notas meio tom acima dos tons do acorde (sem ser extensão diatônica)
    for (const pc of chordPcs) {
      const clash = mod(pc + 1, 12);
      if (!chordPcs.has(clash)) avoids.add(clash);
    }
  }

  // Dominante que resolve em menor: a 13ª natural briga com a 3ª menor do acorde de chegada
  if (resolvesToMinor(seg, next)) avoids.add(mod(root + 9, 12));

  // Nenhuma nota pertencente ao próprio acorde pode ser considerada avoid note
  for (const pc of chordPcs) avoids.delete(pc);
  return [...avoids];
}

export interface JazzValidationReport {
  ok: boolean;
  avoidViolations: { tick: number; inst: string; midi: number; chord: string }[];
  simultaneousSolos: { tick: number; a: string; b: string }[];
  restRatio: number;
  restGaps: number;
  pianoBelowBassFloor: number;
  pianoAvoidNotes: number;
  /** Maior salto de uma voz do piano entre dois acordes seguidos (semitons). */
  pianoMaxLeap: number;
  /** Fração das trocas em que a linha de notas-guia anda até 2 semitons. */
  guideResolutionRate: number;
  /** Fração das notas do trombone que são 3ª ou 7ª do acorde do momento. */
  boneGuideRate: number;
  /** Respirações do solista com pelo menos 1 tempo. */
  breathGaps: number;
  /** Volume médio dos contratempos / volume médio dos tempos no solo. */
  accentRatio: number;
  /** Ocupação do solista em cada bloco de 4 compassos (0..1). */
  sectionDensity: number[];
}

export function validateJazzChorus(
  theme: JazzTheme,
  hornEvents: HornEvent[],
  pianoEvents: KeyNote[] = [],
): JazzValidationReport {
  const segs = themeSegments(theme);
  const totalTicks = theme.bars * barTicks(theme.meter);
  const segIndexAt = (tick: number) => {
    const i = segs.findIndex(s => tick >= s.start && tick < s.end);
    return i < 0 ? segs.length - 1 : i;
  };
  const avoidsAt = (tick: number) => {
    const i = segIndexAt(tick);
    return { seg: segs[i], avoids: avoidPcsForChord(segs[i], nextChordAfter(segs, i)) };
  };

  const avoidViolations: JazzValidationReport['avoidViolations'] = [];
  for (const ev of hornEvents) {
    const { seg, avoids } = avoidsAt(ev.tick);
    if (avoids.includes(mod(ev.midi, 12))) {
      avoidViolations.push({ tick: ev.tick, inst: ev.inst, midi: ev.midi, chord: seg.symbol });
    }
  }

  // Regra de ouro: nunca dois sopros com role === 'solo' sobrepostos no tempo
  const solos = hornEvents.filter(e => e.role === 'solo').sort((a, b) => a.tick - b.tick);
  const simultaneousSolos: JazzValidationReport['simultaneousSolos'] = [];
  for (let i = 0; i < solos.length; i++) {
    for (let j = i + 1; j < solos.length; j++) {
      if (solos[j].tick >= solos[i].tick + solos[i].dur) break;
      if (solos[i].inst !== solos[j].inst) {
        simultaneousSolos.push({ tick: solos[j].tick, a: solos[i].inst, b: solos[j].inst });
      }
    }
  }

  // Verifica pausas naturais no fraseado do solista
  let soloSoundingTicks = 0;
  let restGaps = 0;
  let cursor = 0;
  for (const s of solos) {
    if (s.tick > cursor + 120) restGaps++; // pausa audível (> semicolcheia)
    const start = Math.max(cursor, s.tick);
    const end = Math.min(totalTicks, s.tick + s.dur);
    if (end > start) {
      soloSoundingTicks += end - start;
      cursor = end;
    }
  }
  if (totalTicks - cursor > 120) restGaps++;
  const restRatio = Math.max(0, 1 - soloSoundingTicks / Math.max(1, totalTicks));

  // Piano comping nunca invade a região do baixo (fica >= F3 = MIDI 53)
  const pianoBelowBassFloor = pianoEvents.filter(k => k.midi < 53).length;

  const pianoAvoidNotes = pianoEvents.filter(k => avoidsAt(k.tick).avoids.includes(mod(k.midi, 12))).length;

  const chords = [...new Set(pianoEvents.map(k => k.tick))].sort((a, b) => a - b)
    .map(t => pianoEvents.filter(k => k.tick === t).map(k => k.midi).sort((a, b) => a - b));
  let pianoMaxLeap = 0;
  for (let i = 1; i < chords.length; i++) {
    chords[i].forEach((m, v) => {
      pianoMaxLeap = Math.max(pianoMaxLeap, Math.abs(m - chords[i - 1][Math.min(v, chords[i - 1].length - 1)]));
    });
  }

  const line = buildGuideToneLine(segs);
  const moves = line.slice(1).map((m, i) => Math.abs(m - line[i]));
  const guideResolutionRate = moves.length ? moves.filter(d => d <= 2).length / moves.length : 1;

  const bone = hornEvents.filter(e => e.inst === 'trombone');
  const boneOnGuide = bone.filter(e => {
    const c = segs[segIndexAt(e.tick)].chord;
    return [third(c), seventhOrSixth(c) ?? fifth(c)].some(d => pcOf(chordTone(c, d)) === mod(e.midi, 12));
  }).length;
  const boneGuideRate = bone.length ? boneOnGuide / bone.length : 1;

  const beat = beatTicks(theme.meter);
  let breathGaps = 0;
  let soundedTo = 0;
  for (const s of solos) {
    if (s.tick - soundedTo >= beat) breathGaps++;
    soundedTo = Math.max(soundedTo, s.tick + s.dur);
  }
  if (totalTicks - soundedTo >= beat) breathGaps++;

  const avg = (list: HornEvent[]) => list.reduce((a, e) => a + e.vel, 0) / Math.max(1, list.length);
  const accented = solos.filter(e => e.artic !== 'ghost');
  const accentRatio = avg(accented.filter(e => e.tick % beat !== 0)) / Math.max(0.01, avg(accented.filter(e => e.tick % beat === 0)));

  const section = 4 * barTicks(theme.meter);
  const sectionDensity = Array.from({ length: Math.ceil(totalTicks / section) }, (_, i) => {
    const lo = i * section, hi = Math.min(totalTicks, lo + section);
    const sounding = solos.reduce((a, s) => a + Math.max(0, Math.min(hi, s.tick + s.dur) - Math.max(lo, s.tick)), 0);
    return sounding / (hi - lo);
  });

  const ok =
    avoidViolations.length === 0 &&
    simultaneousSolos.length === 0 &&
    restRatio >= 0.18 &&
    restGaps >= 2 &&
    breathGaps >= 2 &&
    pianoBelowBassFloor === 0 &&
    pianoAvoidNotes === 0 &&
    pianoMaxLeap <= 7 &&
    boneGuideRate === 1;

  return {
    ok, avoidViolations, simultaneousSolos, restRatio, restGaps, pianoBelowBassFloor,
    pianoAvoidNotes, pianoMaxLeap, guideResolutionRate, boneGuideRate, breathGaps, accentRatio, sectionDensity,
  };
}

// =========================================================================
// 2. MODO "CONVERSA" (TRADING FOURS 4x4) — TRANSIÇÃO EXATA NO PRÓXIMO COMPASSO
// =========================================================================

export interface TradingFoursState {
  enabled: boolean;
  /** Índice de compasso absoluto (unrolled) em que o 1º bloco de 4 compassos do aluno começa. */
  startBar: number;
  /** Quando a conversa foi encerrada: primeiro compasso já fora dela. */
  endBar?: number;
}

export const TRADING_OFF: TradingFoursState = { enabled: false, startBar: -1 };

/**
 * Próxima virada de compasso em que ainda dá para mudar o som: depois do que se ouve agora
 * E depois do que o agendador já mandou para o relógio de áudio (lookahead).
 */
function nextFreeBar(currentUnrolledTick: number, barLengthTicks: number, scheduledTo: number): number {
  const audibleNext = Math.floor(Math.max(0, currentUnrolledTick) / barLengthTicks) + 1;
  return Math.max(audibleNext, Math.ceil(scheduledTo / barLengthTicks));
}

/** Agenda o início da Conversa (Trading Fours 4x4) na próxima virada de compasso livre. */
export function armTradingFours(currentUnrolledTick: number, barLengthTicks: number, scheduledTo = 0): TradingFoursState {
  return { enabled: true, startBar: nextFreeBar(currentUnrolledTick, barLengthTicks, scheduledTo) };
}

/** Encerra também na virada; se ainda nem começou, apenas cancela. */
export function disarmTradingFours(
  state: TradingFoursState, currentUnrolledTick: number, barLengthTicks: number, scheduledTo = 0,
): TradingFoursState {
  const endBar = nextFreeBar(currentUnrolledTick, barLengthTicks, scheduledTo);
  return endBar <= state.startBar ? TRADING_OFF : { ...state, endBar };
}

export interface TradingTurnInfo {
  phase: 'off' | 'armed' | 'student' | 'band';
  barInBlock: number; // 1..4
  barsUntilStart: number;
  headline: string;
  /** Na vez da banda: 0 para a 1ª resposta, 1 para a 2ª… */
  answer?: number;
}

export function tradingTurnAt(unrolledBar: number, state: TradingFoursState): TradingTurnInfo {
  if (!state.enabled || state.startBar < 0 || (state.endBar !== undefined && unrolledBar >= state.endBar)) {
    return { phase: 'off', barInBlock: 0, barsUntilStart: 0, headline: '' };
  }
  if (unrolledBar < state.startBar) {
    const left = state.startBar - unrolledBar;
    return {
      phase: 'armed',
      barInBlock: 0,
      barsUntilStart: left,
      headline: left === 1 ? 'Sinal recebido: Conversa no próximo compasso!' : `Sinal recebido: Conversa em ${left} compassos!`,
    };
  }
  const offset = unrolledBar - state.startBar;
  const block = Math.floor(offset / 4);
  const barInBlock = (offset % 4) + 1;
  if (block % 2 === 0) {
    return { phase: 'student', barInBlock, barsUntilStart: 0, headline: `SUA VEZ · 4 COMPASSOS (${barInBlock}/4)` };
  }
  return {
    phase: 'band', barInBlock, barsUntilStart: 0, answer: (block - 1) / 2,
    headline: `BANDA RESPONDE · 4 COMPASSOS (${barInBlock}/4)`,
  };
}

const ANSWERERS = [
  { inst: 'trumpet', lo: 55, hi: 82 },
  { inst: 'sax', lo: 48, hi: 76 },
  { inst: 'trombone', lo: 50, hi: 72 },
] as const;

/** Centro do registro em que cada solista escreve (ver buildJazzHorns). */
const SOLO_CENTER: Record<string, number> = { trumpet: 70.5, sax: 63.5 };

/** O que cada evento de sopro vira durante a Conversa (null = fica calado). */
export function hornForTurn(ev: HornEvent, turn: TradingTurnInfo): HornEvent | null {
  if (turn.phase === 'student') return null;
  if (turn.phase !== 'band') return ev;
  const who = ANSWERERS[(turn.answer ?? 0) % ANSWERERS.length];
  // A cola sai de cena quando o próprio trombone é quem responde
  if (ev.role !== 'solo') return who.inst === 'trombone' ? null : ev;
  // Uma transposição só para a frase inteira (preserva o contorno); dobra apenas o que sobrar fora
  const from = SOLO_CENTER[ev.inst] ?? (who.lo + who.hi) / 2;
  let midi = ev.midi + 12 * Math.round(((who.lo + who.hi) / 2 - from) / 12);
  while (midi > who.hi) midi -= 12;
  while (midi < who.lo) midi += 12;
  return { ...ev, inst: who.inst, midi, role: 'trading', vel: Math.min(1, ev.vel * 1.12) };
}

/**
 * Microvariação humana de tempo (segundos), determinística, limitada e de média zero.
 * Chimbal e bumbo ficam cravados: são a referência de pulso.
 */
export function microTimingSec(drum: string, tick: number): number {
  const span = drum === 'ride' ? 0.004 : drum === 'snare' || drum === 'rim' ? 0.007 : 0;
  if (!span) return 0;
  const x = Math.sin(tick * 12.9898) * 43758.5453;
  return (x - Math.floor(x) - 0.5) * 2 * span;
}

// =========================================================================
// 3. AVALIAÇÃO AO VIVO COM MICROFONE (YIN) — "PROVA FINAL"
// =========================================================================

export interface LivePitchSample {
  /** Posição em ticks dentro do chorus (pode ser levemente negativa: ataque adiantado no 1º compasso). */
  tick: number;
  midi: number;
  cents: number;
  /** Houve ataque novo nesta leitura (salto de volume ou troca de nota). */
  onset?: boolean;
  probability?: number;
}

export interface BarExamResult {
  bar: number;
  chord: string;
  hit: 'fundamental' | 'acorde' | 'fora' | 'silencio';
  detectedMidi?: number;
}

export interface JazzExamVerdict {
  chordHits: number;
  totalChordChanges: number;
  chordAccuracyPct: number;
  activeBeats: number;
  totalBeats: number;
  pulseConsistencyPct: number;
  overallPct: number;
  passed: boolean;
  badge: string;
  summary: string;
  bars: BarExamResult[];
  /** Trocas de acorde no meio do compasso (informativo, fora da nota). */
  midBar: BarExamResult[];
  /** Onde mais escapou, ou null se tudo entrou. */
  advice: string | null;
}

/** Separa as amostras do chorus que terminou (em ticks locais) das que já são do próximo. */
export function splitChorusSamples(samples: LivePitchSample[], chorus: number, totalTicks: number, beat: number) {
  const start = chorus * totalTicks - beat * 0.5;
  const end = start + totalTicks;
  return {
    done: samples.filter(s => s.tick >= start && s.tick < end).map(s => ({ ...s, tick: s.tick - chorus * totalTicks })),
    rest: samples.filter(s => s.tick >= end),
  };
}

/** Agrupa leituras seguidas da mesma nota (com vibrato) em "notas tocadas". */
function toNotes(samples: LivePitchSample[], beat: number) {
  const notes: { start: number; end: number; pitches: number[] }[] = [];
  for (const s of [...samples].sort((a, b) => a.tick - b.tick)) {
    if (s.probability !== undefined && s.probability < 0.6) continue;
    const pitch = s.midi + s.cents / 100;
    const last = notes[notes.length - 1];
    if (last && !s.onset && s.tick - last.end <= beat * 0.5 && Math.abs(pitch - median(last.pitches)) <= 0.9) {
      last.end = s.tick;
      last.pitches.push(pitch);
    } else notes.push({ start: s.tick, end: s.tick, pitches: [pitch] });
  }
  return notes;
}

function median(values: number[]) {
  const v = [...values].sort((a, b) => a - b);
  return (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2;
}

/** Julga a nota atacada mais perto do tempo forte em `tick`. */
function judgeDownbeat(
  notes: ReturnType<typeof toNotes>, seg: Segment, tick: number, beat: number,
): Pick<BarExamResult, 'hit' | 'detectedMidi'> {
  const lo = tick - beat * 0.35, hi = tick + beat * 0.75;
  const inWin = notes.filter(n => n.start <= hi && n.end >= lo);
  if (!inWin.length) return { hit: 'silencio' };
  // Preferência: ataque novo dentro da janela; nota de 1 leitura só vale se não houver outra (transiente)
  const attacked = inWin.filter(n => n.start >= lo);
  const solid = attacked.filter(n => n.pitches.length > 1);
  const pool = solid.length ? solid : attacked.length ? attacked : inWin;
  const note = pool.reduce((a, b) => (Math.abs(b.start - tick) < Math.abs(a.start - tick) ? b : a));
  // A 1ª leitura de uma nota longa costuma ser o ruído do ataque
  const pitch = median(note.pitches.length > 2 ? note.pitches.slice(1) : note.pitches);
  const near = (pc: number) => Math.abs(mod(pitch - pc + 6, 12) - 6) <= 0.6;
  const detectedMidi = Math.round(pitch);
  if (near(pcOf(seg.chord.root))) return { hit: 'fundamental', detectedMidi };
  if (seg.chord.degrees.some(d => near(pcOf(chordTone(seg.chord, d))))) return { hit: 'acorde', detectedMidi };
  return { hit: 'fora', detectedMidi };
}

/**
 * Avalia um chorus gravado em tempo real pelo microfone YIN:
 * 1. Cabeça do compasso (Tempo 1): a nota atacada ali é a fundamental (ou do acorde)?
 * 2. Constância de pulso: em quantos tempos houve ataque (ou, sem essa informação, som).
 */
export function evaluateJazzExam(theme: JazzTheme, samples: LivePitchSample[]): JazzExamVerdict {
  const segs = themeSegments(theme);
  const beat = beatTicks(theme.meter);
  const bar = barTicks(theme.meter);
  const totalBeats = Math.round((theme.bars * bar) / beat);
  const notes = toNotes(samples, beat);

  const bars: BarExamResult[] = [];
  const midBar: BarExamResult[] = [];
  for (let b = 0; b < theme.bars; b++) {
    const tBar = b * bar;
    const seg = segs.find(s => tBar >= s.start && tBar < s.end) ?? segs[0];
    bars.push({ bar: b + 1, chord: seg.symbol, ...judgeDownbeat(notes, seg, tBar, beat) });
    for (const s of segs.filter(x => x.start > tBar && x.start < tBar + bar && x.symbol !== seg.symbol)) {
      midBar.push({ bar: b + 1, chord: s.symbol, ...judgeDownbeat(notes, s, s.start, beat) });
    }
  }

  const ok = (r: BarExamResult) => r.hit === 'fundamental' || r.hit === 'acorde';
  const chordHits = bars.filter(ok).length;
  const weighted = bars.reduce((a, r) => a + (r.hit === 'fundamental' ? 1 : r.hit === 'acorde' ? 0.85 : 0), 0);
  const chordAccuracyPct = Math.round((weighted / Math.max(1, theme.bars)) * 100);

  const hasOnsets = samples.some(s => s.onset !== undefined);
  let activeBeats = 0;
  for (let i = 0; i < totalBeats; i++) {
    const lo = i * beat - beat * (hasOnsets ? 0.35 : 0.25);
    const hi = i * beat + beat * (hasOnsets ? 0.65 : 0.9);
    if (samples.some(s => s.tick >= lo && s.tick < hi && (!hasOnsets || s.onset))) activeBeats++;
  }
  const pulseConsistencyPct = Math.round((activeBeats / Math.max(1, totalBeats)) * 100);
  const overallPct = Math.round(chordAccuracyPct * 0.6 + pulseConsistencyPct * 0.4);
  const passed = chordAccuracyPct >= 65 && pulseConsistencyPct >= 65;

  let advice: string | null = null;
  const missed = [...bars, ...midBar].filter(r => !ok(r));
  if (missed.length) {
    const tally = new Map<string, number>();
    for (const r of missed) tally.set(r.chord, (tally.get(r.chord) ?? 0) + 1);
    const chord = [...tally].sort((a, b) => b[1] - a[1])[0][0];
    const sections = Array.from({ length: Math.ceil(theme.bars / 4) }, (_, i) =>
      missed.filter(r => Math.floor((r.bar - 1) / 4) === i).length);
    const worst = sections.indexOf(Math.max(...sections));
    advice = `Onde mais escapou: compassos ${worst * 4 + 1}–${Math.min(theme.bars, worst * 4 + 4)}; acorde ${chord}.`;
  }

  return {
    chordHits,
    totalChordChanges: theme.bars,
    chordAccuracyPct,
    activeBeats,
    totalBeats,
    pulseConsistencyPct,
    overallPct,
    passed,
    badge: passed ? '★ Aprovado no Palco!' : 'Quase lá — faça mais um chorus!',
    summary: passed
      ? `Você cravou ${chordHits} de ${theme.bars} cabeças de compasso (${chordAccuracyPct}%) com ${pulseConsistencyPct}% de constância de pulso.`
      : `Você acertou ${chordHits} de ${theme.bars} cabeças de compasso (${chordAccuracyPct}%) e manteve ${pulseConsistencyPct}% do pulso. Meta: ≥ 65% em ambos.`,
    bars,
    midBar,
    advice,
  };
}
