import { describe, expect, it } from 'vitest';
import {
  A_ANCHORS, BARBERSHOP_7TH_CENTS, BASS_EXTREME_MIN, BASS_SAFE_MAX, BASS_SAFE_MIN, DEFAULT_ANCHOR,
  classifyBassRegister, enforceBassRange, formatVocalPitch, intervalFromAnchor, isVocalMidiAllowed,
  ji7CentsOffset, midiToBrName, midiToHz12TET, vocalFrequencyHz,
} from '../src/core/vocal';
import { defaultQuartetMix, effectiveVocalGain } from '../src/audio/vocalEngine';
import { QUARTET_ARRANGEMENTS, buildQuartetSong, effectiveBassMidi } from '../src/learn/vocal/arrangements';
import { ALL_VOCAL_LESSONS, VOCAL_LEVELS, resolveExerciseMidi } from '../src/learn/vocal/curriculum';
import { COOLDOWN_PROTOCOL, VOCAL_HEALTH_WARNING, WARMUP_PROTOCOL } from '../src/learn/vocal/protocols';

describe('Canto de Quarteto — Afinação Justa 7-Limit (4:5:6:7)', () => {
  it('calcula exatamente os desvios em cents: 0, +1.96, -13.69 e -31.17', () => {
    expect(BARBERSHOP_7TH_CENTS.root).toBe(0);
    expect(BARBERSHOP_7TH_CENTS.fifth).toBeCloseTo(1.96, 2);
    expect(BARBERSHOP_7TH_CENTS.majorThird).toBeCloseTo(-13.69, 2);
    expect(BARBERSHOP_7TH_CENTS.harmonicSeventh).toBeCloseTo(-31.17, 2);

    expect(ji7CentsOffset(0)).toBeCloseTo(0, 6);
    expect(ji7CentsOffset(7)).toBeCloseTo(1.955, 2);
    expect(ji7CentsOffset(4)).toBeCloseTo(-13.686, 2);
    expect(ji7CentsOffset(10)).toBeCloseTo(-31.174, 2);
  });

  it('gera razões acústicas exatas 4:5:6:7 no modo ji7 e igualdade no modo 12tet', () => {
    const rootMidi = 36; // C2
    const fRoot = vocalFrequencyHz(36, rootMidi, 'ji7');
    const fThird = vocalFrequencyHz(40, rootMidi, 'ji7');
    const fFifth = vocalFrequencyHz(43, rootMidi, 'ji7');
    const fSeventh = vocalFrequencyHz(46, rootMidi, 'ji7');

    expect(fRoot).toBeCloseTo(midiToHz12TET(36), 6);
    expect(fThird / fRoot).toBeCloseTo(5 / 4, 6);
    expect(fFifth / fRoot).toBeCloseTo(3 / 2, 6);
    expect(fSeventh / fRoot).toBeCloseTo(7 / 4, 6);

    // Em 12-TET retorna exatamente o temperamento igual
    expect(vocalFrequencyHz(46, rootMidi, '12tet')).toBeCloseTo(midiToHz12TET(46), 6);
    expect(fSeventh).toBeLessThan(vocalFrequencyHz(46, rootMidi, '12tet'));
  });
});

describe('Canto de Quarteto — Âncora fixa de Lá natural', () => {
  it('define A2 = 110 Hz (Lá1 BR) como padrão, A3 = 220 Hz (Lá2 BR) e A4 = 440 Hz (Lá3 BR instrumental)', () => {
    expect(DEFAULT_ANCHOR).toBe('A2');

    expect(A_ANCHORS.A2.midi).toBe(45);
    expect(A_ANCHORS.A2.hz).toBe(110);
    expect(A_ANCHORS.A2.brName).toBe('Lá1 BR');
    expect(A_ANCHORS.A2.instrumentalOnly).toBe(false);
    expect(midiToHz12TET(A_ANCHORS.A2.midi)).toBeCloseTo(110, 4);
    expect(formatVocalPitch(45)).toBe('A2 · Lá1 BR');

    expect(A_ANCHORS.A3.midi).toBe(57);
    expect(A_ANCHORS.A3.hz).toBe(220);
    expect(A_ANCHORS.A3.brName).toBe('Lá2 BR');
    expect(midiToHz12TET(A_ANCHORS.A3.midi)).toBeCloseTo(220, 4);
    expect(formatVocalPitch(57)).toBe('A3 · Lá2 BR');

    expect(A_ANCHORS.A4.midi).toBe(69);
    expect(A_ANCHORS.A4.hz).toBe(440);
    expect(A_ANCHORS.A4.brName).toBe('Lá3 BR');
    expect(A_ANCHORS.A4.instrumentalOnly).toBe(true);
    expect(midiToHz12TET(A_ANCHORS.A4.midi)).toBeCloseTo(440, 4);
    expect(formatVocalPitch(69)).toBe('A4 · Lá3 BR');

    expect(midiToBrName(33)).toBe('Lá0 BR');
    expect(midiToBrName(31)).toBe('Sol0 BR');
  });

  it('descreve corretamente o intervalo entre o Lá de referência e a nota inicial', () => {
    expect(intervalFromAnchor(45, 45)).toContain('uníssono');
    expect(intervalFromAnchor(45, 40)).toContain('4ª justa abaixo');
    expect(intervalFromAnchor(45, 38)).toContain('5ª justa abaixo');
    expect(intervalFromAnchor(45, 33)).toContain('oitava abaixo');
    expect(intervalFromAnchor(45, 52)).toContain('5ª justa acima');
  });
});

