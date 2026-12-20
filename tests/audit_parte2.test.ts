import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildRecordingAlignment,
  buildSong,
  fromBase,
  fromBasePreset,
  lineFor,
  prunePinsForChordEdit,
  transposeProject,
} from '../src/core/project';
import { drums, keys } from '../src/core/backing';
import { BASES } from '../src/data/bases';
import { PPQ, barTicks, segments } from '../src/core/music';
import { playable } from '../src/core/cello';
import { walkBar } from '../src/learn/level6';
import { LEVEL10, lineFits } from '../src/learn/level10';
import { LEVEL9_RITMOS } from '../src/learn/ritmos';
import { LEVEL2_SOLFEJO } from '../src/learn/solfejo';
import { classifyBassRegister } from '../src/core/vocal';
import { midiOf, pitch } from '../src/learn/theory';

const midi = (n: string) => midiOf(pitch(n));

describe('Auditoria Parte 2 — Biblioteca, Laboratório, Lições e Visual/Mobile', () => {
  it('Biblioteca: buildRecordingAlignment detecta 3/4 e tom Bb em "Jazz à 3 temps - Bb" e usa timestamps reais (c.time + beats)', () => {
    const aligned = buildRecordingAlignment({
      title: 'Jazz à 3 temps - Bb',
      analysis: {
        bpm: 112,
        key: 'C',
        keyConfidence: 0.41,
        firstBeatSec: 0,
        bars: 12,
        beats: [0, 0.54, 1.07, 1.61, 2.14, 2.68, 3.21],
        chords: [
          { bar: 1, time: 0.02, symbol: 'Bbmaj7', confidence: 'alta' },
          { bar: 2, time: 1.62, symbol: 'G7', confidence: 'baixa' },
          { bar: 3, time: 3.2, symbol: 'Cm7', confidence: 'media' },
        ],
      },
    });
    expect(aligned.meter).toEqual({ num: 3, den: 4 });
    expect(aligned.key).toBe('Bb');
    expect(aligned.chords[0]).toEqual({ tick: 0, symbol: 'Bbmaj7' });
    expect(aligned.chords[1]).toEqual({ tick: 3 * PPQ, symbol: 'G7' });
    expect(aligned.chords[2]).toEqual({ tick: 6 * PPQ, symbol: 'Cm7' });
    expect(aligned.lowConfidenceBars).toContain(2);
  });

  it('Laboratório: transposeProject preserva e transpõe pins e myLine dentro da tessitura do violoncelo (nunca zera trabalho do aluno)', () => {
    const base = fromBase(BASES[0]);
    const generated = lineFor(base);
    const pinnedNote = { ...generated[0] };
    const withWork = {
      ...base,
      pins: { [base.version]: { [pinnedNote.tick]: pinnedNote } },
      myLine: generated.slice(0, 4),
    };

    const transposed = transposeProject(withWork, 'G');
    expect(transposed.key).toBe('G');
    expect(Object.keys(transposed.pins[base.version] ?? {})).toHaveLength(1);
    const transposedPin = transposed.pins[base.version]![pinnedNote.tick]!;
    expect(playable(transposedPin.midi)).toBe(true);
    expect(transposedPin.midi).not.toBe(pinnedNote.midi);

    expect(transposed.myLine).toHaveLength(4);
    for (const n of transposed.myLine) {
      expect(playable(n.midi)).toBe(true);
    }
  });

  it('Laboratório: prunePinsForChordEdit preserva pins em compassos cujo acorde não mudou', () => {
    const meter = { num: 4, den: 4 };
    const bar = barTicks(meter);
    const oldChords = [
      { tick: 0, symbol: 'C' },
      { tick: bar, symbol: 'F' },
    ];
    const newChords = [
      { tick: 0, symbol: 'C' },
      { tick: bar, symbol: 'G7' },
    ];
    const base = fromBase(BASES[0]);
    const sampleNote = lineFor(base)[0];
    const pins = {
      raiz: {
        0: { ...sampleNote, tick: 0 },
        [bar]: { ...sampleNote, tick: bar },
      },
    };
    const pruned = prunePinsForChordEdit(pins, oldChords, newChords, 2, meter);
    expect(pruned.raiz?.[0]).toBeDefined();
    expect(pruned.raiz?.[bar]).toBeUndefined();
  });

  it('Acompanhamento: suporta entrada gradual (sem entrar tudo no compasso 1), valsa 3/4 autêntica e 6/8 composto', () => {
    const jazzBase = BASES.find(b => b.genre === 'Jazz' && b.id !== 'mod-1')!;
    const proj = fromBasePreset(jazzBase);
    expect(proj.introMode).toBe('gradual');

    const fullSong = buildSong({ ...proj, introMode: 'direto' });
    const gradualSong = buildSong({ ...proj, introMode: 'gradual' });
    const bar = barTicks(proj.meter);
    const fullBar1Keys = fullSong.events.filter(e => e.kind === 'key' && e.tick < bar).length;
    const gradualBar1Keys = gradualSong.events.filter(e => e.kind === 'key' && e.tick < bar).length;
    expect(gradualBar1Keys).toBeLessThan(fullBar1Keys);

    const waltzDrums = drums('swing', 4, { num: 3, den: 4 });
    const waltzBar = barTicks({ num: 3, den: 4 });
    expect(waltzDrums.some(d => d.drum === 'ride' && d.tick === 0)).toBe(true);
    expect(waltzDrums.some(d => d.drum === 'hat' && d.tick === PPQ)).toBe(true);
    expect(waltzDrums.every(d => d.tick < 4 * waltzBar)).toBe(true);

    const compoundDrums = drums('soul', 2, { num: 6, den: 8 });
    const compoundBar = barTicks({ num: 6, den: 8 });
    expect(compoundDrums.some(d => (d.drum === 'rim' || d.drum === 'snare') && d.tick === Math.round(compoundBar / 2))).toBe(true);
    const compoundSegs = segments([{ tick: 0, symbol: 'Cmaj7' }], 2, { num: 6, den: 8 });
    const compoundKeys = keys('soul', compoundSegs, { num: 6, den: 8 });
    expect(compoundKeys.length).toBeGreaterThan(0);
  });

  it('Gerador: evita saltos > 1 oitava (13–19 st) entre notas consecutivas nas bases da Biblioteca', () => {
    for (const base of BASES) {
      const proj = fromBasePreset(base);
      const notes = lineFor(proj);
      for (let i = 1; i < notes.length; i++) {
        const leap = Math.abs(notes[i].midi - notes[i - 1].midi);
        expect(leap, `${base.id} (${proj.version}) tick ${notes[i].tick}`).toBeLessThanOrEqual(12);
      }
    }
  });

  it('Lição 6 (Walking Bass): walkBar evita salto de 15 semitons (G3 → E2) em C → F e D → G', () => {
    for (const [a, b] of [['C', 'F'], ['D', 'G'], ['Dm7', 'G7']] as const) {
      for (const how of ['abaixo', 'acima', 'cerco', 'cromática'] as const) {
        const bar = walkBar(a, b, how);
        for (let i = 1; i < bar.length; i++) {
          const leap = Math.abs(midi(bar[i]) - midi(bar[i - 1]));
          expect(leap, `${a}→${b} ${how} step ${i}`).toBeLessThanOrEqual(12);
        }
      }
    }
  });

  it('Lição 10.1 e 10.3: exemplos de 10.1 passam 100% em lineFits e 10.3 antecipa Fá no "e" do 4 (at: 3.5, dur: 1.5)', () => {
    const l1 = LEVEL10.find(l => l.id === '10.1')!;
    const step2Sounds = l1.steps[1].sounds ?? [];
    expect(step2Sounds).toHaveLength(3);
    for (const s of step2Sounds) {
      const barNotes = (s.columns ?? []).slice(0, 4).map(c => c.b![0]);
      expect(lineFits('C', 'F', barNotes), s.label).toBe(true);
    }

    const l3 = LEVEL10.find(l => l.id === '10.3')!;
    const antCols = l3.steps[1].sounds?.[0].columns ?? [];
    const lastCol = antCols[antCols.length - 1];
    expect(lastCol.at).toBe(3.5);
    expect(lastCol.dur).toBe(1.5);
    expect(lastCol.b?.[0]).toBe('F2');
  });

  it('Lições 9.13 e 2.12 + Canto + Técnica: 9.13 inclui 6/8, 12/8 e 4/4; 2.12 explicita ♩.; registros vocais indicam guia aproximado; Técnica faz clamp [30, 240]', () => {
    const l913 = LEVEL9_RITMOS.find(l => l.id === '9.13')!;
    const times = (l913.steps[2].sounds ?? []).map(s => (s.time ? `${s.time[0]}/${s.time[1]}` : '4/4'));
    expect(times).toContain('6/8');
    expect(times).toContain('12/8');
    expect(times).toContain('4/4');

    const l212 = LEVEL2_SOLFEJO.find(l => l.id === '2.12')!;
    expect(l212.steps[0].text).toContain('♩.');

    const mixReg = classifyBassRegister(57, 'normal');
    expect(mixReg.guidance.toLowerCase()).toContain('aproximada');

    const pagesSrc = readFileSync(resolve(__dirname, '../src/ui/pages.tsx'), 'utf-8');
    expect(pagesSrc).toContain('Math.max(30, Math.min(240, Math.round(bpm || sel.bpm)))');
    expect(pagesSrc).toContain('className="attr-details"');
  });

  it('Visual & Mobile (390×844): menu colapsável, zero overflow horizontal, hit-area no Fingerboard e prefers-reduced-motion completo', () => {
    const css = readFileSync(resolve(__dirname, '../src/styles.css'), 'utf-8');
    expect(css).toContain('overflow-x: clip');
    expect(css).toContain('.split > * { min-width: 0; }');
    expect(css).toContain('overflow-wrap: anywhere');
    expect(css).toContain('.nav-menu-toggle');
    expect(css).toContain('nav.mobile-open .nav-items');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
    expect(css).toContain('.pr-playhead');
    expect(css).toContain('.tuner-needle');

    const fbSrc = readFileSync(resolve(__dirname, '../src/ui/Fingerboard.tsx'), 'utf-8');
    expect(fbSrc).toContain('className="dot-hit"');
  });
});
