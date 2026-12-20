import { describe, expect, it } from 'vitest';
import { Meter, PPQ, barTicks, chordTone, mod, pcOf, progression, segments } from '../src/core/music';
import {
  TRUMPET_MIN_SCOOP_MIDI,
  hornArticulationPlan,
  isTrumpetScoopAllowed,
  isValidTromboneSlide,
} from '../src/core/hornArticulation';
import {
  buildEnclosure,
  chordAndColorPcs,
  chordTonePcs,
  generateIdiomaticHornSolo,
  measureSilenceRatio,
  resolveGuideToneStep,
} from '../src/core/melodicGrammar';
import { blocksFor, realizeSymbolicBlock } from '../src/core/symbolicBlocks';
import {
  JAZZ_THEMES,
  buildHornBackgroundComping,
  selectBackgroundHorns,
  themeSegments,
} from '../src/data/jazzClub';

const M44: Meter = { num: 4, den: 4 };
const BAR = barTicks(M44);

describe('Motor Melódico de Jazz — Validador Físico de Slide do Trombone e DSP por Instrumento', () => {
  it('isValidTromboneSlide valida exatamente as parciais da 1ª posição (aceita F3→D3, C4→B3, D4→B3, G3→E3, A3→F3; rejeita B3→G3 e C4→G3)', () => {
    // Casos válidos descendo (na mesma série harmônica dentro das posições 1..7)
    expect(isValidTromboneSlide(53, 50)).toBe(true); // F3 → D3
    expect(isValidTromboneSlide(60, 59)).toBe(true); // C4 → B3
    expect(isValidTromboneSlide(62, 59)).toBe(true); // D4 → B3
    expect(isValidTromboneSlide(55, 52)).toBe(true); // G3 → E3
    expect(isValidTromboneSlide(57, 53)).toBe(true); // A3 → F3

    // Casos válidos subindo (simétricos)
    expect(isValidTromboneSlide(50, 53)).toBe(true); // D3 → F3
    expect(isValidTromboneSlide(59, 62)).toBe(true); // B3 → D4

    // Casos inválidos (cruzamento de parcial ou > 4 semitons)
    expect(isValidTromboneSlide(59, 55)).toBe(false); // B3 → G3
    expect(isValidTromboneSlide(60, 55)).toBe(false); // C4 → G3 (5 semitons)
    expect(isValidTromboneSlide(60, 60)).toBe(false); // 0 semitons

    // No DSP: slide_to válido produz glide contínuo nos últimos ~100 ms; inválido cai em lip slur limpo ('normal')
    const validPlan = hornArticulationPlan(
      { inst: 'trombone', artic: 'slide_to', vel: 0.85, midi: 62, slideToMidi: 59 },
      0.8,
      'open',
      0.5,
    );
    expect(validPlan.effectiveArtic).toBe('slide_to');
    expect(validPlan.detune[validPlan.detune.length - 1].v).toBe(-300);
    const glideDur = validPlan.detune[validPlan.detune.length - 1].t - validPlan.detune[1].t;
    expect(glideDur).toBeGreaterThanOrEqual(0.08);
    expect(glideDur).toBeLessThanOrEqual(0.11);

    const invalidPlan = hornArticulationPlan(
      { inst: 'trombone', artic: 'slide_to', vel: 0.85, midi: 59, slideToMidi: 55 },
      0.8,
      'open',
      0.5,
    );
    expect(invalidPlan.effectiveArtic).toBe('normal');
    expect(invalidPlan.detune.every(p => p.v === 0)).toBe(true);

    // Trombone scoop: 2–3 semitons abaixo (-200..-300 cents) em 80–150 ms
    const tbnScoop = hornArticulationPlan({ inst: 'trombone', artic: 'scoop', vel: 0.85, midi: 60 }, 0.6, 'open', 0.5);
    expect(tbnScoop.detune[0].v).toBeLessThanOrEqual(-200);
    expect(tbnScoop.detune[0].v).toBeGreaterThanOrEqual(-300);
    expect(tbnScoop.detune[1].t).toBeGreaterThanOrEqual(0.08);
    expect(tbnScoop.detune[1].t).toBeLessThanOrEqual(0.15);
  });

  it('Trompete bloqueia scoop abaixo de E4 (MIDI 64) e aplica fall sustentando metade e caindo ~4 semitons nos últimos 0.4 tempos', () => {
    expect(TRUMPET_MIN_SCOOP_MIDI).toBe(64);
    expect(isTrumpetScoopAllowed(63)).toBe(false); // Eb4 bloqueado
    expect(isTrumpetScoopAllowed(64)).toBe(true); // E4 permitido

    const blocked = hornArticulationPlan({ inst: 'trumpet', artic: 'scoop', vel: 0.8, midi: 63 }, 0.5, 'open', 0.5);
    expect(blocked.effectiveArtic).toBe('normal');
    expect(blocked.detune.every(p => p.v === 0)).toBe(true);

    const allowed = hornArticulationPlan({ inst: 'trumpet', artic: 'scoop', vel: 0.8, midi: 68 }, 0.5, 'open', 0.5);
    expect(allowed.effectiveArtic).toBe('scoop');
    expect(allowed.detune[0].v).toBeLessThan(0);

    // Fall do Trompete: sustenta >= metade da nota e cai ~4 semitons (-400 cents) nos últimos 0.4 tempos com decrescendo
    const beatSec = 0.5; // 120 BPM -> 0.4 tempos = 0.20 s
    const fall = hornArticulationPlan({ inst: 'trumpet', artic: 'fall', vel: 0.85, midi: 72 }, 1.0, 'open', beatSec);
    expect(fall.detune[1].v).toBe(0);
    expect(fall.detune[1].t).toBeGreaterThanOrEqual(fall.dur * 0.5 - 0.001);
    expect(fall.detune[2].v).toBeCloseTo(-400, 0);
    expect(fall.dur - fall.detune[1].t).toBeLessThanOrEqual(0.4 * beatSec + 0.01);
    // Decrescendo durante o fall
    const gainAtFallStart = fall.gain[2].v;
    const gainAtDur = fall.gain[3].v;
    expect(gainAtDur).toBeLessThan(gainAtFallStart * 0.5);
  });

  it('Sax Tenor aplica abafamento transitório no low-pass em ghost notes e vibrato tardio (~5 Hz, ±25 cents após 55–60%) em vib_late', () => {
    const normalSax = hornArticulationPlan({ inst: 'sax', artic: 'normal', vel: 0.8, midi: 62 }, 0.5, 'open', 0.5);
    const ghostSax = hornArticulationPlan({ inst: 'sax', artic: 'ghost', vel: 35 / 127, midi: 62 }, 0.25, 'open', 0.5);

    expect(ghostSax.ghostMuffled).toBe(true);
    // Abafamento real no filtro low-pass (corte drasticamente menor e fechando durante a nota)
    expect(ghostSax.lowpass).toBeLessThan(normalSax.lowpass * 0.45);
    expect(ghostSax.lowpassEnv[2].v).toBeLessThan(ghostSax.lowpassEnv[1].v);

    // Vibrato tardio em nota longa (>= 1.5 tempos): ~5 Hz, ±25 cents a partir de 55–60% da duração
    const beatSec = 0.5;
    const vibSax = hornArticulationPlan({ inst: 'sax', artic: 'vib_late', vel: 0.82, midi: 62 }, 1.0, 'open', beatSec);
    expect(vibSax.vibrato).not.toBeNull();
    expect(vibSax.vibrato!.hz).toBeCloseTo(5.0, 1);
    expect(vibSax.vibrato!.cents).toBeCloseTo(25, 0);
    const ratio = vibSax.vibrato!.delaySec / vibSax.dur;
    expect(ratio).toBeGreaterThanOrEqual(0.55);
    expect(ratio).toBeLessThanOrEqual(0.60);
  });

  it('fp_swell implementa ataque nítido -> recuo ~55% em 0.25 tempo -> crescendo suave até velFinal', () => {
    const beatSec = 0.5; // 0.25 tempo = 0.125 s
    const fp = hornArticulationPlan({ inst: 'trombone', artic: 'fp_swell', vel: 0.6, midi: 58 }, 1.5, 'open', beatSec);
    const [, atkPt, dipPt, crestPt, endPt] = fp.gain;

    expect(atkPt.t).toBeLessThanOrEqual(0.03);
    expect(dipPt.t).toBeCloseTo(0.25 * beatSec, 2);
    expect(dipPt.v / atkPt.v).toBeCloseTo(0.55, 2);
    expect(crestPt.v).toBeGreaterThan(atkPt.v);
    expect(endPt.v).toBe(0);
  });
});

