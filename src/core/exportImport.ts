// Exportação e Importação (.json) versionada e validada de todas as customizações do Groove Lab.
// 100% puro, determinístico e client-side — nunca muta os 4 temas originais de fábrica.
import { JAZZ_THEMES, JazzTheme } from '../data/jazzClub';
import {
  BAND_CHANNELS,
  BandChannelId,
  BandMixerState,
  setChannelState,
} from './instrumentEngine';
import type { HumanInstrument } from './arrangementEngine';
import {
  ALL_TRADING_PARTICIPANTS,
  DEFAULT_JAZZ_TRADING_ORDER,
  TradingAccompMode,
  TradingParticipant,
} from './spotlightEngine';
import {
  MAX_JAZZ_THEME_BARS,
  MIN_JAZZ_THEME_BARS,
  StorageLike,
  cloneAsCustomTheme,
  loadCustomJazzThemes,
  saveCustomJazzTheme,
  saveFreePracticeMode,
} from './jazzCustomThemes';
import {
  BandChannel,
  PIANO_ROLL_ARTICULATIONS,
  PianoRollArticulation,
  PianoRollNote,
  PianoRollTrackMap,
  clampPianoRollMidi,
  clonePianoRollTrackMap,
  normalizeArticulation,
  setThemePianoRollChannel,
  sortPianoRollNotes,
} from './pianoRoll';
import {
  ConsentStatus,
  INSTRUMENT_PROFILES,
  saveHumanInstrument,
} from './userProfile';
import { clampLatencyMs } from './recordingMath';
import { parseChord } from './music';

export type JazzCustomTheme = JazzTheme;
export type ExportScope = 'full' | 'theme' | 'piano_roll' | 'spotlight' | 'mixer_profile';

export const EXPORT_APP_ID = 'groove-lab' as const;
export const EXPORT_SCHEMA_VERSION = 1 as const;

export const SPOTLIGHT_CONFIG_STORAGE_KEY = 'groovelab.spotlightConfig';
export const MIXER_STATE_STORAGE_KEY = 'groovelab.mixerState';
export const LATENCY_OFFSET_STORAGE_KEY = 'groovelab.latencyOffsetMs';

export interface ExportSpotlightConfig {
  order: TradingParticipant[];
  barsPerTurn: 4 | 8;
  accompMode: TradingAccompMode;
}

export interface ExportMixerChannel {
  volume: number;
  muted: boolean;
  pan?: number;
}

export interface ExportPreferences {
  instrumentProfile?: HumanInstrument;
  freePracticeMode?: boolean;
  latencyOffsetMs?: number;
}

export interface ExportPianoRollChannel {
  themeId: string;
  channel: BandChannel;
  notes: PianoRollNote[];
}

export interface GrooveLabExportBundle {
  app: 'groove-lab';
  schemaVersion: 1;
  exportedAt: string; // ISO
  scope: ExportScope;
  payload: {
    customThemes?: JazzCustomTheme[];
    pianoRollChannel?: ExportPianoRollChannel;
    spotlightConfig?: ExportSpotlightConfig;
    mixerState?: Record<string, ExportMixerChannel>;
    preferences?: ExportPreferences;
  };
}

export type ParseBundleResult =
  | { ok: true; bundle: GrooveLabExportBundle; warnings: string[] }
  | { ok: false; error: string };

const VALID_SCOPES: readonly ExportScope[] = [
  'full',
  'theme',
  'piano_roll',
  'spotlight',
  'mixer_profile',
] as const;

