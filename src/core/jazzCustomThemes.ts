// Temas personalizados do Clube de Jazz, transposição completa de temas,
// conversão bidirecional Grade <-> chart, expansão até 64 compassos com preenchimento harmônico automático,
// Mapa de Solos + Acompanhamento Customizado por solo, 4 Níveis de Controle exclusivos e modo Treino Livre.
// 100% puro e testável (com persistência opcional em localStorage).
import {
  ChordEvent,
  Meter,
  barTicks,
  beatTicks,
  keyName,
  mod,
  parseChord,
  parseKey,
  pcOf,
  progression,
  spelledName,
  transposeChord,
} from './music';
import type { JazzTheme } from '../data/jazzClub';
import type { TradingParticipant } from './spotlightEngine';
import type { BandChannelId } from './instrumentEngine';
import {
  clonePianoRollTrackMap,
  transposePianoRollTrackMap,
  trimPianoRollTrackMap,
} from './pianoRoll';

export const CUSTOM_THEMES_STORAGE_KEY = 'groovelab.jazzCustomThemes';
export const FREE_PRACTICE_STORAGE_KEY = 'groovelab.freePractice';
export const MAX_JAZZ_THEME_BARS = 64;
export const MIN_JAZZ_THEME_BARS = 4;

export const ALL_KEY_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const FULL_MAIN_TABS = ['Início', 'Aprender', 'Canto', 'Praticar', 'Laboratório', 'Clube de Jazz'] as const;
export const FREE_PRACTICE_TABS = ['Clube de Jazz'] as const;

/** Os 4 Níveis de Controle exclusivos do Clube de Jazz (evitam conflito visual e sonoro). */
export type ControlLevel = 1 | 2 | 3 | 4;

export interface ControlModeResolution {
  level: ControlLevel;
  title: string;
  shortTitle: string;
  description: string;
  /** Qual camada tem autoridade sobre solos/papéis neste nível. */
  authority: 'trading' | 'preset' | 'solo-map' | 'piano-roll';
  /** Se verdadeiro, o Passa a Bola automático pode rodar neste nível. */
  allowAutoTrading: boolean;
  /** Se verdadeiro, o Mapa de Solos manual da Grade é executado automaticamente. */
  allowManualSoloMap: boolean;
  /** Se verdadeiro, o motor deve desarmar o Passa a Bola automático ao entrar neste nível. */
  disarmAutoTradingOnEnter: boolean;
}

export const CONTROL_LEVELS: Record<ControlLevel, ControlModeResolution> = {
  1: {
    level: 1,
    title: 'Nível 1 · Passa a Bola (Automático)',
    shortTitle: '1 · Passa a Bola',
    description: 'Revezamento automático da banda — só pegue o instrumento e toque.',
    authority: 'trading',
    allowAutoTrading: true,
    allowManualSoloMap: false,
    disarmAutoTradingOnEnter: false,
  },
  2: {
    level: 2,
    title: 'Nível 2 · Combinações Rápidas',
    shortTitle: '2 · Combinações',
    description: 'Presets ao vivo quantizados na cabeça do compasso + Mesa de Som.',
    authority: 'preset',
    allowAutoTrading: false,
    allowManualSoloMap: false,
    disarmAutoTradingOnEnter: true,
  },
  3: {
    level: 3,
    title: 'Nível 3 · Grade & Solos (Manual)',
    shortTitle: '3 · Grade & Solos',
    description: 'Edite acordes (até 64 comp.) e marque quem sola em cada bloco ou compasso.',
    authority: 'solo-map',
    allowAutoTrading: false,
    allowManualSoloMap: true,
    disarmAutoTradingOnEnter: true,
  },
  4: {
    level: 4,
    title: 'Nível 4 · Piano Roll (Notas)',
    shortTitle: '4 · Piano Roll',
    description: 'Edite notas individuais, velocity, articulações e Slide estilo FL Studio nos 7 canais.',
    authority: 'piano-roll',
    allowAutoTrading: false,
    allowManualSoloMap: false,
    disarmAutoTradingOnEnter: true,
  },
};

export function resolveControlMode(level: ControlLevel): ControlModeResolution {
  return CONTROL_LEVELS[level];
}

