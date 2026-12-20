// Camada 3: SpotlightEngine ("Passa a Bola" — Jazz Trading Fours direcionado & Gospel Spotlight)
// Invariantes:
// - Exclusividade estrita: count(role === 'SOLO') <= 1 em qualquer instante
// - Todas as trocas são ARMADAS (feedback imediato) e efetivadas estritamente na cabeça do próximo compasso/bloco (barPosition === 0)
// - Jazz Trading Fours: ordem configurável (padrão Aluno -> Trompete -> Trombone -> Sax -> Bateria),
//   3 modos de acompanhamento (Tempo Aberto, Stop-Time, Break Total),
//   e regra especial Só Bateria (piano e baixo calam nos comp. 1-3 e fazem chamada no beat 4 do comp. 4)
// - Gospel Spotlight: vamp de 2 ou 4 compassos com subida de energia (1..5),
//   sequência Teclado/Órgão -> Bateria -> Guitarra -> Baixo -> Todos (Shout)
import { BAND_CHANNELS, BandChannelId, ChannelRole, LeslieSpeed, StageStyle } from './instrumentEngine';

export type TradingParticipant = 'student' | 'trumpet' | 'trombone' | 'sax' | 'drums';
export type TradingAccompMode = 'open' | 'stop-time' | 'break';
export type GospelSpotlightTarget = 'keys' | 'drums' | 'guitar' | 'bass' | 'shout';

export const DEFAULT_JAZZ_TRADING_ORDER: readonly TradingParticipant[] = [
  'student',
  'trumpet',
  'trombone',
  'sax',
  'drums',
] as const;

export const DEFAULT_GOSPEL_SPOTLIGHT_ORDER: readonly GospelSpotlightTarget[] = [
  'keys',
  'drums',
  'guitar',
  'bass',
  'shout',
] as const;

export const PARTICIPANT_LABEL: Record<TradingParticipant, string> = {
  student: 'Aluno (Sua Vez)',
  trumpet: 'Só Trompete',
  trombone: 'Só Trombone',
  sax: 'Só Sax Tenor',
  drums: 'Só Bateria',
};

export const GOSPEL_TARGET_LABEL: Record<GospelSpotlightTarget, string> = {
  keys: 'Teclado / Órgão',
  drums: 'Bateria Tribal / Chops',
  guitar: 'Guitarra (Double Stops)',
  bass: 'Baixo (Groove / Slap)',
  shout: 'Todos (Shout / Clímax)',
};

export interface JazzSpotlightConfig {
  enabled: boolean;
  startBar: number;
  endBar?: number;
  blockBars: 4;
  order: TradingParticipant[];
  accompMode: TradingAccompMode;
}

export interface GospelSpotlightConfig {
  enabled: boolean;
  startBar: number;
  endBar?: number;
  vampBars: 2 | 4;
  order: GospelSpotlightTarget[];
  /** Índice atual na ordem (ou alvo ativo). */
  currentIndex: number;
  /** Troca armada: entra exatamente na cabeça do próximo bloco de vamp (effectiveBar). */
  pendingIndex: number | null;
  pendingEffectiveBar: number;
  /** Energia acumulada (1..5), sobe a cada passe de bola. */
  energy: number;
}

export interface SpotlightState {
  style: StageStyle;
  jazz: JazzSpotlightConfig;
  gospel: GospelSpotlightConfig;
}

export function createSpotlightState(style: StageStyle = 'jazz'): SpotlightState {
  return {
    style,
    jazz: {
      enabled: false,
      startBar: -1,
      blockBars: 4,
      order: [...DEFAULT_JAZZ_TRADING_ORDER],
      accompMode: 'open',
    },
    gospel: {
      enabled: false,
      startBar: -1,
      vampBars: 4,
      order: [...DEFAULT_GOSPEL_SPOTLIGHT_ORDER],
      currentIndex: 0,
      pendingIndex: null,
      pendingEffectiveBar: -1,
      energy: 2,
    },
  };
}

