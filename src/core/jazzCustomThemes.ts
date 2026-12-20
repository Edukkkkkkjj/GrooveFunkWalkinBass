// Temas personalizados do Clube de Jazz, transposição completa de temas,
// conversão bidirecional Grade <-> chart, Mapa de Solos por compasso/bloco e modo Treino Livre.
// 100% puro e testável (com persistência opcional em localStorage).
import {
  ChordEvent,
  Meter,
  barTicks,
  beatTicks,
  keyName,
  parseChord,
  parseKey,
  progression,
  spelledName,
  transposeChord,
} from './music';
import type { JazzTheme } from '../data/jazzClub';
import type { TradingParticipant } from './spotlightEngine';

export const CUSTOM_THEMES_STORAGE_KEY = 'groovelab.jazzCustomThemes';
export const FREE_PRACTICE_STORAGE_KEY = 'groovelab.freePractice';

export const ALL_KEY_ROOTS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const FULL_MAIN_TABS = ['Início', 'Aprender', 'Canto', 'Praticar', 'Laboratório', 'Clube de Jazz'] as const;
export const FREE_PRACTICE_TABS = ['Clube de Jazz'] as const;

/** Retorna as abas principais visíveis conforme o modo "Treino Livre". */
export function visibleMainTabs(freePractice: boolean): readonly string[] {
  return freePractice ? FREE_PRACTICE_TABS : FULL_MAIN_TABS;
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
    return { ...theme, soloMap: theme.soloMap ? { ...theme.soloMap } : undefined };
  }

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
  };
}

/** Lista de opções de tonalidade no seletor conforme o modo (maior/menor) do tema. */
export function keyOptionsForTheme(theme: JazzTheme): string[] {
  const isMinor = parseKey(theme.key).mode === 'menor';
  return ALL_KEY_ROOTS.map(r => (isMinor ? `${r}m` : r));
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

    // Se houver 1 evento na cabeça do compasso, grava direto; se houver 2+ ou deslocado, divide nos tempos
    if (inBar.length === 1 && inBar[0].tick === t0) {
      lastSymbol = inBar[0].symbol;
      barStrings.push(lastSymbol);
    } else if (inBar.length === 2 && inBar[0].tick === t0 && inBar[1].tick === t0 + Math.floor(barLen / 2)) {
      lastSymbol = inBar[1].symbol;
      barStrings.push(`${inBar[0].symbol} ${inBar[1].symbol}`);
    } else {
      // Mapeia beat a beat (4 tempos em 4/4) para manter a posição exata no compasso
      const slots: string[] = [];
      for (let i = 0; i < beats; i++) {
        const bt0 = t0 + i * beatLen;
        const bt1 = bt0 + beatLen;
        const hit = inBar.find(e => e.tick >= bt0 && e.tick < bt1);
        if (hit) lastSymbol = hit.symbol;
        slots.push(lastSymbol);
      }
      // Compacta se todos iguais ou se pares 0==1 e 2==3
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

/** Cria uma cópia personalizada de qualquer tema (sem jamais mutar o tema original). */
export function cloneAsCustomTheme(
  source: JazzTheme,
  newTitle: string,
  overrides?: Partial<Pick<JazzTheme, 'chart' | 'bars' | 'bpm' | 'key' | 'soloMap'>>,
): JazzTheme {
  const cleanTitle = newTitle.trim() || `${source.title} (Personalizado)`;
  const id = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const soloMap = overrides?.soloMap
    ? { ...overrides.soloMap }
    : source.soloMap
      ? { ...source.soloMap }
      : undefined;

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
  };
}

/** Cria um novo tema em branco pronto para edição na Grade do Clube de Jazz. */
export function createBlankCustomTheme(opts: {
  title: string;
  key: string;
  bpm: number;
  bars: number;
}): JazzTheme {
  const k = parseKey(opts.key);
  const root = spelledName(k.tonic);
  const tonicChord = k.mode === 'menor' ? `${root}m7` : `${root}maj7`;
  const bars = Math.max(4, Math.min(32, Math.round(opts.bars)));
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
  const tagged: JazzTheme = {
    ...theme,
    custom: true,
    soloMap: theme.soloMap ? { ...theme.soloMap } : undefined,
  };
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
