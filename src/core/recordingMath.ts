// Marco 2: Cálculos puros de gravação sincronizada, compensação de latência (-150..+150 ms),
// mixagem de stems (Seu Instrumento vs Banda), avaliação de pulso e codificação WAV PCM 16-bit 100% client-side.

export const LATENCY_MIN_MS = -150;
export const LATENCY_MAX_MS = 150;

export function clampLatencyMs(ms: number): number {
  if (!Number.isFinite(ms)) return 0;
  return Math.max(LATENCY_MIN_MS, Math.min(LATENCY_MAX_MS, Math.round(ms)));
}

/** Estima automaticamente a latência do hardware de áudio (outputLatency + baseLatency) em ms. */
export function estimateAutoLatencyMs(ctxLike?: { outputLatency?: number; baseLatency?: number } | null): number {
  if (!ctxLike) return 0;
  const out = Number.isFinite(ctxLike.outputLatency) ? (ctxLike.outputLatency ?? 0) : 0;
  const base = Number.isFinite(ctxLike.baseLatency) ? (ctxLike.baseLatency ?? 0) : 0;
  const rawSec = out > 0 ? out + base * 0.5 : base * 1.5;
  return Math.max(0, Math.min(LATENCY_MAX_MS, Math.round(rawSec * 1000)));
}

/** Concatena blocos Float32Array capturados continuamente em um único buffer contíguo. */
export function concatFloat32(chunks: readonly Float32Array[]): Float32Array {
  const total = chunks.reduce((acc, c) => acc + c.length, 0);
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/**
 * Aplica compensação de latência (em ms, positivo puxa o áudio do usuário para trás para alinhar com a banda;
 * negativo atrasa o áudio do usuário). Retorna um Float32Array alinhado com exatamente `targetLength` amostras.
 */
export function alignUserStemToBand(
  userPcm: Float32Array,
  targetLength: number,
  sampleRate: number,
  latencyMs: number,
): Float32Array {
  const len = Math.max(0, Math.floor(targetLength));
  const out = new Float32Array(len);
  if (len === 0 || userPcm.length === 0) return out;

  const shiftSamples = Math.round((latencyMs / 1000) * sampleRate);
  for (let i = 0; i < len; i++) {
    const srcIdx = i + shiftSamples;
    if (srcIdx >= 0 && srcIdx < userPcm.length) {
      out[i] = userPcm[srcIdx];
    }
  }
  return out;
}

export interface MixStemsOptions {
  bandGain: number;
  userGain: number;
  /** Latência total aplicada ao stem do usuário (auto + ajuste fino manual), em ms. */
  latencyMs: number;
  sampleRate: number;
}

/**
 * Mistura o stem da banda e o stem do usuário com volumes independentes e compensação de latência,
 * aplicando normalização suave apenas se o pico ultrapassar 0.98 (anti-clipping).
 */
export function mixBandAndUserStems(
  bandPcm: Float32Array,
  userPcm: Float32Array,
  opts: MixStemsOptions,
): Float32Array {
  const len = Math.max(bandPcm.length, userPcm.length);
  const alignedUser = alignUserStemToBand(userPcm, len, opts.sampleRate, opts.latencyMs);
  const out = new Float32Array(len);
  const bg = Math.max(0, Math.min(2, opts.bandGain));
  const ug = Math.max(0, Math.min(2, opts.userGain));

  let peak = 0;
  for (let i = 0; i < len; i++) {
    const b = i < bandPcm.length ? bandPcm[i] : 0;
    const u = alignedUser[i];
    const v = b * bg + u * ug;
    out[i] = v;
    const a = Math.abs(v);
    if (a > peak) peak = a;
  }

  if (peak > 0.98) {
    const scale = 0.98 / peak;
    for (let i = 0; i < len; i++) out[i] *= scale;
  }
  return out;
}

/** Codifica um buffer Float32Array mono em arquivo WAV PCM 16-bit padrão (44 bytes header + dados). */
export function encodeWav16(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, Math.round(sampleRate), true);
  view.setUint32(28, Math.round(byteRate), true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let pos = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(pos, s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff), true);
    pos += 2;
  }
  return buffer;
}

export interface PulseFeedback {
  activeBeats: number;
  totalBeats: number;
  pulseConsistencyPct: number;
  summary: string;
}

/** Avalia a constância de pulso (ideal para Bateria e feedback rítmico geral pós-gravação). */
export function evaluatePulseFromOnsets(
  onsetTicks: readonly number[],
  totalBeats: number,
  beatTicksVal: number,
): PulseFeedback {
  const safeBeats = Math.max(1, Math.round(totalBeats));
  let activeBeats = 0;
  for (let i = 0; i < safeBeats; i++) {
    const lo = i * beatTicksVal - beatTicksVal * 0.35;
    const hi = i * beatTicksVal + beatTicksVal * 0.65;
    if (onsetTicks.some(t => t >= lo && t < hi)) activeBeats++;
  }
  const pulseConsistencyPct = Math.round((activeBeats / safeBeats) * 100);
  const summary =
    pulseConsistencyPct >= 75
      ? `Pulso firme! Ataques presentes em ${activeBeats}/${safeBeats} tempos (${pulseConsistencyPct}%).`
      : `Pulso registrado em ${activeBeats}/${safeBeats} tempos (${pulseConsistencyPct}%). Tente manter o groove constante.`;
  return { activeBeats, totalBeats: safeBeats, pulseConsistencyPct, summary };
}