/** Próxima cabeça de compasso (barPosition === 0) depois do áudio audível e do lookahead agendado. */
export function nextQuantizedBar(currentUnrolledTick: number, barLengthTicks: number, scheduledTo = 0): number {
  const audibleNext = Math.floor(Math.max(0, currentUnrolledTick) / barLengthTicks) + 1;
  return Math.max(audibleNext, Math.ceil(scheduledTo / barLengthTicks));
}

/** Próxima cabeça de bloco de vamp (múltiplo de vampBars a partir de startBar). */
export function nextQuantizedBlockBar(
  currentUnrolledTick: number,
  barLengthTicks: number,
  scheduledTo: number,
  startBar: number,
  blockBars: number,
): number {
  const minBar = nextQuantizedBar(currentUnrolledTick, barLengthTicks, scheduledTo);
  if (startBar < 0 || minBar <= startBar) return minBar;
  const elapsed = minBar - startBar;
  const rem = elapsed % blockBars;
  return rem === 0 ? minBar : minBar + (blockBars - rem);
}

// =========================================================================
// AÇÕES DE ARMAR / DESARMAR (SEMPRE QUANTIZADAS)
// =========================================================================

export function armJazzSpotlight(
  state: SpotlightState,
  currentUnrolledTick: number,
  barLengthTicks: number,
  scheduledTo = 0,
): SpotlightState {
  const startBar = nextQuantizedBar(currentUnrolledTick, barLengthTicks, scheduledTo);
  return {
    ...state,
    style: 'jazz',
    jazz: { ...state.jazz, enabled: true, startBar, endBar: undefined },
  };
}

export function disarmJazzSpotlight(
  state: SpotlightState,
  currentUnrolledTick: number,
  barLengthTicks: number,
  scheduledTo = 0,
): SpotlightState {
  const endBar = nextQuantizedBar(currentUnrolledTick, barLengthTicks, scheduledTo);
  if (endBar <= state.jazz.startBar) {
    return { ...state, jazz: { ...state.jazz, enabled: false, startBar: -1, endBar: undefined } };
  }
  return { ...state, jazz: { ...state.jazz, endBar } };
}

export function setJazzTradingOrder(state: SpotlightState, order: TradingParticipant[]): SpotlightState {
  const clean = order.length ? [...order] : [...DEFAULT_JAZZ_TRADING_ORDER];
  return { ...state, jazz: { ...state.jazz, order: clean } };
}

export function setJazzAccompMode(state: SpotlightState, accompMode: TradingAccompMode): SpotlightState {
  return { ...state, jazz: { ...state.jazz, accompMode } };
}

/** Inicia o modo Gospel Spotlight na próxima cabeça de compasso. */
export function armGospelSpotlight(
  state: SpotlightState,
  currentUnrolledTick: number,
  barLengthTicks: number,
  scheduledTo = 0,
  target?: GospelSpotlightTarget,
): SpotlightState {
  const startBar = nextQuantizedBar(currentUnrolledTick, barLengthTicks, scheduledTo);
  const idx = target ? Math.max(0, state.gospel.order.indexOf(target)) : 0;
  return {
    ...state,
    style: 'gospel',
    gospel: {
      ...state.gospel,
      enabled: true,
      startBar,
      endBar: undefined,
      currentIndex: idx,
      pendingIndex: null,
      pendingEffectiveBar: -1,
      energy: target === 'shout' ? 5 : Math.max(2, idx + 1),
    },
  };
}

