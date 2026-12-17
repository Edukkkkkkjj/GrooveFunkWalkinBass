import { describe, expect, it } from 'vitest';
import { ALL, nextLesson, unlocked } from '../src/learn/curriculum';
import { LEVEL4, tones } from '../src/learn/level4';
import { LEVEL3 } from '../src/learn/level3';
import { field, scale, chordNotes } from '../src/learn/harmony';
import { signatureOf } from '../src/learn/GrandStaffData';
import { LEVEL2 } from '../src/learn/level2';
import { attacks, parseRhythm, syllable, totalBeats } from '../src/learn/rhythm';
import { matches } from '../src/learn/lessons';
import { LEVEL1, examQuestions, placement, rng, tapScore, Question } from '../src/learn/lessons';
import { midiOf, noteWord, pitch, placeName, staffStep } from '../src/learn/theory';
import { playable } from '../src/core/cello';
import { chooseFingering } from '../src/core/cello';
import { rulesFor } from '../src/learn/lessons';
import { guideNow, romanOf } from '../src/learn/guide';
import { parseChord, parseKey } from '../src/core/music';
import { fromBase, lineFor } from '../src/core/project';
import { MODULE_1 } from '../src/data/bases';
import { ENTER, cues, diffScene, pose } from '../src/learn/motion';

const midi = (n: string) => midiOf(pitch(n));

/** Recalcula a resposta a partir do que a tela mostra/toca, sem confiar no campo `answer`. */
function check(q: Question) {
  if (q.options) {
    expect(q.options).toContain(q.answer);
    expect(new Set(q.options).size).toBe(q.options.length);
  }
  if (q.find) {
    expect(playable(midi(q.answer))).toBe(true);
    if (q.find.where === 'braço') expect(q.staff!.notes).toEqual([q.answer]);
    else expect(q.staff!.notes).toBeUndefined();
  }
  const note = q.staff?.notes?.[0];
  if (q.prompt === 'Que nota é esta?') expect(q.answer).toBe(noteWord(pitch(note!)));
  if (q.prompt === 'Onde está a nota?') expect(q.answer).toBe(placeName(staffStep(pitch(note!), 'fa')));
  if (q.prompt.startsWith('Ouça duas notas')) {
    const [a, b] = q.sounds![0].notes;
    expect(q.answer).toBe(midi(b) > midi(a) ? 'mais aguda' : 'mais grave');
  }
  if (q.prompt.endsWith('há…')) {
    const [a, b] = q.sounds![0].notes;
    expect(Math.abs(midi(a) - midi(b))).toBe(q.answer === 'tom' ? 2 : 1);
  }
  if (q.prompt.startsWith('Ouça os dois trechos')) expect(q.answer).toBe(q.sounds![1].bpm! > q.sounds![0].bpm! ? 'mais rápido' : 'mais lento');
}

describe('aulas do Nível 1', () => {
  it('posições na clave de fá: cordas soltas e referências', () => {
    const at = (n: string) => placeName(staffStep(pitch(n), 'fa'));
    expect(at('G2')).toBe('1ª linha');
    expect(at('D3')).toBe('3ª linha');
    expect(at('F3')).toBe('4ª linha');
    expect(at('A3')).toBe('5ª linha');
    expect(at('C3')).toBe('2º espaço');
    expect(at('C2')).toBe('2ª linha suplementar abaixo');
    expect(at('C4')).toBe('1ª linha suplementar acima');
    expect(placeName(staffStep(pitch('G4'), 'sol'))).toBe('2ª linha');
  });
  it('gabaritos conferem em 200 sorteios por aula', () => {
    for (const lesson of LEVEL1) {
      const r = rng(lesson.id.length * 17 + 3);
      for (let i = 0; i < 200; i++) check(lesson.quiz(r));
      for (let seed = 1; seed < 20; seed++) expect(examQuestions(lesson, seed)).toHaveLength(lesson.count);
      expect(lesson.pass).toBeLessThanOrEqual(lesson.count);
    }
    for (let seed = 0; seed < 30; seed++) placement(seed).forEach(check);
  });
  it('tudo que uma aula toca ou mostra no braço existe no cello (menos o exemplo de clave de sol)', () => {
    for (const lesson of LEVEL1) for (const s of lesson.steps) {
      [...(s.board ?? []), ...(s.sounds ?? []).flatMap(x => x.notes), ...(s.find ? [s.find.note] : [])]
        .filter(n => n !== 'G4')
        .forEach(n => expect(playable(midi(n)), `${lesson.id} ${n}`).toBe(true));
    }
  });
  it('desbloqueio em sequência', () => {
    expect(unlocked(0, [])).toBe(true);
    expect(unlocked(1, [])).toBe(false);
    expect(unlocked(1, ['1.1'])).toBe(true);
    expect(nextLesson(['1.1'])!.id).toBe('1.2');
    expect(nextLesson(LEVEL1.map(l => l.id))!.id).toBe('2.1');
    expect(nextLesson(ALL.map(l => l.id))).toBeNull();
  });
  it('ritmo: erro medido e toques a mais contados', () => {
    const beats = [1, 2, 3, 4];
    expect(tapScore([1.02, 1.98, 3.05, 4], beats)).toMatchObject({ hits: 4, extra: 0, meanMs: expect.closeTo(22.5, -0.1) });
    expect(tapScore([1, 1.1, 1.2, 2, 3, 4], beats)).toMatchObject({ hits: 4, extra: 2 });
    expect(tapScore([], beats).hits).toBe(0);
  });
});

