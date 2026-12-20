// Lógica pura do Tour Interativo com Spotlight do Clube de Jazz:
// - Roteiro dos 7 passos (função + quando usar por estilo musical)
// - Política de primeira visita respeitando o consentimento local (groove_lab_jazz_tour_seen)
// - Máquina de estados de navegação (botões e teclado: Esc, ←, →)
// - Cálculo responsivo de posicionamento do recorte (spotlight) e cartão flutuante (desktop e mobile 390×844)
import type { StorageLike } from './jazzCustomThemes';
import { ConsentStatus, canPersistUiPreference } from './userProfile';

export const JAZZ_TOUR_STORAGE_KEY = 'groove_lab_jazz_tour_seen';

export interface JazzTourStep {
  id: string;
  /** Valor do atributo data-tour no elemento principal. */
  target: string;
  /** Elemento alternativo (ex.: aba/cabeçalho) caso o alvo principal esteja recolhido ou desmontado. */
  fallbackTarget?: string;
  title: string;
  description: string;
  whenToUse: string;
}

export const JAZZ_TOUR_STEPS: readonly JazzTourStep[] = [
  {
    id: 'transport',
    target: 'transport',
    title: 'Barra de Transporte (Play, Tom, BPM e Swing)',
    description:
      'Defina a tonalidade nos 12 tons, ajuste o BPM e a velocidade (50%, 75% ou 100%) e acompanhe a curva dinâmica de Swing antes de dar Play. Você também pode ligar ou mutar o baixo virtual com um clique.',
    whenToUse:
      'Ajuste inicial em qualquer estilo — andamentos mais lentos (90–120 BPM) para baladas e Blues de Jazz; mais rápidos (140–190 BPM) para Swing e Bebop.',
  },
  {
    id: 'level-1',
    target: 'level-1',
    title: 'Nível 1 · Passa a Bola (Automático)',
    description:
      'Ativa o rodízio automático de solos entre você, os sopros e a bateria em blocos de 4 ou 8 compassos, com fila personalizável e acompanhamento em Tempo Aberto, Stop-Time ou Break Total.',
    whenToUse:
      'Ideal para praticar Trading Fours, improviso em combo de Jazz tradicional / Bebop e treinar escuta ativa para responder às frases da banda.',
  },
  {
    id: 'level-2',
    target: 'level-2',
    title: 'Nível 2 · Combinações Rápidas (Só Você Sola)',
    description:
      'Reúne 8 presets gradativos (de Só Cozinha até Naipe Cheio e Break de Bateria) que entram cravados no próximo compasso. Nenhum instrumento virtual rouba seu solo — a banda toca 100% como acompanhamento.',
    whenToUse:
      'Perfeito para estudo focado de improviso livre, aquecimento, Blues ou Jazz intimista só com baixo e bateria/trio.',
  },
  {
    id: 'level-3',
    target: 'level-3',
    title: 'Nível 3 · Grade de Compassos & Solos (Manual)',
    description:
      'Edite acordes compasso a compasso (até 64 compassos), crie ou salve temas personalizados, conecte teclado MIDI e use o pop-up de solo em cada compasso para escolher quem sola e quem acompanha.',
    whenToUse:
      'Ideal para montar arranjos completos, standards longos, Rhythm Changes ou ensaiar uma música específica da sua banda.',
  },
  {
    id: 'level-4',
    target: 'level-4',
    title: 'Nível 4 · Piano Roll (Notas Individuais)',
    description:
      'Edite nota por nota no estilo FL Studio em qualquer um dos 7 canais, com articulações (Slide, Ghost, Accent), controle de dinâmica e o botão Seguir cursor sincronizado ao áudio.',
    whenToUse:
      'Quando você quer controle total sobre a melodia, criar frases sob medida de Trombone, Sax e Trompete ou desenhar linhas exatas de Walking Bass.',
  },
  {
    id: 'mixer',
    target: 'mixer',
    title: 'Mesa de Som (7 Canais Independentes)',
    description:
      'Controle volume, pan, timbres (surdinas, Piano/Órgão/E-Piano) e mute individual nos 7 canais. Quando o baixo virtual é mutado sem baixista humano, a mão esquerda do teclado assume automaticamente fundamentais e quintas.',
    whenToUse:
      'Para tirar o instrumento que você já está tocando ao vivo ou equilibrar o mix da banda do seu jeito.',
  },
  {
    id: 'recorder',
    target: 'recorder',
    title: 'Gravador de Sessão & Exportação',
    description:
      'Grave seu instrumento sincronizado com a banda com compensação de latência, exporte em WAV (Mix completo ou Stems separados) e use os botões .json para backup e compartilhamento de arranjos.',
    whenToUse:
      'Para revisar sua afinação e swing depois do treino ou mandar um tema pronto para outros músicos da sua banda.',
  },
] as const;

