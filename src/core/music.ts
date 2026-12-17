// Núcleo teórico: tempo musical, alturas grafadas, cifras, inversões, transposição.

export const PPQ = 480; // ticks por semínima

export interface Meter { num: number; den: number }

export const barTicks = (m: Meter) => (m.num * PPQ * 4) / m.den;
/** Unidade de pulso: semínima pontuada em 6/8, 9/8, 12/8; colcheia em 7/8 e 5/8. */
export function beatTicks(m: Meter): number {
  if (m.den === 8 && m.num % 3 === 0 && m.num > 3) return PPQ * 1.5;
  return (PPQ * 4) / m.den;
}
export const beatsPerBar = (m: Meter) => barTicks(m) / beatTicks(m);
export const secPerTick = (bpm: number, m: Meter) => 60 / (bpm * beatTicks(m));
export const tickToSec = (tick: number, bpm: number, m: Meter) => tick * secPerTick(bpm, m);
/** Swing: desloca a colcheia "e" (só em pulso de semínima). ratio 0.5 = reto, 0.667 = tercinado. */
export function swingTick(tick: number, ratio: number, m: Meter): number {
  if (beatTicks(m) !== PPQ || ratio === 0.5) return tick;
  const beat = Math.floor(tick / PPQ) * PPQ;
  const pos = tick - beat;
  const mid = ratio * PPQ;
  return beat + (pos <= PPQ / 2 ? (pos * mid) / (PPQ / 2) : mid + ((pos - PPQ / 2) * (PPQ - mid)) / (PPQ / 2));
}
export function positionLabel(tick: number, m: Meter): string {
  const bar = Math.floor(tick / barTicks(m));
  const inBar = tick - bar * barTicks(m);
  const bt = beatTicks(m);
  const beat = Math.floor(inBar / bt);
  const rest = inBar - beat * bt;
  let sub = '';
  if (bt === PPQ * 1.5) {
    sub = rest === 0 ? '' : rest === PPQ / 2 ? ' "la"' : rest === PPQ ? ' "li"' : ` +${Math.round(rest)} ticks`;
  } else {
    sub = rest === 0 ? '' : rest === PPQ / 2 ? ' "e"' : rest === PPQ / 4 ? ' 2ª semicolcheia' : rest === (3 * PPQ) / 4 ? ' 4ª semicolcheia' : ` +${Math.round(rest)} ticks`;
  }
  return `compasso ${bar + 1}, tempo ${beat + 1}${sub}`;
}

// ---------- Alturas grafadas ----------

const LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'] as const;
const LETTER_PC = [0, 2, 4, 5, 7, 9, 11];
export interface Spelled { letter: number; alter: number } // letter 0=C ... 6=B

export const mod = (a: number, n: number) => ((a % n) + n) % n;
export const pcOf = (s: Spelled) => mod(LETTER_PC[s.letter] + s.alter, 12);
const accidental = (a: number) => (a > 0 ? '#'.repeat(a) : 'b'.repeat(-a));
export const spelledName = (s: Spelled) => LETTERS[s.letter] + accidental(s.alter);

export function parseSpelled(text: string): Spelled | null {
  const m = /^([A-G])(##|bb|#|b|♯|♭)?$/.exec(text);
  if (!m) return null;
  const alter = !m[2] ? 0 : m[2] === '##' ? 2 : m[2] === 'bb' ? -2 : m[2] === '#' || m[2] === '♯' ? 1 : -1;
  return { letter: LETTERS.indexOf(m[1] as (typeof LETTERS)[number]), alter };
}

/** Sobe `steps` letras e `semis` semitons, preservando a grafia correta. */
export function interval(from: Spelled, steps: number, semis: number): Spelled {
  const letter = mod(from.letter + steps, 7);
  let alter = mod(pcOf(from) + semis - LETTER_PC[letter], 12);
  if (alter > 6) alter -= 12;
  return { letter, alter };
}

/** Nome com oitava científica (C4 = MIDI 60) respeitando a grafia (B#2 = C3 sonoro). */
export function pitchName(midi: number, s: Spelled): string {
  const octave = Math.floor((midi - s.alter) / 12) - 1;
  return spelledName(s) + octave;
}
const SHARP: Spelled[] = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6].map((l, pc) => ({ letter: l, alter: pc - LETTER_PC[l] }));
const FLAT: Spelled[] = [0, 1, 1, 2, 2, 3, 4, 4, 5, 5, 6, 6].map((l, pc) => ({ letter: l, alter: pc - LETTER_PC[l] }));
export const spellPc = (pc: number, preferFlat = false) => (preferFlat ? FLAT : SHARP)[mod(pc, 12)];

