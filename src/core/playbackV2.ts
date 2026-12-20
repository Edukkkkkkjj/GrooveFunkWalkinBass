// Schema v2 de Playbacks Gravados, validação estrutural, cálculo de pausas de múltiplos compassos (multiMeasureRest),
// resolução segura de URLs (local e GitHub Pages) e máquina de estados assíncrona para HTMLAudioElement.

export type EvidenceLevel =
  | 'stem_isolated'
  | 'stem_aligned_pending_ear'
  | 'ear_confirmed'
  | 'spectral_indication'
  | 'unconfirmed';

export interface MultiMeasureRest {
  /** Compasso 1-indexado onde a pausa começa. */
  startBar: number;
  /** Quantidade de compassos em espera (>= 1). */
  bars: number;
  /** A qual instrumento a pausa se aplica (ex.: 'bass', 'all'). */
  appliesTo: 'bass' | 'all' | string;
  /** Indicação musical do que soa durante a espera (ex.: "Intro: só bateria"). */
  cue: string;
  evidence: EvidenceLevel;
}

export interface PlaybackSection {
  id: string;
  label: string;
  startBar: number; // 1-indexado
  endBar: number;   // inclusivo
  role: 'intro' | 'head' | 'verse' | 'chorus' | 'bridge' | 'solo' | 'outro';
  bassRole: 'tacet' | 'active' | 'unconfirmed';
}

export interface StableTempoSegment {
  id: string;
  label: string;
  startBar?: number;
  endBar?: number;
  startSec?: number;
  endSec?: number;
  bpm: number;
  residualMs: number;
  recommendedForPulse?: boolean;
}

export interface TempoCurveNode {
  timeSec: number;
  bpm: number;
  confidence: 'high' | 'medium' | 'low';
}

export interface PlaybackTempoMap {
  mode: 'constant' | 'variable';
  bpm: number;
  beatUnit: 'quarter' | 'dotted-quarter';
  /** Presente apenas em faixas realmente acelerando/variáveis (nunca em faixas de pulso constante). */
  intendedRangeBpm?: [number, number];
  halfTimeCandidateBpm?: number;
  residualMs: number;
  curveNodes?: TempoCurveNode[];
  stableSegments: StableTempoSegment[];
}

export interface PlaybackChordCorrection {
  bar: number;
  symbol: string;
  confidence: 'alta' | 'média' | 'baixa' | 'stem_root_only';
}

export interface PlaybackMetadataV2 {
  schemaVersion: 2;
  /** Instante (s) no arquivo correspondente ao tempo 1 do compasso 1 musical. */
  audioOffsetSec: number;
  /** Silêncio técnico no cabeçalho do arquivo antes do primeiro som musical. */
  leadingSilenceSec: number;
  /** Duração (s) de anacruse audível antes de audioOffsetSec (ex.: pickup de bateria). */
  anacrusisSec: number;
  downbeatStatus: EvidenceLevel;
  totalBars: number;
  introBars: number;
  bassEntryBar: {
    originalStem: number | null;
    studyTrack: number | null;
    evidence: EvidenceLevel;
  };
  multiMeasureRest: MultiMeasureRest[];
  sections: PlaybackSection[];
  tempoMap: PlaybackTempoMap;
  harmonyStatus: 'verified_by_stem' | 'draft_requires_ear_verification' | 'unconfirmed';
  transcriptionOfOriginalBass: boolean;
  meter?: { num: number; den: number; feel?: string };
  keyOverride?: string;
  correctedChords?: PlaybackChordCorrection[];
}

export interface ActiveMultiMeasureRestInfo {
  rest: MultiMeasureRest;
  /** Compasso atual dentro da pausa (1..rest.bars). */
  barInRest: number;
  /** Quantos compassos faltam (incluindo o atual) até a entrada. */
  barsRemaining: number;
  /** Quantos tempos faltam até o tempo 1 do compasso de entrada. */
  beatsUntilEntry: number;
  /** Número 1-indexado do compasso onde o baixo/violoncelo entra. */
  entryBar: number;
}

/**
 * Resolve caminho relativo dentro de `library/` respeitando `import.meta.env.BASE_URL`
 * tanto localmente (`/`) quanto no GitHub Pages (`/GrooveFunkWalkinBass/`), sem barras duplicadas.
 */