// =========================================================================
// PERSISTÊNCIA DA FLAG DE PRIMEIRA VISITA (RESPEITANDO CONSENTIMENTO LOCAL)
// =========================================================================

export interface TourSessionStore {
  seen: boolean;
}

const defaultTourSession: TourSessionStore = { seen: false };

function getStorage(custom?: StorageLike | null): StorageLike | null {
  if (custom !== undefined) return custom;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

export function resetJazzTourSession(session: TourSessionStore = defaultTourSession): void {
  session.seen = false;
}

/**
 * Verifica se o tour já foi visto/encerrado:
 * - Sempre respeita o estado em memória na sessão atual.
 * - Só consulta `localStorage` (`groove_lab_jazz_tour_seen`) quando o consentimento local está `granted`.
 */
export function hasSeenJazzTour(
  consent: ConsentStatus,
  storage?: StorageLike | null,
  session: TourSessionStore = defaultTourSession,
): boolean {
  if (session.seen) return true;
  if (!canPersistUiPreference(consent)) return false;
  const s = getStorage(storage);
  if (!s) return false;
  try {
    const raw = s.getItem(JAZZ_TOUR_STORAGE_KEY);
    return raw === 'true' || raw === '1';
  } catch {
    return false;
  }
}

export function shouldAutoOpenJazzTour(
  consent: ConsentStatus,
  storage?: StorageLike | null,
  session: TourSessionStore = defaultTourSession,
): boolean {
  return !hasSeenJazzTour(consent, storage, session);
}

/**
 * Marca o tour como visto:
 * - Sempre guarda em memória na sessão atual (não reabre ao trocar de aba na mesma sessão).
 * - Grava `groove_lab_jazz_tour_seen` no `localStorage` SOMENTE se o consentimento estiver `granted`.
 * Retorna `true` se persistiu no `localStorage`, ou `false` se manteve apenas em memória.
 */
export function markJazzTourSeen(
  consent: ConsentStatus,
  storage?: StorageLike | null,
  session: TourSessionStore = defaultTourSession,
): boolean {
  session.seen = true;
  if (!canPersistUiPreference(consent)) return false;
  const s = getStorage(storage);
  if (!s) return false;
  try {
    s.setItem(JAZZ_TOUR_STORAGE_KEY, 'true');
    return true;
  } catch {
    return false;
  }
}

/**
 * Caso o usuário tenha encerrado o tour enquanto o consentimento estava pendente (`undecided`)
 * e posteriormente aceite o salvamento local (`granted`), sincroniza a flag no `localStorage`.
 */
export function syncJazzTourSeenOnConsentGrant(
  consent: ConsentStatus,
  storage?: StorageLike | null,
  session: TourSessionStore = defaultTourSession,
): boolean {
  if (!session.seen || !canPersistUiPreference(consent)) return false;
  return markJazzTourSeen(consent, storage, session);
}

// =========================================================================
// MÁQUINA DE ESTADOS DE NAVEGAÇÃO (BOTÕES + TECLADO)
// =========================================================================

export interface JazzTourState {
  open: boolean;
  stepIndex: number;
  totalSteps: number;
}

export type JazzTourAction =
  | { type: 'open'; stepIndex?: number }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'goTo'; stepIndex: number }
  | { type: 'finish' }
  | { type: 'skip' };