// ---------- Cifras ----------

export type Degree = '1' | 'b3' | '3' | '2' | '4' | 'b5' | '5' | '#5' | '6' | 'bb7' | 'b7' | '7' | 'b9' | '9' | '#9' | '11' | '#11' | 'b13' | '13';
const DEG: Record<Degree, [number, number]> = {
  '1': [0, 0], 'b3': [2, 3], '3': [2, 4], '2': [1, 2], '4': [3, 5], 'b5': [4, 6], '5': [4, 7], '#5': [4, 8], '6': [5, 9],
  'bb7': [6, 9], 'b7': [6, 10], '7': [6, 11], 'b9': [1, 1], '9': [1, 2], '#9': [1, 3], '11': [3, 5], '#11': [3, 6], 'b13': [5, 8], '13': [5, 9],
};
export const DEGREE_NAME: Record<Degree, string> = {
  '1': 'fundamental', 'b3': 'terça menor', '3': 'terça maior', '2': 'segunda (sus2)', '4': 'quarta (sus4)', 'b5': 'quinta diminuta',
  '5': 'quinta justa', '#5': 'quinta aumentada', '6': 'sexta', 'bb7': 'sétima diminuta', 'b7': 'sétima menor', '7': 'sétima maior',
  'b9': 'nona menor', '9': 'nona', '#9': 'nona aumentada', '11': 'décima primeira', '#11': 'décima primeira aumentada',
  'b13': 'décima terceira menor', '13': 'décima terceira',
};

export interface Chord {
  symbol: string;
  root: Spelled;
  bass: Spelled | null;
  degrees: Degree[];
  quality: 'maj' | 'min' | 'dim' | 'aug' | 'sus';
}

