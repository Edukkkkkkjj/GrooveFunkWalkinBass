import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RHYTHMS, stepsOf } from '../src/core/rhythms';
import { ALL } from '../src/learn/curriculum';

const catalog = JSON.parse(readFileSync('library/metadata/catalog.json', 'utf8').replace(/^\uFEFF/, ''));
const licenses = JSON.parse(readFileSync('library/metadata/licenses.json', 'utf8').replace(/^\uFEFF/, '')) as { id: string; license: string; attribution: string }[];
const drumManifest = JSON.parse(readFileSync('library/instruments/drums/manifest.json', 'utf8').replace(/^\uFEFF/, '')) as {
  license: string;
  drums: Record<string, { file: string; sha256: string; license: string }[]>;
};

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
  it('todo instrumento usado nas grades tem sample real CC0 íntegro em library/instruments/drums', () => {
    const used = new Set<string>();
    for (const r of RHYTHMS) for (const drum of Object.keys(r.tracks)) used.add(drum);
    expect(used.size).toBeGreaterThanOrEqual(12);
    for (const drum of used) {
      const entries = drumManifest.drums[drum];
      expect(entries?.length, `sample ausente para ${drum}`).toBeGreaterThanOrEqual(1);
      for (const e of entries) {
        const full = `library/instruments/${e.file}`;
        expect(existsSync(full), full).toBe(true);
        const sha = createHash('sha256').update(readFileSync(full)).digest('hex');
        expect(sha, full).toBe(e.sha256);
        expect(e.license).toBe('CC0-1.0');
      }
    }
    expect(licenses.some(l => l.id === 'kit-virtuosity-drums' && l.license === 'CC0 1.0')).toBe(true);
    expect(licenses.some(l => l.id === 'kit-vsco2-percussion' && l.license === 'CC0 1.0')).toBe(true);
  });
});