/** Retorna as abas principais visíveis conforme o modo "Treino Livre". */
export function visibleMainTabs(freePractice: boolean): readonly string[] {
  return freePractice ? FREE_PRACTICE_TABS : FULL_MAIN_TABS;
}

function cloneAccompMap(
  map: Record<number, BandChannelId[]> | undefined,
): Record<number, BandChannelId[]> | undefined {
  if (!map) return undefined;
  const out: Record<number, BandChannelId[]> = {};
  for (const [k, v] of Object.entries(map)) {
    out[+k] = [...v];
  }
  return out;
}

/**
 * Transpõe um tema inteiro do Clube de Jazz para outra tonalidade sem mutar o original.
 * Preserva o modo (maior/menor) do tema quando `targetKey` não especificar `m`, e preserva `%` e acordes múltiplos por compasso.
 */
export function transposeJazzTheme(theme: JazzTheme, targetKeyInput: string): JazzTheme {
  const fromKey = parseKey(theme.key);
  const normalizedTarget =
    fromKey.mode === 'menor' && !targetKeyInput.endsWith('m')
      ? `${targetKeyInput}m`
      : targetKeyInput;
  const toKey = parseKey(normalizedTarget);

  if (keyName(fromKey) === keyName(toKey)) {
    return {
      ...theme,
      soloMap: theme.soloMap ? { ...theme.soloMap } : undefined,
      soloAccompMap: cloneAccompMap(theme.soloAccompMap),
      pianoRollNotes: clonePianoRollTrackMap(theme.pianoRollNotes),
    };
  }

  const rawShift = mod(pcOf(toKey.tonic) - pcOf(fromKey.tonic), 12);
  const signedShift = rawShift > 6 ? rawShift - 12 : rawShift;

  const transposedBars = theme.chart
    .split('|')
    .map(bar => bar.trim())
    .filter(Boolean)
    .map(bar =>
      bar
        .split(/\s+/)
        .map(tok => (tok === '%' ? '%' : transposeChord(tok, fromKey, toKey)))
        .join(' '),
    );

  return {
    ...theme,
    key: keyName(toKey),
    chart: transposedBars.join(' | '),
    soloMap: theme.soloMap ? { ...theme.soloMap } : undefined,
    soloAccompMap: cloneAccompMap(theme.soloAccompMap),
    pianoRollNotes: transposePianoRollTrackMap(theme.pianoRollNotes, signedShift),
  };
}

/** Lista de opções de tonalidade no seletor conforme o modo (maior/menor) do tema. */
export function keyOptionsForTheme(theme: JazzTheme): string[] {
  const isMinor = parseKey(theme.key).mode === 'menor';
  return ALL_KEY_ROOTS.map(r => (isMinor ? `${r}m` : r));
}

/**
 * Formata o título de exibição de um tema sem ambiguidade quando transposto.
 * Ex.: "Blues de Jazz em F" transposto para "Bb" -> "Blues de Jazz · Tom: Bb (original: F)".
 */