export function resolveLibraryUrl(baseUrl: string | undefined, relativePath: string): string {
  const rawBase = (baseUrl ?? '/').trim() || '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  const cleanRel = relativePath.replace(/^\/+/, '').replace(/^library\/+/, '');
  return `${normalizedBase}library/${cleanRel}`;
}

/** Valida todas as invariantes normativas do schema v2 de playback. */
export function validatePlaybackV2(
  meta: PlaybackMetadataV2,
  durationSec: number,
): { ok: boolean; errors: string[] } {
  const errors: string[] = [];

  if (meta.schemaVersion !== 2) errors.push('schemaVersion deve ser 2');
  if (meta.leadingSilenceSec < 0) errors.push('leadingSilenceSec negativo');
  if (meta.anacrusisSec < 0) errors.push('anacrusisSec negativo');
  if (meta.audioOffsetSec < 0 || meta.audioOffsetSec >= durationSec) {
    errors.push(`audioOffsetSec (${meta.audioOffsetSec}) fora de [0, ${durationSec})`);
  }
  if (meta.audioOffsetSec - meta.anacrusisSec < -0.001) {
    errors.push('audioOffsetSec - anacrusisSec não pode ser negativo');
  }
  if (meta.leadingSilenceSec > meta.audioOffsetSec + 0.05) {
    errors.push('leadingSilenceSec não deve exceder audioOffsetSec');
  }
  if (meta.totalBars < 1) errors.push('totalBars deve ser >= 1');
  if (meta.introBars < 0 || meta.introBars >= meta.totalBars) {
    errors.push(`introBars (${meta.introBars}) deve estar em [0, ${meta.totalBars - 1}]`);
  }

  for (const r of meta.multiMeasureRest) {
    if (r.startBar < 1 || r.bars < 1 || r.startBar + r.bars - 1 > meta.totalBars) {
      errors.push(`multiMeasureRest inválido: startBar=${r.startBar}, bars=${r.bars}, totalBars=${meta.totalBars}`);
    }
  }

  if (meta.sections.length > 0) {
    if (meta.sections[0].startBar !== 1) errors.push('primeira seção deve começar no compasso 1');
    for (let i = 0; i < meta.sections.length; i++) {
      const s = meta.sections[i];
      if (s.endBar < s.startBar) errors.push(`seção ${s.id}: endBar < startBar`);
      if (i > 0 && s.startBar !== meta.sections[i - 1].endBar + 1) {
        errors.push(`seções não contíguas entre ${meta.sections[i - 1].id} e ${s.id}`);
      }
    }
    const last = meta.sections[meta.sections.length - 1];
    if (last.endBar !== meta.totalBars) {
      errors.push(`última seção termina em ${last.endBar}, esperado ${meta.totalBars}`);
    }
  }

  const tm = meta.tempoMap;
  if (tm.bpm <= 0) errors.push('tempoMap.bpm deve ser > 0');
  if (tm.mode === 'constant') {
    if (tm.intendedRangeBpm) {
      errors.push('faixa constante não deve declarar intendedRangeBpm (evita falso aviso 60–120/100–200)');
    }
    if (tm.residualMs >= 40) {
      errors.push(`faixa constante com residualMs=${tm.residualMs} >= 40 ms`);
    }
    if (!tm.stableSegments.length) {
      errors.push('faixa constante deve declarar ao menos 1 stableSegment');
    }
  } else {
    if (tm.intendedRangeBpm && tm.intendedRangeBpm[0] >= tm.intendedRangeBpm[1]) {
      errors.push('intendedRangeBpm inválido');
    }
    if (tm.curveNodes && tm.curveNodes.length >= 2) {
      for (let i = 1; i < tm.curveNodes.length; i++) {
        if (tm.curveNodes[i].timeSec <= tm.curveNodes[i - 1].timeSec) {
          errors.push('curveNodes deve ter timeSec estritamente crescente');
        }
      }
    }
  }

  return { ok: errors.length === 0, errors };
}