/** Botão "Passar a Bola" no Gospel: arma o próximo alvo (ou um alvo específico) para a cabeça do próximo bloco de vamp. */
export function passGospelBall(
  state: SpotlightState,
  currentUnrolledTick: number,
  barLengthTicks: number,
  scheduledTo = 0,
  explicitTarget?: GospelSpotlightTarget,
): SpotlightState {
  if (!state.gospel.enabled || state.gospel.startBar < 0) {
    return armGospelSpotlight(state, currentUnrolledTick, barLengthTicks, scheduledTo, explicitTarget);
  }
  const order = state.gospel.order;
  const baseIdx = state.gospel.pendingIndex ?? state.gospel.currentIndex;
  const nextIndex =
    explicitTarget !== undefined
      ? Math.max(0, order.indexOf(explicitTarget))
      : (baseIdx + 1) % order.length;

  const effectiveBar = nextQuantizedBlockBar(
    currentUnrolledTick,
    barLengthTicks,
    scheduledTo,
    state.gospel.startBar,
    state.gospel.vampBars,
  );
  return {
    ...state,
    style: 'gospel',
    gospel: {
      ...state.gospel,
      endBar: undefined,
      pendingIndex: nextIndex,
      pendingEffectiveBar: effectiveBar,
    },
  };
}

export function disarmGospelSpotlight(
  state: SpotlightState,
  currentUnrolledTick: number,
  barLengthTicks: number,
  scheduledTo = 0,
): SpotlightState {
  const endBar = nextQuantizedBar(currentUnrolledTick, barLengthTicks, scheduledTo);
  if (endBar <= state.gospel.startBar) {
    return {
      ...state,
      gospel: { ...state.gospel, enabled: false, startBar: -1, endBar: undefined, pendingIndex: null, pendingEffectiveBar: -1 },
    };
  }
  return { ...state, gospel: { ...state.gospel, endBar, pendingIndex: null, pendingEffectiveBar: -1 } };
}

export function setGospelVampBars(state: SpotlightState, vampBars: 2 | 4): SpotlightState {
  return { ...state, gospel: { ...state.gospel, vampBars } };
}

// =========================================================================
// RESOLUÇÃO EM TEMPO REAL POR COMPASSO (EXCLUSIVIDADE <= 1 SOLO)
// =========================================================================

export interface SpotlightSnapshot {
  active: boolean;
  armed: boolean;
  style: StageStyle;
  barsUntilChange: number;
  barInBlock: number;
  blockBars: number;
  /** Participante Jazz ativo (quando em modo Jazz Spotlight). */
  jazzParticipant: TradingParticipant | null;
  jazzAccompMode: TradingAccompMode;
  /** Alvo Gospel ativo (quando em modo Gospel Spotlight). */
  gospelTarget: GospelSpotlightTarget | null;
  pendingGospelTarget: GospelSpotlightTarget | null;
  energy: number;
  leslieSpeed: LeslieSpeed;
  /** Papéis efetivos dos 7 canais — invariante garantida: count(role === 'SOLO') <= 1. */
  roles: Record<BandChannelId, ChannelRole>;
  /** Escala de ganho da cozinha (ex.: -3 a -6 dB = 0.62 em Tempo Aberto). */
  rhythmSectionScale: number;
  /** Densidade máxima da cozinha (<= 0.5 em Tempo Aberto). */
  rhythmDensityCap: number;
  /** Verdadeiro quando piano/baixo/guitarra devem calar (ex.: Break Total ou Só Bateria comp. 1–3). */
  muteHarmonyAndBass: boolean;
  /** Verdadeiro no tempo 4 do compasso 4 do turno Só Bateria (chamada de devolução ao Aluno). */
  drumSoloReturnCueBar: boolean;
  /** Stop-Time ativo (hits curtos no tempo 1). */
  stopTime: boolean;
  headline: string;
  subline: string;
}

/** Conta quantos canais têm papel `'SOLO'`. Invariante do sistema: sempre <= 1. */
export function countSoloChannels(roles: Record<BandChannelId, ChannelRole>): number {
  return BAND_CHANNELS.filter(id => roles[id] === 'SOLO').length;
}

/** Garante por construção que no máximo 1 canal esteja em `'SOLO'` (mantém o preferido se houver conflito). */
export function enforceSingleSoloist(
  roles: Record<BandChannelId, ChannelRole>,
  preferredSolo?: BandChannelId | null,
): Record<BandChannelId, ChannelRole> {
  const out = { ...roles };
  const solos = BAND_CHANNELS.filter(id => out[id] === 'SOLO');
  if (solos.length <= 1) return out;
  const winner = preferredSolo && out[preferredSolo] === 'SOLO' ? preferredSolo : solos[0];
  for (const id of solos) {
    if (id !== winner) out[id] = 'BACKGROUND';
  }
  return out;
}

