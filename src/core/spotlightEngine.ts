// Camada 3: SpotlightEngine ("Passa a Bola" integrado ao Clube de Jazz + Mapa de Solos na Grade)
// Invariantes:
// - Exclusividade estrita: count(role === 'SOLO') <= 1 em qualquer instante
// - Todas as trocas ao vivo são ARMADAS (feedback imediato) e efetivadas estritamente na cabeça do próximo compasso/bloco (barPosition === 0)
// - Rodízio livre no Clube de Jazz: qualquer combinação e ordem entre Aluno, Trompete, Trombone, Sax, Piano, Guitarra, Baixo e Bateria
// - Duração de turno configurável: 4 ou 8 compassos; em 8 compassos, cozinha/acompanhantes entram sutilmente na 2ª metade (comp. 5–8)
// - Só Bateria: em 4 comp., piano/baixo calam nos comp. 1–3 e fazem chamada no tempo 4 do comp. 4;
//   em 8 comp., comp. 1–4 bateria livre, comp. 5–7 entrada sutil de baixo + trombone leve, comp. 8 tempo 4 chamada de devolução
// - Mapa de Solos por compasso na Grade: troca automática sincronizada ao cursor laranja, mantendo intervenção ao vivo livre
import { BAND_CHANNELS, BandChannelId, ChannelRole, LeslieSpeed, StageStyle } from './instrumentEngine';

export type TradingParticipant =
  | 'student'
  | 'trumpet'
  | 'trombone'
  | 'sax'
  | 'keys'
  | 'guitar'
  | 'bass'
  | 'drums';

export type TradingAccompMode = 'open' | 'stop-time' | 'break';
export type GospelSpotlightTarget = 'keys' | 'drums' | 'guitar' | 'bass' | 'shout';

export const ALL_TRADING_PARTICIPANTS: readonly TradingParticipant[] = [
  'student',
  'trumpet',
  'trombone',
  'sax',
  'keys',
  'guitar',
  'bass',
  'drums',
] as const;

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
  trumpet: 'Trompete',
  trombone: 'Trombone',
  sax: 'Sax Tenor',
  keys: 'Piano / Teclado',
  guitar: 'Guitarra',
  bass: 'Baixo',
  drums: 'Bateria',
};

export const PARTICIPANT_SHORT_LABEL: Record<TradingParticipant, string> = {
  student: 'Aluno',
  trumpet: 'Tpt',
  trombone: 'Tbn',
  sax: 'Sax',
  keys: 'Piano',
  guitar: 'Gtr',
  bass: 'Baixo',
  drums: 'Bat',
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
  blockBars: 4 | 8;
  order: TradingParticipant[];
  accompMode: TradingAccompMode;
}