const VALID_ACCOMP_MODES: readonly TradingAccompMode[] = ['open', 'stop-time', 'break'] as const;
const VALID_ARTICULATIONS = new Set<string>(PIANO_ROLL_ARTICULATIONS.map(a => a.id));
const FACTORY_THEME_IDS = new Set<string>(JAZZ_THEMES.map(t => t.id));

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function getStorage(custom?: StorageLike): StorageLike | null {
  if (custom) return custom;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

// =========================================================================
// PERSISTÊNCIA AUXILIAR (SPOTLIGHT, MIXER E LATÊNCIA EM localStorage)
// =========================================================================

export function loadSavedSpotlightConfig(storage?: StorageLike): ExportSpotlightConfig | null {
  const s = getStorage(storage);
  if (!s) return null;
  try {
    const raw = s.getItem(SPOTLIGHT_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const sanitized = sanitizeSpotlightConfig(JSON.parse(raw));
    return sanitized.config;
  } catch {
    return null;
  }
}

export function saveSpotlightConfig(cfg: ExportSpotlightConfig, storage?: StorageLike): void {
  const s = getStorage(storage);
  if (!s) return;
  const sanitized = sanitizeSpotlightConfig(cfg);
  if (sanitized.config) {
    s.setItem(SPOTLIGHT_CONFIG_STORAGE_KEY, JSON.stringify(sanitized.config));
  }
}

export function loadSavedMixerState(storage?: StorageLike): Record<string, ExportMixerChannel> | null {
  const s = getStorage(storage);
  if (!s) return null;
  try {
    const raw = s.getItem(MIXER_STATE_STORAGE_KEY);
    if (!raw) return null;
    const sanitized = sanitizeMixerState(JSON.parse(raw));
    return sanitized.mixer;
  } catch {
    return null;
  }
}

export function saveMixerState(mixer: Record<string, ExportMixerChannel>, storage?: StorageLike): void {
  const s = getStorage(storage);
  if (!s) return;
  const sanitized = sanitizeMixerState(mixer);
  if (sanitized.mixer) {
    s.setItem(MIXER_STATE_STORAGE_KEY, JSON.stringify(sanitized.mixer));
  }
}

export function loadLatencyOffsetMs(storage?: StorageLike): number {
  const s = getStorage(storage);
  if (!s) return 0;
  try {
    const raw = s.getItem(LATENCY_OFFSET_STORAGE_KEY);
    if (!raw) return 0;
    return clampLatencyMs(Number(JSON.parse(raw)));
  } catch {
    return 0;
  }
}

export function saveLatencyOffsetMs(ms: number, storage?: StorageLike): void {
  const s = getStorage(storage);
  if (!s) return;
  s.setItem(LATENCY_OFFSET_STORAGE_KEY, JSON.stringify(clampLatencyMs(ms)));
}

// =========================================================================
// CONVERSORES DE MIXER
// =========================================================================

export function mixerStateToExport(
  bandMixer: BandMixerState,
  ambience?: { volume: number; mute: boolean },
): Record<string, ExportMixerChannel> {
  const out: Record<string, ExportMixerChannel> = {};
  for (const ch of BAND_CHANNELS) {
    const st = bandMixer[ch];
    out[ch] = {
      volume: Math.round(Math.max(0, Math.min(1, st.volume)) * 1000) / 1000,
      muted: !!st.mute,
      pan: Math.round(Math.max(-1, Math.min(1, st.pan)) * 1000) / 1000,
    };
  }
  if (ambience) {
    out.ambience = {
      volume: Math.round(Math.max(0, Math.min(1, ambience.volume)) * 1000) / 1000,
      muted: !!ambience.mute,
    };
  }
  return out;
}

export function applyExportMixerToBandMixer(
  current: BandMixerState,
  exported: Record<string, ExportMixerChannel>,
): { mixer: BandMixerState; ambience?: { volume: number; mute: boolean } } {
  let mixer = current;
  for (const ch of BAND_CHANNELS) {
    const entry = exported[ch];
    if (!entry) continue;
    mixer = setChannelState(mixer, ch, {
      volume: Math.max(0, Math.min(1, entry.volume)),
      mute: !!entry.muted,
      ...(entry.pan !== undefined ? { pan: Math.max(-1, Math.min(1, entry.pan)) } : {}),
    });
  }
  const amb = exported.ambience
    ? { volume: Math.max(0, Math.min(1, exported.ambience.volume)), mute: !!exported.ambience.muted }
    : undefined;
  return { mixer, ambience: amb };
}

// =========================================================================
// CONSTRUTORES DE BUNDLES (5 ESCOPOS)
// =========================================================================

function cloneThemeAsExportable(theme: JazzTheme): JazzCustomTheme {
  const soloMap = theme.soloMap ? { ...theme.soloMap } : undefined;
  const soloAccompMap = theme.soloAccompMap
    ? Object.fromEntries(Object.entries(theme.soloAccompMap).map(([k, v]) => [+k, [...v]]))
    : undefined;
  const pianoRollNotes = clonePianoRollTrackMap(theme.pianoRollNotes);
  const safeId = FACTORY_THEME_IDS.has(theme.id)
    ? `custom-share-${theme.id}-${Date.now().toString(36)}`
    : theme.id;
  return {
    ...theme,
    id: safeId,
    meter: { ...theme.meter },
    custom: true,
    ...(soloMap ? { soloMap } : {}),
    ...(soloAccompMap ? { soloAccompMap } : {}),
    ...(pianoRollNotes ? { pianoRollNotes } : {}),
  };
}

export function buildFullExportBundle(opts: {
  customThemes: readonly JazzTheme[];
  spotlightConfig?: ExportSpotlightConfig;
  mixerState?: Record<string, ExportMixerChannel>;
  preferences?: ExportPreferences;
  now?: Date;
}): GrooveLabExportBundle {
  return {
    app: EXPORT_APP_ID,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: (opts.now ?? new Date()).toISOString(),
    scope: 'full',
    payload: {
      customThemes: opts.customThemes.map(cloneThemeAsExportable),
      ...(opts.spotlightConfig ? { spotlightConfig: { ...opts.spotlightConfig, order: [...opts.spotlightConfig.order] } } : {}),
      ...(opts.mixerState ? { mixerState: structuredClonePlain(opts.mixerState) } : {}),
      ...(opts.preferences ? { preferences: { ...opts.preferences } } : {}),
    },
  };
}

export function buildThemeExportBundle(theme: JazzTheme, now?: Date): GrooveLabExportBundle {
  return {
    app: EXPORT_APP_ID,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: (now ?? new Date()).toISOString(),
    scope: 'theme',
    payload: {
      customThemes: [cloneThemeAsExportable(theme)],
    },
  };
}

export function buildPianoRollChannelBundle(
  themeId: string,
  channel: BandChannel,
  notes: readonly PianoRollNote[],
  now?: Date,
): GrooveLabExportBundle {
  return {
    app: EXPORT_APP_ID,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: (now ?? new Date()).toISOString(),
    scope: 'piano_roll',
    payload: {
      pianoRollChannel: {
        themeId,
        channel,
        notes: sortPianoRollNotes(notes).map(n => ({ ...n, channel })),
      },
    },
  };
}

export function buildSpotlightExportBundle(
  config: ExportSpotlightConfig,
  now?: Date,
): GrooveLabExportBundle {
  return {
    app: EXPORT_APP_ID,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: (now ?? new Date()).toISOString(),
    scope: 'spotlight',
    payload: {
      spotlightConfig: {
        order: [...config.order],
        barsPerTurn: config.barsPerTurn,
        accompMode: config.accompMode,
      },
    },
  };
}

export function buildMixerProfileBundle(
  mixerState: Record<string, ExportMixerChannel>,
  preferences: ExportPreferences,
  now?: Date,
): GrooveLabExportBundle {
  return {
    app: EXPORT_APP_ID,
    schemaVersion: EXPORT_SCHEMA_VERSION,
    exportedAt: (now ?? new Date()).toISOString(),
    scope: 'mixer_profile',
    payload: {
      mixerState: structuredClonePlain(mixerState),
      preferences: { ...preferences },
    },
  };
}

function structuredClonePlain<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

export function serializeExportBundle(bundle: GrooveLabExportBundle): string {
  return JSON.stringify(bundle, null, 2);
}

function slugify(text: string): string {
  return (
    text
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'custom'
  );
}

export function suggestedExportFilename(bundle: GrooveLabExportBundle): string {
  const datePart = bundle.exportedAt.slice(0, 10) || 'backup';
  if (bundle.scope === 'full') return `groovelab-backup-completo-${datePart}.json`;
  if (bundle.scope === 'theme') {
    const title = bundle.payload.customThemes?.[0]?.title ?? 'tema';
    return `groovelab-tema-${slugify(title)}.json`;
  }
  if (bundle.scope === 'piano_roll') {
    const ch = bundle.payload.pianoRollChannel?.channel ?? 'canal';
    return `groovelab-pianoroll-${ch}-${datePart}.json`;
  }
  if (bundle.scope === 'spotlight') return `groovelab-passa-a-bola-${datePart}.json`;
  return `groovelab-mixer-perfil-${datePart}.json`;
}

// =========================================================================
// SANITIZAÇÃO E VALIDAÇÃO ESTRITA NA IMPORTAÇÃO
// =========================================================================

function isValidBandChannel(v: unknown): v is BandChannel {
  return typeof v === 'string' && (BAND_CHANNELS as readonly string[]).includes(v);
}

function sanitizePianoRollNotesList(
  rawNotes: unknown,
  channel: BandChannel,
  maxBeats: number,
  warnings: string[],
): PianoRollNote[] {
  if (!Array.isArray(rawNotes)) return [];
  const out: PianoRollNote[] = [];
  rawNotes.forEach((item, idx) => {
    if (!isRecord(item)) return;
    const rawMidi = Number(item.midi);
    const rawStart = Number(item.startBeat);
    const rawDur = Number(item.durationBeats);
    const rawVel = Number(item.velocity ?? 90);
    if (!Number.isFinite(rawMidi) || !Number.isFinite(rawStart) || !Number.isFinite(rawDur)) return;
    if (rawStart < 0 || rawStart >= maxBeats) {
      warnings.push(`Nota fora do tamanho do tema (${rawStart}t) ignorada no canal ${channel}.`);
      return;
    }
    const midi = clampPianoRollMidi(channel, rawMidi);
    const startBeat = Math.round(rawStart / 0.25) * 0.25;
    const durationBeats = Math.max(0.25, Math.min(maxBeats - startBeat, Math.round(rawDur / 0.25) * 0.25));
    const velocity = Math.max(1, Math.min(127, Math.round(Number.isFinite(rawVel) ? rawVel : 90)));
    const rawArtic = typeof item.articulation === 'string' && VALID_ARTICULATIONS.has(item.articulation)
      ? (item.articulation as PianoRollArticulation)
      : 'normal';
    const articulation = normalizeArticulation(channel, midi, rawArtic);

    let slideToMidi: number | undefined;
    if (item.slideToMidi !== undefined && channel !== 'drums' && Number.isFinite(Number(item.slideToMidi))) {
      const clampedSlide = clampPianoRollMidi(channel, Number(item.slideToMidi));
      if (clampedSlide !== midi) slideToMidi = clampedSlide;
    }

    const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `pr-imp-${channel}-${idx}`;
    const note: PianoRollNote = {
      id,
      channel,
      midi,
      startBeat,
      durationBeats,
      velocity,
      articulation,
      ...(slideToMidi !== undefined ? { slideToMidi } : {}),
    };
    out.push(note);
  });
  return sortPianoRollNotes(out);
}

function sanitizeImportedTheme(raw: unknown, warnings: string[]): JazzCustomTheme | null {
  if (!isRecord(raw)) return null;
  const title = typeof raw.title === 'string' && raw.title.trim() ? raw.title.trim() : '';
  const chart = typeof raw.chart === 'string' && raw.chart.trim() ? raw.chart.trim() : '';
  const key = typeof raw.key === 'string' && raw.key.trim() ? raw.key.trim() : 'C';
  if (!title || !chart) return null;

  // Confirma que há ao menos uma cifra reconhecível na grade
  const tokens = chart
    .split('|')
    .flatMap(b => b.trim().split(/\s+/))
    .filter(tok => tok && tok !== '%');
  if (!tokens.some(tok => !!parseChord(tok))) {
    warnings.push(`Tema "${title}" ignorado: nenhuma cifra válida encontrada.`);
    return null;
  }

  const rawBars = Number(raw.bars);
  const barsFromChart = chart.split('|').filter(b => b.trim()).length;
  const bars = Math.max(
    MIN_JAZZ_THEME_BARS,
    Math.min(MAX_JAZZ_THEME_BARS, Math.round(Number.isFinite(rawBars) && rawBars > 0 ? rawBars : barsFromChart || 12)),
  );
  const rawBpm = Number(raw.bpm);
  const bpm = Math.max(52, Math.min(220, Math.round(Number.isFinite(rawBpm) ? rawBpm : 116)));
  const rawSwing = Number(raw.swing);
  const swing = Number.isFinite(rawSwing) ? Math.max(0.5, Math.min(0.72, rawSwing)) : 0.64;

  const meterObj = isRecord(raw.meter) ? raw.meter : { num: 4, den: 4 };
  const meter = {
    num: Math.max(2, Math.min(12, Math.round(Number(meterObj.num) || 4))),
    den: Math.round(Number(meterObj.den) || 4),
  };

  // Proteção absoluta dos 4 temas originais de fábrica: jamais aceitar um ID de fábrica
  const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  const id =
    !rawId || FACTORY_THEME_IDS.has(rawId)
      ? `custom-imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
      : rawId;
  if (FACTORY_THEME_IDS.has(rawId)) {
    warnings.push(`Tema "${title}" recebeu novo ID personalizado para preservar o tema original de fábrica.`);
  }

  // Sanitiza soloMap
  let soloMap: Record<number, TradingParticipant> | undefined;
  if (isRecord(raw.soloMap)) {
    const cleanSolo: Record<number, TradingParticipant> = {};
    for (const [k, v] of Object.entries(raw.soloMap)) {
      const b = Number(k);
      if (Number.isInteger(b) && b >= 0 && b < bars && typeof v === 'string' && (ALL_TRADING_PARTICIPANTS as readonly string[]).includes(v)) {
        cleanSolo[b] = v as TradingParticipant;
      }
    }
    if (Object.keys(cleanSolo).length) soloMap = cleanSolo;
  }

  // Sanitiza soloAccompMap
  let soloAccompMap: Record<number, BandChannelId[]> | undefined;
  if (isRecord(raw.soloAccompMap)) {
    const cleanAccomp: Record<number, BandChannelId[]> = {};
    for (const [k, v] of Object.entries(raw.soloAccompMap)) {
      const b = Number(k);
      if (Number.isInteger(b) && b >= 0 && b < bars && Array.isArray(v)) {
        const chs = [...new Set(v.filter(isValidBandChannel))];
        cleanAccomp[b] = chs;
      }
    }
    if (Object.keys(cleanAccomp).length) soloAccompMap = cleanAccomp;
  }

  // Sanitiza pianoRollNotes
  let pianoRollNotes: PianoRollTrackMap | undefined;
  if (isRecord(raw.pianoRollNotes)) {
    const maxBeats = bars * meter.num;
    const cleanPr: PianoRollTrackMap = {};
    for (const ch of BAND_CHANNELS) {
      if (raw.pianoRollNotes[ch] !== undefined) {
        cleanPr[ch] = sanitizePianoRollNotesList(raw.pianoRollNotes[ch], ch, maxBeats, warnings);
      }
    }
    if (Object.keys(cleanPr).length) pianoRollNotes = cleanPr;
  }

  return {
    id,
    title,
    subtitle: typeof raw.subtitle === 'string' && raw.subtitle.trim() ? raw.subtitle.trim() : `${bars} compassos · Tema importado`,
    key,
    bpm,
    swing,
    meter,
    chart,
    bars,
    tip: typeof raw.tip === 'string' ? raw.tip : 'Tema importado no Clube de Jazz.',
    style: raw.style === 'gospel' ? 'gospel' : 'jazz',
    custom: true,
    ...(soloMap ? { soloMap } : {}),
    ...(soloAccompMap ? { soloAccompMap } : {}),
    ...(pianoRollNotes ? { pianoRollNotes } : {}),
  };
}

function sanitizeSpotlightConfig(raw: unknown): { config: ExportSpotlightConfig | null; warning?: string } {
  if (!isRecord(raw)) return { config: null };
  const rawOrder = Array.isArray(raw.order)
    ? raw.order.filter((p): p is TradingParticipant => typeof p === 'string' && (ALL_TRADING_PARTICIPANTS as readonly string[]).includes(p))
    : [];
  const order = rawOrder.length >= 2 ? [...new Set(rawOrder)] : [...DEFAULT_JAZZ_TRADING_ORDER];
  const barsPerTurn: 4 | 8 = raw.barsPerTurn === 8 ? 8 : 4;
  const accompMode: TradingAccompMode =
    typeof raw.accompMode === 'string' && (VALID_ACCOMP_MODES as readonly string[]).includes(raw.accompMode)
      ? (raw.accompMode as TradingAccompMode)
      : 'open';
  const warning = rawOrder.length < 2 ? 'Fila de Passa a Bola inválida substituída pelo padrão.' : undefined;
  return { config: { order, barsPerTurn, accompMode }, warning };
}

function sanitizeMixerState(raw: unknown): { mixer: Record<string, ExportMixerChannel> | null } {
  if (!isRecord(raw)) return { mixer: null };
  const out: Record<string, ExportMixerChannel> = {};
  const allowedKeys = new Set<string>([...BAND_CHANNELS, 'ambience']);
  for (const [k, v] of Object.entries(raw)) {
    if (!allowedKeys.has(k) || !isRecord(v)) continue;
    const vol = Number(v.volume);
    if (!Number.isFinite(vol)) continue;
    const muted = Boolean(v.muted);
    const panRaw = v.pan !== undefined ? Number(v.pan) : undefined;
    out[k] = {
      volume: Math.max(0, Math.min(1, vol)),
      muted,
      ...(panRaw !== undefined && Number.isFinite(panRaw) ? { pan: Math.max(-1, Math.min(1, panRaw)) } : {}),
    };
  }
  return { mixer: Object.keys(out).length ? out : null };
}

function sanitizePreferences(raw: unknown): ExportPreferences | undefined {
  if (!isRecord(raw)) return undefined;
  const out: ExportPreferences = {};
  if (typeof raw.instrumentProfile === 'string' && INSTRUMENT_PROFILES.some(p => p.id === raw.instrumentProfile)) {
    out.instrumentProfile = raw.instrumentProfile as HumanInstrument;
  }
  if (typeof raw.freePracticeMode === 'boolean') {
    out.freePracticeMode = raw.freePracticeMode;
  }
  if (raw.latencyOffsetMs !== undefined && Number.isFinite(Number(raw.latencyOffsetMs))) {
    out.latencyOffsetMs = clampLatencyMs(Number(raw.latencyOffsetMs));
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * Faz parsing, valida o envelope (`app`, `schemaVersion`, `scope`, `payload`) e sanitiza todos os campos.
 * Nunca lança exceção — retorna `{ ok: false, error }` com mensagem clara em português em caso de falha.
 */
export function parseExportBundle(rawJson: string): ParseBundleResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Arquivo inválido: o conteúdo não é um JSON válido.' };
  }

  if (!isRecord(parsed)) {
    return { ok: false, error: 'Arquivo inválido: estrutura JSON raiz esperada como objeto.' };
  }
  if (parsed.app !== EXPORT_APP_ID) {
    return { ok: false, error: 'Este arquivo não pertence ao Groove Lab (campo "app" incompatível).' };
  }
  if (parsed.schemaVersion !== EXPORT_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `Versão de arquivo não suportada (schemaVersion: ${String(parsed.schemaVersion)}). Esperado: ${EXPORT_SCHEMA_VERSION}.`,
    };
  }
  if (typeof parsed.scope !== 'string' || !(VALID_SCOPES as readonly string[]).includes(parsed.scope)) {
    return { ok: false, error: `Escopo de exportação inválido ("${String(parsed.scope)}").` };
  }
  if (!isRecord(parsed.payload)) {
    return { ok: false, error: 'Arquivo inválido: campo "payload" ausente.' };
  }

  const scope = parsed.scope as ExportScope;
  const rawPayload = parsed.payload;
  const warnings: string[] = [];
  const payload: GrooveLabExportBundle['payload'] = {};

  if (Array.isArray(rawPayload.customThemes)) {
    const cleanThemes = rawPayload.customThemes
      .map(t => sanitizeImportedTheme(t, warnings))
      .filter((t): t is JazzCustomTheme => t !== null);
    if (cleanThemes.length > 0 || scope === 'full') {
      payload.customThemes = cleanThemes;
    }
  }

  if (isRecord(rawPayload.pianoRollChannel)) {
    const prCh = rawPayload.pianoRollChannel;
    if (!isValidBandChannel(prCh.channel)) {
      return { ok: false, error: `Canal de Piano Roll inválido: "${String(prCh.channel)}".` };
    }
    const themeId = typeof prCh.themeId === 'string' && prCh.themeId.trim() ? prCh.themeId.trim() : 'active';
    const notes = sanitizePianoRollNotesList(prCh.notes, prCh.channel, MAX_JAZZ_THEME_BARS * 4, warnings);
    payload.pianoRollChannel = {
      themeId,
      channel: prCh.channel,
      notes,
    };
  }

  if (rawPayload.spotlightConfig !== undefined) {
    const { config, warning } = sanitizeSpotlightConfig(rawPayload.spotlightConfig);
    if (warning) warnings.push(warning);
    if (config) payload.spotlightConfig = config;
  }

  if (rawPayload.mixerState !== undefined) {
    const { mixer } = sanitizeMixerState(rawPayload.mixerState);
    if (mixer) payload.mixerState = mixer;
  }

  if (rawPayload.preferences !== undefined) {
    const prefs = sanitizePreferences(rawPayload.preferences);
    if (prefs) payload.preferences = prefs;
  }

  // Validação específica por escopo
  if (scope === 'theme' && (!payload.customThemes || payload.customThemes.length === 0)) {
    return { ok: false, error: 'Arquivo de tema não contém nenhum tema válido para importar.' };
  }
  if (scope === 'piano_roll' && !payload.pianoRollChannel) {
    return { ok: false, error: 'Arquivo de Piano Roll não contém o bloco "pianoRollChannel" válido.' };
  }
  if (scope === 'spotlight' && !payload.spotlightConfig) {
    return { ok: false, error: 'Arquivo de Passa a Bola não contém a configuração "spotlightConfig" válida.' };
  }
  if (scope === 'mixer_profile' && !payload.mixerState && !payload.preferences) {
    return { ok: false, error: 'Arquivo de Mixer/Perfil não contém dados válidos de mixer nem de preferências.' };
  }
  if (
    scope === 'full' &&
    !payload.customThemes &&
    !payload.pianoRollChannel &&
    !payload.spotlightConfig &&
    !payload.mixerState &&
    !payload.preferences
  ) {
    return { ok: false, error: 'Backup completo vazio: nenhuma customização reconhecida no payload.' };
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' && !Number.isNaN(Date.parse(parsed.exportedAt))
      ? parsed.exportedAt
      : new Date().toISOString();

  return {
    ok: true,
    warnings,
    bundle: {
      app: EXPORT_APP_ID,
      schemaVersion: EXPORT_SCHEMA_VERSION,
      exportedAt,
      scope,
      payload,
    },
  };
}

// =========================================================================
// APLICAÇÃO / MERGE SEGURO EM localStorage (SEM MUTAR TEMAS DE FÁBRICA)
// =========================================================================

export interface AppliedBundleSummary {
  scope: ExportScope;
  importedThemes: JazzCustomTheme[];
  allCustomThemes: JazzCustomTheme[];
  pianoRollChannel?: ExportPianoRollChannel;
  /** Tema personalizado atualizado/criado quando um arquivo `piano_roll` é aplicado via armazenamento (ex.: Configurações). */
  appliedPianoRollTheme?: JazzCustomTheme;
  spotlightConfig?: ExportSpotlightConfig;
  mixerState?: Record<string, ExportMixerChannel>;
  preferences?: ExportPreferences;
  message: string;
}

/**
 * Aplica um bundle já validado ao armazenamento local (`localStorage` ou mock `StorageLike`),
 * preservando sempre os 4 temas originais de fábrica e devolvendo um resumo estruturado para atualizar a UI ao vivo.
 */
export function applyExportBundleToStorage(
  bundle: GrooveLabExportBundle,
  opts?: { storage?: StorageLike; consentStatus?: ConsentStatus; persistPianoRollToTheme?: boolean },
): AppliedBundleSummary {
  const storage = opts?.storage;
  const consent: ConsentStatus = opts?.consentStatus ?? 'granted';
  const importedThemes: JazzCustomTheme[] = [];
  let allCustomThemes = loadCustomJazzThemes(storage);
  let appliedPianoRollTheme: JazzCustomTheme | undefined;
  const parts: string[] = [];

  if (bundle.payload.customThemes?.length) {
    for (const incoming of bundle.payload.customThemes) {
      const safeTheme: JazzCustomTheme = {
        ...incoming,
        id: FACTORY_THEME_IDS.has(incoming.id)
          ? `custom-imp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
          : incoming.id,
        custom: true,
      };
      allCustomThemes = saveCustomJazzTheme(safeTheme, storage);
      importedThemes.push(safeTheme);
    }
    parts.push(`${importedThemes.length} ${importedThemes.length === 1 ? 'tema personalizado' : 'temas personalizados'}`);
  }

  if (bundle.payload.pianoRollChannel) {
    const pr = bundle.payload.pianoRollChannel;
    // Quando importado fora do editor ativo (ex.: tela Configurações), aplica de fato no tema correspondente em localStorage!
    if (opts?.persistPianoRollToTheme !== false) {
      const existingCustom = allCustomThemes.find(t => t.id === pr.themeId);
      const factoryMatch = JAZZ_THEMES.find(t => t.id === pr.themeId);
      const baseTheme = existingCustom
        ?? (factoryMatch ? cloneAsCustomTheme(factoryMatch, `${factoryMatch.title} (Piano Roll)`) : allCustomThemes[0] ?? cloneAsCustomTheme(JAZZ_THEMES[0], `${JAZZ_THEMES[0].title} (Piano Roll)`));
      const updated = setThemePianoRollChannel(baseTheme, pr.channel, pr.notes);
      allCustomThemes = saveCustomJazzTheme(updated, storage);
      appliedPianoRollTheme = updated;
      if (!importedThemes.some(t => t.id === updated.id)) {
        importedThemes.push(updated);
      }
    }
    parts.push(`Piano Roll (${pr.channel}: ${pr.notes.length} notas${appliedPianoRollTheme ? ` em "${appliedPianoRollTheme.title}"` : ''})`);
  }

  if (bundle.payload.spotlightConfig) {
    saveSpotlightConfig(bundle.payload.spotlightConfig, storage);
    parts.push(`fila Passa a Bola (${bundle.payload.spotlightConfig.barsPerTurn} comp.)`);
  }

  if (bundle.payload.mixerState) {
    saveMixerState(bundle.payload.mixerState, storage);
    parts.push('Mesa de Som');
  }

  if (bundle.payload.preferences) {
    const prefs = bundle.payload.preferences;
    if (prefs.instrumentProfile) {
      saveHumanInstrument(prefs.instrumentProfile, consent, storage);
    }
    if (prefs.freePracticeMode !== undefined && consent !== 'denied') {
      saveFreePracticeMode(prefs.freePracticeMode, storage);
    }
    if (prefs.latencyOffsetMs !== undefined && consent !== 'denied') {
      saveLatencyOffsetMs(prefs.latencyOffsetMs, storage);
    }
    parts.push('preferências de perfil');
  }

  const message = parts.length
    ? `✓ Importado com sucesso: ${parts.join(', ')}.`
    : '✓ Arquivo importado.';

  return {
    scope: bundle.scope,
    importedThemes,
    allCustomThemes,
    pianoRollChannel: bundle.payload.pianoRollChannel,
    appliedPianoRollTheme,
    spotlightConfig: bundle.payload.spotlightConfig,
    mixerState: bundle.payload.mixerState,
    preferences: bundle.payload.preferences,
    message,
  };
}
