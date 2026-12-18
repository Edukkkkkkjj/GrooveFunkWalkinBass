// Motor puro de Virada Antecipada de Sistemas (Half-Page Turn) para leitura à vista contínua.
// Sem dependência de DOM/React — 100% testável.

export type ScoreTurnMode = 'half-turn' | 'scroll';

export interface ScoreSlotItem {
  systemIndex: number; // índice 0-based do sistema real na partitura
  slot: 'top' | 'bottom';
  status: 'active' | 'upcoming' | 'played';
  wrappedLoop?: boolean; // true quando a metade antecipada já é a volta ao início (loop)
}

export interface HalfPageTurnState {
  halfTurnActive: boolean;
  windowSize: number;
  halfSize: number;
  activeSystem: number;
  /** Sistemas exibidos na metade superior (ou lista completa se tudo couber na tela). */
  top: ScoreSlotItem[];
  /** Sistemas exibidos na metade inferior (vazio se tudo couber na tela sem split). */
  bottom: ScoreSlotItem[];
  /** Verdadeiro quando a metade de cima já foi trocada antecipadamente pelos próximos sistemas. */
  topIsUpcoming: boolean;
  /** Verdadeiro quando a metade de baixo já foi trocada antecipadamente pelos próximos sistemas. */
  bottomIsUpcoming: boolean;
  /** Rótulo sutil para a linha divisória entre os blocos. */
  dividerLabel: string | null;
}

/**
 * Estima quantos sistemas (linhas de compasso) cabem confortavelmente na tela (sempre par >= 2: 2, 4 ou 6).
 * Celular (~640–780px): 2 sistemas; Laptop/Desktop 27": 4 sistemas; Monitores verticais muito altos: 6 sistemas.
 */
export function recommendedWindowSystems(viewportHeight: number, reservedTopPx = 170, systemHeightPx = 172): number {
  const usable = Math.max(220, viewportHeight - reservedTopPx);
  const fits = Math.floor(usable / systemHeightPx);
  if (fits >= 6) return 6;
  if (fits >= 4) return 4;
  return 2;
}

/**
 * Calcula quais sistemas devem ficar visíveis na metade superior e inferior da partitura
 * usando a regra de Virada Antecipada (Half-Page Turn):
 *
 * Exemplo com windowSize = 4 (half = 2), 8 sistemas (0..7 = sistemas humanos 1..8):
 * - Ativo em 0 ou 1 (sistemas 1–2): Top = [0, 1] (ativo), Bottom = [2, 3] (próximos em ordem natural)
 * - Ativo em 2 ou 3 (sistemas 3–4): Top = [4, 5] (PRÓXIMOS antecipados!), Bottom = [2, 3] (ativo)
 * - Ativo em 4 ou 5 (sistemas 5–6): Top = [4, 5] (ativo), Bottom = [6, 7] (PRÓXIMOS antecipados!)
 * - Ativo em 6 ou 7 (sistemas 7–8):
 *     • com loop=true:  Top = [0, 1] (PRÓXIMOS — volta ao início!), Bottom = [6, 7] (ativo)
 *     • com loop=false: Top = [4, 5] (já tocados), Bottom = [6, 7] (ativo)
 */
export function computeHalfPageTurn(opts: {
  totalSystems: number;
  activeSystem: number;
  windowSize: number;
  loop: boolean;
  mode?: ScoreTurnMode;
}): HalfPageTurnState {
  const total = Math.max(1, Math.floor(opts.totalSystems));
  const safeWindow = Math.max(2, Math.floor(opts.windowSize / 2) * 2); // sempre par >= 2
  const half = safeWindow / 2;
  const active = Math.max(0, Math.min(total - 1, Math.floor(opts.activeSystem)));
  const mode = opts.mode ?? 'half-turn';

  // Modo rolagem livre ou partitura inteira já cabe na janela sem precisar virar
  if (mode === 'scroll' || total <= safeWindow) {
    const all: ScoreSlotItem[] = Array.from({ length: total }, (_, i) => ({
      systemIndex: i,
      slot: i < half ? 'top' : 'bottom',
      status: i === active ? 'active' : i < active ? 'played' : 'upcoming',
    }));
    return {
      halfTurnActive: false,
      windowSize: safeWindow,
      halfSize: half,
      activeSystem: active,
      top: all,
      bottom: [],
      topIsUpcoming: false,
      bottomIsUpcoming: false,
      dividerLabel: null,
    };
  }

  const numChunks = Math.ceil(total / half);
  const activeChunk = Math.floor(active / half);
  const chunkSystems = (chunkIdx: number): number[] => {
    const start = chunkIdx * half;
    const end = Math.min(total, start + half);
    const out: number[] = [];
    for (let i = start; i < end; i++) out.push(i);
    return out;
  };

  const activeInTop = activeChunk % 2 === 0;
  const hasNextChunk = activeChunk + 1 < numChunks;
  const nextChunkIdx = hasNextChunk ? activeChunk + 1 : opts.loop ? 0 : null;
  const nextIsLoopWrap = !hasNextChunk && opts.loop;

  const makeItems = (sysList: number[], slot: 'top' | 'bottom', status: 'active' | 'upcoming' | 'played', wrappedLoop = false): ScoreSlotItem[] =>
    sysList.map(s => ({
      systemIndex: s,
      slot,
      status: status === 'active' ? (s === active ? 'active' : s < active ? 'played' : 'upcoming') : status,
      wrappedLoop,
    }));

  if (activeInTop) {
    // Ativo na metade SUPERIOR; metade INFERIOR carrega o próximo bloco (ou mantém o anterior se fim sem loop)
    const topItems = makeItems(chunkSystems(activeChunk), 'top', 'active');
    const bottomChunk = nextChunkIdx !== null ? nextChunkIdx : Math.max(0, activeChunk - 1);
    const bottomStatus = nextChunkIdx !== null ? 'upcoming' : 'played';
    const bottomItems = makeItems(chunkSystems(bottomChunk), 'bottom', bottomStatus, nextIsLoopWrap);
    // Só marca "Próximos" com divisória quando já houve ao menos uma virada (activeChunk >= 2) ou volta de loop
    const bottomIsUpcoming = nextChunkIdx !== null && (activeChunk >= 2 || nextIsLoopWrap);
    return {
      halfTurnActive: true,
      windowSize: safeWindow,
      halfSize: half,
      activeSystem: active,
      top: topItems,
      bottom: bottomItems,
      topIsUpcoming: false,
      bottomIsUpcoming,
      dividerLabel: bottomIsUpcoming
        ? (nextIsLoopWrap ? 'Próximos (volta ao início)' : 'Próximos')
        : null,
    };
  }

  // Ativo na metade INFERIOR: metade SUPERIOR já vira antecipadamente para o próximo bloco!
  const bottomItems = makeItems(chunkSystems(activeChunk), 'bottom', 'active');
  const topChunk = nextChunkIdx !== null ? nextChunkIdx : Math.max(0, activeChunk - 1);
  const topStatus = nextChunkIdx !== null ? 'upcoming' : 'played';
  const topItems = makeItems(chunkSystems(topChunk), 'top', topStatus, nextIsLoopWrap);
  const topIsUpcoming = nextChunkIdx !== null;

  return {
    halfTurnActive: true,
    windowSize: safeWindow,
    halfSize: half,
    activeSystem: active,
    top: topItems,
    bottom: bottomItems,
    topIsUpcoming,
    bottomIsUpcoming: false,
    dividerLabel: topIsUpcoming
      ? (nextIsLoopWrap ? 'Próximos (volta ao início — topo pronto)' : 'Próximos (topo pronto)')
      : null,
  };
}
