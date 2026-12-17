// Notas reais de escalas e acordes (com oitava), calculadas pelo núcleo de teoria.
import { Spelled, chordTones, interval, parseChord, parseKey, pitchName, pcOf, scaleOf, spelledName, parseSpelled } from '../core/music';
import { midiOf, noteWord, pitch } from './theory';

const PC = [0, 2, 4, 5, 7, 9, 11];
/** Empilha as notas em ordem crescente a partir da oitava dada. */
export function ascend(notes: Spelled[], octave: number): string[] {
  let prev = -1;
  return notes.map(n => {
    let midi = (octave + 1) * 12 + PC[n.letter] + n.alter;
    while (midi <= prev) midi += 12;
    prev = midi;
    return pitchName(midi, n);
  });
}

export const chordNotes = (symbol: string, octave = 4) => ascend(chordTones(parseChord(symbol)!).map(t => t.note), octave);
/** A fundamental na região do baixo (de Mi2 a Ré♯3). */
export function bassNote(symbol: string) {
  const root = parseChord(symbol)!.root;
  return pitchName((pcOf(root) < 4 ? 48 : 36) + pcOf(root), root);
}
/** Uma coluna de harmonia: acorde na clave de Sol, fundamental na de Fá. */
export const column = (symbol: string, label = symbol) => ({ t: chordNotes(symbol), b: [bassNote(symbol)], label });

export type ScaleKind = 'maior' | 'menor natural' | 'menor harmônica';
export function scale(tonic: string, kind: ScaleKind, octave = 2): string[] {
  const root = parseSpelled(tonic)!;
  const notes = scaleOf(parseKey(kind === 'maior' ? tonic : `${tonic}m`));
  if (kind === 'menor harmônica') notes[6] = interval(root, 6, 11);
  return ascend([...notes, root], octave);
}

/** Cifras do campo harmônico (tríades) de uma tonalidade maior. */
export function field(key: string): string[] {
  const quality = ['', 'm', 'm', '', '', 'm', 'dim'];
  return scaleOf(parseKey(key)).map((n, i) => spelledName(n) + quality[i]);
}

export const word = (n: string) => noteWord(pitch(n)).replace(' sustenido', '♯').replace(' bemol', '♭');
export const midi = (n: string) => midiOf(pitch(n));
