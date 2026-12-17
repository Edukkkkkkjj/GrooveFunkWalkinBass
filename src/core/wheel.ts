// Roda harmônica (Círculo das Quintas): toda a geometria sai de src/core/music.ts, nada é escrito à mão por tom.
// Anel externo = acordes maiores; anel interno = seus relativos menores (mesma posição angular).
import { Key, mod, parseChord, parseKey, pcOf, romanToChord, scaleOf, spelledName } from './music';

export const SLOTS = 12;
/** Posição na roda (0 = topo, sentido horário, de quinta em quinta) do tom maior cuja tônica tem esta classe de altura. */
export const slotOfPc = (pc: number) => mod(pc * 7, SLOTS);
/** Inverso de slotOfPc. */
export const pcOfSlot = (slot: number) => mod(slot * 7, SLOTS);

/** As doze tonalidades maiores, na ordem da roda (Dó no topo). */
export const WHEEL_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'] as const;
const INNER_NAMES = ['Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'Bbm', 'Fm', 'Cm', 'Gm', 'Dm'];
export const outerName = (slot: number) => WHEEL_KEYS[mod(slot, SLOTS)];
export const innerName = (slot: number) => INNER_NAMES[mod(slot, SLOTS)];

/** Cifra → grafia de leitura (♯ e ♭ no lugar de # e b na fundamental). */
export const pretty = (symbol: string) => symbol.replace(/^([A-G])#/, '$1♯').replace(/^([A-G])b/, '$1♭').replace('dim', '°').replace('m7b5', 'ø');

export type Fn = 'T' | 'S' | 'D';
export const FN_NAME: Record<Fn, string> = { T: 'Tônica', S: 'Subdominante', D: 'Dominante' };
export type Ring = 'outer' | 'inner';
export interface Place { ring: Ring; slot: number }

/** Um acorde do campo harmônico e onde ele fica na roda. */
export interface FieldChord extends Place {
  degree: number; // 0..6
  roman: string;
  symbol: string; // cifra grafada na tonalidade
  fn: Fn;
  dim: boolean; // vii°
}

const ROMAN = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
// Funções: tônica (I, iii, vi), subdominante (ii, IV), dominante (V, vii°).
const FUNCTION: Fn[] = ['T', 'S', 'T', 'S', 'D', 'T', 'D'];

/** Onde um acorde cai na roda: maiores no anel externo; menores e diminutos no interno (no relativo maior). */
export function locate(symbol: string): Place | null {
  const c = parseChord(symbol);
  if (!c) return null;
  const root = pcOf(c.root);
  const degrees = c.degrees as string[];
  const minor = degrees.includes('b3');
  return minor ? { ring: 'inner', slot: slotOfPc(root + 3) } : { ring: 'outer', slot: slotOfPc(root) };
}

/** Os sete acordes do campo harmônico (tríades) e a posição de cada um. */
export function territory(key: string | Key): FieldChord[] {
  const k = typeof key === 'string' ? parseKey(key) : key;
  return scaleOf(k).map((root, degree) => {
    const dim = degree === 6, minor = [1, 2, 5].includes(degree);
    const symbol = spelledName(root) + (dim ? 'dim' : minor ? 'm' : '');
    const place = locate(symbol)!;
    return { ...place, degree, roman: ROMAN[degree], symbol, fn: FUNCTION[degree], dim };
  });
}

/** O sétimo grau como tríade (vii°) e como tétrade (viiø = m7♭5), na grafia da tonalidade. */
export function leadingChords(key: string | Key) {
  const root = spelledName(scaleOf(typeof key === 'string' ? parseKey(key) : key)[6]);
  return { triad: root + 'dim', seventh: root + 'm7b5' };
}

/** Graus de uma progressão ("ii–V–I") → cifras na tonalidade. */
export function degreesToChords(degrees: string, key: string | Key): string[] {
  const k = typeof key === 'string' ? parseKey(key) : key;
  return degrees.split(/[–\-\s]+/).filter(Boolean).map(t => romanToChord(t, k)!);
}

/** Posição de cada acorde relativa à tônica: é isto que não muda de um tom para outro. */
export function shapeOf(chords: string[], key: string | Key): { ring: Ring; offset: number }[] {
  const k = typeof key === 'string' ? parseKey(key) : key;
  const home = slotOfPc(pcOf(k.tonic));
  return chords.map(c => { const p = locate(c)!; return { ring: p.ring, offset: mod(p.slot - home + 6, SLOTS) - 6 }; });
}

export const PROGRESSIONS = ['I–IV–V', 'ii–V–I', 'I–vi–ii–V'] as const;

/** Nome da tonalidade para leitura (Dó maior etc. fica por conta da tela). */
export const tonicLabel = (key: string) => pretty(spelledName(parseKey(key).tonic));