describe('Motor Melódico de Jazz — Gramática Melódica, Enclosures, Off-Beat 1 e Identidade dos 3 Sopros', () => {
  it('resolve notas-guia por semitom em ii–V–I (C→B, F→E) e Blues (Eb→D, A→Ab) e constrói enclosures clássicos (C→Bb→B, F→Eb→E)', () => {
    const iivi = segments(progression('Dm7 | G7 | Cmaj7 | A7', M44).events, 4, M44);
    const stepDmToG = resolveGuideToneStep(iivi[0].chord, iivi[1].chord, 60, { min: 53, max: 72 });
    expect(Math.abs(stepDmToG.semitones)).toBe(1);
    expect(mod(stepDmToG.fromMidi, 12)).toBe(0); // C (7ª de Dm7)
    expect(mod(stepDmToG.targetMidi, 12)).toBe(11); // B (3ª de G7)

    const stepGToC = resolveGuideToneStep(iivi[1].chord, iivi[2].chord, 65, { min: 53, max: 72 });
    expect(Math.abs(stepGToC.semitones)).toBe(1);
    expect(mod(stepGToC.fromMidi, 12)).toBe(5); // F (7ª de G7)
    expect(mod(stepGToC.targetMidi, 12)).toBe(4); // E (3ª de Cmaj7)

    const blues = segments(progression('F7 | Bb7 | F7 | C7', M44).events, 4, M44);
    const stepFToBb = resolveGuideToneStep(blues[0].chord, blues[1].chord, 63, { min: 53, max: 72 });
    expect(Math.abs(stepFToBb.semitones)).toBe(1);
    expect([3, 9]).toContain(mod(stepFToBb.fromMidi, 12)); // Eb ou A
    expect([2, 8]).toContain(mod(stepFToBb.targetMidi, 12)); // D ou Ab

    // Enclosures: acima diatônico + abaixo cromático -> alvo
    const encB = buildEnclosure(71, iivi[1].chord, { min: 60, max: 84 }); // B4 (3ª de G7)
    expect(encB.map(m => mod(m, 12))).toEqual([0, 10, 11]); // C -> Bb -> B

    const encE = buildEnclosure(64, iivi[2].chord, { min: 53, max: 76 }); // E4 (3ª de Cmaj7)
    expect(encE.map(m => mod(m, 12))).toEqual([5, 3, 4]); // F -> Eb -> E
  });

  it('fim da Síndrome do Tempo 1 (>= 40% começam com beat > 0 e nunca duas frases seguidas no mesmo início) + >= 20% silêncio + alinhamento bebop', () => {
    const segs = themeSegments(JAZZ_THEMES[1]); // Standard ii-V-I em C (16 comp.)

    for (const inst of ['trombone', 'sax', 'trumpet'] as const) {
      let offBeatOne = 0;
      let prevStart: number | null = null;
      const totalPhrases = 18;

      for (let i = 0; i < totalPhrases; i++) {
        const startBar = (i * 4) % 16;
        const { notes, startBeat } = generateIdiomaticHornSolo(inst, segs, startBar, 4, M44, {
          seed: i + 1,
          prevStartBeat: prevStart,
        });
        expect(notes.length).toBeGreaterThan(4);

        if (startBeat > 0) offBeatOne++;
        if (prevStart !== null) {
          expect(Math.abs(startBeat - prevStart), `${inst} frase ${i} não repete início`).toBeGreaterThan(0.01);
        }
        prevStart = startBeat;

        // Taxa de silêncio/respiração >= 20% em blocos de 4 compassos
        const silence = measureSilenceRatio(notes, startBar * BAR, (startBar + 4) * BAR);
        expect(silence, `${inst} frase ${i} silêncio`).toBeGreaterThanOrEqual(0.20);

        // Última nota em tempo forte é nota do acorde (1, 3, 5, 7) com duração >= 1.0 tempo + pausa
        const last = notes[notes.length - 1];
        expect(mod(last.tick - startBar * BAR, PPQ)).toBe(0);
        expect(last.dur).toBeGreaterThanOrEqual(PPQ);
        expect(last.tick + last.dur).toBeLessThanOrEqual((startBar + 4) * BAR - PPQ / 2);
        const segLast = segs.find(s => mod(last.tick, 16 * BAR) >= s.start && mod(last.tick, 16 * BAR) < s.end) ?? segs[0];
        expect(chordTonePcs(segLast.chord)).toContain(mod(last.midi, 12));

        // Alinhamento Bebop: >= 80% das notas nos tempos fortes são notas do acorde ou cores (9, 13)
        const strong = notes.filter(n => mod(n.tick - startBar * BAR, PPQ) === 0);
        const onChordOrColor = strong.filter(n => {
          const local = mod(n.tick, 16 * BAR);
          const idx = Math.max(0, segs.findIndex(s => local >= s.start && local < s.end));
          return chordAndColorPcs(segs[idx].chord, segs[(idx + 1) % segs.length]).includes(mod(n.midi, 12));
        });
        expect(onChordOrColor.length / Math.max(1, strong.length), `${inst} alinhamento bebop`).toBeGreaterThanOrEqual(0.8);

        // No máximo 6 notas seguidas por grau conjunto na mesma direção
        let dir = 0;
        let run = 1;
        for (let k = 1; k < notes.length; k++) {
          const diff = notes[k].midi - notes[k - 1].midi;
          const stepDir = diff > 0 ? 1 : diff < 0 ? -1 : 0;
          if (stepDir !== 0 && Math.abs(diff) <= 2 && (dir === 0 || stepDir === dir)) {
            dir = stepDir;
            run++;
            expect(run, `${inst} corrida escalar`).toBeLessThanOrEqual(6);
          } else {
            dir = Math.abs(diff) <= 2 ? stepDir : 0;
            run = 1;
          }
        }
      }

      expect(offBeatOne / totalPhrases, `${inst} taxa fora do tempo 1`).toBeGreaterThanOrEqual(0.45);
    }
  });

  it('valida identidade idiomática de cada sopro: ghost + vib_late no Sax, contraste em notas repetidas e scoop >= E4 no Trompete, frases longas e slide validado no Trombone', () => {
    const bluesSegs = themeSegments(JAZZ_THEMES[0]); // Blues em F

    // --- SAX TENOR ---
    const saxSolo = generateIdiomaticHornSolo('sax', bluesSegs, 0, 4, M44, { seed: 2, prevStartBeat: 0.0 });
    const saxGhosts = saxSolo.notes.filter(n => n.artic === 'ghost');
    expect(saxGhosts.length).toBeGreaterThanOrEqual(1);
    for (const g of saxGhosts) {
      expect(g.midiVel).toBeGreaterThanOrEqual(25);
      expect(g.midiVel).toBeLessThanOrEqual(45);
      expect(mod(g.tick, PPQ)).toBe(PPQ / 2); // sempre no contratempo
    }
    const saxLongVib = saxSolo.notes.filter(n => n.dur >= Math.round(PPQ * 1.5));
    expect(saxLongVib.length).toBeGreaterThanOrEqual(1);
    expect(saxLongVib.every(n => n.artic === 'vib_late')).toBe(true);

    // --- TROMPETE ---
    const tptSolo = generateIdiomaticHornSolo('trumpet', bluesSegs, 0, 4, M44, { seed: 3, prevStartBeat: 0.0 });
    // Notas repetidas no mesmo pitch com contraste obrigatório >= 10 pontos de velocity
    const repeatedPairs: { a: typeof tptSolo.notes[0]; b: typeof tptSolo.notes[0] }[] = [];
    for (let i = 1; i < tptSolo.notes.length; i++) {
      if (tptSolo.notes[i].midi === tptSolo.notes[i - 1].midi) {
        repeatedPairs.push({ a: tptSolo.notes[i - 1], b: tptSolo.notes[i] });
      }
    }
    expect(repeatedPairs.length).toBeGreaterThanOrEqual(1);
    for (const pair of repeatedPairs) {
      expect(Math.abs(pair.b.midiVel - pair.a.midiVel)).toBeGreaterThanOrEqual(10);
    }
    // Nenhum scoop abaixo de E4 (MIDI 64)
    expect(tptSolo.notes.filter(n => n.artic === 'scoop').every(n => n.midi >= TRUMPET_MIN_SCOOP_MIDI)).toBe(true);
    expect(tptSolo.notes.some(n => n.artic === 'fall')).toBe(true);

    // --- TROMBONE ---
    const tbnSolo = generateIdiomaticHornSolo('trombone', bluesSegs, 0, 4, M44, { seed: 4, prevStartBeat: 0.0 });
    const longNotes = tbnSolo.notes.filter(n => n.dur >= PPQ);
    expect(longNotes.length / tbnSolo.notes.length).toBeGreaterThanOrEqual(0.35);
    // Todos os slide_to emitidos são fisicamente válidos
    for (const s of tbnSolo.notes.filter(n => n.artic === 'slide_to')) {
      expect(s.slideToMidi).toBeDefined();
      expect(isValidTromboneSlide(s.midi, s.slideToMidi!)).toBe(true);
    }
    // Blocos simbólicos realizados também respeitam >= 20% de silêncio nos solos de 4 compassos
    for (const inst of ['trombone', 'sax', 'trumpet'] as const) {
      const blocks4 = blocksFor(inst, 'jazz', 'solo-4bar');
      for (const blk of blocks4) {
        const realized = realizeSymbolicBlock(blk, bluesSegs, 0, M44, 'SOLO', 120, { salt: 5 });
        const silence = measureSilenceRatio(realized, 0, 4 * BAR);
        expect(silence, `${blk.id} silêncio realizado`).toBeGreaterThanOrEqual(0.20);
      }
    }
  });
});

