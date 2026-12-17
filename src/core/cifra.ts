// Importação de cifra colada (acordes sobre a letra ou barras) e ChordPro.
import { ChordEvent, Meter, barTicks, beatTicks, beatsPerBar, mod, parseChord, pcOf } from './music';

export interface Imported { events: ChordEvent[]; bars: number; sections: { bar: number; name: string }[]; ignored: string[] }

const isChordLine = (tokens: string[]) => tokens.length > 0 && tokens.filter(t => parseChord(t) || /^[|%/]+$/.test(t)).length / tokens.length >= 0.8;

/**
 * Cifra sem informação rítmica não diz a duração de cada acorde.
 * Com barras "|" respeitamos os compassos; sem elas, assumimos 1 compasso por acorde (ajustável na grade).
 */
export function importChords(text: string, meter: Meter): Imported {
  const events: ChordEvent[] = [], sections: Imported['sections'] = [], ignored: string[] = [];
  let bar = 0;
  const addBar = (chords: string[]) => {
    const beats = beatsPerBar(meter);
    chords.forEach((symbol, i) => events.push({ tick: bar * barTicks(meter) + Math.floor((i * beats) / chords.length) * beatTicks(meter), symbol }));
    bar++;
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const section = /^\{(?:comment|c|start_of_\w+|so[cv])\s*:?\s*([^}]*)\}$/i.exec(line) ?? /^\[([^\]]{2,30})\]$/.exec(line);
    if (section && !parseChord(section[1])) { sections.push({ bar, name: section[1] || 'seção' }); continue; }
    if (/^\{.*\}$/.test(line)) continue;
    const inline = [...line.matchAll(/\[([^\]]+)\]/g)].map(m => m[1]);
    if (inline.length) { inline.forEach(s => (parseChord(s) ? addBar([s]) : ignored.push(s))); continue; }
    const body = line.replace(/^(intro|verso|refr[aã]o|ponte|solo|final)\s*:?/i, m => { sections.push({ bar, name: m.replace(':', '') }); return ''; });
    const tokens = body.split(/\s+/).filter(Boolean);
    if (!isChordLine(tokens)) { // linha de letra; se parece cifra, avisar em vez de sumir
      if (tokens.some(t => parseChord(t)) && tokens.filter(t => /^[A-G]/.test(t)).length > tokens.length / 2) ignored.push(line);
      continue;
    }
    if (body.includes('|')) {
      for (const part of body.split('|')) {
        const chords = part.split(/\s+/).filter(t => parseChord(t));
        if (chords.length) addBar(chords);
        else if (part.includes('%') && events.length) bar++;
      }
    } else for (const t of tokens) parseChord(t) ? addBar([t]) : ignored.push(t);
  }
  return { events, bars: bar, sections, ignored };
}

// ---------- Tonalidade a partir das cifras ----------

const MAJOR_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_NAMES = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];
export const ALL_KEYS = [...MAJOR_NAMES, ...MINOR_NAMES];
type Quality = 'M' | 'm' | 'd';
// graus (em semitons acima da tônica) e qualidade dos acordes do campo de cada modo
const FIELD: Record<'maior' | 'menor', [number, Quality][]> = {
  maior: [[0, 'M'], [2, 'm'], [4, 'm'], [5, 'M'], [7, 'M'], [9, 'm'], [11, 'd']],
  // menor natural + dominante e vii° da harmônica
  menor: [[0, 'm'], [2, 'd'], [3, 'M'], [5, 'm'], [7, 'm'], [7, 'M'], [8, 'M'], [10, 'M'], [11, 'd']],
};

export interface KeyGuess { key: string; confidence: number; alternatives: string[] }

/**
 * Estima a tonalidade pelos acordes: quantos pertencem ao campo harmônico, mais peso para o primeiro e o último
 * acordes e para a cadência V→I. É uma estimativa: relativos (C e Am) dependem de onde a música começa e termina.
 */
export function estimateKey(symbols: string[]): KeyGuess | null {
  const chords = symbols.map(s => parseChord(s)).filter((c): c is NonNullable<typeof c> => !!c).map(c => {
    const d = c.degrees as string[];
    return { root: pcOf(c.root), q: (d.includes('b3') ? (d.includes('b5') ? 'd' : 'm') : 'M') as Quality };
  });
  if (!chords.length) return null;
  const scores: { key: string; score: number }[] = [];
  for (const mode of ['maior', 'menor'] as const) for (let t = 0; t < 12; t++) {
    const field = FIELD[mode];
    const isTonic = (c: { root: number; q: Quality }) => c.root === t && c.q === (mode === 'maior' ? 'M' : 'm');
    let score = 0;
    chords.forEach((c, i) => {
      const degree = mod(c.root - t, 12);
      const inField = field.some(([d, q]) => d === degree && q === c.q);
      score += inField ? 2 : field.some(([d]) => d === degree) ? 0.5 : -1;
      if (isTonic(c)) score += 0.3;
      if (i + 1 < chords.length && c.q === 'M' && degree === 7 && isTonic(chords[i + 1])) score += 1; // V → I
    });
    if (isTonic(chords[0])) score += 3;
    if (isTonic(chords[chords.length - 1])) score += 3;
    scores.push({ key: (mode === 'maior' ? MAJOR_NAMES : MINOR_NAMES)[t], score });
  }
  scores.sort((a, b) => b.score - a.score);
  return { key: scores[0].key, confidence: Math.max(0, Math.min(1, (scores[0].score - scores[1].score) / (Math.abs(scores[0].score) + 1))), alternatives: scores.slice(1, 3).map(s => s.key) };
}