export function parseChord(input: string): Chord | null {
  const symbol = input.trim().replace(/♯/g, '#').replace(/♭/g, 'b').replace(/Δ/g, 'maj7');
  // grafias brasileiras: (5-) (5+) 7/4 4 (9)
  const normalized = symbol.replace(/5-/, 'b5').replace(/5\+/, '#5').replace(/7\/4|7\(4\)/, '7sus4').replace(/\(9\)/, 'add9').replace(/^([A-G](?:#|b)?m?)4(?![0-9])/, '$1sus4');
  const m = /^([A-G](?:#|b)?)(.*?)(?:\/([A-G](?:#|b)?))?$/.exec(normalized);
  if (!m) return null;
  const root = parseSpelled(m[1])!;
  const bass = m[3] ? parseSpelled(m[3]) : null;
  let q = m[2].replace(/[()\s,]/g, '');
  const take = (re: RegExp) => { const r = re.exec(q); if (r) q = q.slice(0, r.index) + q.slice(r.index + r[0].length); return !!r; };

  let third: Degree | null = '3';
  let fifth: Degree = '5';
  let seventh: Degree | null = null;
  const ext: Degree[] = [];
  let quality: Chord['quality'] = 'maj';

  let majSeven = false;
  if (take(/maj13/)) { majSeven = true; ext.push('9', '13'); }
  else if (take(/maj9/)) { majSeven = true; ext.push('9'); }
  else if (take(/maj7|Maj7|M7|7M|7\+(?!5)/)) { majSeven = true; }
  if (take(/^(dim|°|º)/)) { quality = 'dim'; third = 'b3'; fifth = 'b5'; if (take(/^7/)) seventh = 'bb7'; }
  else if (take(/^ø7?/)) { quality = 'dim'; third = 'b3'; fifth = 'b5'; seventh = 'b7'; }
  else if (take(/^(aug|\+)/)) { quality = 'aug'; fifth = '#5'; }
  else if (take(/^(min|m(?!aj)|-)/)) { quality = 'min'; third = 'b3'; }
  if (take(/sus2/)) { quality = 'sus'; third = '2'; }
  else if (take(/sus4|sus/)) { quality = 'sus'; third = '4'; }
  if (take(/b5|-5/)) fifth = 'b5';
  if (take(/#5|\+5/)) fifth = '#5';
  if (take(/6\/?9|69/)) ext.push('6', '9');
  if (take(/add9|add2/)) ext.push('9');
  if (take(/add11|add4/)) ext.push('11');
  for (const [re, d] of [[/b9/, 'b9'], [/#9/, '#9'], [/#11/, '#11'], [/b13/, 'b13']] as const) if (take(re)) { ext.push(d); if (!seventh && !majSeven) seventh = 'b7'; }
  if (take(/13/)) { seventh ??= 'b7'; ext.push('9', '13'); }
  if (take(/11/)) { seventh ??= 'b7'; ext.push('9', '11'); }
  if (take(/9/)) { seventh ??= 'b7'; ext.push('9'); }
  if (take(/7/)) seventh ??= 'b7';
  if (take(/6/)) ext.push('6');
  take(/^(M|maj)/);
  if (majSeven) seventh = '7';
  if (q.length && !/^5$/.test(m[2])) return null; // sobrou algo que não entendemos: não adivinhar

  if (/^5$/.test((m[2] ?? '').trim())) { third = null; q = ''; seventh = null; } // power chord
  const degrees: Degree[] = ['1'];
  if (third) degrees.push(third);
  degrees.push(fifth);
  if (seventh) degrees.push(seventh);
  for (const e of ext) if (!degrees.includes(e)) degrees.push(e);
  return { symbol, root, bass, degrees, quality };
}

export const chordTone = (c: Chord, d: Degree): Spelled => interval(c.root, DEG[d][0], DEG[d][1]);
export const chordTones = (c: Chord) => c.degrees.map(d => ({ degree: d, note: chordTone(c, d) }));
export const degreeSemis = (d: Degree) => DEG[d][1];
/** Terça (ou sus), quinta e sétima/sexta efetivas do acorde. */
export const third = (c: Chord): Degree => c.degrees.find(d => d === '3' || d === 'b3' || d === '2' || d === '4') ?? c.degrees[1] ?? '1';
export const fifth = (c: Chord): Degree => c.degrees.find(d => d === '5' || d === 'b5' || d === '#5') ?? c.degrees[2] ?? '5';
export const seventhOrSixth = (c: Chord): Degree | null => c.degrees.find(d => d === '7' || d === 'b7' || d === 'bb7') ?? c.degrees.find(d => d === '6') ?? null;

export interface BassAnalysis { kind: 'fundamental' | '1ª inversão' | '2ª inversão' | '3ª inversão' | 'baixo fora do acorde' | 'baixo em extensão'; explanation: string }

export function analyzeBass(c: Chord): BassAnalysis {
  const bass = c.bass ?? c.root;
  const hit = chordTones(c).find(t => pcOf(t.note) === pcOf(bass));
  const name = spelledName(bass);
  if (!hit) return { kind: 'baixo fora do acorde', explanation: `${name} não pertence a ${c.symbol.split('/')[0]}. Não é inversão: costuma ser nota pedal, nota de passagem ou um acorde híbrido. O contexto (baixo anterior e seguinte) decide.` };
  if (hit.degree === '1') return { kind: 'fundamental', explanation: `${name} é a fundamental: posição fundamental, a sonoridade mais estável.` };
  if (['3', 'b3', '2', '4'].includes(hit.degree)) return { kind: '1ª inversão', explanation: `${name} é a ${DEGREE_NAME[hit.degree]}: primeira inversão, menos "assentada" e boa para ligar acordes por grau conjunto.` };
  if (['5', 'b5', '#5'].includes(hit.degree)) return { kind: '2ª inversão', explanation: `${name} é a ${DEGREE_NAME[hit.degree]}: segunda inversão, instável; funciona como passagem ou pedal.` };
  if (hit.degree === '7' || hit.degree === 'b7' || hit.degree === 'bb7') return { kind: '3ª inversão', explanation: `${name} é a ${DEGREE_NAME[hit.degree]}: terceira inversão, pede resolução descendo por grau.` };
  return { kind: 'baixo em extensão', explanation: `${name} é a ${DEGREE_NAME[hit.degree]} do acorde. Não é uma das inversões tradicionais.` };
}

// ---------- Tonalidade, graus romanos e transposição ----------

export interface Key { tonic: Spelled; mode: 'maior' | 'menor' }
export function parseKey(s: string): Key {
  const minor = /m$/.test(s);
  return { tonic: parseSpelled(minor ? s.slice(0, -1) : s) ?? { letter: 0, alter: 0 }, mode: minor ? 'menor' : 'maior' };
}
export const keyName = (k: Key) => spelledName(k.tonic) + (k.mode === 'menor' ? 'm' : '');
const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
/** Tonalidades com bemóis na armadura (F, B♭, Dm, Gm...) escrevem as notas com bemol em vez de sustenido. */
export const prefersFlats = (k: Key) => scaleOf(k).some(n => n.alter < 0);
export const scaleOf = (k: Key): Spelled[] => (k.mode === 'maior' ? MAJOR : MINOR).map((s, i) => interval(k.tonic, i, s));

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
/** "I vi ii V7 IVmaj7/3" → cifras na tonalidade. Maiúscula = maior, minúscula = menor. */
export function romanToChord(token: string, key: Key): string | null {
  const m = /^([b#]?)(VII|VI|V|IV|III|II|I|vii|vi|v|iv|iii|ii|i)([^/]*)(?:\/(3|5|7))?$/.exec(token);
  if (!m) return null;
  const degree = ROMAN.indexOf(m[2].toUpperCase());
  let root = scaleOf(key)[degree];
  if (m[1]) root = interval(root, 0, m[1] === '#' ? 1 : -1);
  let suffix = m[3];
  const lower = m[2] === m[2].toLowerCase();
  if (lower && !/^(°|º|dim|ø)/.test(suffix)) suffix = 'm' + suffix;
  const symbol = spelledName(root) + suffix;
  const chord = parseChord(symbol);
  if (!chord) return null;
  if (!m[4]) return symbol;
  const tone = m[4] === '3' ? third(chord) : m[4] === '5' ? fifth(chord) : seventhOrSixth(chord);
  return tone ? `${symbol}/${spelledName(chordTone(chord, tone))}` : null;
}

export function transposeChord(symbol: string, from: Key, to: Key): string {
  const c = parseChord(symbol);
  if (!c) return symbol;
  const steps = mod(to.tonic.letter - from.tonic.letter, 7);
  const semis = mod(pcOf(to.tonic) - pcOf(from.tonic), 12);
  const simplify = (s: Spelled) => (Math.abs(s.alter) > 1 || [4, 5, 11, 0].includes(pcOf(s)) && s.alter !== 0 ? spellPc(pcOf(s), s.alter < 0) : s);
  const root = simplify(interval(c.root, steps, semis));
  const suffix = c.symbol.replace(/^[A-G](#|b)?/, '').replace(/\/[A-G](#|b)?$/, '');
  const bass = c.bass ? '/' + spelledName(simplify(interval(c.bass, steps, semis))) : '';
  return spelledName(root) + suffix + bass;
}

// ---------- Linha do tempo harmônica ----------

export interface ChordEvent { tick: number; symbol: string }
export interface Segment { start: number; end: number; chord: Chord; symbol: string }

/** Converte eventos em trechos com duração, cortando na barra de compasso. */
export function segments(events: ChordEvent[], bars: number, meter: Meter): Segment[] {
  const total = bars * barTicks(meter);
  const sorted = [...events].filter(e => e.tick < total && parseChord(e.symbol)).sort((a, b) => a.tick - b.tick);
  const out: Segment[] = [];
  sorted.forEach((e, i) => {
    let start = e.tick;
    const end = sorted[i + 1]?.tick ?? total;
    while (start < end) {
      const barEnd = (Math.floor(start / barTicks(meter)) + 1) * barTicks(meter);
      const stop = Math.min(end, barEnd);
      out.push({ start, end: stop, chord: parseChord(e.symbol)!, symbol: e.symbol });
      start = stop;
    }
  });
  return out;
}

/** "Dm7 G7 | Cmaj7" (acordes dividem o compasso igualmente; "%" repete). */
export function progression(text: string, meter: Meter): { events: ChordEvent[]; bars: number } {
  const bars = text.split('|').map(b => b.trim()).filter(Boolean);
  const events: ChordEvent[] = [];
  let last = '';
  bars.forEach((bar, i) => {
    const tokens = bar.split(/\s+/);
    const beats = beatsPerBar(meter);
    tokens.forEach((t, j) => {
      const symbol = t === '%' ? last : t;
      const beat = Math.floor((j * beats) / tokens.length);
      if (symbol && symbol !== last) events.push({ tick: i * barTicks(meter) + beat * beatTicks(meter), symbol });
      last = symbol;
    });
  });
  return { events, bars: bars.length };
}
