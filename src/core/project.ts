// Modelo do projeto (eventos musicais estruturados) e montagem da música.
import {
  ChordEvent,
  Meter,
  PPQ,
  barTicks,
  beatTicks,
  mod,
  parseChord,
  parseKey,
  pcOf,
  prefersFlats,
  segments,
  spellPc,
  transposeChord,
} from './music';
import { CallResponseMode, GenOptions, Note, VersionId, generateLine, isStudentTurn } from './generator';
import { CELLO_MAX, CELLO_MIN, chooseFingering, frameHand } from './cello';
import { Style, drums, keys } from './backing';
import { Base, chartOf } from '../data/bases';
import { Ev, Song, metronomeEvents } from '../audio/engine';
import type { MultiMeasureRest, PlaybackMetadataV2, PlaybackSection, PlaybackTempoMap } from './playbackV2';

export interface RecordingRef {
  source: 'biblioteca' | 'arquivo';
  ref: string;
  name: string;
  baseBpm: number;
  offsetSec: number;
  leadingSilenceSec?: number;
  anacrusisSec?: number;
  introBars?: number;
  multiMeasureRest?: MultiMeasureRest[];
  sections?: PlaybackSection[];
  tempoMap?: PlaybackTempoMap;
  beats?: number[];
  shiftBeats?: number;
  /** Tom original da gravação (usado para avisar o aluno se a grade for transposta). */
  originalKey?: string;
  /** Confiança estimada de tom/acordes vinda do catálogo. */
  keyConfidence?: number;
  constantTempo?: boolean;
  lowConfidenceBars?: number[];
}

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
  /** Entrada gradual (bateria/teclado entram suavemente nos primeiros compassos) vs todos juntos no tempo 1. */
  introMode?: 'direto' | 'gradual';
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
export const fromBasePreset = (base: Base): Project => {
  const baseProj = fromBase(base);
  if (base.genre === 'Módulos') return baseProj;
  return { ...baseProj, ...presetFor(base), rec: recFor(base), introMode: baseProj.bars >= 8 ? 'gradual' : 'direto' };
};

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
    const gradualIntro = p.introMode === 'gradual';
    for (const d of drums(p.style, p.bars, p.meter, { gradualIntro })) events.push({ tick: d.tick, kind: 'drum', drum: d.drum, vel: d.vel });
    for (const k of keys(p.style, segs, p.meter, { gradualIntro })) events.push({ kind: 'key', ...k });
  }
  events.push(...metronomeEvents(p.meter, total, p.subdivision));
  return { events, meter: p.meter, bpm: p.bpm, swing: p.swing, totalTicks: total, cello: p.cello, keys: p.keysSound };
}

function transposeSavedNote(n: Note, delta: number, from: ReturnType<typeof parseKey>, target: ReturnType<typeof parseKey>): Note {
  let midi = n.midi + delta;
  while (midi < CELLO_MIN) midi += 12;
  while (midi > CELLO_MAX) midi -= 12;
  const spelled = spellPc(midi, prefersFlats(target));
  const chord = parseChord(n.chord) ? transposeChord(n.chord, from, target) : n.chord;
  const fingering = chooseFingering(midi) ?? n.fingering;
  return { ...n, midi, spelled, chord, fingering };
}

/**
 * Transpõe o projeto preservando 100% do trabalho do aluno (`pins` e `myLine`),
 * mantendo todas as notas dentro da tessitura tocável do violoncelo (`C2–A4`).
 */
export function transposeProject(p: Project, to: string): Project {
  const from = parseKey(p.key), target = parseKey(to);
  const rawShift = mod(pcOf(target.tonic) - pcOf(from.tonic), 12);
  const delta = rawShift > 6 ? rawShift - 12 : rawShift;

  const nextPins: Project['pins'] = {};
  for (const [ver, map] of Object.entries(p.pins)) {
    const verOut: Record<number, Note | null> = {};
    for (const [tickStr, note] of Object.entries(map)) {
      verOut[+tickStr] = note ? transposeSavedNote(note, delta, from, target) : null;
    }
    nextPins[ver] = verOut;
  }

  const nextMyLine = p.myLine.map(n => transposeSavedNote(n, delta, from, target));

  return {
    ...p,
    key: to,
    chords: p.chords.map(c => ({ ...c, symbol: transposeChord(c.symbol, from, target) })),
    pins: nextPins,
    myLine: nextMyLine,
  };
}

/**
 * Ao editar cifras na Grade, limpa apenas os `pins` nos trechos onde o acorde realmente mudou,
 * preservando todas as notas fixadas pelo aluno nos demais compassos.
 */
export function prunePinsForChordEdit(
  pins: Project['pins'],
  oldChords: ChordEvent[],
  newChords: ChordEvent[],
  bars: number,
  meter: Meter,
): Project['pins'] {
  const oldSegs = segments(oldChords, bars, meter);
  const newSegs = segments(newChords, bars, meter);
  const symAt = (segs: ReturnType<typeof segments>, tick: number) =>
    segs.find(s => tick >= s.start && tick < s.end)?.symbol ?? '';

  const nextPins: Project['pins'] = {};
  for (const [ver, map] of Object.entries(pins)) {
    const kept: Record<number, Note | null> = {};
    for (const [tickStr, note] of Object.entries(map)) {
      const tick = +tickStr;
      if (symAt(oldSegs, tick) === symAt(newSegs, tick)) {
        kept[tick] = note;
      }
    }
    if (Object.keys(kept).length) nextPins[ver] = kept;
  }
  return nextPins;
}