export function formatThemeBannerTitle(theme: Pick<JazzTheme, 'title' | 'key'>, originalKey?: string | null): string {
  const orig = originalKey?.trim() || null;
  const escapedKey = theme.key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  if (!orig || orig === theme.key) {
    return new RegExp(`\\bem\\s+${escapedKey}\\b`, 'i').test(theme.title)
      ? theme.title
      : `${theme.title} (${theme.key})`;
  }
  const cleanTitle = theme.title.replace(/\s+em\s+[A-G](?:#|b|♯|♭)?m?(?=\s*$|\s*\()/i, '').trim() || theme.title;
  return `${cleanTitle} · Tom: ${theme.key} (original: ${orig})`;
}

/** Converte `theme.chart` em eventos `{ tick, symbol }` compatíveis com a Grade editável. */
export function themeToChordEvents(theme: JazzTheme): ChordEvent[] {
  const { events } = progression(theme.chart, theme.meter);
  return events;
}

/**
 * Converte eventos `{ tick, symbol }` da Grade editável de volta para a string `chart` ("F7 | Bb7 | ...").
 * Garante sempre exatamente `bars` compassos válidos (usa `%` quando um compasso continua o acorde anterior).
 */
export function chordEventsToChart(
  events: ChordEvent[],
  bars: number,
  meter: Meter,
  fallbackChord = 'C7',
): string {
  const barLen = barTicks(meter);
  const beatLen = beatTicks(meter);
  const beats = Math.max(1, Math.round(barLen / beatLen));
  const sorted = [...events]
    .filter(e => e.tick >= 0 && e.tick < bars * barLen && !!parseChord(e.symbol))
    .sort((a, b) => a.tick - b.tick);

  const barStrings: string[] = [];
  let lastSymbol = sorted[0]?.symbol ?? fallbackChord;

  for (let b = 0; b < bars; b++) {
    const t0 = b * barLen;
    const t1 = t0 + barLen;
    const inBar = sorted.filter(e => e.tick >= t0 && e.tick < t1);
    if (!inBar.length) {
      barStrings.push(b === 0 ? lastSymbol : '%');
      continue;
    }

    if (inBar.length === 1 && inBar[0].tick === t0) {
      lastSymbol = inBar[0].symbol;
      barStrings.push(lastSymbol);
    } else if (inBar.length === 2 && inBar[0].tick === t0 && inBar[1].tick === t0 + Math.floor(barLen / 2)) {
      lastSymbol = inBar[1].symbol;
      barStrings.push(`${inBar[0].symbol} ${inBar[1].symbol}`);
    } else {
      const slots: string[] = [];
      for (let i = 0; i < beats; i++) {
        const bt0 = t0 + i * beatLen;
        const bt1 = bt0 + beatLen;
        const hit = inBar.find(e => e.tick >= bt0 && e.tick < bt1);
        if (hit) lastSymbol = hit.symbol;
        slots.push(lastSymbol);
      }
      if (slots.every(s => s === slots[0])) {
        barStrings.push(slots[0]);
      } else if (beats === 4 && slots[0] === slots[1] && slots[2] === slots[3]) {
        barStrings.push(`${slots[0]} ${slots[2]}`);
      } else {
        barStrings.push(slots.join(' '));
      }
    }
  }

  return barStrings.join(' | ');
}

/**
 * Expande a grade em +4 compassos (até o teto de 64 compassos),
 * preenchendo automaticamente os novos compassos com o padrão harmônico dos últimos 4 compassos
 * (ou do ciclo da progressão atual), resolvendo `%` para cifras reais para que nenhum compasso venha vazio.
 */
export function appendFourBarsWithHarmony(theme: JazzTheme): JazzTheme {
  if (theme.bars >= MAX_JAZZ_THEME_BARS) return theme;
  const add = Math.min(4, MAX_JAZZ_THEME_BARS - theme.bars);
  const rawBars = theme.chart.split('|').map(b => b.trim()).filter(Boolean);

  // Resolve cada compasso existente para sua cifra explícita (sem '%' isolado)
  const resolvedBars: string[] = [];
  let lastValid = 'C7';
  for (let i = 0; i < theme.bars; i++) {
    const raw = rawBars[i] ?? '%';
    if (raw === '%') {
      resolvedBars.push(lastValid);
    } else {
      const tokens = raw.split(/\s+/).map(t => (t === '%' ? lastValid : t));
      lastValid = tokens[tokens.length - 1] || lastValid;
      resolvedBars.push(tokens.join(' '));
    }
  }

  // Copia o padrão dos últimos 4 compassos (ou do ciclo disponível)
  const sourceLen = Math.min(4, resolvedBars.length);
  const sourceSlice = resolvedBars.slice(resolvedBars.length - sourceLen);
  const appended: string[] = [];
  for (let k = 0; k < add; k++) {
    appended.push(sourceSlice[k % sourceSlice.length] ?? lastValid);
  }

  // Mantém a grafia original dos compassos antigos e anexa os novos já preenchidos com cifras explícitas
  const existingPart = Array.from({ length: theme.bars }, (_, i) => rawBars[i] ?? '%');
  const nextBars = theme.bars + add;

  return {
    ...theme,
    bars: nextBars,
    chart: [...existingPart, ...appended].join(' | '),
    soloMap: theme.soloMap ? { ...theme.soloMap } : undefined,
    soloAccompMap: cloneAccompMap(theme.soloAccompMap),
    pianoRollNotes: clonePianoRollTrackMap(theme.pianoRollNotes),
  };
}

/** Remove os últimos 4 compassos (mínimo de 4 compassos) e limpa solos fora do novo tamanho. */
export function removeFourBars(theme: JazzTheme): JazzTheme {
  if (theme.bars <= MIN_JAZZ_THEME_BARS) return theme;
  const nextBars = Math.max(MIN_JAZZ_THEME_BARS, theme.bars - 4);
  const rawBars = theme.chart.split('|').map(b => b.trim()).filter(Boolean);
  const sliced = rawBars.slice(0, nextBars);

  const trimmedSolo: Record<number, TradingParticipant> = {};
  for (const [k, v] of Object.entries(theme.soloMap ?? {})) {
    if (+k < nextBars) trimmedSolo[+k] = v;
  }
  const trimmedAccomp: Record<number, BandChannelId[]> = {};
  for (const [k, v] of Object.entries(theme.soloAccompMap ?? {})) {
    if (+k < nextBars) trimmedAccomp[+k] = [...v];
  }
  const beatsPerBar = Math.max(1, Math.round(barTicks(theme.meter) / beatTicks(theme.meter)));

  return {
    ...theme,
    bars: nextBars,
    chart: sliced.join(' | '),
    soloMap: trimmedSolo,
    soloAccompMap: trimmedAccomp,
    pianoRollNotes: trimPianoRollTrackMap(theme.pianoRollNotes, nextBars * beatsPerBar),
  };
}

/** Cria uma cópia personalizada de qualquer tema (sem jamais mutar o tema original). */
export function cloneAsCustomTheme(
  source: JazzTheme,
  newTitle: string,
  overrides?: Partial<Pick<JazzTheme, 'chart' | 'bars' | 'bpm' | 'key' | 'soloMap' | 'soloAccompMap' | 'pianoRollNotes'>>,
): JazzTheme {
  const cleanTitle = newTitle.trim() || `${source.title} (Personalizado)`;
  const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const soloMap = overrides?.soloMap
    ? { ...overrides.soloMap }
    : source.soloMap
      ? { ...source.soloMap }
      : undefined;
  const soloAccompMap =
    overrides?.soloAccompMap !== undefined
      ? cloneAccompMap(overrides.soloAccompMap)
      : cloneAccompMap(source.soloAccompMap);
  const pianoRollNotes =
    overrides?.pianoRollNotes !== undefined
      ? clonePianoRollTrackMap(overrides.pianoRollNotes)
      : clonePianoRollTrackMap(source.pianoRollNotes);

  return {
    id,
    title: cleanTitle,
    subtitle: `${overrides?.bars ?? source.bars} compassos · Tema personalizado`,
    key: overrides?.key ?? source.key,
    bpm: overrides?.bpm ?? source.bpm,
    swing: source.swing,
    meter: { ...source.meter },
    chart: overrides?.chart ?? source.chart,
    bars: overrides?.bars ?? source.bars,
    tip: source.tip || 'Tema personalizado do Clube de Jazz.',
    custom: true,
    soloMap,
    soloAccompMap,
    ...(pianoRollNotes ? { pianoRollNotes } : {}),
  };
}

/** Cria um novo tema em branco (até 64 compassos) pronto para edição na Grade do Clube de Jazz. */
export function createBlankCustomTheme(opts: {
  title: string;
  key: string;
  bpm: number;
  bars: number;
}): JazzTheme {
  const k = parseKey(opts.key);
  const root = spelledName(k.tonic);
  const tonicChord = k.mode === 'menor' ? `${root}m7` : `${root}maj7`;
  const bars = Math.max(MIN_JAZZ_THEME_BARS, Math.min(MAX_JAZZ_THEME_BARS, Math.round(opts.bars)));
  const chart = Array.from({ length: bars }, (_, i) => (i === 0 ? tonicChord : '%')).join(' | ');
  const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    title: opts.title.trim() || `Novo Tema em ${keyName(k)}`,
    subtitle: `${bars} compassos · Tema personalizado`,
    key: keyName(k),
    bpm: Math.max(52, Math.min(220, Math.round(opts.bpm))),
    swing: 0.64,
    meter: { num: 4, den: 4 },
    chart,
    bars,
    tip: 'Edite os acordes na grade e marque o solista de cada bloco.',
    custom: true,
    soloMap: {},
    soloAccompMap: {},
  };
}

/** Atribui um solista (ou `null` para limpar / devolver à banda) para um intervalo inclusivo de compassos [startBar..endBar]. */
export function assignSoloToBars(
  soloMap: Record<number, TradingParticipant> | undefined,
  startBar: number,
  endBar: number,
  participant: TradingParticipant | null,
): Record<number, TradingParticipant> {
  const next: Record<number, TradingParticipant> = { ...(soloMap ?? {}) };
  const lo = Math.max(0, Math.min(startBar, endBar));
  const hi = Math.max(startBar, endBar);
  for (let b = lo; b <= hi; b++) {
    if (participant === null) delete next[b];
    else next[b] = participant;
  }
  return next;
}

/**
 * Atribui solista + configuração de acompanhamento ("Manter o básico" = null, ou lista personalizada de canais)
 * para um compasso ou bloco inclusivo [startBar..endBar].
 */
export function assignSoloWithAccomp(
  theme: JazzTheme,
  startBar: number,
  endBar: number,
  participant: TradingParticipant | null,
  customAccomp: BandChannelId[] | null,
): JazzTheme {
  const lo = Math.max(0, Math.min(startBar, endBar));
  const hi = Math.min(theme.bars - 1, Math.max(startBar, endBar));
  const nextSolo = assignSoloToBars(theme.soloMap, lo, hi, participant);
  const nextAccomp: Record<number, BandChannelId[]> = { ...(cloneAccompMap(theme.soloAccompMap) ?? {}) };

  for (let b = lo; b <= hi; b++) {
    if (participant === null || customAccomp === null) {
      delete nextAccomp[b];
    } else {
      nextAccomp[b] = [...new Set(customAccomp)];
    }
  }

  return {
    ...theme,
    soloMap: nextSolo,
    soloAccompMap: nextAccomp,
  };
}

// =========================================================================
// PERSISTÊNCIA LOCAL (localStorage — 100% client-side, com fallback seguro)
// =========================================================================

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getStorage(custom?: StorageLike): StorageLike | null {
  if (custom) return custom;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadCustomJazzThemes(storage?: StorageLike): JazzTheme[] {
  const s = getStorage(storage);
  if (!s) return [];
  try {
    const raw = s.getItem(CUSTOM_THEMES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as JazzTheme[]) : [];
  } catch {
    return [];
  }
}

export function saveCustomJazzTheme(theme: JazzTheme, storage?: StorageLike): JazzTheme[] {
  const list = loadCustomJazzThemes(storage);
  const pianoRollNotes = clonePianoRollTrackMap(theme.pianoRollNotes);
  const tagged: JazzTheme = {
    ...theme,
    custom: true,
    soloMap: theme.soloMap ? { ...theme.soloMap } : undefined,
    soloAccompMap: cloneAccompMap(theme.soloAccompMap),
    ...(pianoRollNotes ? { pianoRollNotes } : { pianoRollNotes: undefined }),
  };
  if (!tagged.pianoRollNotes) delete tagged.pianoRollNotes;
  const idx = list.findIndex(t => t.id === tagged.id);
  const next = idx >= 0 ? list.map((t, i) => (i === idx ? tagged : t)) : [...list, tagged];
  getStorage(storage)?.setItem(CUSTOM_THEMES_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function deleteCustomJazzTheme(id: string, storage?: StorageLike): JazzTheme[] {
  const next = loadCustomJazzThemes(storage).filter(t => t.id !== id);
  getStorage(storage)?.setItem(CUSTOM_THEMES_STORAGE_KEY, JSON.stringify(next));
  return next;
}

export function loadFreePracticeMode(storage?: StorageLike): boolean {
  const s = getStorage(storage);
  if (!s) return false;
  try {
    return JSON.parse(s.getItem(FREE_PRACTICE_STORAGE_KEY) ?? 'false') === true;
  } catch {
    return false;
  }
}

export function saveFreePracticeMode(enabled: boolean, storage?: StorageLike): void {
  getStorage(storage)?.setItem(FREE_PRACTICE_STORAGE_KEY, JSON.stringify(enabled));
}
