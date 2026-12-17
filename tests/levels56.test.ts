import { describe, expect, it } from 'vitest';
import { LEVEL5 } from '../src/learn/level5';
import { BLUES, LEVEL6, bluesChords, walkBar } from '../src/learn/level6';
import { ALL, LEVELS } from '../src/learn/curriculum';
import { PLANNED, Question, Sound, examQuestions, rulesFor } from '../src/learn/lessons';
import { attacks, parseRhythm, totalBeats } from '../src/learn/rhythm';
import { midiOf, pitch } from '../src/learn/theory';
import { playable, chooseFingering } from '../src/core/cello';
import { tones } from '../src/learn/level4';

const midi = (n: string) => midiOf(pitch(n));
const sounds = (l: { steps: { sounds?: Sound[] }[] }) => l.steps.flatMap(s => s.sounds ?? []);

describe('nível 5: groove', () => {
  it('todo ritmo escrito ou tocado fecha compassos de 4 tempos', () => {
    for (const l of LEVEL5) {
      const rhythms = [...l.steps.flatMap(s => [s.staff?.rhythm, ...(s.sounds ?? []).map(x => x.rhythm), s.tap?.rhythm]), l.tapExam?.rhythm].filter(Boolean) as string[];
      for (const r of rhythms) {
        const items = parseRhythm(r);
        for (let bar = 0; bar <= Math.max(...items.map(i => i.bar)); bar++) expect(items.filter(i => i.bar === bar).reduce((a, i) => a + i.beats, 0), `${l.id} ${r}`).toBe(4);
      }
    }
  });
  it('notas fantasma e acentos apontam para figuras que existem e soam', () => {
    for (const l of LEVEL5) for (const s of sounds(l)) if (s.soft) {
      const items = parseRhythm(s.rhythm!), played = attacks(items).map(a => a.index);
      s.soft.forEach(i => expect(played, `${l.id} ${s.label}`).toContain(i));
    }
  });
  it('as toques pedidos batem com o número de ataques do ritmo', () => {
    for (const l of LEVEL5) {
      for (const t of [...l.steps.map(s => s.tap), l.tapExam]) if (t?.rhythm) expect(t.beats, `${l.id} ${t.rhythm}`).toBe(attacks(parseRhythm(t.rhythm)).length);
    }
  });
  it('perguntas: gabarito recalculado do que toca (fantasmas, acentos, pausas, articulação)', () => {
    for (const l of LEVEL5) for (let seed = 1; seed <= 150; seed++) for (const q of examQuestions(l, seed)) {
      expect(q.options, `${l.id} ${q.prompt}`).toContain(q.answer);
      expect(new Set(q.options).size).toBe(q.options!.length);
      const s = q.sounds?.[0];
      if (q.prompt.includes('notas fantasma')) expect(q.answer).toBe(String(s!.soft!.length));
      if (q.prompt.includes('Quantas pausas')) expect(q.answer).toBe(String(parseRhythm(q.staff!.rhythm!).filter(i => i.rest).length));
      if (q.prompt.includes('longas (sustentadas) ou curtas')) expect(q.answer).toBe(s!.staccato ? 'curtas' : 'longas');
      if (q.prompt.includes('quais tempos estão os acentos')) {
        const strong = [0, 1, 2, 3].filter(b => !s!.soft!.includes(b));
        expect(q.answer).toBe(strong.map(b => b + 1).join(' e '));
      }
      if (q.prompt.includes('chega no tempo 1 ou antes') || q.prompt.includes('tempo 1 ou antes')) expect(q.answer).toBe(s!.rhythm!.includes('e~') ? 'antecipada' : 'no tempo 1');
      if (q.choices) expect(parseRhythm(q.choices['ABC'.indexOf(q.answer)]).length).toBeGreaterThan(0);
      if (q.choices) expect(s!.rhythm).toBe(q.choices['ABC'.indexOf(q.answer)]);
    }
  });
});

describe('nível 6: walking bass', () => {
  const visible = (n: string) => { const f = chooseFingering(midi(n)); return !!f && f.offset <= rulesFor('6.1').maxOffset; };
  it('toda nota tocada cabe no cello e as pedidas aparecem no braço', () => {
    for (const l of LEVEL6) {
      for (const s of sounds(l)) (s.columns ?? []).flatMap(c => c.b ?? []).forEach(n => expect(playable(midi(n)), `${l.id} ${n}`).toBe(true));
      l.steps.flatMap(s => [...(s.board ?? []), ...(s.find ? [s.find.note] : [])]).forEach(n => expect(visible(n), `${l.id} ${n}`).toBe(true));
    }
  });
  it('cada volta tem 4 notas: fundamental no 1 e chegada a um semitom (ou dois) do próximo acorde', () => {
    for (const [a, b] of [['C', 'F'], ['F', 'G'], ['G', 'C'], ['Am', 'D'], ['Dm7', 'G7'], ['G7', 'Cmaj7']]) {
      const goal = midi(tones(b)[0]);
      for (const how of ['abaixo', 'acima', 'cerco', 'cromática'] as const) {
        const bar = walkBar(a, b, how);
        expect(bar, `${a}→${b} ${how}`).toHaveLength(4);
        expect(bar[0]).toBe(tones(a)[0]);
        const last = midi(bar[3]);
        expect(Math.abs(last - goal), `${a}→${b} ${how}`).toBeLessThanOrEqual(2);
        expect(last).not.toBe(goal);
        bar.forEach(n => expect(playable(midi(n)), n).toBe(true));
      }
    }
  });
  it('blues de 12 compassos em vários tons', () => {
    expect(BLUES).toHaveLength(12);
    expect(bluesChords('C')).toEqual(['C7', 'C7', 'C7', 'C7', 'F7', 'F7', 'C7', 'C7', 'G7', 'F7', 'C7', 'G7']);
    expect(bluesChords('Bb')[4]).toBe('Eb7');
    expect(bluesChords('D')[8]).toBe('A7');
  });
  it('ii–V–I e perguntas válidas em 200 sorteios', () => {
    for (const l of LEVEL6) for (let seed = 1; seed <= 200; seed++) for (const q of examQuestions(l, seed) as Question[]) {
      if (q.find) expect(visible(q.answer), `${l.id} ${q.prompt}`).toBe(true);
      else { expect(q.options, `${l.id} ${q.prompt}`).toContain(q.answer); expect(new Set(q.options).size).toBe(q.options!.length); }
    }
  });
});

