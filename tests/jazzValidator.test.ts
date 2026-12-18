import { describe, expect, it } from 'vitest';
import { barTicks, beatTicks, chordTone, pcOf } from '../src/core/music';
import {
  JAZZ_THEMES,
  buildJazzDrums,
  buildJazzHorns,
  buildJazzPianoComping,
  buildOptionalJazzBassGuide,
  themeSegments,
} from '../src/data/jazzClub';
import {
  TRADING_OFF,
  armTradingFours,
  avoidPcsForChord,
  evaluateJazzExam,
  tradingTurnAt,
  validateJazzChorus,
} from '../src/core/jazzValidator';
import { defaultJazzMix } from '../src/audio/jazzEngine';
import { HandLandmark, isRaisedClosedFist } from '../src/core/gestures';

describe('Clube de Jazz — Validador Harmônico e Orquestração (4 temas originais)', () => {
  it('contém os 4 temas originais esperados (Blues F, ii-V-I C, Modal Dm, Rhythm Changes Bb)', () => {
    expect(JAZZ_THEMES.map(t => t.id)).toEqual([
      'jazz-blues-f',
      'standard-iivi-c',
      'modal-dm',
      'rhythm-changes-bb',
    ]);
  });

  it('valida todos os 4 temas nos chorus 0..3: zero avoid notes, zero solos simultâneos, pausas naturais e piano acima do baixo', () => {
    for (const theme of JAZZ_THEMES) {
      const segs = themeSegments(theme);
      const piano = buildJazzPianoComping(segs, theme.meter, 1);
      for (const chorusIndex of [0, 1, 2, 3]) {
        const { events: horns } = buildJazzHorns(segs, theme.meter, chorusIndex, 1);
        const report = validateJazzChorus(theme, horns, piano);

        expect(report.avoidViolations, `${theme.id} chorus ${chorusIndex}`).toEqual([]);
        expect(report.simultaneousSolos, `${theme.id} chorus ${chorusIndex}`).toEqual([]);
        expect(report.pianoBelowBassFloor, `${theme.id} chorus ${chorusIndex}`).toBe(0);
        expect(report.restRatio, `${theme.id} chorus ${chorusIndex}`).toBeGreaterThanOrEqual(0.18);
        expect(report.restGaps, `${theme.id} chorus ${chorusIndex}`).toBeGreaterThanOrEqual(2);
        expect(report.ok, `${theme.id} chorus ${chorusIndex}`).toBe(true);
      }
    }
  });

  it('alterna solistas por chorus (Trompete nos pares, Sax nos ímpares) e mantém Trombone apenas na cola harmônica', () => {
    const theme = JAZZ_THEMES[0];
    const segs = themeSegments(theme);
    const ch0 = buildJazzHorns(segs, theme.meter, 0, 1);
    const ch1 = buildJazzHorns(segs, theme.meter, 1, 1);

    expect(ch0.soloist).toBe('trumpet');
    expect(ch1.soloist).toBe('sax');

    const solo0 = new Set(ch0.events.filter(e => e.role === 'solo').map(e => e.inst));
    const solo1 = new Set(ch1.events.filter(e => e.role === 'solo').map(e => e.inst));
    const boneRoles = new Set([...ch0.events, ...ch1.events].filter(e => e.inst === 'trombone').map(e => e.role));

    expect([...solo0]).toEqual(['trumpet']);
    expect([...solo1]).toEqual(['sax']);
    expect([...boneRoles]).toEqual(['glue']);
  });

  it('utiliza articulações expressivas reais (scoop, fall, rip, swell, staccato/marcato, ghost)', () => {
    const allArtics = new Set(
      JAZZ_THEMES.flatMap(t => {
        const segs = themeSegments(t);
        return [
          ...buildJazzHorns(segs, t.meter, 0, 1).events,
          ...buildJazzHorns(segs, t.meter, 1, 1).events,
        ];
      }).map(e => e.artic),
    );
    expect(allArtics.has('scoop')).toBe(true);
    expect(allArtics.has('fall')).toBe(true);
    expect(allArtics.has('rip')).toBe(true);
    expect(allArtics.has('swell')).toBe(true);
    expect(allArtics.has('marcato')).toBe(true);
    expect(allArtics.has('ghost')).toBe(true);
  });

  it('detecta violações quando um solo usa avoid note ou dois sopros solam juntos', () => {
    const theme = JAZZ_THEMES[1]; // Standard em C
    const segs = themeSegments(theme);
    const firstSeg = segs[0];
    const avoids = avoidPcsForChord(firstSeg);
    expect(avoids.length).toBeGreaterThan(0);

    const badAvoidMidi = 60 + avoids[0];
    const badHorns = [
      { tick: 0, midi: badAvoidMidi, dur: 480, vel: 0.8, inst: 'trumpet' as const, role: 'solo' as const, artic: 'normal' as const, bar: 0, chord: firstSeg.symbol },
      { tick: 120, midi: 62, dur: 480, vel: 0.8, inst: 'sax' as const, role: 'solo' as const, artic: 'normal' as const, bar: 0, chord: firstSeg.symbol },
    ];
    const report = validateJazzChorus(theme, badHorns, []);
    expect(report.ok).toBe(false);
    expect(report.avoidViolations.length).toBe(1);
    expect(report.simultaneousSolos.length).toBe(1);
  });

  it('mantém o guia de baixo MUDO por padrão para deixar espaço livre ao aluno e gera bateria/guia coerentes', () => {
    const mix = defaultJazzMix();
    expect(mix.bassGuide.mute).toBe(true);
    expect(mix.drums.mute).toBe(false);
    expect(mix.piano.mute).toBe(false);
    expect(mix.horns.mute).toBe(false);
    expect(mix.ambience.volume).toBeGreaterThan(0);

    const theme = JAZZ_THEMES[0];
    const drums = buildJazzDrums(theme.bars, theme.meter, 1);
    expect(drums.some(d => d.drum === 'ride')).toBe(true);
    expect(drums.some(d => d.drum === 'hat')).toBe(true);
    expect(drums.some(d => d.drum === 'kick')).toBe(true);
    expect(drums.some(d => d.drum === 'snare')).toBe(true);

    const guide = buildOptionalJazzBassGuide(theme);
    expect(guide.length).toBeGreaterThanOrEqual(theme.bars * 4);
    expect(guide.every(n => n.midi >= 36 && n.midi <= 64)).toBe(true);
  });
});

