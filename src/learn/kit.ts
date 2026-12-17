// Peças comuns dos níveis 7 a 10: colunas de harmonia, baixos invertidos, graus de licks e pequenas validações.
import { Sound, StaffView } from './lessons';
import { chordNotes, midi, word } from './harmony';
import { noteFromMidi } from './theory';
import { parseChord, pcOf, spelledName } from '../core/music';

export type Col = NonNullable<StaffView['columns']>[number];
export const sound = (label: string, columns: Col[], bpm = 72, extra: Partial<Sound> = {}): Sound => ({ label, notes: [], columns, bpm, ...extra });
export const view = (columns: Col[]): StaffView => ({ columns });
export const seq = (notes: string[], labels?: string[]): Col[] => notes.map((n, i) => ({ b: [n], label: labels?.[i] ?? word(n) }));
export const letter = (note: string) => note.replace(/\d+$/, '');
export const shift = (n: string, semis: number) => noteFromMidi(midi(n) + semis);

/** Traz a nota para a região do baixo (Mi2 a Mi3). */
export function toBassRegister(note: string): string {
  let m = midi(note);
  while (m > 52) m -= 12;
  while (m < 36) m += 12;
  return noteFromMidi(m);
}
/** Nota do baixo de uma cifra, com barra ("C/E" → Mi) ou sem (fundamental), já na região do baixo. */
export function bassOf(symbol: string): string {
  const c = parseChord(symbol)!;
  const n = c.bass ?? c.root, pc = pcOf(n);
  return toBassRegister(noteFromMidi(36 + pc) /* só para escolher a oitava */);
}
/** Uma coluna: acorde (sem a barra) no agudo e o baixo tocado embaixo. */
export function slashColumn(symbol: string): Col {
  const c = parseChord(symbol)!;
  const base = c.bass ? symbol.slice(0, symbol.indexOf('/')) : symbol;
  return { t: chordNotes(base), b: [bassOf(symbol)], label: c.bass ? `${symbol}` : symbol };
}
export const spell = (symbol: string) => { const c = parseChord(symbol)!; return { root: spelledName(c.root), bass: spelledName(c.bass ?? c.root) }; };

/** Graus dos licks (material de src/data/bases.ts) em semitons acima da fundamental. */
export const DEGREE_SEMIS: Record<string, number> = { '1': 0, '2': 2, 'b3': 3, '3': 4, '4': 5, 'b5': 6, '5': 7, 'b6': 8, '6': 9, 'b7': 10, '7': 11, '8': 12 };
