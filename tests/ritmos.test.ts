import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RHYTHMS, stepsOf } from '../src/core/rhythms';
import { ALL } from '../src/learn/curriculum';

const catalog = JSON.parse(readFileSync('library/metadata/catalog.json', 'utf8').replace(/^\uFEFF/, ''));

describe('aba Ritmos', () => {
  it('ids únicos e todo ritmo tem som (grade ou gravação real)', () => {
    expect(new Set(RHYTHMS.map(r => r.id)).size).toBe(RHYTHMS.length);
    for (const r of RHYTHMS) expect(r.real || Object.keys(r.tracks).length, r.id).toBeTruthy();
  });
  it('cada linha da grade tem um passo por posição e só símbolos válidos', () => {
    for (const r of RHYTHMS) for (const [drum, line] of Object.entries(r.tracks)) {
      expect(line!.length, `${r.id}/${drum}`).toBe(stepsOf(r));
      expect(line, `${r.id}/${drum}`).toMatch(/^[.oxX]+$/);
    }
  });
  it('loops reais existem no acervo e o BPM padrão é o medido', () => {
    for (const r of RHYTHMS.filter(x => x.real)) {
      const l = catalog.drumLoops.find((d: { id: string }) => d.id === r.real);
      expect(l, r.id).toBeTruthy();
      expect(Math.abs(l.bpm - r.bpm), r.id).toBeLessThan(1);
    }
  });
  it('as aulas citadas existem e todos os gêneros pedidos estão na lista', () => {
    for (const r of RHYTHMS) if (r.lesson) expect(ALL.some(l => l.id === r.lesson), r.id).toBe(true);
    const ids = RHYTHMS.map(r => r.id).join(' ');
    for (const k of ['samba', 'samba-reggae', 'tribal', 'baiao', 'xote', 'maracatu', 'ijexa', 'bossa', 'funk', 'soul', 'reggae', 'jazz', 'gospel']) expect(ids, k).toContain(k);
  });
});