describe('Clube de Jazz — Modo Conversa (Trading Fours 4x4)', () => {
  it('agenda exatamente na virada do próximo compasso e alterna blocos de 4 compassos (aluno ↔ banda)', () => {
    const barLen = barTicks({ num: 4, den: 4 }); // 1920 ticks
    expect(tradingTurnAt(2, TRADING_OFF).phase).toBe('off');

    // Disparado no meio do compasso 2 (bar índice 2 -> tick = 2*1920 + 700)
    const armed = armTradingFours(2 * barLen + 700, barLen);
    expect(armed.enabled).toBe(true);
    expect(armed.startBar).toBe(3);

    // Ainda no compasso 2: estado 'armed' avisando que entra no próximo compasso
    const pre = tradingTurnAt(2, armed);
    expect(pre.phase).toBe('armed');
    expect(pre.barsUntilStart).toBe(1);
    expect(pre.headline).toContain('próximo compasso');

    // Compassos 3, 4, 5, 6 -> SUA VEZ (1/4 .. 4/4)
    for (let i = 0; i < 4; i++) {
      const t = tradingTurnAt(3 + i, armed);
      expect(t.phase).toBe('student');
      expect(t.barInBlock).toBe(i + 1);
      expect(t.headline).toContain('SUA VEZ');
    }

    // Compassos 7, 8, 9, 10 -> BANDA RESPONDE (1/4 .. 4/4)
    for (let i = 0; i < 4; i++) {
      const t = tradingTurnAt(7 + i, armed);
      expect(t.phase).toBe('band');
      expect(t.barInBlock).toBe(i + 1);
      expect(t.headline).toContain('BANDA RESPONDE');
    }

    // Compasso 11 -> volta para SUA VEZ (1/4)
    const cycle2 = tradingTurnAt(11, armed);
    expect(cycle2.phase).toBe('student');
    expect(cycle2.barInBlock).toBe(1);
  });
});

