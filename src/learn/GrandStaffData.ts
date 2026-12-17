// Armadura de clave calculada a partir da escala (usada pela pauta e pelas perguntas).
import { parseKey, scaleOf } from '../core/music';

// altura de cada acidente na armadura (passo a partir da 1ª linha da clave de Fá; na de Sol, 2 acima)
const SHARPS = [[3, 6], [0, 3], [4, 7], [1, 4], [5, 1], [2, 5], [6, 2]];
const FLATS = [[6, 2], [2, 5], [5, 1], [1, 4], [4, 0], [0, 3], [3, -1]];

export function signatureOf(key: string) {
  const scale = scaleOf(parseKey(key));
  const sharp = scale.some(n => n.alter > 0);
  const table = sharp ? SHARPS : FLATS;
  const count = scale.filter(n => n.alter !== 0).length;
  return table.slice(0, count).map(([letter, step]) => ({ letter, step, alter: sharp ? 1 : -1 }));
}
