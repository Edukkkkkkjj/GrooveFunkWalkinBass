// Marco 2: Perfil Multi-Instrumento ("O que você toca?"), Separação do Modo Violoncelo,
// Calibração YIN / Pulso por instrumento e Consentimento Local (estilo cookies, 100% no dispositivo).
import type { HumanInstrument } from './arrangementEngine';
import type { StorageLike } from './jazzCustomThemes';

export type ConsentStatus = 'undecided' | 'granted' | 'denied';

export const HUMAN_INSTRUMENT_STORAGE_KEY = 'groovelab.humanInstrument';
export const CONSENT_STORAGE_KEY = 'groovelab.localConsent';
export const LAST_LESSON_STORAGE_KEY = 'groovelab.lastLessonId';

export type HubModuleTab =
  | 'Aprender'
  | 'Praticar'
  | 'Laboratório'
  | 'Canto'
  | 'Ritmos'
  | 'Clube de Jazz';

export interface HubModuleSpec {
  tab: HubModuleTab;
  title: string;
  subtitle: string;
  badge: string;
  featured?: boolean;
  /** Verdadeiro quando o cartão exibe atalho "Continuar de onde parei" / "Continuar lição". */
  supportsResumeLesson?: boolean;
}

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

/**
 * Matriz de módulos do Hub "Início" por instrumento selecionado.
 * Sincronizada 1:1 com a barra superior (`visibleTabsForProfile`).
 */
export function hubModulesForProfile(inst: HumanInstrument): readonly HubModuleSpec[] {
  if (inst === 'cello') {
    return [
      {
        tab: 'Aprender',
        title: 'Aprender',
        subtitle: 'Trilha guiada de 10 níveis para violoncelo (C2–G2–D3–A3), leitura na clave de fá, groove, walking bass e bebop.',
        badge: 'Trilha guiada',
        featured: true,
        supportsResumeLesson: true,
      },
      {
        tab: 'Praticar',
        title: 'Praticar',
        subtitle: 'Atividades curtas de aplicação prática sobre progressões reais (fundamental, arpejo e walking bass).',
        badge: 'Treino focado',
      },
      {
        tab: 'Laboratório',
        title: 'Laboratório',
        subtitle: 'Estúdio completo com grade de acordes, gerador de linhas, braço do violoncelo e partitura interativa.',
        badge: 'Estúdio',
      },
      {
        tab: 'Canto',
        title: 'Canto',
        subtitle: 'Aquecimento, âncora de Lá, percepção grave e quarteto vocal minus-one em 12-TET e Afinação Justa.',
        badge: 'Voz & Ouvido',
      },
      {
        tab: 'Ritmos',
        title: 'Ritmos',
        subtitle: 'Laboratório rítmico com swing, samba, baião, funk e estilos gospel com subdivisões ao vivo.',
        badge: 'Pulso & Groove',
      },
      {
        tab: 'Clube de Jazz',
        title: 'Clube de Jazz',
        subtitle: 'Banda independente de 7 canais, Passa a Bola, Combinações Rápidas, Piano Roll e gravador sincronizado.',
        badge: 'Palco ao vivo',
      },
    ];
  }

  if (inst === 'bass') {
    return [
      {
        tab: 'Clube de Jazz',
        title: 'Clube de Jazz',
        subtitle: 'Palco ao vivo com baixo virtual mutado automaticamente (HUMAN_TAKEOVER), 7 canais, Piano Roll e gravador WAV.',
        badge: 'Palco ao vivo',
        featured: true,
      },
      {
        tab: 'Laboratório',
        title: 'Laboratório',
        subtitle: 'Grade de acordes e gerador de linhas de Walking Bass, arpejos e condução de vozes nos 12 tons.',
        badge: 'Walking Bass',
      },
      {
        tab: 'Praticar',
        title: 'Praticar',
        subtitle: 'Treino guiado de walking bass, groove, fundamentais e troca de acordes sobre bases reais.',
        badge: 'Groove & Walking',
      },
      {
        tab: 'Ritmos',
        title: 'Ritmos',
        subtitle: 'Fundamentos de pulso, swing, samba, funk e subdivisões gospel para cravar o tempo com a bateria.',
        badge: 'Pulso & Groove',
      },
    ];
  }

  if (inst === 'voice') {
    return [
      {
        tab: 'Canto',
        title: 'Canto',
        subtitle: 'Âncora de Lá (A2/A3/A4), aquecimento guiado, saúde vocal, afinador YIN e Quarteto Minus-One (12-TET e 7-Limit JI).',
        badge: 'Em destaque',
        featured: true,
      },
      {
        tab: 'Clube de Jazz',
        title: 'Clube de Jazz',
        subtitle: 'Banda completa equilibrada para voz com transposição nos 12 tons, presets rápidos e gravador sincronizado.',
        badge: 'Palco ao vivo',
      },
      {
        tab: 'Ritmos',
        title: 'Ritmos',
        subtitle: 'Treino de subdivisão, swing, gospel 12/8 e percepção rítmica para fraseado vocal firme.',
        badge: 'Pulso & Groove',
      },
    ];
  }

  if (inst === 'drums') {
    return [
      {
        tab: 'Clube de Jazz',
        title: 'Clube de Jazz',
        subtitle: 'Bateria virtual mutada automaticamente (HUMAN_TAKEOVER), baixo e banda tocando ao vivo com avaliação de pulso.',
        badge: 'Palco ao vivo',
        featured: true,
      },
      {
        tab: 'Ritmos',
        title: 'Ritmos',
        subtitle: 'Fundamentos de ritmo, swing, samba, baião e estilos gospel com subdivisões e loops acústicos.',
        badge: 'Ritmo & Grooves',
      },
    ];
  }

  // Trompete, Trombone, Saxofone, Teclado/Piano, Guitarra
  const instLabel = getInstrumentProfile(inst).label;
  return [
    {
      tab: 'Clube de Jazz',
      title: 'Clube de Jazz',
      subtitle: `Palco ao vivo calibrado para ${instLabel} (HUMAN_TAKEOVER): Passa a Bola, 8 presets, grade de solos, Piano Roll e gravador WAV.`,
      badge: 'Em destaque',
      featured: true,
    },
    {
      tab: 'Laboratório',
      title: 'Laboratório',
      subtitle: 'Harmonia, progressões ii–V–I, edição de cifras, transposição instantânea e análise de acordes.',
      badge: 'Harmonia',
    },
    {
      tab: 'Ritmos',
      title: 'Ritmos',
      subtitle: 'Pulso, swing dinâmico, síncopes e subdivisões (4/4, 6/8, 12/8) para fraseado preciso.',
      badge: 'Pulso & Subdivisões',
    },
  ];
}

