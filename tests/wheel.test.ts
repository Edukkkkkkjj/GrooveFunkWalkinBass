import { describe, expect, it } from 'vitest';
import { PROGRESSIONS, WHEEL_KEYS, degreesToChords, innerName, leadingChords, locate, outerName, pcOfSlot, shapeOf, slotOfPc, territory } from '../src/core/wheel';
import { parseKey, pcOf } from '../src/core/music';
import { mapLength } from '../src/learn/Why';

describe('roda harmônica', () => {
  it('a ordem das tonalidades é de quintas em quintas', () => {
    WHEEL_KEYS.forEach((k, i) => expect(slotOfPc(pcOf(parseKey(k).tonic))).toBe(i));
    for (let s = 0; s < 12; s++) expect(slotOfPc(pcOfSlot(s))).toBe(s);
    expect(outerName(0)).toBe('C'); expect(innerName(0)).toBe('Am'); expect(innerName(11)).toBe('Dm');
  });

  it('cada menor do anel interno é relativo do maior da mesma posição', () => {
    for (let s = 0; s < 12; s++) {
      const major = locate(outerName(s))!, minor = locate(innerName(s))!;
      expect(major).toEqual({ ring: 'outer', slot: s });
      expect(minor).toEqual({ ring: 'inner', slot: s });
    }
  });

  it.each(WHEEL_KEYS)('%s: território com a mesma geometria de Dó', key => {
    const t = territory(key), home = slotOfPc(pcOf(parseKey(key).tonic));
    const rel = t.map(c => [c.ring, ((c.slot - home + 18) % 12) - 6]);
    // I IV V no externo; vi ii iii no interno; vii° logo depois do iii
    expect(rel).toEqual([['outer', 0], ['inner', -1], ['inner', 1], ['outer', -1], ['outer', 1], ['inner', 0], ['inner', 2]]);
    expect(t.map(c => c.fn).join('')).toBe('TSTSDTD');
    expect(t.map(c => c.dim)).toEqual([false, false, false, false, false, false, true]);
    expect(new Set(t.map(c => `${c.ring}${c.slot}`)).size).toBe(7); // nenhum acorde repetido
  });

  it('o campo de cada tom tem as cifras certas', () => {
    expect(territory('C').map(c => c.symbol)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'Bdim']);
    expect(territory('G').map(c => c.symbol)).toEqual(['G', 'Am', 'Bm', 'C', 'D', 'Em', 'F#dim']);
    expect(territory('Eb').map(c => c.symbol)).toEqual(['Eb', 'Fm', 'Gm', 'Ab', 'Bb', 'Cm', 'Ddim']);
  });

  it('vii° e viiø na grafia do tom', () => {
    expect(leadingChords('C')).toEqual({ triad: 'Bdim', seventh: 'Bm7b5' });
    expect(leadingChords('D')).toEqual({ triad: 'C#dim', seventh: 'C#m7b5' });
    expect(leadingChords('F')).toEqual({ triad: 'Edim', seventh: 'Em7b5' });
  });

  it.each(PROGRESSIONS)('%s desenha o mesmo caminho nos 12 tons', degrees => {
    const reference = shapeOf(degreesToChords(degrees, 'C'), 'C');
    for (const key of WHEEL_KEYS) {
      const chords = degreesToChords(degrees, key);
      expect(chords.every(Boolean)).toBe(true);
      expect(shapeOf(chords, key)).toEqual(reference);
    }
  });

  it('exemplos conhecidos', () => {
    expect(degreesToChords('I–IV–V', 'D')).toEqual(['D', 'G', 'A']);
    expect(degreesToChords('ii–V–I', 'C')).toEqual(['Dm', 'G', 'C']);
    expect(degreesToChords('I–vi–ii–V', 'G')).toEqual(['G', 'Em', 'Am', 'D']);
    expect(shapeOf(degreesToChords('ii–V–I', 'C'), 'C')).toEqual([{ ring: 'inner', offset: -1 }, { ring: 'outer', offset: 1 }, { ring: 'outer', offset: 0 }]);
  });
});

describe('mapa do Praticar', () => {
  it('mostra a volta uma vez só', () => {
    expect(mapLength(['D', 'G', 'A7', 'D', 'G', 'A7', 'D'])).toBe(4);
    expect(mapLength(['D', 'G', 'A7', 'D'])).toBe(4);
    expect(mapLength(['D', 'G', 'D', 'G', 'D', 'G'])).toBe(3);
    expect(mapLength(['C', 'Am', 'F', 'G', 'C', 'Am', 'F', 'G'])).toBe(5);
    expect(mapLength(['C', 'F', 'G'])).toBe(3);
    expect(mapLength(['C', 'F', 'G', 'C', 'Am'])).toBe(5);
  });
});