/** Calcula estado ao vivo da pausa de múltiplos compassos (contagem regressiva de compassos e tempos). */
export function getActiveMultiMeasureRest(
  barIndex0: number,
  beat1: number,
  beatsPerBar: number,
  rests: readonly MultiMeasureRest[] | undefined,
): ActiveMultiMeasureRestInfo | null {
  if (!rests || !rests.length) return null;
  const currentBar = barIndex0 + 1;
  const match = rests.find(r => currentBar >= r.startBar && currentBar <= r.startBar + r.bars - 1);
  if (!match) return null;
  const safeBeatsPerBar = Math.max(1, beatsPerBar);
  const safeBeat = Math.max(1, Math.min(safeBeatsPerBar, beat1));
  const barInRest = currentBar - match.startBar + 1;
  const barsRemaining = match.startBar + match.bars - currentBar;
  const beatsUntilEntry = (barsRemaining - 1) * safeBeatsPerBar + (safeBeatsPerBar - safeBeat + 1);
  return {
    rest: match,
    barInRest,
    barsRemaining,
    beatsUntilEntry,
    entryBar: match.startBar + match.bars,
  };
}

/** Retorna a seção musical ativa no compasso (0-indexado). */
export function getActivePlaybackSection(
  barIndex0: number,
  sections: readonly PlaybackSection[] | undefined,
): PlaybackSection | null {
  if (!sections || !sections.length) return null;
  const currentBar = barIndex0 + 1;
  return sections.find(s => currentBar >= s.startBar && currentBar <= s.endBar) ?? null;
}

// =========================================================================
// MÁQUINA DE ESTADOS ASSÍNCRONA PARA REPRODUÇÃO DE MÍDIA (ZERO TRAVAMENTO)
// =========================================================================

export type PlaybackStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'error';

export interface MediaErrorLike {
  code: number;
  message?: string;
}

export interface MediaElementLike {
  src: string;
  currentTime: number;
  duration: number;
  paused: boolean;
  ended?: boolean;
  seeking?: boolean;
  readyState: number;
  networkState?: number;
  playbackRate: number;
  error: MediaErrorLike | null;
  play(): Promise<void> | void;
  pause(): void;
  load?: () => void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export function describeMediaError(code?: number | null): string {
  switch (code) {
    case 1:
      return 'Carregamento do áudio cancelado pelo navegador.';
    case 2:
      return 'Falha de rede ao baixar o playback. Verifique sua conexão e tente novamente.';
    case 3:
      return 'Erro ao decodificar o arquivo de áudio do playback.';
    case 4:
      return 'Arquivo de áudio do playback não encontrado (HTTP 404) ou formato não suportado pelo navegador.';
    default:
      return 'Não foi possível carregar o áudio do playback.';
  }
}

export function describePlayError(err: unknown, errorCode?: number | null): string {
  if (errorCode) return describeMediaError(errorCode);
  const name = err && typeof err === 'object' && 'name' in err ? String((err as { name: unknown }).name) : '';
  if (name === 'NotAllowedError') {
    return 'O navegador bloqueou o início automático do som. Clique novamente em ▶ Tocar.';
  }
  if (name === 'NotSupportedError') {
    return 'Arquivo de áudio do playback indisponível (404) ou formato não suportado pelo navegador.';
  }
  return 'Falha ao iniciar a reprodução do playback.';
}

export type MediaStartResult =
  | { ok: true }
  | { ok: false; cancelled: true; message: '' }
  | { ok: false; cancelled: false; message: string };

/**
 * Controlador assíncrono seguro para um elemento de áudio:
 * - Aguarda `loadedmetadata`/`canplay` antes de liberar seek/reprodução;
 * - Aguarda `seeked` após ajustar `currentTime`;
 * - Aguarda `await media.play()` e trata rejeições/erros sem travar o estado;
 * - Cancela operações pendentes em caso de pause, stop, seek ou troca de faixa (via token).
 */
export class MediaPlaybackController {
  status: PlaybackStatus = 'idle';
  errorMessage: string | null = null;
  private token = 0;
  private media: MediaElementLike | null = null;
  private cleanupRuntimeError: (() => void) | null = null;

  onStatusChange: ((status: PlaybackStatus, error: string | null) => void) | null = null;

  private setStatus(next: PlaybackStatus, error: string | null = null) {
    this.status = next;
    this.errorMessage = error;
    this.onStatusChange?.(next, error);
  }