describe('Motor Melódico de Jazz — Três Modelos de Background Comping (PAD, PUNCH, RIFF)', () => {
  const theme = JAZZ_THEMES[0]; // Blues em F (12 compassos)
  const segs = themeSegments(theme);

  it('limita a no máximo 2 sopros ativos em BACKGROUND (exceto Tutti), velocity <= solista - 15 e voicings sem fundamental', () => {
    expect(selectBackgroundHorns(['trumpet', 'trombone', 'sax'], false)).toHaveLength(2);
    expect(selectBackgroundHorns(['trumpet', 'trombone', 'sax'], true)).toHaveLength(3);

    const soloistVel = 96;
    for (const mode of ['PAD', 'PUNCH', 'RIFF'] as const) {
      const limited = buildHornBackgroundComping(segs, theme.meter, 1, {
        mode,
        activeHorns: ['trumpet', 'trombone', 'sax'],
        tutti: false,
        soloistMidiVel: soloistVel,
      });
      const insts = new Set(limited.map(e => e.inst));
      expect(insts.size, `${mode} max 2 sopros`).toBeLessThanOrEqual(2);
      expect(limited.every(e => e.bgMode === mode)).toBe(true);

      // Velocity sempre <= solista - 15 e voicings 100% sem fundamental (rootless)
      for (const ev of limited) {
        expect(Math.round(ev.vel * 127), `${mode} vel <= solista - 15`).toBeLessThanOrEqual(soloistVel - 15);
        // No PUNCH em beat 3.5 há antecipação harmônica do acorde seguinte
        const inBar = mod(ev.tick, BAR);
        const harmTick = mode === 'PUNCH' && inBar === 3 * PPQ + PPQ / 2 ? ev.tick + PPQ / 2 : ev.tick;
        const local = mod(harmTick, theme.bars * BAR);
        const seg = segs.find(s => local >= s.start && local < s.end) ?? segs[0];
        const rootPc = pcOf(seg.chord.root);
        expect(mod(ev.midi, 12), `${mode} rootless em ${seg.symbol}`).not.toBe(rootPc);
      }

      // Em Tutti, libera todos os 3 sopros
      const tuttiEvs = buildHornBackgroundComping(segs, theme.meter, 1, {
        mode,
        activeHorns: ['trumpet', 'trombone', 'sax'],
        tutti: true,
        soloistMidiVel: soloistVel,
      });
      expect(new Set(tuttiEvs.map(e => e.inst)).size, `${mode} tutti`).toBe(3);
    }
  });

  it('PAD gera notas longas (2–4 tempos) de notas-guia com swell / fp_swell', () => {
    const pad = buildHornBackgroundComping(segs, theme.meter, 1, { mode: 'PAD', tutti: false });
    expect(pad.length).toBeGreaterThan(10);
    expect(pad.every(e => e.artic === 'fp_swell' || e.artic === 'swell')).toBe(true);
    expect(pad.some(e => e.artic === 'fp_swell')).toBe(true);
    expect(pad.every(e => e.dur >= PPQ * 1.8 && e.dur <= PPQ * 4)).toBe(true);
  });

  it('PUNCH gera ataques curtos staccato (~45% gate) nos contratempos / Charleston com antecipação no beat 3.5', () => {
    const punch = buildHornBackgroundComping(segs, theme.meter, 2, { mode: 'PUNCH', tutti: false });
    expect(punch.length).toBeGreaterThan(10);
    expect(punch.every(e => e.artic === 'staccato')).toBe(true);
    expect(punch.every(e => e.dur <= Math.round(PPQ * 0.5))).toBe(true);

    const beatsUsed = new Set(punch.map(e => mod(e.tick, BAR) / PPQ));
    expect(beatsUsed.has(1.5)).toBe(true);
    expect(beatsUsed.has(3.5)).toBe(true);
    expect(beatsUsed.has(0)).toBe(true);

    // Verifica antecipação harmônica real no "e" do 4 (beat 3.5 do comp. 1 -> acorde Bb7 do comp. 2)
    const antBar0 = punch.filter(e => e.bar === 0 && mod(e.tick, BAR) === 3 * PPQ + PPQ / 2);
    expect(antBar0.length).toBeGreaterThan(0);
    expect(antBar0.every(e => e.chord === 'Bb7')).toBe(true);
  });

  it('RIFF gera motivo de 2 compassos com >= 45% de silêncio e Regra do Três (varia remate na 3ª/4ª repetição)', () => {
    const riff = buildHornBackgroundComping(segs, theme.meter, 3, { mode: 'RIFF', tutti: false });
    const saxRiff = riff.filter(e => e.inst === 'sax');
    expect(saxRiff.length).toBeGreaterThanOrEqual(20);

    // Verifica >= 45% de silêncio em cada bloco de 2 compassos
    for (let b = 0; b < theme.bars; b += 2) {
      const cycleNotes = saxRiff.filter(e => e.tick >= b * BAR && e.tick < (b + 2) * BAR);
      const silence = measureSilenceRatio(cycleNotes, b * BAR, (b + 2) * BAR);
      expect(silence, `RIFF comp. ${b + 1}-${b + 2} silêncio`).toBeGreaterThanOrEqual(0.45);
    }

    // Regra do Três: 1ª e 2ª repetições mantêm o mesmo padrão rítmico; 3ª repetição (comp. 5-6) varia o remate!
    const repSignature = (repIdx: number) =>
      saxRiff
        .filter(e => e.tick >= repIdx * 2 * BAR && e.tick < (repIdx + 1) * 2 * BAR)
        .map(e => `${((e.tick - repIdx * 2 * BAR) / PPQ).toFixed(1)}:${e.artic}`)
        .join(',');

    expect(repSignature(0)).toBe(repSignature(1));
    expect(repSignature(2)).not.toBe(repSignature(0));

    // Primeira repetição (comp. 1 = F7) usa o desenho 5 -> 5 -> b7 -> 3 -> 5 (C -> C -> Eb -> A -> C)
    const rep0Pcs = saxRiff
      .filter(e => e.tick >= 0 && e.tick < 2 * BAR)
      .map(e => mod(e.midi, 12));
    const f7 = segs[0].chord;
    const pc5 = pcOf(chordTone(f7, '5'));
    const pcB7 = pcOf(chordTone(f7, 'b7'));
    const pc3 = pcOf(chordTone(f7, '3'));
    expect(rep0Pcs).toEqual([pc5, pc5, pcB7, pc3, pc5]);
  });
});