/** Retorna as abas principais visíveis respeitando o perfil de instrumento e o modo Treino Livre. */
export function visibleTabsForProfile(inst: HumanInstrument, freePractice: boolean): readonly string[] {
  if (freePractice) return ['Clube de Jazz'];
  return ['Início', ...hubModulesForProfile(inst).map(m => m.tab)];
}

/** Retorna as telas do menu "Mais…" visíveis para o perfil (oculta telas exclusivas de violoncelo para não-cellistas). */
export function visibleMoreTabsForProfile(inst: HumanInstrument): readonly string[] {
  if (inst === 'cello') {
    return ['Fases e conceitos', 'Técnica', 'Biblioteca', 'Importar', 'Agentes', 'Configurações'];
  }
  if (inst === 'bass') {
    return ['Biblioteca', 'Importar', 'Configurações'];
  }
  return ['Configurações'];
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
 * Salva a escolha de instrumento no localStorage apenas quando o consentimento local está `granted`.
 * Retorna `true` se persistiu no dispositivo, ou `false` se manteve apenas em memória da sessão.
 */
export function saveHumanInstrument(
  inst: HumanInstrument,
  consent: ConsentStatus,
  storage?: StorageLike,
): boolean {
  if (!canPersistUiPreference(consent)) return false;
  const s = getStorage(storage);
  if (!s) return false;
  s.setItem(HUMAN_INSTRUMENT_STORAGE_KEY, JSON.stringify(inst));
  return true;
}

// =========================================================================
// CONTINUAR DE ONDE PAREI — ÚLTIMA LIÇÃO ABERTA (RESPEITANDO CONSENTIMENTO)
// =========================================================================

export interface LastLessonSessionStore {
  lessonId: string | null;
}

const defaultLastLessonSession: LastLessonSessionStore = { lessonId: null };

export function resetLastLessonSession(
  session: LastLessonSessionStore = defaultLastLessonSession,
): void {
  session.lessonId = null;
}

/**
 * Carrega o ID da última lição aberta em Aprender:
 * - Sempre respeita o estado em memória na sessão atual.
 * - Só lê do `localStorage` quando o consentimento local está `granted`.
 */
export function loadLastLessonId(
  consent: ConsentStatus,
  storage?: StorageLike,
  session: LastLessonSessionStore = defaultLastLessonSession,
): string | null {
  if (session.lessonId) return session.lessonId;
  if (!canPersistUiPreference(consent)) return null;
  const s = getStorage(storage);
  if (!s) return null;
  try {
    const raw = s.getItem(LAST_LESSON_STORAGE_KEY);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === 'string' && parsed.trim() ? parsed : null;
    } catch {
      return raw.trim() || null;
    }
  } catch {
    return null;
  }
}

/**
 * Salva o ID da última lição aberta em Aprender:
 * - Sempre guarda em memória na sessão atual.
 * - Grava no `localStorage` SOMENTE quando o consentimento local está `granted`.
 */
export function saveLastLessonId(
  lessonId: string | null,
  consent: ConsentStatus,
  storage?: StorageLike,
  session: LastLessonSessionStore = defaultLastLessonSession,
): boolean {
  session.lessonId = lessonId;
  if (!lessonId || !canPersistUiPreference(consent)) return false;
  const s = getStorage(storage);
  if (!s) return false;
  try {
    s.setItem(LAST_LESSON_STORAGE_KEY, JSON.stringify(lessonId));
    return true;
  } catch {
    return false;
  }
}

/** Caso o consentimento passe a `granted` após abrir uma lição na sessão, persiste o ID no dispositivo. */
export function syncLastLessonOnConsentGrant(
  consent: ConsentStatus,
  storage?: StorageLike,
  session: LastLessonSessionStore = defaultLastLessonSession,
): boolean {
  if (!session.lessonId || !canPersistUiPreference(consent)) return false;
  return saveLastLessonId(session.lessonId, consent, storage, session);
}

/**
 * Resolve qual lição abrir ao clicar em "Continuar de onde parei" / "Continuar lição":
 * prioriza a última lição em andamento (se existir no currículo), caso contrário a próxima pendente.
 */
export function resolveResumeLessonId(params: {
  lastLessonId: string | null;
  allLessonIds: readonly string[];
  fallbackNextId: string | null;
}): string | null {
  const { lastLessonId, allLessonIds, fallbackNextId } = params;
  if (lastLessonId && allLessonIds.includes(lastLessonId)) return lastLessonId;
  if (fallbackNextId && allLessonIds.includes(fallbackNextId)) return fallbackNextId;
  return allLessonIds[0] ?? null;
}