describe('palco animado', () => {
  const items = [
    { id: 'line0', layer: 'line' as const, x: 90, y: 150 },
    { id: 'note-a', layer: 'note' as const, x: 200, y: 100 },
    { id: 'note-b', layer: 'note' as const, x: 300, y: 90 },
  ];
  it('só o que é novo entra; o que mudou de lugar desliza', () => {
    const d = diffScene(new Map([['line0', { x: 90, y: 150 }], ['note-a', { x: 250, y: 100 }]]), items);
    expect(d.fresh.map(i => i.id)).toEqual(['note-b']);
    expect(d.moved).toMatchObject([{ id: 'note-a', dx: 50, dy: 0 }]);
  });
  it('a nota pousa exatamente quando soa, e o desfoque some ao chegar', () => {
    const list = cues(diffScene(new Map(), items), 10, [12, 12.7]);
    const b = list.find(c => c.id === 'note-b')!;
    expect(b.start + ENTER).toBeCloseTo(12.7);
    expect(pose(b, b.start).blurY).toBeGreaterThan(0);
    expect(pose(b, b.start).blurX).toBe(0); // borra na direção do movimento (vertical)
    expect(pose(b, 12.7)).toMatchObject({ done: true, dx: 0, dy: 0, opacity: 1, blurY: 0 });
  });
});

describe('revisão do usuário: exercícios', () => {
  it('perguntas de duas opções não viciam numa resposta', () => {
    for (const lesson of LEVEL1) for (let seed = 1; seed <= 200; seed++) {
      const two = examQuestions(lesson, seed).filter(q => q.options?.length === 2);
      for (const a of new Set(two.map(q => q.answer))) expect(two.filter(q => q.answer === a).length).toBeLessThanOrEqual(Math.floor((lesson.count * 2) / 3));
    }
  });
  it('1.6 mostra no braço tudo que o exercício cobra; 1.7 demonstra o bequadro', () => {
    const l16 = LEVEL1.find(l => l.id === '1.6')!, board = l16.steps.flatMap(s => s.board ?? []);
    for (const n of ['C2', 'D2', 'E2', 'F2', 'B3', 'C4']) expect(board).toContain(n);
    expect(LEVEL1.find(l => l.id === '1.7')!.steps.some(s => s.staff?.naturals?.length)).toBe(true);
  });
});

describe('braço das aulas', () => {
  it('toda nota pedida ou mostrada no braço está visível pelas regras da aula', () => {
    const visible = (id: string, note: string) => {
      const f = chooseFingering(midiOf(pitch(note)))!, r = rulesFor(id);
      return f.offset <= r.maxOffset && (!r.naturalsOnly || pitch(note).alter === 0);
    };
    for (const l of LEVEL1) {
      const fromSteps = l.steps.flatMap(s => [...(s.board ?? []), ...(s.find?.where === 'braço' ? [s.find.note] : [])]);
      for (const n of fromSteps) expect(visible(l.id, n), `${l.id} ${n}`).toBe(true);
      for (let seed = 1; seed <= 200; seed++) for (const q of examQuestions(l, seed)) if (q.find?.where === 'braço') {
        expect(visible(l.id, q.answer), `${l.id} ${q.answer}`).toBe(true);
        expect(visible('1.7', q.answer), `nivelamento ${q.answer}`).toBe(true);
      }
    }
  });
});

describe('porquê da progressão', () => {
  it('graus de Ré maior e inversão descrita pela nota do baixo', () => {
    const key = parseKey('D');
    expect(['D', 'G', 'A7', 'Bm'].map(s => romanOf(parseChord(s)!, key))).toEqual(['I', 'IV', 'V7', 'vi']);
    const line = lineFor(fromBase(MODULE_1), 'raiz');
    expect(guideNow('D', 'G', [line[0]])!.bass).toContain('posição fundamental');
    expect(guideNow('D', 'G', [{ ...line[0], midi: 42 }])!.bass).toContain('terça');
    expect(guideNow('D', 'G', [line[0]])!.tones.map(t => t.name)).toEqual(['D', 'F#', 'A']);
  });
});