describe('Canto de Quarteto — Registros vocais e bloqueio abaixo de C2', () => {
  it('classifica M0, M1, Mix/Passaggio, M2 e Sub-harmônicos F0/2', () => {
    expect(classifyBassRegister(33).id).toBe('M0'); // A1
    expect(classifyBassRegister(31).id).toBe('M0'); // G1
    expect(classifyBassRegister(36).id).toBe('M1'); // C2
    expect(classifyBassRegister(45).id).toBe('M1'); // A2
    expect(classifyBassRegister(55).id).toBe('mix'); // G3 (1º passaggio)
    expect(classifyBassRegister(57).id).toBe('mix'); // A3
    expect(classifyBassRegister(60).id).toBe('mix'); // C4 (2º passaggio)
    expect(classifyBassRegister(64).id).toBe('M2'); // E4 (cabeça/falsete)
    expect(classifyBassRegister(33, 'subharmonic').id).toBe('subharmonic');
    expect(classifyBassRegister(45, 'subharmonic').label).toContain('F0/2');
  });

  it('bloqueia notas abaixo de C2 quando a extensão A1/G1 está desligada e libera quando ligada', () => {
    expect(BASS_SAFE_MIN).toBe(36);
    expect(BASS_SAFE_MAX).toBe(64);
    expect(BASS_EXTREME_MIN).toBe(31);

    // Desligada: B1 (35), A1 (33) e G1 (31) são bloqueadas e elevadas para >= C2
    for (const low of [35, 34, 33, 32, 31]) {
      expect(isVocalMidiAllowed(low, false)).toBe(false);
      const safe = enforceBassRange(low, false);
      expect(safe).toBeGreaterThanOrEqual(BASS_SAFE_MIN);
      expect(safe % 12).toBe(low % 12);
    }

    // Ligada: libera B1, A1 (55 Hz) e G1 (49 Hz), bloqueando abaixo de G1
    expect(isVocalMidiAllowed(35, true)).toBe(true);
    expect(isVocalMidiAllowed(33, true)).toBe(true);
    expect(isVocalMidiAllowed(31, true)).toBe(true);
    expect(isVocalMidiAllowed(30, true)).toBe(false);
    expect(enforceBassRange(33, true)).toBe(33);
    expect(enforceBassRange(31, true)).toBe(31);
  });

  it('todas as aulas V1–V6 e arranjos de quarteto respeitam a trava de C2', () => {
    expect(VOCAL_LEVELS.map(v => v.level)).toEqual(['V1', 'V2', 'V3', 'V4', 'V5', 'V6']);
    expect(ALL_VOCAL_LESSONS.length).toBeGreaterThanOrEqual(10);

    for (const lesson of ALL_VOCAL_LESSONS) {
      for (const n of lesson.exercise.notes) {
        expect(resolveExerciseMidi(n, false), `${lesson.id} seguro`).toBeGreaterThanOrEqual(BASS_SAFE_MIN);
        expect(resolveExerciseMidi(n, true), `${lesson.id} estendido`).toBeGreaterThanOrEqual(BASS_EXTREME_MIN);
      }
      for (const q of lesson.quiz) {
        expect(q.options).toContain(q.answer);
      }
    }

    for (const arr of QUARTET_ARRANGEMENTS) {
      for (const st of arr.steps) {
        expect(effectiveBassMidi(st, false), `${arr.id} seguro`).toBeGreaterThanOrEqual(BASS_SAFE_MIN);
        expect(effectiveBassMidi(st, true), `${arr.id} estendido`).toBeGreaterThanOrEqual(BASS_EXTREME_MIN);
      }
      const songSafe = buildQuartetSong(arr, { speed: 1, temperament: 'ji7', allowExtremeLow: false });
      const bassEvs = songSafe.events.filter(e => e.voice === 'bass');
      expect(bassEvs.every(e => e.midi >= BASS_SAFE_MIN)).toBe(true);
    }

    // Confirma que a aula V4.2 de sub-harmônicos de fato alcança A1 e G1 quando a chave é ligada
    const v42 = ALL_VOCAL_LESSONS.find(l => l.id === 'V4.2')!;
    const v42Unlocked = v42.exercise.notes.map(n => resolveExerciseMidi(n, true));
    expect(v42Unlocked).toContain(33); // A1
    expect(v42Unlocked).toContain(31); // G1
  });

  it('mixer Minus-One de 4 canais aplica Mute e Solo corretamente e protocolos de saúde existem', () => {
    const mix = defaultQuartetMix();
    expect(effectiveVocalGain(mix, 'bass')).toBeGreaterThan(0);

    mix.bass.mute = true;
    expect(effectiveVocalGain(mix, 'bass')).toBe(0);
    expect(effectiveVocalGain(mix, 'tenor1')).toBeGreaterThan(0);

    mix.bass.mute = false;
    mix.tenor2.solo = true;
    expect(effectiveVocalGain(mix, 'tenor2')).toBeGreaterThan(0);
    expect(effectiveVocalGain(mix, 'bass')).toBe(0);
    expect(effectiveVocalGain(mix, 'baritone')).toBe(0);

    expect(WARMUP_PROTOCOL.steps.length).toBeGreaterThanOrEqual(3);
    expect(COOLDOWN_PROTOCOL.steps.length).toBeGreaterThanOrEqual(4);
    expect(COOLDOWN_PROTOCOL.avoid.length).toBeGreaterThanOrEqual(4);
    expect(VOCAL_HEALTH_WARNING.redFlags.join(' ')).toContain('2 semanas');
  });
});