  attach(media: MediaElementLike | null) {
    this.token++;
    this.cleanupRuntimeError?.();
    this.cleanupRuntimeError = null;
    if (this.media && this.media !== media) {
      try { this.media.pause(); } catch { /* noop */ }
    }
    this.media = media;
    if (media) {
      const onError = () => {
        if (this.media !== media) return;
        if (this.status === 'playing' || this.status === 'loading') {
          this.token++;
          try { media.pause(); } catch { /* noop */ }
          this.setStatus('error', describeMediaError(media.error?.code));
        }
      };
      media.addEventListener('error', onError);
      this.cleanupRuntimeError = () => media.removeEventListener('error', onError);
    }
    this.setStatus('idle', null);
  }

  /** Invalida qualquer carregamento/seek/play em andamento. */
  cancel(): number {
    this.token++;
    return this.token;
  }

  getToken(): number {
    return this.token;
  }

  isStale(token: number): boolean {
    return token !== this.token;
  }

  /** Garante que o elemento tenha metadados/dados prontos antes de tocar contagem ou buscar posição. */
  async ensureReady(token: number, timeoutMs = 12000): Promise<MediaStartResult> {
    const media = this.media;
    if (!media || this.isStale(token)) return { ok: false, cancelled: true, message: '' };
    if (media.error) return { ok: false, cancelled: false, message: describeMediaError(media.error.code) };
    if (media.readyState >= 2) return { ok: true };

    this.setStatus('loading', null);

    return new Promise<MediaStartResult>(resolve => {
      let done = false;
      let pollId = 0;
      let timerId = 0;

      const finish = (res: MediaStartResult) => {
        if (done) return;
        done = true;
        clearInterval(pollId);
        clearTimeout(timerId);
        media.removeEventListener('loadedmetadata', onReady);
        media.removeEventListener('canplay', onReady);
        media.removeEventListener('canplaythrough', onReady);
        media.removeEventListener('error', onErr);
        resolve(res);
      };

      const onReady = () => {
        if (this.isStale(token)) return finish({ ok: false, cancelled: true, message: '' });
        if (media.error) return finish({ ok: false, cancelled: false, message: describeMediaError(media.error.code) });
        if (media.readyState >= 1) finish({ ok: true });
      };

      const onErr = () => {
        if (this.isStale(token)) return finish({ ok: false, cancelled: true, message: '' });
        finish({ ok: false, cancelled: false, message: describeMediaError(media.error?.code) });
      };

      media.addEventListener('loadedmetadata', onReady);
      media.addEventListener('canplay', onReady);
      media.addEventListener('canplaythrough', onReady);
      media.addEventListener('error', onErr);

      // Polling curto detecta cancelamento (pause/stop/troca de faixa) imediatamente
      pollId = setInterval(() => {
        if (this.isStale(token)) finish({ ok: false, cancelled: true, message: '' });
        else if (media.error) finish({ ok: false, cancelled: false, message: describeMediaError(media.error.code) });
        else if (media.readyState >= 2) finish({ ok: true });
      }, 30) as unknown as number;

      timerId = setTimeout(() => {
        if (this.isStale(token)) finish({ ok: false, cancelled: true, message: '' });
        else if (media.readyState >= 1 && !media.error) finish({ ok: true });
        else finish({ ok: false, cancelled: false, message: 'Tempo esgotado ao carregar o áudio do playback.' });
      }, timeoutMs) as unknown as number;

      if (media.readyState === 0 && (media.networkState === undefined || media.networkState === 0 || media.networkState === 3)) {
        try { media.load?.(); } catch { /* noop */ }
      }
    });
  }

