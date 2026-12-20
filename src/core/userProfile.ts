// Marco 2: Perfil Multi-Instrumento ("O que você toca?"), Separação do Modo Violoncelo,
// Calibração YIN / Pulso por instrumento e Consentimento Local (estilo cookies, 100% no dispositivo).
import type { HumanInstrument } from './arrangementEngine';
import type { StorageLike } from './jazzCustomThemes';

export type ConsentStatus = 'undecided' | 'granted' | 'denied';

export const HUMAN_INSTRUMENT_STORAGE_KEY = 'groovelab.humanInstrument';
export const CONSENT_STORAGE_KEY = 'groovelab.localConsent';

export interface InstrumentProfileSpec {
  id: HumanInstrument;
  label: string;
  shortLabel: string;
  /** Faixa de detecção YIN calibrada para o instrumento (Hz). */
  yinMinHz: number;
  yinMaxHz: number;
  /** Bateria foca em constância de pulso/ataques em vez de afinação melódica. */
  pulseOnly: boolean;
  /** Verdadeiro apenas para o modo Violoncelo (mantém braço, digitação e trilhas exclusivas). */
  isCelloMode: boolean;
  /** Dica contextual exibida no Clube de Jazz. */
  stageHint: string;
}

export const INSTRUMENT_PROFILES: readonly InstrumentProfileSpec[] = [
  {
    id: 'cello',
    label: 'Violoncelo',
    shortLabel: 'Violoncelo',
    yinMinHz: 60,
    yinMaxHz: 700,
    pulseOnly: false,
    isCelloMode: true,
    stageHint: 'Modo Violoncelo (C2–G2–D3–A3): baixo virtual mudo por padrão e trilhas de violoncelo visíveis.',
  },
  {
    id: 'bass',
    label: 'Contrabaixo',
    shortLabel: 'Contrabaixo',
    yinMinHz: 38,
    yinMaxHz: 360,
    pulseOnly: false,
    isCelloMode: false,
    stageHint: 'Baixo virtual mutado automaticamente (HUMAN_TAKEOVER) · detector YIN calibrado para graves até E1 (41 Hz).',
  },
  {
    id: 'trumpet',
    label: 'Trompete',
    shortLabel: 'Trompete',
    yinMinHz: 160,
    yinMaxHz: 1180,
    pulseOnly: false,
    isCelloMode: false,
    stageHint: 'Trompete virtual mutado, Baixo virtual ligado e Sax/Trombone em BACKGROUND (HUMAN_TAKEOVER).',
  },
  {
    id: 'trombone',
    label: 'Trombone',
    shortLabel: 'Trombone',
    yinMinHz: 75,
    yinMaxHz: 590,
    pulseOnly: false,
    isCelloMode: false,
    stageHint: 'Trombone virtual mutado, Baixo virtual ligado e Trompete/Sax em BACKGROUND (HUMAN_TAKEOVER).',
  },
  {
    id: 'sax',
    label: 'Saxofone',
    shortLabel: 'Saxofone',
    yinMinHz: 110,
    yinMaxHz: 940,
    pulseOnly: false,
    isCelloMode: false,
    stageHint: 'Sax virtual mutado, Baixo virtual ligado e Trompete/Trombone em BACKGROUND (HUMAN_TAKEOVER).',
  },
  {
    id: 'drums',
    label: 'Bateria',
    shortLabel: 'Bateria',
    yinMinHz: 45,
    yinMaxHz: 600,
    pulseOnly: true,
    isCelloMode: false,
    stageHint: 'Bateria virtual mutada e Baixo virtual ligado (HUMAN_TAKEOVER) · avaliação focada em constância de pulso.',
  },
  {
    id: 'keys',
    label: 'Teclado / Piano',
    shortLabel: 'Teclado',
    yinMinHz: 65,
    yinMaxHz: 1400,
    pulseOnly: false,
    isCelloMode: false,
    stageHint: 'Teclado virtual mutado e Baixo virtual ligado (HUMAN_TAKEOVER) · espaço livre para comping e solo.',
  },
  {
    id: 'guitar',
    label: 'Guitarra',
    shortLabel: 'Guitarra',
    yinMinHz: 78,
    yinMaxHz: 1180,
    pulseOnly: false,
    isCelloMode: false,
    stageHint: 'Guitarra virtual mutada e Baixo virtual ligado (HUMAN_TAKEOVER) · piano mantém voicings abertos sem colisão.',
  },
  {
    id: 'voice',
    label: 'Voz',
    shortLabel: 'Voz',
    yinMinHz: 70,
    yinMaxHz: 1050,
    pulseOnly: false,
    isCelloMode: false,
    stageHint: 'Baixo virtual ligado e banda equilibrada para voz (HUMAN_TAKEOVER) · aba Canto também disponível.',
  },
];