describe('nível 2: ritmo', () => {
  const full = (rhythm: string, meter: number) => {
    const items = parseRhythm(rhythm);
    for (const bar of new Set(items.map(i => i.bar))) expect(totalBeats(items.filter(i => i.bar === bar)), rhythm).toBe(meter);
    expect(items[items.length - 1].tie, rhythm).toBe(false);
  };
  it('todo compasso escrito, tocado ou cobrado fecha a conta', () => {
    for (const l of LEVEL2) {
      for (const s of l.steps) {
        if (s.staff?.meter) full(s.staff.rhythm!, s.staff.meter);
        for (const sound of s.sounds ?? []) full(sound.rhythm!, sound.meter!);
        if (s.tap) expect(attacks(parseRhythm(s.tap.rhythm!)).length, `${l.id} toque`).toBe(s.tap.beats);
      }
      if (l.tapExam) expect(attacks(parseRhythm(l.tapExam.rhythm!)).length).toBe(l.tapExam.beats);
      for (let seed = 1; seed <= 200; seed++) for (const q of examQuestions(l, seed)) {
        if (q.options) expect(q.options, `${l.id} ${q.prompt}`).toContain(q.answer);
        for (const c of q.choices ?? []) full(c, q.meter!);
        for (const s of q.sounds ?? []) full(s.rhythm!, s.meter!);
        if (q.choices) expect(new Set(q.choices.map(c => JSON.stringify(attacks(parseRhythm(c)).map(a => [a.start, a.beats])))).size, q.choices.join(' / ')).toBe(3);
      }
    }
  });
  it('ponto, ligadura, pausa e contagem', () => {
    expect(attacks(parseRhythm('q~ q qr h.')).map(a => a.beats)).toEqual([2, 3]);
    expect(parseRhythm('s s s s').map(i => syllable(i.start, 4))).toEqual(['1', 'i', 'e', 'a']);
  });
  it('2.1 só abre depois da 1.8', () => {
    const i = ALL.findIndex(l => l.id === '2.1');
    expect(unlocked(i, [])).toBe(false);
    expect(unlocked(i, ['1.8'])).toBe(true);
  });
});

describe('nível 3: harmonia', () => {
  it('escalas, armaduras, acordes e campo harmônico calculados', () => {
    expect(scale('G', 'maior')).toEqual(['G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F#3', 'G3']);
    expect(scale('A', 'menor harmônica')[6]).toBe('G#3');
    expect(signatureOf('D').length).toBe(2);
    expect(signatureOf('Bb').length).toBe(2);
    expect(chordNotes('G7')).toEqual(['G4', 'B4', 'D5', 'F5']);
    expect(field('D')).toEqual(['D', 'Em', 'F#m', 'G', 'A', 'Bm', 'C#dim']);
  });
  it('toda pergunta tem resposta entre as opções e sem opções repetidas; braço visível', () => {
    for (const l of LEVEL3) {
      for (const n of l.steps.flatMap(s => s.board ?? [])) expect(chooseFingering(midiOf(pitch(n)))!.offset, `${l.id} ${n}`).toBeLessThanOrEqual(rulesFor(l.id).maxOffset);
      for (let seed = 1; seed <= 200; seed++) {
        const qs = examQuestions(l, seed);
        expect(qs.length).toBe(l.count);
        for (const q of qs) {
          expect(q.options, `${l.id} ${q.prompt}`).toContain(q.answer);
          expect(new Set(q.options).size, `${l.id} ${q.prompt} ${q.options}`).toBe(q.options!.length);
        }
      }
    }
  });
});

describe('nível 4: linhas de baixo', () => {
  it('notas do acorde na região do baixo', () => {
    expect(tones('G')).toEqual(['G2', 'B2', 'D3']);
    expect(tones('Am')).toEqual(['A2', 'C3', 'E3']);
    expect(tones('D')).toEqual(['D3', 'F#3', 'A3']);
  });
  it('perguntas respondíveis e toda nota pedida está visível no braço', () => {
    const visible = (n: string) => { const f = chooseFingering(midiOf(pitch(n))); return !!f && f.offset <= rulesFor('4.1').maxOffset; };
    for (const l of LEVEL4) {
      for (const n of l.steps.flatMap(s => [...(s.board ?? []), ...(s.find ? [s.find.note] : [])])) expect(visible(n), `${l.id} ${n}`).toBe(true);
      for (let seed = 1; seed <= 200; seed++) {
        const qs = examQuestions(l, seed);
        expect(qs.length).toBe(l.count);
        for (const q of qs) {
          if (q.find) expect(visible(q.answer), `${l.id} ${q.answer}`).toBe(true);
          else { expect(q.options).toContain(q.answer); expect(new Set(q.options).size, `${q.prompt} ${q.options}`).toBe(q.options!.length); }
        }
      }
    }
  });
});

describe('respostas em qualquer oitava', () => {
  it('só quando o enunciado não fixa a oitava', () => {
    expect(matches('C2', 'C3', true)).toBe(true);
    expect(matches('C2', 'C3')).toBe(false);
    expect(matches('D2', 'C3', true)).toBe(false);
  });
});
