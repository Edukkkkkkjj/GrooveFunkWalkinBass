// Posição na pauta e nomes para as aulas. Tudo derivado do núcleo (nada de gabarito escrito à mão).
import { pitchName, Spelled } from '../core/music';
import { chooseFingering, STRINGS } from '../core/cello';

export type Clef = 'fa' | 'sol';
export const NOMES = ['Dó', 'Ré', 'Mi', 'Fá', 'Sol', 'Lá', 'Si'];
export const CIFRA = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const PC = [0, 2, 4, 5, 7, 9, 11];

export interface Pitch { letter: number; octave: number; alter: number }
export const pitch = (name: string): Pitch => {
  const m = /^([A-G])(#|b)?(\d)$/.exec(name)!;
  return { letter: CIFRA.indexOf(m[1]), octave: +m[3], alter: m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0 };
};
export const midiOf = (p: Pitch) => (p.octave + 1) * 12 + PC[p.letter] + p.alter;
export const spelled = (p: Pitch): Spelled => ({ letter: p.letter, alter: p.alter });
export const nameOf = (p: Pitch) => pitchName(midiOf(p), spelled(p));
export const noteWord = (p: Pitch) => NOMES[p.letter] + (p.alter > 0 ? ' sustenido' : p.alter < 0 ? ' bemol' : '');
const FLAT_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'];
export const noteFromMidi = (m: number) => FLAT_NAMES[m % 12] + (Math.floor(m / 12) - 1);

/** Nota que fica na 1ª linha (a de baixo) em cada clave. */
const BOTTOM: Record<Clef, number> = { fa: 2 * 7 + 4 /* G2 */, sol: 4 * 7 + 2 /* E4 */ };
/** 0 = 1ª linha, 1 = 1º espaço, 2 = 2ª linha … negativos e >8 usam linhas suplementares. */
export const staffStep = (p: Pitch, clef: Clef) => p.octave * 7 + p.letter - BOTTOM[clef];
export const pitchAtStep = (step: number, clef: Clef): Pitch => {
  const d = BOTTOM[clef] + step;
  return { letter: ((d % 7) + 7) % 7, octave: Math.floor(d / 7), alter: 0 };
};
export function placeName(step: number): string {
  if (step >= 0 && step <= 8) return step % 2 === 0 ? `${step / 2 + 1}ª linha` : `${(step + 1) / 2}º espaço`;
  const below = step < 0;
  const dist = below ? -step : step - 8;
  const side = below ? 'abaixo' : 'acima';
  if (dist % 2 === 0) return `${dist / 2}ª linha suplementar ${side}`;
  if (dist === 1) return `espaço logo ${side} da pauta`;
  return `espaço suplementar ${side} da ${(dist - 1) / 2}ª linha suplementar`;
}
export function onCello(p: Pitch): string {
  const f = chooseFingering(midiOf(p));
  if (!f) return 'fora da região usada aqui';
  return f.finger === 0 ? `corda ${NOMES[CIFRA.indexOf(STRINGS[f.string].name[0])]} solta` : `corda ${NOMES[CIFRA.indexOf(STRINGS[f.string].name[0])]}, dedo ${f.finger} (${f.position})`;
}