/**
 * Avalia o estado exato do Spotlight num compasso absoluto (`unrolledBar`),
 * combinando com os papéis base do preset ativo.
 */
export function evaluateSpotlightAtBar(
  unrolledBar: number,
  state: SpotlightState,
  baseRoles: Record<BandChannelId, ChannelRole>,
): SpotlightSnapshot {
  const cleanBase = enforceSingleSoloist(baseRoles);

  // ---- MODO JAZZ (TRADING FOURS DIRECIONADO) ----
  if (state.style === 'jazz' && state.jazz.enabled && state.jazz.startBar >= 0) {
    const j = state.jazz;
    if (j.endBar !== undefined && unrolledBar >= j.endBar) {
      return offSnapshot('jazz', cleanBase);
    }
    if (unrolledBar < j.startBar) {
      const left = j.startBar - unrolledBar;
      return {
        ...offSnapshot('jazz', cleanBase),
        armed: true,
        barsUntilChange: left,
        jazzAccompMode: j.accompMode,
        headline:
          left === 1
            ? 'Passa a Bola armado · entra no próximo compasso!'
            : `Passa a Bola armado · entra em ${left} compassos`,
        subline: `Ordem: ${j.order.map(p => PARTICIPANT_LABEL[p]).join(' → ')}`,
      };
    }

    const offset = unrolledBar - j.startBar;
    const blockIdx = Math.floor(offset / j.blockBars);
    const barInBlock = (offset % j.blockBars) + 1;
    const participant = j.order[blockIdx % j.order.length];
    const nextParticipant = j.order[(blockIdx + 1) % j.order.length];

    const roles: Record<BandChannelId, ChannelRole> = {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'COMP',
      guitar: baseRoles.guitar === 'MUTED' ? 'MUTED' : 'COMP',
      bass: baseRoles.bass === 'MUTED' ? 'MUTED' : 'COMP',
      drums: 'COMP',
    };

    let rhythmSectionScale = 1;
    let rhythmDensityCap = 1;
    let muteHarmonyAndBass = false;
    let drumSoloReturnCueBar = false;
    const stopTime = j.accompMode === 'stop-time' && participant !== 'drums';

    if (participant === 'student') {
      // Todos os sopros abrem o palco; cozinha respeita o modo de acompanhamento
      if (j.accompMode === 'open') {
        rhythmSectionScale = 0.62; // ~ -4.1 dB (dentro de -3 a -6 dB)
        rhythmDensityCap = 0.5;
      } else if (j.accompMode === 'break') {
        muteHarmonyAndBass = barInBlock <= 3;
        roles.drums = barInBlock <= 3 ? 'MUTED' : 'COMP';
      }
    } else if (participant === 'drums') {
      // Regra inviolável Só Bateria: piano e baixo calam nos compassos 1–3 e fazem chamada no beat 4 do compasso 4
      roles.drums = 'SOLO';
      roles.keys = barInBlock <= 3 ? 'MUTED' : 'BACKGROUND';
      roles.guitar = 'MUTED';
      roles.bass = barInBlock <= 3 ? 'MUTED' : 'BACKGROUND';
      muteHarmonyAndBass = barInBlock <= 3;
      drumSoloReturnCueBar = barInBlock === 4;
    } else {
      // Só Trompete | Só Trombone | Só Sax
      roles[participant] = 'SOLO';
      if (j.accompMode === 'open') {
        rhythmSectionScale = 0.62; // -4.1 dB
        rhythmDensityCap = 0.5;
        // Outros sopros em BACKGROUND (se estavam ativos no preset) ou mudos
        for (const h of ['trumpet', 'trombone', 'sax'] as const) {
          if (h !== participant) {
            roles[h] = baseRoles[h] === 'MUTED' ? 'MUTED' : 'BACKGROUND';
          }
        }
      } else if (j.accompMode === 'break') {
        muteHarmonyAndBass = barInBlock <= 3;
        roles.keys = barInBlock <= 3 ? 'MUTED' : 'COMP';
        roles.guitar = 'MUTED';
        roles.bass = barInBlock <= 3 ? 'MUTED' : baseRoles.bass;
        roles.drums = barInBlock <= 3 ? 'MUTED' : 'COMP';
      }
    }

    const verifiedRoles = enforceSingleSoloist(roles, participant === 'student' ? null : participant);
    const accompLabel =
      j.accompMode === 'open' ? 'Tempo Aberto' : j.accompMode === 'stop-time' ? 'Stop-Time' : 'Break Total';

    return {
      active: true,
      armed: false,
      style: 'jazz',
      barsUntilChange: j.blockBars - barInBlock + 1,
      barInBlock,
      blockBars: j.blockBars,
      jazzParticipant: participant,
      jazzAccompMode: j.accompMode,
      gospelTarget: null,
      pendingGospelTarget: null,
      energy: 3,
      leslieSpeed: 'slow',
      roles: verifiedRoles,
      rhythmSectionScale,
      rhythmDensityCap,
      muteHarmonyAndBass,
      drumSoloReturnCueBar,
      stopTime,
      headline: `${PARTICIPANT_LABEL[participant].toUpperCase()} · ${barInBlock}/${j.blockBars}`,
      subline:
        participant === 'drums' && barInBlock === 4
          ? `Chamada no tempo 4 → devolvendo cabeça para ${PARTICIPANT_LABEL[nextParticipant]}`
          : `${accompLabel} · Próximo: ${PARTICIPANT_LABEL[nextParticipant]}`,
    };
  }

  // ---- MODO GOSPEL / PENTECOSTAL (GOSPEL SPOTLIGHT) ----
  if (state.style === 'gospel' && state.gospel.enabled && state.gospel.startBar >= 0) {
    const g = state.gospel;
    if (g.endBar !== undefined && unrolledBar >= g.endBar) {
      return offSnapshot('gospel', cleanBase);
    }
    if (unrolledBar < g.startBar) {
      const left = g.startBar - unrolledBar;
      const target = g.order[g.currentIndex % g.order.length];
      return {
        ...offSnapshot('gospel', cleanBase),
        armed: true,
        barsUntilChange: left,
        pendingGospelTarget: target,
        energy: g.energy,
        headline:
          left === 1
            ? `Gospel Spotlight armado (${GOSPEL_TARGET_LABEL[target]}) · próximo compasso!`
            : `Gospel Spotlight armado · entra em ${left} compassos`,
        subline: `Vamp de ${g.vampBars} compassos`,
      };
    }

    const offset = unrolledBar - g.startBar;
    const barInBlock = (offset % g.vampBars) + 1;
    const switched = g.pendingIndex !== null && unrolledBar >= g.pendingEffectiveBar;
    const effectiveIdx = switched ? g.pendingIndex! : g.currentIndex;
    const target = g.order[effectiveIdx % g.order.length];
    const pendingTarget =
      g.pendingIndex !== null && unrolledBar < g.pendingEffectiveBar
        ? g.order[g.pendingIndex % g.order.length]
        : null;
    const barsUntilPending = pendingTarget ? g.pendingEffectiveBar - unrolledBar : g.vampBars - barInBlock + 1;

    // Energia sobe com o bloco e no Shout chega a 5
    const blockNumber = Math.floor(offset / g.vampBars);
    const energy = target === 'shout' ? 5 : Math.min(5, Math.max(g.energy, 2 + Math.min(2, blockNumber % 3)));
    const leslieSpeed: LeslieSpeed =
      target === 'shout' || (target === 'keys' && barInBlock >= Math.ceil(g.vampBars / 2)) ? 'fast' : 'slow';

    const roles: Record<BandChannelId, ChannelRole> = {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'COMP',
      guitar: 'COMP',
      bass: 'COMP',
      drums: 'COMP',
    };

    if (target === 'keys') {
      roles.keys = 'SOLO';
      roles.guitar = 'BACKGROUND';
    } else if (target === 'drums') {
      roles.drums = 'SOLO';
      roles.keys = 'BACKGROUND';
      roles.guitar = 'MUTED';
      roles.bass = 'BACKGROUND';
    } else if (target === 'guitar') {
      roles.guitar = 'SOLO';
      roles.keys = 'BACKGROUND';
    } else if (target === 'bass') {
      roles.bass = 'SOLO';
      roles.guitar = 'BACKGROUND';
      roles.keys = 'BACKGROUND';
    } else {
      // Shout / Clímax: Todos juntos em alta energia com punches de metais (0 ou 1 SOLO -> respeita invariante <= 1)
      roles.trumpet = 'BACKGROUND';
      roles.trombone = 'BACKGROUND';
      roles.sax = 'BACKGROUND';
      roles.keys = 'COMP';
      roles.guitar = 'COMP';
      roles.bass = 'COMP';
      roles.drums = 'SOLO';
    }

    const verifiedRoles = enforceSingleSoloist(roles, target === 'shout' ? 'drums' : target);

    return {
      active: true,
      armed: pendingTarget !== null,
      style: 'gospel',
      barsUntilChange: barsUntilPending,
      barInBlock,
      blockBars: g.vampBars,
      jazzParticipant: null,
      jazzAccompMode: 'open',
      gospelTarget: target,
      pendingGospelTarget: pendingTarget,
      energy,
      leslieSpeed,
      roles: verifiedRoles,
      rhythmSectionScale: target === 'shout' ? 1.0 : 0.72,
      rhythmDensityCap: target === 'shout' ? 1.0 : 0.75,
      muteHarmonyAndBass: false,
      drumSoloReturnCueBar: false,
      stopTime: false,
      headline: `${GOSPEL_TARGET_LABEL[target].toUpperCase()} · Vamp ${barInBlock}/${g.vampBars}`,
      subline: pendingTarget
        ? `⚡ Bola armada → ${GOSPEL_TARGET_LABEL[pendingTarget]} em ${barsUntilPending} comp. · Energia ${energy}/5`
        : `Energia ${energy}/5 · Leslie ${leslieSpeed === 'fast' ? 'Rápido' : 'Lento'}`,
    };
  }

  return offSnapshot(state.style, cleanBase);
}