export function createInitialTourState(
  autoOpen: boolean,
  totalSteps = JAZZ_TOUR_STEPS.length,
): JazzTourState {
  return {
    open: autoOpen && totalSteps > 0,
    stepIndex: 0,
    totalSteps: Math.max(1, totalSteps),
  };
}

export function reduceJazzTour(state: JazzTourState, action: JazzTourAction): JazzTourState {
  const maxIndex = Math.max(0, state.totalSteps - 1);
  switch (action.type) {
    case 'open': {
      const idx = Math.max(0, Math.min(maxIndex, action.stepIndex ?? 0));
      return { ...state, open: true, stepIndex: idx };
    }
    case 'next': {
      if (!state.open) return state;
      return { ...state, stepIndex: Math.min(maxIndex, state.stepIndex + 1) };
    }
    case 'prev': {
      if (!state.open) return state;
      return { ...state, stepIndex: Math.max(0, state.stepIndex - 1) };
    }
    case 'goTo': {
      if (!state.open) return state;
      const idx = Math.max(0, Math.min(maxIndex, action.stepIndex));
      return { ...state, stepIndex: idx };
    }
    case 'finish':
    case 'skip':
      return { ...state, open: false };
    default:
      return state;
  }
}

export function tourActionFromKey(key: string): JazzTourAction | null {
  if (key === 'Escape') return { type: 'skip' };
  if (key === 'ArrowRight') return { type: 'next' };
  if (key === 'ArrowLeft') return { type: 'prev' };
  return null;
}

// =========================================================================
// POSICIONAMENTO DO SPOTLIGHT E CARTÃO FLUTUANTE (DESKTOP + MOBILE 390×844)
// =========================================================================

export interface RectLike {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface TourLayout {
  spotlight: RectLike | null;
  card: {
    top: number;
    left: number;
    width: number;
  };
  placement: 'below' | 'above' | 'right' | 'left' | 'center';
}

function clamp(v: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(max, v));
}

/** Verifica se o elemento-alvo precisa de scrollIntoView para ficar confortável na tela. */
export function needsScrollIntoView(rect: RectLike, viewport: ViewportSize): boolean {
  const topSafe = viewport.width <= 680 ? 24 : 72;
  const bottomSafe = viewport.height - 96;
  const bottom = rect.top + rect.height;
  return rect.top < topSafe || bottom > bottomSafe;
}

/**
 * Calcula coordenadas fixas (viewport) do recorte do spotlight e do cartão flutuante,
 * garantindo que o cartão nunca vaze para fora da tela em desktop ou mobile (390×844)
 * e oferecendo fallback centralizado caso o elemento-alvo não esteja montado.
 */
