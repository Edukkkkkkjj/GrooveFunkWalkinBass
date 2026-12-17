// Ritmo como texto curto: w h q e s (semibreve…semicolcheia), "." ponto, "r" pausa,
// "~" ligadura com a figura seguinte, "|" barra de compasso. Ex.: "q q h | w". Tempo = semínima.
export type Fig = 'w' | 'h' | 'q' | 'e' | 's';
export interface Beat { fig: Fig; dot: boolean; rest: boolean; tie: boolean; start: number; beats: number; bar: number }

export const BEATS: Record<Fig, number> = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
export const FIG_NAME: Record<Fig, string> = { w: 'semibreve', h: 'mínima', q: 'semínima', e: 'colcheia', s: 'semicolcheia' };

export function parseRhythm(text: string): Beat[] {
  const out: Beat[] = [];
  let start = 0, bar = 0;
  for (const token of text.trim().split(/\s+/)) {
    if (token === '|') { bar++; continue; }
    const m = /^([whqes])(\.?)(r?)(~?)$/.exec(token);
    if (!m) throw new Error(`figura inválida: ${token}`);
    const fig = m[1] as Fig, dot = !!m[2], beats = BEATS[fig] * (dot ? 1.5 : 1);
    out.push({ fig, dot, rest: !!m[3], tie: !!m[4], start, beats, bar });
    start += beats;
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

/** Sílaba da contagem em que a figura começa: 1 · i · e · a. */
export function syllable(start: number, meter: number) {
  const pos = start % meter, frac = pos % 1;
  return frac === 0 ? String(Math.floor(pos) + 1) : frac === 0.5 ? 'e' : frac === 0.25 ? 'i' : 'a';
}
