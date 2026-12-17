import { describe, expect, it } from 'vitest';
import { LEVEL7 } from '../src/learn/level7';
import { LEVEL8, bridge, lickNotes, lickRhythm } from '../src/learn/level8';
import { FEELS, LEVEL9 } from '../src/learn/level9';
import { LEVEL10, lineFits } from '../src/learn/level10';
import { ALL, LEVELS } from '../src/learn/curriculum';
import { LICKS } from '../src/data/bases';
import { Lesson, Sound, examQuestions, rulesFor } from '../src/learn/lessons';
import { attacks, parseRhythm } from '../src/learn/rhythm';
import { midiOf, pitch } from '../src/learn/theory';
import { chooseFingering, playable } from '../src/core/cello';
import { tones } from '../src/learn/level4';
import { walkBar } from '../src/learn/level6';
import { passingBetween } from '../src/learn/level7';

const midi = (n: string) => midiOf(pitch(n));
const NEW: [string, Lesson[]][] = [['7', LEVEL7], ['8', LEVEL8], ['9', LEVEL9], ['10', LEVEL10]];
const soundsOf = (l: Lesson): Sound[] => [...l.steps.flatMap(s => s.sounds ?? []), ...(examQuestions(l, 3).flatMap(q => q.sounds ?? []))];
const visible = (n: string) => { const f = chooseFingering(midi(n)); return !!f && f.offset <= rulesFor('7.1').maxOffset; };

describe.each(NEW)('nível %s', (_n, lessons) => {
  it('toda nota tocada cabe no cello', () => {
    for (const l of lessons) for (const s of soundsOf(l)) {
      [...(s.columns ?? []).flatMap(c => c.b ?? []), ...s.notes].forEach(n => expect(playable(midi(n)), `${l.id} ${n}`).toBe(true)); // o acorde em clave de sol é do piano
    }
  });
  it('as notas pedidas no braço e nas perguntas aparecem no braço', () => {
    for (const l of lessons) {
      l.steps.flatMap(s => [...(s.board ?? []), ...(s.find ? [s.find.note] : [])]).forEach(n => expect(visible(n), `${l.id} ${n}`).toBe(true));
      for (let seed = 1; seed <= 150; seed++) for (const q of examQuestions(l, seed)) {
        if (q.find) expect(visible(q.answer), `${l.id} ${q.prompt}`).toBe(true);
        else { expect(q.options, `${l.id} ${q.prompt}`).toContain(q.answer); expect(new Set(q.options).size, `${l.id} ${q.prompt}`).toBe(q.options!.length); expect(q.options!.length).toBeGreaterThanOrEqual(2); }
      }
    }
  });
  it('todo ritmo fecha compassos de 4 tempos e as toques batem com os ataques', () => {
    for (const l of lessons) {
      const rs = [...l.steps.flatMap(s => [s.staff?.rhythm, ...(s.sounds ?? []).map(x => x.rhythm), s.tap?.rhythm]), l.tapExam?.rhythm, ...examQuestions(l, 5).flatMap(q => [q.staff?.rhythm, ...(q.sounds ?? []).map(x => x.rhythm), ...(q.choices ?? [])])].filter(Boolean) as string[];
      rs.forEach(r => { const it = parseRhythm(r); for (let b = 0; b <= Math.max(...it.map(i => i.bar)); b++) expect(it.filter(i => i.bar === b).reduce((a, i) => a + i.beats, 0), `${l.id} ${r}`).toBe(4); });
      for (const t of [...l.steps.map(s => s.tap), l.tapExam]) if (t?.rhythm) expect(t.beats, `${l.id} ${t.rhythm}`).toBe(attacks(parseRhythm(t.rhythm)).length);
    }
  });
});

describe('conteúdo calculado', () => {
  it('trilha completa em ordem e sem ids repetidos', () => {
    expect(LEVELS.map(l => l.level)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(ALL.map(l => l.id)).size).toBe(ALL.length);
  });
  it('notas de passagem: uma única nota da escala entre as duas do acorde', () => {
    for (const p of [{ symbol: 'C', tonic: 'C', kind: 'maior' as const, from: 0, to: 1 }, { symbol: 'Am', tonic: 'A', kind: 'menor natural' as const, from: 1, to: 2 }, { symbol: 'D', tonic: 'D', kind: 'maior' as const, from: 0, to: 1 }])
      expect(passingBetween(p).between, p.symbol).toHaveLength(1);
  });
  it('licks em graus viram notas e ritmos que fecham 4 tempos', () => {
    expect(lickNotes(LICKS[0], 'C3').map(n => n)).toEqual(['C3', 'D3', 'E3', 'G3']);
    for (const l of LICKS) { const it = parseRhythm(lickRhythm(l)); expect(it.reduce((a, i) => a + i.beats, 0), l.id).toBe(4); }
  });
  it('ligação pela escala termina a um grau da fundamental seguinte', () => {
    const run = bridge('G', 'C', 'C'); expect(run.slice(2)).toEqual(['A2', 'B2']);
  });
  it('a regra de 10.1 aceita a volta de walking e recusa as quebras', () => {
    expect(lineFits('C', 'F', walkBar('C', 'F', 'abaixo'))).toBe(true);
    expect(lineFits('C', 'F', [tones('C')[1], tones('C')[0], tones('C')[2], 'E2'])).toBe(false);
  });
  it('feels de estilo: ritmo válido e nota fantasma dentro do ritmo', () => {
    for (const f of Object.values(FEELS)) {
      const it = parseRhythm(f.rhythm), ok = attacks(it).map(a => a.index);
      (f.soft ?? []).forEach(i => expect(ok, f.name).toContain(i));
    }
  });
});