export interface GospelSpotlightConfig {
  enabled: boolean;
  startBar: number;
  endBar?: number;
  vampBars: 2 | 4;
  order: GospelSpotlightTarget[];
  currentIndex: number;
  pendingIndex: number | null;
  pendingEffectiveBar: number;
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

/** Próxima cabeça de bloco (múltiplo de blockBars a partir de startBar). */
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
// AÇÕES DE CONFIGURAÇÃO, REORDENAÇÃO E ARMAR / DESARMAR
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

/** Reordena livremente um participante na fila (delta = -1 sobe/esquerda, +1 desce/direita). */
export function moveParticipantInOrder(
  order: readonly TradingParticipant[],
  index: number,
  delta: -1 | 1,
): TradingParticipant[] {
  const next = [...order];
  const target = index + delta;
  if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

export function setJazzBlockBars(state: SpotlightState, blockBars: 4 | 8): SpotlightState {
  return { ...state, jazz: { ...state.jazz, blockBars } };
}

export function setJazzAccompMode(state: SpotlightState, accompMode: TradingAccompMode): SpotlightState {
  return { ...state, jazz: { ...state.jazz, accompMode } };
}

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
  /** Origem do spotlight ativo: rodízio ao vivo ('trading'), mapa manual da grade ('solo-map') ou desligado ('none'). */
  source: 'none' | 'trading' | 'solo-map';
  style: StageStyle;
  barsUntilChange: number;
  barInBlock: number;
  blockBars: number;
  jazzParticipant: TradingParticipant | null;
  jazzAccompMode: TradingAccompMode;
  /** Verdadeiro na segunda metade de turnos de 8 compassos (comp. 5–8): entrada sutil de baixo e contratempos de trombone. */
  secondHalfSupport: boolean;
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
  /** Verdadeiro no compasso final do turno Só Bateria (chamada no tempo 4 para devolver cabeça). */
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

/** Garante por construção que no máximo 1 canal esteja em `'SOLO'`. */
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

/** Monta papéis e dinâmica para um turno de solo Jazz (usado tanto no Rodízio quanto no Mapa de Solos). */
function buildJazzSoloSnapshot(params: {
  participant: TradingParticipant;
  nextParticipant: TradingParticipant | null;
  barInBlock: number;
  blockBars: number;
  accompMode: TradingAccompMode;
  baseRoles: Record<BandChannelId, ChannelRole>;
  source: 'trading' | 'solo-map';
}): SpotlightSnapshot {
  const { participant, nextParticipant, barInBlock, blockBars, accompMode, baseRoles, source } = params;
  const secondHalfSupport = blockBars >= 8 && barInBlock >= 5;

  const roles: Record<BandChannelId, ChannelRole> = {
    trumpet: 'MUTED',
    trombone: 'MUTED',
    sax: 'MUTED',
    keys: baseRoles.keys === 'MUTED' ? 'MUTED' : 'COMP',
    guitar: baseRoles.guitar === 'MUTED' ? 'MUTED' : 'COMP',
    bass: baseRoles.bass === 'MUTED' ? 'MUTED' : 'COMP',
    drums: 'COMP',
  };

  let rhythmSectionScale = 1;
  let rhythmDensityCap = 1;
  let muteHarmonyAndBass = false;
  let drumSoloReturnCueBar = false;
  const stopTime = accompMode === 'stop-time' && participant !== 'drums';

  if (participant === 'student') {
    if (accompMode === 'open') {
      rhythmSectionScale = secondHalfSupport ? 0.68 : 0.62;
      rhythmDensityCap = 0.5;
      // Na 2ª metade de turnos de 8 comp., trombone pode entrar com contratempos sutis em BACKGROUND
      if (secondHalfSupport && baseRoles.trombone !== 'MUTED') {
        roles.trombone = 'BACKGROUND';
      }
    } else if (accompMode === 'break') {
      const breakSilence = blockBars === 8 ? barInBlock <= 4 : barInBlock <= 3;
      muteHarmonyAndBass = breakSilence;
      roles.drums = breakSilence ? 'MUTED' : 'COMP';
      if (secondHalfSupport && !breakSilence) {
        rhythmSectionScale = 0.52;
        if (baseRoles.trombone !== 'MUTED') roles.trombone = 'BACKGROUND';
      }
    }
  } else if (participant === 'drums') {
    roles.drums = 'SOLO';
    if (blockBars === 8) {
      // Turno de 8 compassos: comp. 1–4 bateria livre; comp. 5–7 baixo e trombone sutil em BACKGROUND; comp. 8 chamada no tempo 4
      const firstHalf = barInBlock <= 4;
      muteHarmonyAndBass = firstHalf;
      roles.keys = barInBlock === 8 ? 'BACKGROUND' : 'MUTED';
      roles.guitar = 'MUTED';
      roles.bass = firstHalf ? 'MUTED' : baseRoles.bass === 'MUTED' ? 'MUTED' : 'BACKGROUND';
      roles.trombone = !firstHalf && barInBlock <= 7 && baseRoles.trombone !== 'MUTED' ? 'BACKGROUND' : 'MUTED';
      rhythmSectionScale = firstHalf ? 1 : 0.52;
      rhythmDensityCap = firstHalf ? 1 : 0.45;
      drumSoloReturnCueBar = barInBlock === 8;
    } else {
      // Turno clássico de 4 compassos: piano e baixo calam nos comp. 1–3 e fazem chamada no tempo 4 do comp. 4
      roles.keys = barInBlock <= 3 ? 'MUTED' : 'BACKGROUND';
      roles.guitar = 'MUTED';
      roles.bass = barInBlock <= 3 ? 'MUTED' : 'BACKGROUND';
      muteHarmonyAndBass = barInBlock <= 3;
      drumSoloReturnCueBar = barInBlock === 4;
    }
  } else {
    // Qualquer instrumento melódico/harmônico/baixo: trumpet, trombone, sax, keys, guitar, bass
    roles[participant] = 'SOLO';
    if (accompMode === 'open') {
      rhythmSectionScale = secondHalfSupport ? 0.68 : 0.62;
      rhythmDensityCap = 0.5;
      // Outros sopros em BACKGROUND se ativos no preset; na 2ª metade de 8 comp., reforço sutil de trombone/baixo
      for (const h of ['trumpet', 'trombone', 'sax'] as const) {
        if (h !== participant) {
          roles[h] = baseRoles[h] === 'MUTED' ? 'MUTED' : 'BACKGROUND';
        }
      }
      if (secondHalfSupport && participant !== 'trombone') {
        roles.trombone = 'BACKGROUND';
      }
      if (participant === 'bass') {
        // Quando o baixo sola, piano e guitarra recuam para BACKGROUND espaçoso
        if (roles.keys !== 'MUTED') roles.keys = 'BACKGROUND';
        if (roles.guitar !== 'MUTED') roles.guitar = 'BACKGROUND';
      } else if (participant === 'keys') {
        if (roles.guitar !== 'MUTED') roles.guitar = 'BACKGROUND';
      }
    } else if (accompMode === 'break') {
      const breakSilence = blockBars === 8 ? barInBlock <= 4 : barInBlock <= 3;
      muteHarmonyAndBass = breakSilence && participant !== 'keys' && participant !== 'guitar' && participant !== 'bass';
      if (breakSilence) {
        for (const ch of BAND_CHANNELS) {
          if (ch !== participant) roles[ch] = 'MUTED';
        }
      } else if (secondHalfSupport) {
        // 2ª metade de 8 compassos: cozinha entra sutilmente sob o solista
        roles.drums = 'COMP';
        if (participant !== 'bass' && baseRoles.bass !== 'MUTED') roles.bass = 'BACKGROUND';
        if (participant !== 'trombone' && baseRoles.trombone !== 'MUTED') roles.trombone = 'BACKGROUND';
        rhythmSectionScale = 0.55;
        rhythmDensityCap = 0.45;
      }
    }
  }

  const verifiedRoles = enforceSingleSoloist(roles, participant === 'student' ? null : participant);
  const accompLabel =
    accompMode === 'open' ? 'Tempo Aberto' : accompMode === 'stop-time' ? 'Stop-Time' : 'Break Total';
  const nextText = nextParticipant ? ` · Próximo: ${PARTICIPANT_LABEL[nextParticipant]}` : '';
  const halfTag = secondHalfSupport ? ' · 2ª metade (apoio sutil)' : '';

  return {
    active: true,
    armed: false,
    source,
    style: 'jazz',
    barsUntilChange: blockBars - barInBlock + 1,
    barInBlock,
    blockBars,
    jazzParticipant: participant,
    jazzAccompMode: accompMode,
    secondHalfSupport,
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
    headline:
      source === 'solo-map'
        ? `MAPA DE SOLOS · ${PARTICIPANT_LABEL[participant].toUpperCase()} (${barInBlock}/${blockBars})`
        : `${PARTICIPANT_LABEL[participant].toUpperCase()} · ${barInBlock}/${blockBars}`,
    subline:
      participant === 'drums' && drumSoloReturnCueBar
        ? `Chamada no tempo 4 → devolvendo cabeça${nextParticipant ? ` para ${PARTICIPANT_LABEL[nextParticipant]}` : ''}`
        : `${accompLabel}${halfTag}${nextText}`,
  };
}

/**
 * Avalia o Mapa de Solos manual da Grade para o compasso `barInForm` (0..theme.bars-1).
 * Detecta automaticamente o tamanho do bloco contíguo marcado para o mesmo solista (ex.: 4 ou 8 compassos).
 */
export function evaluateSoloMapAtBar(
  barInForm: number,
  totalBars: number,
  soloMap: Record<number, TradingParticipant> | undefined,
  baseRoles: Record<BandChannelId, ChannelRole>,
  accompMode: TradingAccompMode = 'open',
  soloAccompMap?: Record<number, BandChannelId[]>,
): SpotlightSnapshot | null {
  if (!soloMap) return null;
  const participant = soloMap[barInForm];
  if (!participant) return null;

  // Encontra início e fim do bloco contíguo com o mesmo solista
  let start = barInForm;
  while (start > 0 && soloMap[start - 1] === participant) start--;
  let end = barInForm;
  while (end + 1 < totalBars && soloMap[end + 1] === participant) end++;

  const blockBars = end - start + 1;
  const barInBlock = barInForm - start + 1;
  const nextBar = (end + 1) % Math.max(1, totalBars);
  const nextParticipant = soloMap[nextBar] ?? null;

  const snap = buildJazzSoloSnapshot({
    participant,
    nextParticipant,
    barInBlock,
    blockBars,
    accompMode,
    baseRoles,
    source: 'solo-map',
  });

  // Se o usuário escolheu "Personalizar acompanhamento" para este compasso/bloco, aplica exatamente os canais marcados
  const customAccomp = soloAccompMap?.[barInForm];
  if (customAccomp !== undefined) {
    const allowed = new Set<BandChannelId>(customAccomp);
    const customRoles: Record<BandChannelId, ChannelRole> = {
      trumpet: 'MUTED',
      trombone: 'MUTED',
      sax: 'MUTED',
      keys: 'MUTED',
      guitar: 'MUTED',
      bass: 'MUTED',
      drums: 'MUTED',
    };
    for (const ch of BAND_CHANNELS) {
      if (ch === participant) {
        customRoles[ch] = 'SOLO';
      } else if (allowed.has(ch)) {
        customRoles[ch] = ch === 'trumpet' || ch === 'trombone' || ch === 'sax' ? 'BACKGROUND' : 'COMP';
      }
    }
    const verified = enforceSingleSoloist(customRoles, participant === 'student' ? null : participant);
    const anyHarmonyOrBass = verified.keys !== 'MUTED' || verified.guitar !== 'MUTED' || verified.bass !== 'MUTED';
    return {
      ...snap,
      roles: verified,
      muteHarmonyAndBass: !anyHarmonyOrBass,
      subline: `${snap.subline} · Acompanhamento personalizado`,
    };
  }

  return snap;
}

/**
 * Avalia o estado exato do Spotlight num compasso absoluto (`unrolledBar`),
 * combinando com os papéis base do preset ativo e (se não houver Passa a Bola ao vivo) com o Mapa de Solos da Grade.
 */
export function evaluateSpotlightAtBar(
  unrolledBar: number,
  state: SpotlightState,
  baseRoles: Record<BandChannelId, ChannelRole>,
  soloMapOpts?: {
    barInForm: number;
    totalBars: number;
    soloMap?: Record<number, TradingParticipant>;
    soloAccompMap?: Record<number, BandChannelId[]>;
  },
): SpotlightSnapshot {
  const cleanBase = enforceSingleSoloist(baseRoles);

  // ---- 1. MODO JAZZ (PASSA A BOLA AO VIVO) ----
  if (state.style === 'jazz' && state.jazz.enabled && state.jazz.startBar >= 0) {
    const j = state.jazz;
    if (j.endBar !== undefined && unrolledBar >= j.endBar) {
      return fallbackOrSoloMap(cleanBase, state, soloMapOpts);
    }
    if (unrolledBar < j.startBar) {
      const left = j.startBar - unrolledBar;
      return {
        ...offSnapshot('jazz', cleanBase),
        armed: true,
        barsUntilChange: left,
        blockBars: j.blockBars,
        jazzAccompMode: j.accompMode,
        headline:
          left === 1
            ? `Passa a Bola (${j.blockBars} comp.) armado · entra no próximo compasso!`
            : `Passa a Bola armado · entra em ${left} compassos`,
        subline: `Fila: ${j.order.map(p => PARTICIPANT_LABEL[p]).join(' → ')}`,
      };
    }

    const offset = unrolledBar - j.startBar;
    const blockIdx = Math.floor(offset / j.blockBars);
    const barInBlock = (offset % j.blockBars) + 1;
    const participant = j.order[blockIdx % j.order.length];
    const nextParticipant = j.order[(blockIdx + 1) % j.order.length];

    return buildJazzSoloSnapshot({
      participant,
      nextParticipant,
      barInBlock,
      blockBars: j.blockBars,
      accompMode: j.accompMode,
      baseRoles: cleanBase,
      source: 'trading',
    });
  }

  // ---- 2. MODO GOSPEL (mantido na camada pura caso usado em testes) ----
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
      source: 'trading',
      style: 'gospel',
      barsUntilChange: barsUntilPending,
      barInBlock,
      blockBars: g.vampBars,
      jazzParticipant: null,
      jazzAccompMode: 'open',
      secondHalfSupport: false,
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

  return fallbackOrSoloMap(cleanBase, state, soloMapOpts);
}

function fallbackOrSoloMap(
  cleanBase: Record<BandChannelId, ChannelRole>,
  state: SpotlightState,
  soloMapOpts?: {
    barInForm: number;
    totalBars: number;
    soloMap?: Record<number, TradingParticipant>;
    soloAccompMap?: Record<number, BandChannelId[]>;
  },
): SpotlightSnapshot {
  if (soloMapOpts?.soloMap) {
    const mapped = evaluateSoloMapAtBar(
      soloMapOpts.barInForm,
      soloMapOpts.totalBars,
      soloMapOpts.soloMap,
      cleanBase,
      state.jazz.accompMode,
      soloMapOpts.soloAccompMap,
    );
    if (mapped) return mapped;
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
    source: 'none',
    style,
    barsUntilChange: 0,
    barInBlock: 0,
    blockBars: style === 'jazz' ? 4 : 2,
    jazzParticipant: null,
    jazzAccompMode: 'open',
    secondHalfSupport: false,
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
