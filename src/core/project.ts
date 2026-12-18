// Modelo do projeto (eventos musicais estruturados) e montagem da música.
import { ChordEvent, Meter, barTicks, parseKey, segments, transposeChord } from './music';
import { CallResponseMode, GenOptions, Note, VersionId, generateLine, isStudentTurn } from './generator';
import { frameHand } from './cello';
import { Style, drums, keys } from './backing';
import { Base, chartOf } from '../data/bases';
import { Ev, Song, metronomeEvents } from '../audio/engine';

export interface RecordingRef { source: 'biblioteca' | 'arquivo'; ref: string; name: string; baseBpm: number; offsetSec: number; beats?: number[]; shiftBeats?: number }

export interface Project {
  id: string; title: string; baseId: string;
  key: string; meter: Meter; bpm: number; style: Style; swing: number; bars: number;
  chords: ChordEvent[];
  version: VersionId | 'minha';
  seed: number; barSeeds: Record<number, number>;
  /** Notas fixadas/editadas e removidas, por versão. */
  pins: Record<string, Record<number, Note | null>>;
  myLine: Note[];
  subdivision: number; // cliques do metrônomo por pulso
  cello: 'cello' | 'cello-arco'; keysSound: 'piano' | 'epiano';
  recording?: RecordingRef;
  /** Sugestão do preset ao abrir a peça: continua indicada mesmo depois que o aluno troca. */
  rec?: { style: Style; version: VersionId; why?: string };
  /** Salvo pelo aluno com nome próprio (Biblioteca › Minhas músicas). */
  mine?: boolean;
  /** Modo de prática ao vivo quando version === 'chamada'. */
  callMode?: CallResponseMode;
}

export function fromBase(base: Base): Project {
  const { events, bars } = chartOf(base);
  return {
    id: base.id, title: base.title, baseId: base.id, key: base.key, meter: base.meter, bpm: base.bpm, style: base.style, swing: base.swing,
    bars, chords: events, version: 'raiz', seed: 1, barSeeds: {}, pins: {}, myLine: [], subdivision: 2, cello: 'cello', keysSound: 'piano',
  };
}

/**
 * Preset inicial coerente com o estilo, o nível e o andamento da base. Só vale ao ABRIR uma peça nova:
 * depois disso nada reaplica o preset, e um projeto salvo volta exatamente como o aluno deixou.
 * Walking só em swing de andamento confortável; funk/soul pedem levada reta e groove próprio; bossa, pulso de dois.
 */
export function presetFor(base: Base): Pick<Project, 'version' | 'bpm' | 'swing' | 'style'> {
  const { style, level, bpm } = base;
  let version: Project['version'];
  if (style === 'swing') version = level <= 1 ? 'raiz' : level === 2 ? 'two' : bpm > 150 ? 'two' : level >= 4 && bpm <= 120 ? 'cromatico' : 'walking';
  else if (style === 'funk') version = level <= 1 ? 'espacos' : level === 2 ? 'antecipacao' : level === 3 ? 'groove' : 'ghost';
  else if (style === 'soul') version = level <= 1 ? 'raiz' : level === 2 ? 'inversoes' : 'groove';
  else if (style === 'bossa') version = level <= 1 ? 'raiz' : 'two';
  else version = 'raiz';
  // limite de conforto para abrir: linhas mais densas começam um pouco mais devagar
  const cap = ({ walking: 132, cromatico: 120, groove: 100, ghost: 92 } as Partial<Record<string, number>>)[version];
  const open = cap ? Math.min(bpm, cap) : bpm;
  // swing vira colcheia quase reta em andamento muito rápido; demais levadas são retas
  const swing = style === 'swing' ? (open >= 160 ? 0.56 : open >= 140 ? 0.6 : base.swing) : 0.5;
  return { version, bpm: open, swing, style };
}

/** Projeto novo de uma base com o preset coerente aplicado (módulos 1 a 4 e exercícios guiados ficam como estão). */
/** Sugestão (levada + linha) e o motivo, para peças com gênero; os módulos não têm sugestão. */
export function recFor(base: Base): Project['rec'] {
  if (base.genre === 'Módulos') return undefined;
  const p = presetFor(base);
  return { style: p.style, version: p.version as VersionId, why: `${base.genre}, nível ${base.level}, ${base.bpm} BPM: levada ${p.style} com a linha mais natural para o estilo` };
}
export const fromBasePreset = (base: Base): Project => (base.genre === 'Módulos' ? fromBase(base) : { ...fromBase(base), ...presetFor(base), rec: recFor(base) });

/** Gravações da Biblioteca: o gênero do catálogo sugere a linha (a bateria já vem na gravação). */
export function recForGenre(genre: string): NonNullable<Project['rec']> {
  const g = genre.toLowerCase();
  const style: Style = g.includes('funk') ? 'funk' : g.includes('soul') || g.includes('r&b') ? 'soul' : g.includes('bossa') ? 'bossa' : g.includes('jazz') ? 'swing' : 'simples';
  const version: VersionId = ({ simples: 'raiz', swing: 'two', funk: 'espacos', soul: 'raiz', bossa: 'two' } as Record<Style, VersionId>)[style];
  return { style, version, why: `Gênero do catálogo (${genre}): linha simples para começar, já que não conhecemos os acordes com certeza.` };
}

