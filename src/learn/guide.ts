// O "porquê" da progressão, calculado a partir da tonalidade e dos acordes (nada escrito à mão).
import { Chord, Key, analyzeBass, chordTones, DEGREE_NAME, mod, parseChord, pcOf, scaleOf, spelledName } from '../core/music';
import { Note, noteName } from '../core/generator';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

export function romanOf(chord: Chord, key: Key): string {
  const degree = mod(chord.root.letter - key.tonic.letter, 7);
  const diff = mod(pcOf(chord.root) - pcOf(scaleOf(key)[degree]), 12);
  const alter = diff === 1 ? '#' : diff === 11 ? 'b' : '';
  const has = (d: string) => (chord.degrees as string[]).includes(d);
  const lower = has('b3');
  const numeral = lower ? ROMAN[degree].toLowerCase() : ROMAN[degree];
  const suffix = has('bb7') ? '°7' : has('b5') && lower ? (has('b7') ? 'ø7' : '°') : has('b7') ? '7' : has('7') ? 'maj7' : '';
  return alter + numeral + suffix;
}

/** Papel de cada grau na frase, em palavras simples. */
export function role(roman: string, first: boolean): string {
  if (/^(II|III|VI|VII)7$/.test(roman)) return 'tensão (dominante secundária)';
  const degree = roman.replace(/[^ivIV]/g, '').toUpperCase();
  if (degree === 'I') return first ? 'casa' : 'volta para casa';
  return ({ II: 'preparação', III: 'parente da casa', IV: 'movimento', V: 'tensão', VI: 'parente da casa', VII: 'tensão' } as Record<string, string>)[degree] ?? 'cor';
}

export interface Now {
  tones: { name: string; degree: string }[];
  connectors: { name: string; role: string }[];
  next: string | null;
  bass: string;
}

/** Notas livres do acorde que está tocando, notas de ligação usadas e o que foi para o baixo. */
export function guideNow(symbol: string, nextSymbol: string | null, notes: Note[]): Now | null {
  const chord = parseChord(symbol);
  if (!chord) return null;
  const tones = chordTones(chord).map(t => ({ name: spelledName(t.note), degree: DEGREE_NAME[t.degree] }));
  const connectors = notes.filter(n => /passagem|aproximação|enclosure/.test(n.role)).map(n => ({ name: noteName(n), role: n.role }));
  const nextChord = nextSymbol ? parseChord(nextSymbol) : null;
  const next = nextChord && nextSymbol !== symbol ? `${nextSymbol} (chegue em ${spelledName(nextChord.bass ?? nextChord.root)})` : null;
  let bass = '';
  const low = notes[0];
  if (low) {
    const tone = chordTones(chord).find(t => pcOf(t.note) === low.midi % 12);
    if (chord.bass && pcOf(chord.bass) === low.midi % 12) bass = tone
      ? `${noteName(low)} é o baixo escrito em ${symbol} (${DEGREE_NAME[tone.degree]} do acorde). Se ele fica parado enquanto os acordes mudam, é um pedal.`
      : `${noteName(low)} é o baixo escrito em ${symbol}, fora do acorde: soa como pedal.`;
    else if (tone?.degree === '1') bass = `${noteName(low)} é a fundamental no baixo: posição fundamental, a mais firme.`;
    else if (tone) bass = `${noteName(low)} (${DEGREE_NAME[tone.degree]}) foi para o baixo: ${analyzeBass({ ...chord, bass: tone.note }).kind}. O acorde é o mesmo, mas o chão fica menos firme.`;
    else bass = `${noteName(low)} não é nota de ${symbol}: está de passagem.`;
  }
  return { tones, connectors, next, bass };
}
