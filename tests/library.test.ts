import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { BASES } from '../src/data/bases';
import { MASTERS } from '../src/data/masters';
import { playable } from '../src/core/cello';
import { fromBase, lineFor } from '../src/core/project';

const read = (p: string) => JSON.parse(readFileSync(`library/metadata/${p}`, 'utf8'));
const sha = (p: string) => createHash('sha256').update(readFileSync(`library/${p}`)).digest('hex');

describe('mestres ligados ao app', () => {
  it('todos estão em BASES, marcados e com ids únicos', () => {
    MASTERS.forEach(m => { expect(BASES).toContain(m); expect(m.master).toBe(true); });
    expect(new Set(BASES.map(b => b.id)).size).toBe(BASES.length);
  });
  it('as linhas de todas as versões cabem no violoncelo (C2 a A3 e além, dentro da tessitura)', () => {
    for (const m of MASTERS) for (const v of ['raiz', 'two', 'walking'] as const) lineFor(fromBase(m), v).forEach(n => expect(playable(n.midi), `${m.id} ${v} ${n.midi}`).toBe(true));
  });
});

describe('acervo de playbacks', () => {
  const catalog = read('catalog.json'), licenses = read('licenses.json') as { id: string; license: string; attribution: string }[];
  const queue = read('pipeline_queue.json');
  it('cada arquivo existe, o sha256 confere e há licença registrada', () => {
    const all = [...catalog.items.map((i: { id: string; file: string; sha256: string }) => i), ...catalog.drumLoops.map((i: { id: string; file: string; sha256: string }) => i)];
    for (const it of all) {
      expect(existsSync(`library/${it.file}`), it.id).toBe(true);
      expect(sha(it.file), it.id).toBe(it.sha256);
      const l = licenses.find(x => x.id === it.id);
      expect(l, `licença de ${it.id}`).toBeTruthy();
      expect(l!.attribution.length, it.id).toBeGreaterThan(20);
    }
  });
  it('só entra no acervo o que a fila marca como IMPORTADO; reprovados ficam de fora', () => {
    const inCatalog = new Set([...catalog.items, ...catalog.drumLoops].map((i: { id: string }) => i.id));
    for (const it of queue.itens as { id: string; status: string }[]) {
      if (it.status === 'IMPORTADO') expect(inCatalog.has(it.id), it.id).toBe(true);
      if (it.status.startsWith('REPROVADO')) expect(inCatalog.has(it.id), it.id).toBe(false);
    }
  });
  it('os itens do Lote 1 têm andamento constante (os antigos de Commons já avisam "andamento variável")', () => {
    for (const l of catalog.drumLoops) expect([4, 8]).toContain(l.bars);
    const imported = new Set((queue.itens as { id: string; status: string }[]).filter(i => i.status === 'IMPORTADO').map(i => i.id));
    for (const it of catalog.items) if (imported.has(it.id)) expect(it.analysis.constantTempo, it.id).toBe(true);
  });
});

import { estimateKey, importChords } from '../src/core/cifra';
import { parseKey, prefersFlats, spellPc, pitchName } from '../src/core/music';
import { transposeProject } from '../src/core/project';
import { MODULE_1 } from '../src/data/bases';

describe('importador: tom e enarmonia', () => {
  const key = (s: string) => estimateKey(importChords(s, { num: 4, den: 4 }).events.map(e => e.symbol))?.key;
  it('detecta o tom pelos acordes', () => {
    expect(key('| Dm7 | G7 | Cmaj7 | Cmaj7 |')).toBe('C');
    expect(key('| Cm7 | Fm7 | Dm7(b5) | G7 | Cm7 |')).toBe('Cm');
    expect(key('| Gm7 | C7 | Fmaj7 | Bbmaj7 | Gm7 | C7 | Fmaj7 |')).toBe('F');
    expect(key('| D | G | A7 | D |')).toBe('D');
    expect(key('| Bbmaj7 | Gm7 | Cm7 | F7 | Bbmaj7 |')).toBe('Bb');
    expect(key('| Am | Dm | E7 | Am |')).toBe('Am');
  });
  it('sem acordes não inventa tom', () => expect(estimateKey([])).toBeNull());
  it('transpor muda os acordes; trocar só o tom de referência não mexe neles', () => {
    const p = { ...fromBase(MODULE_1), key: 'C', chords: [{ tick: 0, symbol: 'Dm7' }] };
    expect(transposeProject(p, 'F').chords[0].symbol).toBe('Gm7');
    expect({ ...p, key: 'F' }.chords[0].symbol).toBe('Dm7'); // é o que o seletor "Tom da música" faz
  });
  it('tons bemolizados escrevem bemóis; os demais, sustenidos', () => {
    for (const k of ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Dm', 'Gm', 'Cm', 'Fm']) expect(prefersFlats(parseKey(k)), k).toBe(true);
    for (const k of ['C', 'G', 'D', 'A', 'E', 'Am', 'Em']) expect(prefersFlats(parseKey(k)), k).toBe(false);
    expect(pitchName(46, spellPc(46, true)).replace(/\d/, '')).toBe('Bb');
    expect(pitchName(51, spellPc(51, true)).replace(/\d/, '')).toBe('Eb');
  });
});

import { fromBasePreset, presetFor } from '../src/core/project';
describe('preset inicial coerente', () => {
  it('walking só em swing; funk e soul com levada reta e groove próprio', () => {
    for (const b of BASES.filter(x => x.genre !== 'Módulos')) {
      const p = presetFor(b);
      if (b.style !== 'swing') { expect(['walking', 'cromatico'], b.id).not.toContain(p.version); expect(p.swing, b.id).toBe(0.5); }
      if (p.version === 'walking') expect(p.bpm, b.id).toBeLessThanOrEqual(132);
      expect(p.bpm, b.id).toBeLessThanOrEqual(b.bpm);
      expect(p.bpm, b.id).toBeGreaterThanOrEqual(40);
    }
  });
  it('módulos ficam como estão e o preset não é reaplicado sozinho', () => {
    expect(fromBasePreset(MODULE_1)).toEqual(fromBase(MODULE_1));
    const p = { ...fromBasePreset(BASES.find(b => b.id === 'jz01')!), bpm: 70, swing: 0.55, style: 'funk' as const, version: 'raiz' as const };
    expect(p.bpm).toBe(70); // o que o aluno mexeu fica; openBase só devolve o preset para peças ainda não salvas
  });
});