export interface CatalogRecordingAnalysis {
  bpm?: number;
  constantTempo?: boolean;
  firstBeatSec?: number;
  beats?: number[];
  bars?: number;
  key?: string;
  keyConfidence?: number;
  meter?: Meter;
  chords?: { bar: number; time?: number; symbol: string; confidence?: string | number }[];
}

/**
 * Resolve fórmula de compasso, tom, confiança e ticks reais dos acordes (usando `v2` e `c.time` + `beats` quando disponíveis)
 * ao abrir uma gravação da Biblioteca — corrigindo valsas como "Jazz à 3 temps - Bb" (3/4 em Bb) e dados validados de schema v2.
 */
export function buildRecordingAlignment(item: {
  title: string;
  analysis?: CatalogRecordingAnalysis;
  v2?: PlaybackMetadataV2;
}): {
  meter: Meter;
  key: string;
  bars: number;
  chords: ChordEvent[];
  lowConfidenceBars: number[];
} {
  const a = item.analysis;
  const v2 = item.v2;
  const titleLower = item.title.toLowerCase();

  // 1) Fórmula de compasso real (prioriza v2.meter -> analysis.meter -> título)
  const meter: Meter = v2?.meter
    ? { num: v2.meter.num, den: v2.meter.den }
    : a?.meter
      ? { ...a.meter }
      : /3\s*temps|3\/4|valsa|waltz/i.test(titleLower)
        ? { num: 3, den: 4 }
        : /6\/8/i.test(titleLower)
          ? { num: 6, den: 8 }
          : { num: 4, den: 4 };

  // 2) Tom validado no schema v2 ou explícito no título quando o analisador automático diverge ou tem baixa confiança
  const titleKeyMatch = /(?:en|em|in|\-)\s*([A-G](?:#|b)?m?)(?:\s|$|-)/i.exec(item.title);
  const titleKey = titleKeyMatch ? titleKeyMatch[1] : null;
  const key = v2?.keyOverride
    ? v2.keyOverride
    : titleKey && (!a?.key || (a.keyConfidence ?? 0) < 0.85)
      ? titleKey
      : (a?.key ?? titleKey ?? 'C');

  const barLen = barTicks(meter);
  const beatLen = beatTicks(meter);
  const beatsPerBarCount = Math.max(1, Math.round(barLen / beatLen));
  const bars = Math.max(4, Math.min(32, v2?.totalBars ?? a?.bars ?? 16));
  const totalTicks = bars * barLen;
  const lowConfidenceBars: number[] = [];

  const chords: ChordEvent[] = [];
  if (a?.chords?.length) {
    const beats = a.beats ?? [];
    const baseBpm = v2?.tempoMap.bpm ?? a.bpm ?? 90;
    const firstSec = v2?.audioOffsetSec ?? a.firstBeatSec ?? beats[0] ?? 0;

    for (const c of a.chords) {
      if (!parseChord(c.symbol)) continue;
      let tick: number;
      if (v2 && v2.harmonyStatus === 'verified_by_stem') {
        tick = Math.max(0, (c.bar - 1) * barLen);
      } else if (typeof c.time === 'number' && Number.isFinite(c.time)) {
        if (beats.length >= 2) {
          // Encontra o pulso detectado mais próximo de `c.time`
          let bestIdx = 0;
          let bestDist = Infinity;
          for (let i = 0; i < beats.length; i++) {
            const d = Math.abs(beats[i] - c.time);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = i;
            }
          }
          tick = bestIdx * beatLen;
        } else {
          const beatIdx = Math.max(0, Math.round(((c.time - firstSec) * baseBpm) / 60));
          tick = beatIdx * beatLen;
        }
      } else {
        tick = Math.max(0, (c.bar - 1) * barLen);
      }

      if (tick >= totalTicks) continue;
      const barNum = Math.floor(tick / barLen) + 1;
      const isLowConf =
        c.confidence === 'baixa' || (typeof c.confidence === 'number' && c.confidence < 0.5);
      if (isLowConf && !lowConfidenceBars.includes(barNum)) {
        lowConfidenceBars.push(barNum);
      }
      // Evita duplicar símbolo idêntico no mesmo tick ou consecutivamente
      const prev = chords[chords.length - 1];
      if (prev && prev.tick === tick) {
        prev.symbol = c.symbol;
      } else if (!prev || prev.symbol !== c.symbol) {
        chords.push({ tick, symbol: c.symbol });
      }
    }
  }

  if (!chords.length) {
    chords.push({ tick: 0, symbol: parseChord(key) ? key : 'C' });
  } else if (chords[0].tick > 0 && chords[0].tick < beatsPerBarCount * beatLen) {
    chords[0].tick = 0;
  }

  return { meter, key, bars, chords: chords.sort((x, y) => x.tick - y.tick), lowConfidenceBars };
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
