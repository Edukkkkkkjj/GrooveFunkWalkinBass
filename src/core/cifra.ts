// Importação de cifra colada (acordes sobre a letra ou barras) e ChordPro.
import { ChordEvent, Meter, barTicks, beatTicks, beatsPerBar, parseChord } from './music';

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