  /** Move `currentTime` para `targetSec` e aguarda `seeked` de forma cancelável. */
  async seekTo(targetSec: number, token: number, seekTimeoutMs = 2500): Promise<MediaStartResult> {
    const media = this.media;
    if (!media || this.isStale(token)) return { ok: false, cancelled: true, message: '' };
    if (media.error) return { ok: false, cancelled: false, message: describeMediaError(media.error.code) };

    const safeTarget = Number.isFinite(media.duration) && media.duration > 0
      ? Math.max(0, Math.min(media.duration - 0.02, targetSec))
      : Math.max(0, targetSec);

    if (Math.abs(media.currentTime - safeTarget) <= 0.02 && !media.seeking) {
      return { ok: true };
    }

    return new Promise<MediaStartResult>(resolve => {
      let done = false;
      let pollId = 0;
      let timerId = 0;

      const finish = (res: MediaStartResult) => {
        if (done) return;
        done = true;
        clearInterval(pollId);
        clearTimeout(timerId);
        media.removeEventListener('seeked', onSeeked);
        media.removeEventListener('error', onErr);
        resolve(res);
      };

      const onSeeked = () => {
        if (this.isStale(token)) return finish({ ok: false, cancelled: true, message: '' });
        if (media.error) return finish({ ok: false, cancelled: false, message: describeMediaError(media.error.code) });
        finish({ ok: true });
      };

      const onErr = () => {
        if (this.isStale(token)) return finish({ ok: false, cancelled: true, message: '' });
        finish({ ok: false, cancelled: false, message: describeMediaError(media.error?.code) });
      };

      media.addEventListener('seeked', onSeeked);
      media.addEventListener('error', onErr);

      pollId = setInterval(() => {
        if (this.isStale(token)) finish({ ok: false, cancelled: true, message: '' });
        else if (media.error) finish({ ok: false, cancelled: false, message: describeMediaError(media.error.code) });
        else if (!media.seeking && Math.abs(media.currentTime - safeTarget) <= 0.05) finish({ ok: true });
      }, 25) as unknown as number;

      timerId = setTimeout(() => {
        if (this.isStale(token)) finish({ ok: false, cancelled: true, message: '' });
        else if (media.error) finish({ ok: false, cancelled: false, message: describeMediaError(media.error.code) });
        else finish({ ok: true });
      }, seekTimeoutMs) as unknown as number;

      try {
        media.currentTime = safeTarget;
        // Em alguns mocks/ambientes síncronos, currentTime já foi atualizado sem seeking pendente
        if (!media.seeking && Math.abs(media.currentTime - safeTarget) <= 0.01) {
          finish({ ok: true });
        }
      } catch (err) {
        finish({ ok: false, cancelled: false, message: describePlayError(err, media.error?.code) });
      }
    });
  }

  /**
   * Executa a transição completa `loading → seeked → await play() → playing`.
   * Só retorna `{ ok: true }` e ativa `status = 'playing'` após `media.play()` resolver sem erro e sem cancelamento.
   */
  async startAt(targetSec: number, existingToken?: number): Promise<MediaStartResult> {
    const token = existingToken ?? ++this.token;
    const media = this.media;
    if (!media) {
      this.setStatus('error', 'Nenhum arquivo de áudio anexado ao player.');
      return { ok: false, cancelled: false, message: 'Nenhum arquivo de áudio anexado ao player.' };
    }

    const ready = await this.ensureReady(token);
    if (!ready.ok) {
      if (!ready.cancelled) this.setStatus('error', ready.message);
      return ready;
    }

    const sought = await this.seekTo(targetSec, token);
    if (!sought.ok) {
      if (!sought.cancelled) this.setStatus('error', sought.message);
      return sought;
    }

    if (this.isStale(token)) return { ok: false, cancelled: true, message: '' };

    try {
      await Promise.resolve(media.play());
    } catch (err) {
      if (this.isStale(token)) return { ok: false, cancelled: true, message: '' };
      const msg = describePlayError(err, media.error?.code);
      try { media.pause(); } catch { /* noop */ }
      this.setStatus('error', msg);
      return { ok: false, cancelled: false, message: msg };
    }

    if (this.isStale(token)) {
      try { media.pause(); } catch { /* noop */ }
      return { ok: false, cancelled: true, message: '' };
    }

    if (media.error) {
      const msg = describeMediaError(media.error.code);
      try { media.pause(); } catch { /* noop */ }
      this.setStatus('error', msg);
      return { ok: false, cancelled: false, message: msg };
    }

    this.setStatus('playing', null);
    return { ok: true };
  }

  pause(): void {
    this.token++;
    try { this.media?.pause(); } catch { /* noop */ }
    if (this.status !== 'idle') this.setStatus('paused', null);
  }

  stop(): void {
    this.token++;
    try { this.media?.pause(); } catch { /* noop */ }
    this.setStatus('idle', null);
  }
}
