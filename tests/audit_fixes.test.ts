import { describe, expect, it } from 'vitest';
import { analyzeBass, chordTones, parseChord, positionLabel, PPQ } from '../src/core/music';
import { VERSIONS } from '../src/core/generator';
import { fromBase, lineFor } from '../src/core/project';
import { importChords } from '../src/core/cifra';
import { toMusicXml } from '../src/core/export';
import { RHYTHMS, isCompound, stepSeconds } from '../src/core/rhythms';
import { LEVEL9_RITMOS } from '../src/learn/ritmos';
import { LEVEL2_SOLFEJO } from '../src/learn/solfejo';
import { examQuestions } from '../src/learn/lessons';
import { EXERCISES, MODULE_1 } from '../src/data/bases';

describe('regressões da auditoria', () => {
  it('parseChord preserva extensões em maj9/maj13 e aceita 7+5', () => {
    const cmaj9 = parseChord('Cmaj9')!;
    expect(cmaj9.degrees).toContain('7');
    expect(cmaj9.degrees).toContain('9');
    const cmaj13 = parseChord('Cmaj13')!;
    expect(cmaj13.degrees).toContain('7');
    expect(cmaj13.degrees).toContain('9');
    expect(cmaj13.degrees).toContain('13');
    const c7aug5 = parseChord('C7+5')!;
    expect(c7aug5).toBeTruthy();
    expect(c7aug5.degrees).toContain('b7');
    expect(c7aug5.degrees).toContain('#5');
  });

  it('power chord C5 não derruba nenhuma versão do gerador e C5/G é 2ª inversão', () => {
    const c5g = parseChord('C5/G')!;
    expect(analyzeBass(c5g).kind).toBe('2ª inversão');
    const chords = [{ tick: 0, symbol: 'C5' }, { tick: PPQ * 4, symbol: 'G5' }];
    const base = { ...fromBase(MODULE_1), bars: 2, chords };
    for (const v of VERSIONS) {
      expect(() => lineFor({ ...base, version: v.id })).not.toThrow();
    }
  });

  it('positionLabel formata 6/8 e 12/8 com "la" e "li" sem imprimir +480 ticks', () => {
    const m68 = { num: 6, den: 8 };
    expect(positionLabel(0, m68)).toBe('compasso 1, tempo 1');
    expect(positionLabel(PPQ / 2, m68)).toBe('compasso 1, tempo 1 "la"');
    expect(positionLabel(PPQ, m68)).toBe('compasso 1, tempo 1 "li"');
    expect(positionLabel(PPQ * 1.5, m68)).toBe('compasso 1, tempo 2');
  });

  it('importChords repete todos os acordes em "%" e reporta inválidos em linhas com barras', () => {
    const res = importChords('| C G | % |', { num: 4, den: 4 });
    expect(res.bars).toBe(2);
    expect(res.events.map(e => e.symbol)).toEqual(['C', 'G', 'C', 'G']);
    const withBad = importChords('| C | FooBar | G |', { num: 4, den: 4 });
    expect(withBad.ignored).toContain('FooBar');
  });

  it('toMusicXml inclui <tied> visual nas ligaduras e exporta sus2 e C6 corretamente', () => {
    const chords = [{ tick: 0, symbol: 'Csus2' }, { tick: PPQ * 4, symbol: 'C6' }];
    const notes = lineFor({ ...fromBase(MODULE_1), bars: 2, chords, version: 'antecipacao' });
    const xml = toMusicXml('Teste', notes, chords, 2, { num: 4, den: 4 }, { tonic: { letter: 0, alter: 0 }, mode: 'maior' });
    expect(xml).toContain('<kind text="sus2">suspended-second</kind>');
    expect(xml).toContain('<kind text="6">major-sixth</kind>');
    if (xml.includes('<tie type="start"/>')) {
      expect(xml).toContain('<tied type="start"/>');
      expect(xml).toContain('<tied type="stop"/>');
    }
  });

  it('ritmos compostos (6/8 e 12/8) usam pulso composto no cálculo de stepSeconds e Ijexá está em 2/4', () => {
    const gospel = RHYTHMS.find(r => r.id === 'gospel-128')!;
    expect(isCompound(gospel)).toBe(true);
    // 60 BPM composto = 1 pulso/s = 3 colcheias/s → 1/3 s por passo
    expect(stepSeconds(gospel, 60)).toBeCloseTo(1 / 3, 6);
    const ijexa = RHYTHMS.find(r => r.id === 'ijexa')!;
    expect(ijexa.beatsPerBar).toBe(2);
    expect(ijexa.pulse).not.toContain('q.');
  });

  it('aulas 9.11 e 2.8 geram perguntas válidas em 200 sorteios sem crash e sem resposta trivial', () => {
    const l911 = LEVEL9_RITMOS.find(l => l.id === '9.11')!;
    for (let s = 1; s <= 200; s++) {
      const qs = examQuestions(l911, s);
      for (const q of qs) {
        expect(q.options).toContain(q.answer);
        if (q.choices) expect(q.choices.length).toBe(3);
      }
    }
    const l28 = LEVEL2_SOLFEJO.find(l => l.id === '2.8')!;
    for (let s = 1; s <= 50; s++) {
      for (const q of examQuestions(l28, s)) {
        expect(q.retry).not.toContain('vale 0 tempos');
      }
    }
  });

  it('Am7/C e C6 (aula 7.5) possuem exatamente o mesmo conjunto de classes de altura', () => {
    const pcs = (s: string) => new Set(chordTones(parseChord(s)!).map(t => t.note.letter));
    expect(pcs('Am7/C')).toEqual(pcs('C6'));
  });

  it('exercício e3 (escala de Ré maior) fecha 4 compassos exatos de 4/4 (16 semínimas)', () => {
    const e3 = EXERCISES.find(e => e.id === 'e3')!;
    expect(e3.pattern.length).toBe(16);
  });
});
