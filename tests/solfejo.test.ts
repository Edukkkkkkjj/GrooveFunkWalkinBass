import { describe, expect, it } from 'vitest';
import { LEVEL2_SOLFEJO } from '../src/learn/solfejo';
import { LEVEL9_RITMOS } from '../src/learn/ritmos';
import { attacks, barInfo, entryName, parseRhythm, solfege, syllable } from '../src/learn/rhythm';
import { examQuestions, Lesson } from '../src/learn/lessons';

const T = (l: Lesson) => [...l.steps.map(s => ({ r: s.staff?.rhythm, t: s.staff?.time })), ...l.steps.flatMap(s => (s.sounds ?? []).map(x => ({ r: x.rhythm, t: x.time }))), ...l.steps.map(s => ({ r: s.tap?.rhythm, t: s.tap?.time })), { r: l.tapExam?.rhythm, t: l.tapExam?.time }, ...examQuestions(l, 11).flatMap(q => [...(q.choices ?? []).map(c => ({ r: c, t: q.time })), { r: q.staff?.rhythm, t: q.time ?? q.staff?.time }, ...(q.sounds ?? []).map(x => ({ r: x.rhythm, t: x.time }))])].filter(x => x.r) as { r: string; t?: [number, number] }[];

describe('solfejo rítmico', () => {
  it('conta exata de tercinas, semicolcheias e compasso composto', () => {
    expect(parseRhythm('t t t').map(b => b.start * 3)).toEqual([0, 1, 2].map(x => expect.closeTo(x, 6)));
    expect(parseRhythm('t t t q').pop()!.start).toBeCloseTo(1, 9);
    expect(parseRhythm('e. s').map(b => b.start)).toEqual([0, 0.75]);
    expect(barInfo([6, 8])).toMatchObject({ beats: 3, clicks: 2, pulse: 1.5, compound: true });
    expect(barInfo([12, 8])).toMatchObject({ beats: 6, clicks: 4, compound: true });
  });
  it('sílabas: 1 e u a, 1 la li, 6/8', () => {
    expect(solfege('e e e e q q')).toBe('1 e 2 e 3 4');
    expect(solfege('s s s s q q q')).toBe('1 i e a 2 3 4');
    expect(solfege('t t t q q q')).toBe('1 la li 2 3 4');
    expect(solfege('e e e e e e', [6, 8])).toBe('1 la li 2 la li');
    expect(solfege('er q q q er')).toBe('(1) e e e (e)');
    expect(syllable(1.5, 3, true)).toBe('2');
  });
  it('entrada no contratempo', () => {
    expect(entryName(attacks(parseRhythm('er q q q er'))[0].start)).toBe('no “e” do 1');
    expect(entryName(attacks(parseRhythm('q q er q er'))[2].start)).toBe('no “e” do 3');
    expect(entryName(2.5, undefined)).toBe('no “e” do 3');
  });
  it.each([...LEVEL2_SOLFEJO, ...LEVEL9_RITMOS].map(l => [l.id, l] as const))('aula %s: compassos fecham, toques batem e perguntas são válidas', (_id, l) => {
    for (const { r, t } of T(l)) { const it = parseRhythm(r), b = barInfo(t).beats; for (let k = 0; k < Math.max(...it.map(i => i.bar)) + 1; k++) expect(it.filter(i => i.bar === k).reduce((a, i) => a + i.beats, 0), `${l.id} ${r}`).toBeCloseTo(b, 9); }
    for (const s of [...l.steps.map(s => s.tap), l.tapExam]) if (s?.rhythm) expect(s.beats, s.rhythm).toBe(attacks(parseRhythm(s.rhythm)).length);
    for (let seed = 1; seed <= 120; seed++) for (const q of examQuestions(l, seed)) { expect(q.options, q.prompt).toContain(q.answer); expect(new Set(q.options).size, q.prompt).toBe(q.options!.length); }
  });
});