describe('Clube de Jazz — Avaliação ao Vivo com Microfone YIN (Prova Final)', () => {
  it('aprova no palco quando o aluno crava fundamentais no Tempo 1 e mantém pulso constante', () => {
    const theme = JAZZ_THEMES[0]; // Blues em F (12 compassos)
    const segs = themeSegments(theme);
    const beat = beatTicks(theme.meter);
    const bar = barTicks(theme.meter);

    const samples = [];
    for (let b = 0; b < theme.bars; b++) {
      const tBar = b * bar;
      const seg = segs.find(s => tBar >= s.start && tBar < s.end) ?? segs[0];
      const rootMidi = 36 + pcOf(seg.chord.root); // região grave do violoncelo
      const fifthMidi = 36 + pcOf(chordTone(seg.chord, '5'));
      samples.push({ tick: tBar + 20, midi: rootMidi, cents: 2 });
      samples.push({ tick: tBar + beat + 15, midi: rootMidi + 2, cents: -3 });
      samples.push({ tick: tBar + beat * 2 + 10, midi: fifthMidi, cents: 4 });
      samples.push({ tick: tBar + beat * 3 + 10, midi: rootMidi - 1, cents: -2 });
    }

    const verdict = evaluateJazzExam(theme, samples);
    expect(verdict.passed).toBe(true);
    expect(verdict.chordHits).toBe(theme.bars);
    expect(verdict.chordAccuracyPct).toBe(100);
    expect(verdict.pulseConsistencyPct).toBe(100);
    expect(verdict.badge).toContain('Aprovado no Palco!');
  });

  it('reprova quando há poucas notas ou fora do acorde na cabeça dos compassos', () => {
    const theme = JAZZ_THEMES[2]; // Modal Dm (16 compassos)
    const bar = barTicks(theme.meter);
    const samples = [
      { tick: 0, midi: 37, cents: 0 }, // Db contra Dm7
      { tick: bar * 4, midi: 42, cents: 0 }, // F# contra Dm7
    ];
    const verdict = evaluateJazzExam(theme, samples);
    expect(verdict.passed).toBe(false);
    expect(verdict.chordAccuracyPct).toBeLessThan(65);
    expect(verdict.pulseConsistencyPct).toBeLessThan(65);
  });
});

describe('Clube de Jazz — Classificador Local de Gestos de Bandleader (MediaPipe Hands)', () => {
  function makeHand(wristY: number, curled: boolean): HandLandmark[] {
    const pts: HandLandmark[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: wristY - 0.1 }));
    pts[0] = { x: 0.5, y: wristY };          // wrist
    pts[9] = { x: 0.5, y: wristY - 0.14 };   // middle MCP
    const fingerSpecs: [number, number, number][] = [
      [8, 6, 0.44],
      [12, 10, 0.49],
      [16, 14, 0.54],
      [20, 18, 0.59],
    ];
    for (const [tip, pip, x] of fingerSpecs) {
      pts[pip] = { x, y: wristY - 0.18 };
      pts[tip] = curled
        ? { x, y: wristY - 0.11 } // dobrado perto da palma/punho
        : { x, y: wristY - 0.30 }; // esticado longe do punho
    }
    return pts;
  }

  it('reconhece punho cerrado levantado e ignora mão aberta ou mão abaixada', () => {
    expect(isRaisedClosedFist(makeHand(0.55, true))).toBe(true);
    expect(isRaisedClosedFist(makeHand(0.55, false))).toBe(false);
    expect(isRaisedClosedFist(makeHand(0.88, true))).toBe(false);
    expect(isRaisedClosedFist([])).toBe(false);
  });
});
