// Importação de cifra colada (acordes sobre a letra ou barras) e ChordPro.
import { ChordEvent, Meter, barTicks, beatTicks, beatsPerBar, mod, parseChord, pcOf } from './music';
import type { Style } from './backing';
import type { VersionId } from './generator';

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
      let prevBar: string[] = [];
      for (const part of body.split('|')) {
        const rawTokens = part.split(/\s+/).filter(Boolean);
        const chords: string[] = [];
        for (const t of rawTokens) {
          if (t === '%') continue;
          if (parseChord(t)) chords.push(t);
          else ignored.push(t);
        }
        if (chords.length) { addBar(chords); prevBar = chords; }
        else if (part.includes('%') && prevBar.length) addBar(prevBar);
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

// ---------- Sugestão de levada e linha para uma cifra importada ----------

export interface StyleSuggestion { style: Style; version: VersionId; swing: number; why: string }
const SUGGEST_STYLES: Style[] = ['simples', 'swing', 'funk', 'soul', 'bossa'];
export { SUGGEST_STYLES };

/** Linha que combina com cada levada, no nível mais acessível (o aluno troca à vontade). */
export const defaultVersion = (style: Style, simple = false): VersionId => (simple ? 'raiz' : ({ simples: 'raiz', swing: 'walking', funk: 'groove', soul: 'inversoes', bossa: 'two' } as Record<Style, VersionId>)[style]);

/**
 * Sugestão a partir dos acordes. A cifra não diz o gênero: só olhamos o que ela mostra (sétimas, ii–V, poucos acordes parados,
 * acordes por compasso) e dizemos o motivo, para o aluno discordar com fundamento. Na dúvida, levada simples com fundamental.
 */
export function suggestStyle(events: ChordEvent[], meter: Meter, bpm: number, forced?: Style, totalBars?: number): StyleSuggestion {
  const bar = barTicks(meter);
  const parsed = events.map(e => ({ at: e.tick, chord: parseChord(e.symbol) })).filter((c): c is { at: number; chord: NonNullable<ReturnType<typeof parseChord>> } => !!c.chord);
  const simple = (why: string): StyleSuggestion => ({ style: 'simples', version: 'raiz', swing: 0.5, why });
  const make = (style: Style, why: string, dense: boolean): StyleSuggestion => ({ style, version: dense ? 'raiz' : defaultVersion(style), swing: style === 'swing' ? (bpm >= 160 ? 0.56 : bpm >= 140 ? 0.6 : 0.64) : 0.5, why });
  if (!parsed.length) return simple('Sem acordes ainda: levada simples.');
  const bars = Math.max(1, totalBars ?? Math.ceil((events[events.length - 1].tick + 1) / bar));
  const dense = parsed.length / bars > 1.25; // mais de um acorde por compasso: walking de 4 notas por acorde não cabe
  if (forced) return make(forced, `Estilo escolhido por você na importação.`, dense && forced === 'swing');
  const has = (c: NonNullable<ReturnType<typeof parseChord>>, d: string) => (c.degrees as string[]).includes(d);
  const sevenths = parsed.filter(p => has(p.chord, 'b7') || has(p.chord, '7') || has(p.chord, 'bb7')).length / parsed.length;
  const dominant = (c: NonNullable<ReturnType<typeof parseChord>>) => has(c, 'b7') && has(c, '3');
  let iiV = 0;
  parsed.forEach((p, i) => {
    const n = parsed[i + 1]; if (!n) return;
    if (has(p.chord, 'b3') && has(p.chord, 'b7') && dominant(n.chord) && mod(pcOf(n.chord.root) - pcOf(p.chord.root), 12) === 5) iiV++;
  });
  const distinct = new Set(parsed.map(p => p.chord.symbol)).size;
  if (bpm > 170 || bpm < 50) return simple('Andamento fora da faixa confortável para linhas com várias notas: fundamental no tempo.');
  if (iiV >= 1 && sevenths >= 0.6 && bpm <= 150) return make('swing', `Tem ii–V (${iiV}) e ${Math.round(sevenths * 100)}% dos acordes com sétima: harmonia de jazz, então swing com walking.`, dense);
  if (distinct <= 3 && parsed.filter(p => dominant(p.chord)).length / parsed.length >= 0.5 && bpm >= 70 && bpm <= 125) return make('funk', 'Poucos acordes dominantes se repetindo: base de funk, com groove sincopado.', dense);
  if (sevenths >= 0.5 && bpm <= 110) return make('soul', `${Math.round(sevenths * 100)}% dos acordes têm sétima, sem ii–V claro: soul/R&B, com condução suave.`, dense);
  return simple('Acordes simples (tríades) ou sem padrão claro de gênero: levada simples com fundamental no tempo.');
}