export function getInstrumentProfile(inst: HumanInstrument): InstrumentProfileSpec {
  return INSTRUMENT_PROFILES.find(p => p.id === inst) ?? INSTRUMENT_PROFILES[0];
}

/** Verdadeiro apenas quando o perfil ativo é Violoncelo (mostra braço, digitação e trilhas exclusivas). */
export function isCelloMode(inst: HumanInstrument): boolean {
  return inst === 'cello';
}

/** Retorna as abas principais visíveis respeitando o perfil de instrumento e o modo Treino Livre. */
export function visibleTabsForProfile(inst: HumanInstrument, freePractice: boolean): readonly string[] {
  if (freePractice) return ['Clube de Jazz'];
  if (inst === 'cello') {
    return ['Início', 'Aprender', 'Canto', 'Praticar', 'Laboratório', 'Clube de Jazz'];
  }
  if (inst === 'voice') {
    return ['Clube de Jazz', 'Canto'];
  }
  // Outros instrumentos: oculta abas exclusivas de violoncelo (Aprender, Praticar, Laboratório)
  return ['Clube de Jazz'];
}

/** Retorna as telas do menu "Mais…" visíveis para o perfil (oculta telas exclusivas de violoncelo para não-cellistas). */
export function visibleMoreTabsForProfile(inst: HumanInstrument): readonly string[] {
  if (inst === 'cello') {
    return ['Fases e conceitos', 'Técnica', 'Ritmos', 'Biblioteca', 'Importar', 'Agentes', 'Configurações'];
  }
  return ['Ritmos', 'Configurações'];
}

// =========================================================================
// PERSISTÊNCIA DE PERFIL E CONSENTIMENTO LOCAL (100% NO DISPOSITIVO)
// =========================================================================

function getStorage(custom?: StorageLike): StorageLike | null {
  if (custom) return custom;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadConsentStatus(storage?: StorageLike): ConsentStatus {
  const s = getStorage(storage);
  if (!s) return 'undecided';
  try {
    const raw = s.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return 'undecided';
    const parsed = JSON.parse(raw);
    return parsed === 'granted' || parsed === 'denied' ? parsed : 'undecided';
  } catch {
    return 'undecided';
  }
}

export function saveConsentStatus(status: ConsentStatus, storage?: StorageLike): void {
  const s = getStorage(storage);
  if (!s) return;
  s.setItem(CONSENT_STORAGE_KEY, JSON.stringify(status));
}

export function canAutoSaveLocally(status: ConsentStatus): boolean {
  return status === 'granted';
}

/** Preferências de interface (ex.: tema claro/escuro) só gravam em localStorage após consentimento explícito (`granted`). */
export function canPersistUiPreference(status: ConsentStatus): boolean {
  return status === 'granted';
}

export function loadHumanInstrument(storage?: StorageLike): HumanInstrument {
  const s = getStorage(storage);
  if (!s) return 'cello';
  try {
    const raw = s.getItem(HUMAN_INSTRUMENT_STORAGE_KEY);
    if (!raw) return 'cello';
    const parsed = JSON.parse(raw) as HumanInstrument;
    return INSTRUMENT_PROFILES.some(p => p.id === parsed) ? parsed : 'cello';
  } catch {
    return 'cello';
  }
}

/**
 * Salva a escolha de instrumento no localStorage apenas quando o usuário não recusou o salvamento local.
 * Retorna `true` se persistiu no dispositivo, ou `false` se manteve apenas em memória da sessão.
 */
export function saveHumanInstrument(
  inst: HumanInstrument,
  consent: ConsentStatus,
  storage?: StorageLike,
): boolean {
  if (consent === 'denied') return false;
  const s = getStorage(storage);
  if (!s) return false;
  s.setItem(HUMAN_INSTRUMENT_STORAGE_KEY, JSON.stringify(inst));
  return true;
}
