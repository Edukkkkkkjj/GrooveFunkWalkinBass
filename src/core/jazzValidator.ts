// Validador Harmônico e de Orquestração do Clube de Jazz + Máquina de Trading Fours (4x4)
// + Avaliador ao vivo da "Prova Final" com microfone YIN.
// 100% puro e testável (sem dependências de DOM/AudioContext).
import { Segment, barTicks, beatTicks, chordTone, mod, pcOf } from './music';
import type { HornEvent, JazzTheme } from '../data/jazzClub';
import { themeSegments } from '../data/jazzClub';
import type { KeyNote } from './backing';

// =========================================================================
// 1. VALIDADOR HARMÔNICO E DE ORQUESTRAÇÃO
// =========================================================================

/** Classes de altura evitadas (avoid notes) contra o acorde atual (choque de b9 sobre nota do acorde). */
export function avoidPcsForChord(seg: Segment): number[] {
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
}

export function validateJazzChorus(
  theme: JazzTheme,
  hornEvents: HornEvent[],
  pianoEvents: KeyNote[] = [],
): JazzValidationReport {
  const segs = themeSegments(theme);
  const totalTicks = theme.bars * barTicks(theme.meter);
  const segAt = (tick: number) => segs.find(s => tick >= s.start && tick < s.end) ?? segs[segs.length - 1];

  const avoidViolations: JazzValidationReport['avoidViolations'] = [];
  for (const ev of hornEvents) {
    const seg = segAt(ev.tick);
    const avoids = avoidPcsForChord(seg);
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

  const ok =
    avoidViolations.length === 0 &&
    simultaneousSolos.length === 0 &&
    restRatio >= 0.18 &&
    restGaps >= 2 &&
    pianoBelowBassFloor === 0;

  return { ok, avoidViolations, simultaneousSolos, restRatio, restGaps, pianoBelowBassFloor };
}

// =========================================================================
// 2. MODO "CONVERSA" (TRADING FOURS 4x4) — TRANSIÇÃO EXATA NO PRÓXIMO COMPASSO
// =========================================================================

export interface TradingFoursState {
  enabled: boolean;
  /** Índice de compasso absoluto (unrolled) em que o 1º bloco de 4 compassos do aluno começa. */
  startBar: number;
}

export const TRADING_OFF: TradingFoursState = { enabled: false, startBar: -1 };

/** Agenda o início da Conversa (Trading Fours 4x4) exatamente na virada do próximo compasso! */
export function armTradingFours(currentUnrolledTick: number, barLengthTicks: number): TradingFoursState {
  const currentBar = Math.floor(Math.max(0, currentUnrolledTick) / barLengthTicks);
  return { enabled: true, startBar: currentBar + 1 };
}

export interface TradingTurnInfo {
  phase: 'off' | 'armed' | 'student' | 'band';
  barInBlock: number; // 1..4
  barsUntilStart: number;
  headline: string;
}

export function tradingTurnAt(unrolledBar: number, state: TradingFoursState): TradingTurnInfo {
  if (!state.enabled || state.startBar < 0) {
    return { phase: 'off', barInBlock: 0, barsUntilStart: 0, headline: '' };
  }
  if (unrolledBar < state.startBar) {
    const left = state.startBar - unrolledBar;
    return {
      phase: 'armed',
      barInBlock: 0,
      barsUntilStart: left,
      headline: 'Sinal recebido: Conversa no próximo compasso!',
    };
  }
  const offset = unrolledBar - state.startBar;
  const block = Math.floor(offset / 4);
  const barInBlock = (offset % 4) + 1;
  if (block % 2 === 0) {
    return {
      phase: 'student',
      barInBlock,
      barsUntilStart: 0,
      headline: `SUA VEZ · 4 COMPASSOS (${barInBlock}/4)`,
    };
  }
  return {
    phase: 'band',
    barInBlock,
    barsUntilStart: 0,
    headline: `BANDA RESPONDE · 4 COMPASSOS (${barInBlock}/4)`,
  };
}

// =========================================================================
// 3. AVALIAÇÃO AO VIVO COM MICROFONE (YIN) — "PROVA FINAL"
// =========================================================================

export interface LivePitchSample {
  /** Posição em ticks dentro do chorus (0 .. totalTicks). */
  tick: number;
  midi: number;
  cents: number;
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
}

/**
 * Avalia um chorus gravado em tempo real pelo microfone YIN:
 * 1. Cabeça do compasso (Tempo 1): verifica se o aluno cravou a fundamental (ou nota do acorde) em cada mudança.
 * 2. Constância de pulso: mede a presença rítmica ao longo dos tempos do chorus.
 */
export function evaluateJazzExam(
  theme: JazzTheme,
  samples: LivePitchSample[],
): JazzExamVerdict {
  const segs = themeSegments(theme);
  const beat = beatTicks(theme.meter);
  const bar = barTicks(theme.meter);
  const totalTicks = theme.bars * bar;
  const totalBeats = Math.round(totalTicks / beat);

  // 1. Cabeça de cada compasso (Tempo 1 de cada compasso do tema)
  const bars: BarExamResult[] = [];
  let weightedChordScore = 0;

  for (let b = 0; b < theme.bars; b++) {
    const tBar = b * bar;
    const seg = segs.find(s => tBar >= s.start && tBar < s.end) ?? segs[0];
    const rootPc = pcOf(seg.chord.root);
    const chordPcs = new Set(seg.chord.degrees.map(d => pcOf(chordTone(seg.chord, d))));

    // Janela humana em volta da cabeça do compasso: [-0.35 tempo .. +0.75 tempo]
    const winLo = tBar - beat * 0.35;
    const winHi = tBar + beat * 0.75;
    const inWin = samples.filter(s => s.tick >= winLo && s.tick <= winHi);

    if (!inWin.length) {
      bars.push({ bar: b + 1, chord: seg.symbol, hit: 'silencio' });
      continue;
    }

    const rootHit = inWin.find(s => mod(s.midi, 12) === rootPc);
    if (rootHit) {
      weightedChordScore += 1;
      bars.push({ bar: b + 1, chord: seg.symbol, hit: 'fundamental', detectedMidi: rootHit.midi });
      continue;
    }
    const toneHit = inWin.find(s => chordPcs.has(mod(s.midi, 12)));
    if (toneHit) {
      weightedChordScore += 0.85;
      bars.push({ bar: b + 1, chord: seg.symbol, hit: 'acorde', detectedMidi: toneHit.midi });
      continue;
    }
    bars.push({ bar: b + 1, chord: seg.symbol, hit: 'fora', detectedMidi: inWin[0].midi });
  }

  const chordHits = bars.filter(b => b.hit === 'fundamental' || b.hit === 'acorde').length;
  const chordAccuracyPct = Math.round((weightedChordScore / Math.max(1, theme.bars)) * 100);

  // 2. Constância de pulso: quantos tempos do chorus tiveram presença rítmica
  let activeBeats = 0;
  for (let i = 0; i < totalBeats; i++) {
    const lo = i * beat - beat * 0.25;
    const hi = (i + 1) * beat - beat * 0.1;
    if (samples.some(s => s.tick >= lo && s.tick < hi)) activeBeats++;
  }
  const pulseConsistencyPct = Math.round((activeBeats / Math.max(1, totalBeats)) * 100);
  const overallPct = Math.round(chordAccuracyPct * 0.6 + pulseConsistencyPct * 0.4);
  const passed = chordAccuracyPct >= 65 && pulseConsistencyPct >= 65;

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
  };
}