export function computeTourLayout(
  targetRect: RectLike | null,
  viewport: ViewportSize,
  cardSize: { width?: number; height?: number } = {},
  padding = 8,
): TourLayout {
  const vw = Math.max(320, viewport.width);
  const vh = Math.max(320, viewport.height);
  const margin = vw <= 680 ? 10 : 14;
  const gap = 14;

  const cardWidth = Math.min(cardSize.width ?? 368, vw - margin * 2);
  const cardHeight = Math.min(cardSize.height ?? 260, vh - margin * 2);

  if (!targetRect || targetRect.width <= 0 || targetRect.height <= 0) {
    return {
      spotlight: null,
      card: {
        top: Math.round(clamp((vh - cardHeight) / 2, margin, vh - cardHeight - margin)),
        left: Math.round(clamp((vw - cardWidth) / 2, margin, vw - cardWidth - margin)),
        width: Math.round(cardWidth),
      },
      placement: 'center',
    };
  }

  // Recorta o alvo com padding e limita para não transbordar a tela nem engolir o cartão em painéis muito altos
  const rawLeft = targetRect.left - padding;
  const rawRight = targetRect.left + targetRect.width + padding;
  const spotLeft = clamp(rawLeft, 4, vw - 24);
  const spotRight = clamp(rawRight, spotLeft + 20, vw - 4);
  const spotWidth = Math.max(20, spotRight - spotLeft);

  const rawTop = targetRect.top - padding;
  const maxSpotHeight = Math.max(72, Math.round(vh * 0.46));
  const rawHeight = Math.min(targetRect.height + padding * 2, maxSpotHeight);
  const spotTop = clamp(rawTop, 4, vh - 40);
  const spotHeight = Math.max(24, Math.min(rawHeight, vh - 4 - spotTop));
  const spotBottom = spotTop + spotHeight;

  const spotlight: RectLike = {
    top: Math.round(spotTop),
    left: Math.round(spotLeft),
    width: Math.round(spotWidth),
    height: Math.round(spotHeight),
  };

  const spaceBelow = vh - spotBottom - gap - margin;
  const spaceAbove = spotTop - gap - margin;
  const spaceRight = vw - spotRight - gap - margin;
  const spaceLeft = spotLeft - gap - margin;

  const centerX = spotLeft + spotWidth / 2 - cardWidth / 2;
  const centerY = spotTop + spotHeight / 2 - cardHeight / 2;

  const isMobile = vw <= 680;

  if (!isMobile) {
    // Desktop: prefere abaixo -> acima -> direita -> esquerda
    if (spaceBelow >= cardHeight) {
      return {
        spotlight,
        card: {
          top: Math.round(spotBottom + gap),
          left: Math.round(clamp(centerX, margin, vw - cardWidth - margin)),
          width: Math.round(cardWidth),
        },
        placement: 'below',
      };
    }
    if (spaceAbove >= cardHeight) {
      return {
        spotlight,
        card: {
          top: Math.round(spotTop - gap - cardHeight),
          left: Math.round(clamp(centerX, margin, vw - cardWidth - margin)),
          width: Math.round(cardWidth),
        },
        placement: 'above',
      };
    }
    if (spaceRight >= cardWidth) {
      return {
        spotlight,
        card: {
          top: Math.round(clamp(centerY, margin, vh - cardHeight - margin)),
          left: Math.round(spotRight + gap),
          width: Math.round(cardWidth),
        },
        placement: 'right',
      };
    }
    if (spaceLeft >= cardWidth) {
      return {
        spotlight,
        card: {
          top: Math.round(clamp(centerY, margin, vh - cardHeight - margin)),
          left: Math.round(spotLeft - gap - cardWidth),
          width: Math.round(cardWidth),
        },
        placement: 'left',
      };
    }
  } else {
    // Mobile (ex.: 390×844): sempre centralizado na horizontal, abaixo ou acima conforme o espaço
    const mobileLeft = Math.round(clamp((vw - cardWidth) / 2, margin, vw - cardWidth - margin));
    if (spaceBelow >= cardHeight) {
      return {
        spotlight,
        card: {
          top: Math.round(spotBottom + gap),
          left: mobileLeft,
          width: Math.round(cardWidth),
        },
        placement: 'below',
      };
    }
    if (spaceAbove >= cardHeight) {
      return {
        spotlight,
        card: {
          top: Math.round(spotTop - gap - cardHeight),
          left: mobileLeft,
          width: Math.round(cardWidth),
        },
        placement: 'above',
      };
    }
  }

  // Fallback seguro: lado vertical com maior espaço disponível, estritamente dentro do viewport
  const placeBelow = spaceBelow >= spaceAbove;
  const fallbackTop = placeBelow
    ? clamp(spotBottom + gap, margin, vh - cardHeight - margin)
    : clamp(spotTop - gap - cardHeight, margin, vh - cardHeight - margin);

  return {
    spotlight,
    card: {
      top: Math.round(fallbackTop),
      left: Math.round(clamp(isMobile ? (vw - cardWidth) / 2 : centerX, margin, vw - cardWidth - margin)),
      width: Math.round(cardWidth),
    },
    placement: placeBelow ? 'below' : 'above',
  };
}