describe('trilha e lista de próximos níveis', () => {
  it('níveis 5 e 6 estão na trilha em ordem e não aparecem mais como planejados', () => {
    expect(LEVELS.map(l => l.level).slice(0, 6)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(ALL.map(l => l.id).filter(i => /^[56]\./.test(i))).toEqual(['5.1', '5.2', '5.3', '5.4', '5.5', '5.6', '6.1', '6.2', '6.3', '6.4', '6.5', '6.6', '6.7']);
    expect(new Set(ALL.map(l => l.id)).size).toBe(ALL.length);
    expect(PLANNED.every(p => p.level === 9)).toBe(true); // só gospel e afrobeat/fusion seguem sem aula
  });
});

import { matchesQuery } from '../src/ui/pages';
import { presetFor, fromBasePreset } from '../src/core/project';
import { BASES } from '../src/data/bases';
describe('biblioteca: busca e destaque do preset', () => {
  it('busca sem acento, sem maiúsculas, todas as palavras', () => {
    expect(matchesQuery('BALADA cromatica', 'Balada cromática em Fá', 'Jazz')).toBe(true);
    expect(matchesQuery('jazz Bb', 'Qualquer', 'Jazz', 'Bb')).toBe(true);
    expect(matchesQuery('funk', 'Balada', 'Jazz')).toBe(false);
    expect(matchesQuery('', 'x')).toBe(true);
  });
  it('a sugestão do preset fica guardada no projeto, igual ao que foi aplicado', () => {
    for (const b of BASES.filter(x => x.genre !== 'Módulos')) {
      const p = fromBasePreset(b);
      expect(p.rec).toMatchObject({ style: presetFor(b).style, version: presetFor(b).version });
      expect(p.rec!.why!.length).toBeGreaterThan(10);
      expect(p.style).toBe(p.rec!.style);
      expect(p.version).toBe(p.rec!.version);
    }
    expect(fromBasePreset(BASES[0]).rec).toBeUndefined();
  });
});

import { importChords, suggestStyle } from '../src/core/cifra';
import { parseChord } from '../src/core/music';
describe('sugestão de estilo para cifras importadas', () => {
  const sg = (text: string, bpm = 90, forced?: 'funk') => { const r = importChords(text, { num: 4, den: 4 }); return suggestStyle(r.events, { num: 4, den: 4 }, bpm, forced); };
  it('ii–V com sétimas: swing e walking', () => expect(sg('| Gm7 | C7 | Fmaj7 | Bbmaj7 |')).toMatchObject({ style: 'swing', version: 'walking' }));
  it('tríades de pop/folk: levada simples com fundamental', () => expect(sg('| C | Am | F | G |')).toMatchObject({ style: 'simples', version: 'raiz', swing: 0.5 }));
  it('poucos acordes dominantes parados: funk', () => expect(sg('| E9 | E9 | A9 | E9 |', 96)).toMatchObject({ style: 'funk', version: 'groove', swing: 0.5 }));
  it('sétimas sem ii–V, andamento lento: soul com condução suave', () => expect(sg('| Cmaj7 | Am7 | Fmaj7 | Em7 |', 72)).toMatchObject({ style: 'soul', version: 'inversoes' }));
  it('andamento extremo não recebe linha cheia de notas', () => { expect(sg('| Gm7 | C7 | Fmaj7 |', 190)).toMatchObject({ style: 'simples' }); });
  it('mais de um acorde por compasso: swing sem walking de 4 notas por acorde', () => expect(sg('| Dm7 G7 | Cmaj7 A7 | Dm7 G7 | Cmaj7 |')).toMatchObject({ style: 'swing', version: 'raiz' }));
  it('estilo escolhido pelo aluno vale e o motivo diz isso; sem acordes não inventa nada', () => {
    expect(sg('| C | Am | F | G |', 90, 'funk')).toMatchObject({ style: 'funk' });
    expect(sg('| C | Am | F | G |', 90, 'funk').why).toContain('escolhido por você');
    expect(suggestStyle([], { num: 4, den: 4 }, 90)).toMatchObject({ style: 'simples' });
    expect(parseChord('E9')).not.toBeNull();
  });
});
