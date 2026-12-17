// Ritmo como texto curto: w h q e s t (semibreve, mínima, semínima, colcheia, semicolcheia, colcheia de TERCINA), "." ponto,
// "r" pausa, "~" ligadura com a figura seguinte, "|" barra de compasso. Ex.: "q q h | w". Unidade de tempo = semínima.
// Compassos compostos (6/8, 12/8) usam as mesmas figuras: um compasso de 6/8 tem 3 tempos de semínima (seis colcheias).
export type Fig = 'w' | 'h' | 'q' | 'e' | 's' | 't';
export interface Beat { fig: Fig; dot: boolean; rest: boolean; tie: boolean; start: number; beats: number; bar: number }

/** Contas em 24 avos de tempo: a tercina (8) e a semicolcheia pontuada (9) ficam exatas, sem erro de ponto flutuante. */
const UNIT = 24;
const UNITS: Record<Fig, number> = { w: 96, h: 48, q: 24, e: 12, s: 6, t: 8 };
export const BEATS: Record<Fig, number> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25, t: 1 / 3 };
export const FIG_NAME: Record<Fig, string> = { w: 'semibreve', h: 'mínima', q: 'semínima', e: 'colcheia', s: 'semicolcheia', t: 'colcheia de tercina' };

export function parseRhythm(text: string): Beat[] {
  const out: Beat[] = [];
  let start = 0, bar = 0;
  for (const token of text.trim().split(/\s+/)) {
    if (token === '|') { bar++; continue; }
    const m = /^([whqest])(\.?)(r?)(~?)$/.exec(token);
    if (!m) throw new Error(`figura inválida: ${token}`);
    const fig = m[1] as Fig, dot = !!m[2], units = UNITS[fig] * (dot ? 1.5 : 1);
    out.push({ fig, dot, rest: !!m[3], tie: !!m[4], start: start / UNIT, beats: units / UNIT, bar });
    start += units;
  }
  return out;
}

export const totalBeats = (items: Beat[]) => items.reduce((a, i) => a + i.beats, 0);

/** Sons reais: pausas calam, ligaduras somam as durações num ataque só. */
export function attacks(items: Beat[]) {
  const out: { start: number; beats: number; index: number }[] = [];
  items.forEach((it, index) => {
    if (it.rest) return;
    if (items[index - 1]?.tie && out.length) out[out.length - 1].beats += it.beats;
    else out.push({ start: it.start, beats: it.beats, index });
  });
  return out;
}

const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
/**
 * Sílaba da contagem em que a figura começa.
 * Simples: 1 · i · e · a (semicolcheias), 1 e 2 e (colcheias), 1 la li (tercinas).
 * Composto (6/8, 12/8): grupos de três colcheias, "1 la li 2 la li".
 */
export function syllable(start: number, meter: number, compound = false) {
  const pos = start % meter;
  if (compound) {
    const group = Math.floor((pos + 1e-6) / 1.5), frac = pos - group * 1.5;
    return near(frac, 0) ? String(group + 1) : near(frac, 0.5) ? 'la' : near(frac, 1) ? 'li' : '·';
  }
  const frac = pos % 1;
  if (near(frac, 0) || near(frac, 1)) return String(Math.round(pos) % meter + 1);
  return near(frac, 0.5) ? 'e' : near(frac, 0.25) ? 'i' : near(frac, 0.75) ? 'a' : near(frac, 1 / 3) ? 'la' : near(frac, 2 / 3) ? 'li' : '·';
}