/** Confirma transição pendente do Gospel Spotlight quando o compasso alcança `pendingEffectiveBar`. */
export function commitGospelSpotlightIfDue(state: SpotlightState, unrolledBar: number): SpotlightState {
  const g = state.gospel;
  if (g.pendingIndex !== null && unrolledBar >= g.pendingEffectiveBar) {
    const nextEnergy = Math.min(5, g.energy + 1);
    return {
      ...state,
      gospel: {
        ...g,
        currentIndex: g.pendingIndex,
        pendingIndex: null,
        pendingEffectiveBar: -1,
        energy: g.order[g.pendingIndex] === 'shout' ? 5 : nextEnergy,
      },
    };
  }
  return state;
}

function offSnapshot(style: StageStyle, roles: Record<BandChannelId, ChannelRole>): SpotlightSnapshot {
  return {
    active: false,
    armed: false,
    style,
    barsUntilChange: 0,
    barInBlock: 0,
    blockBars: style === 'jazz' ? 4 : 2,
    jazzParticipant: null,
    jazzAccompMode: 'open',
    gospelTarget: null,
    pendingGospelTarget: null,
    energy: 2,
    leslieSpeed: 'slow',
    roles,
    rhythmSectionScale: 1,
    rhythmDensityCap: 1,
    muteHarmonyAndBass: false,
    drumSoloReturnCueBar: false,
    stopTime: false,
    headline: '',
    subline: '',
  };
}