function framed(notes: Note[], bar: number): Note[] {
  const hand = frameHand(notes.map(n => n.fingering), notes.map(n => Math.floor(n.tick / bar)));
  return notes.map((n, i) => ({ ...n, fingering: hand[i] }));
}

export const segmentsOf = (p: Project) => segments(p.chords, p.bars, p.meter);

export function lineFor(p: Project, version: Project['version'] = p.version): Note[] {
  const total = p.bars * barTicks(p.meter);
  if (version === 'minha') return framed(p.myLine.filter(n => n.tick < total).sort((a, b) => a.tick - b.tick), barTicks(p.meter));
  const opts: GenOptions = { meter: p.meter, key: parseKey(p.key), version, seed: p.seed, barSeeds: p.barSeeds };
  const pins = p.pins[version] ?? {};
  const line = generateLine(segmentsOf(p), opts).filter(n => !(n.tick in pins));
  for (const pinned of Object.values(pins)) if (pinned && pinned.tick < total) line.push(pinned);
  return framed(line.sort((a, b) => a.tick - b.tick).map((n, i, a) => ({ ...n, dur: Math.min(n.dur, (a[i + 1]?.tick ?? total) - n.tick) })), barTicks(p.meter));
}

/** Filtra os eventos de áudio do baixo no modo Chamada e Resposta para abrir espaço na vez do aluno. */
export function filterCallResponseAudio(notes: Note[], bar: number, mode: CallResponseMode = 'completo'): Note[] {
  if (mode === 'completo') return notes;
  return notes.filter(n => !isStudentTurn(Math.floor(n.tick / bar), mode));
}

export function buildSong(p: Project, version: Project['version'] = p.version): Song {
  const segs = segmentsOf(p);
  const bar = barTicks(p.meter);
  const total = p.bars * bar;
  const fullLine = lineFor(p, version);
  const audibleLine = version === 'chamada' ? filterCallResponseAudio(fullLine, bar, p.callMode ?? 'completo') : fullLine;
  const events: Ev[] = audibleLine.map(n => ({ tick: n.tick, kind: 'bass', midi: n.midi, dur: n.dur, vel: n.vel, artic: n.artic }));
  if (!p.recording) { // com gravação real, ela é o acompanhamento
    for (const d of drums(p.style, p.bars, p.meter)) events.push({ tick: d.tick, kind: 'drum', drum: d.drum, vel: d.vel });
    for (const k of keys(p.style, segs, p.meter)) events.push({ kind: 'key', ...k });
  }
  events.push(...metronomeEvents(p.meter, total, p.subdivision));
  return { events, meter: p.meter, bpm: p.bpm, swing: p.swing, totalTicks: total, cello: p.cello, keys: p.keysSound };
}

export function transposeProject(p: Project, to: string): Project {
  const from = parseKey(p.key), target = parseKey(to);
  return { ...p, key: to, chords: p.chords.map(c => ({ ...c, symbol: transposeChord(c.symbol, from, target) })), pins: {}, myLine: [] };
}

/** Copia [first,last] compassos logo depois do trecho (duplicar/repetir). */
export function duplicateBars(p: Project, first: number, last: number): Project {
  const bar = barTicks(p.meter);
  const a = first * bar, b = (last + 1) * bar, len = b - a;
  const active = [...p.chords].sort((x, y) => x.tick - y.tick);
  const carried = [...active].reverse().find(c => c.tick <= a);
  const copy = active.filter(c => c.tick > a && c.tick < b).map(c => ({ ...c, tick: c.tick + len }));
  if (carried) copy.unshift({ tick: b, symbol: carried.symbol });
  const after = active.filter(c => c.tick >= b).map(c => ({ ...c, tick: c.tick + len }));
  const resume = [...active].reverse().find(c => c.tick <= b);
  if (resume && b < p.bars * bar && !after.some(c => c.tick === b + len)) after.unshift({ tick: b + len, symbol: resume.symbol });
  return { ...p, bars: p.bars + last - first + 1, chords: [...active.filter(c => c.tick < b), ...copy, ...after], pins: {} };
}

export function removeBars(p: Project, first: number, last: number): Project {
  const bar = barTicks(p.meter);
  const n = last - first + 1;
  if (n >= p.bars) return p;
  const a = first * bar, b = (last + 1) * bar;
  const active = [...p.chords].sort((x, y) => x.tick - y.tick);
  const resume = [...active].reverse().find(c => c.tick <= b);
  const chords = active.filter(c => c.tick < a || c.tick >= b).map(c => (c.tick >= b ? { ...c, tick: c.tick - n * bar } : c));
  if (resume && b < p.bars * bar && !chords.some(c => c.tick === a)) chords.push({ tick: a, symbol: resume.symbol });
  return { ...p, bars: p.bars - n, chords: chords.sort((x, y) => x.tick - y.tick), pins: {} };
}
