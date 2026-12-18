// Detector de afinação (pitch detection) por algoritmo YIN, calibrado para graves profundos
// de baixo vocal e violoncelo: G1 (49 Hz) até E5 (659,25 Hz).
// Puro e testável (sem dependência de DOM/AudioContext).
import { midiToBrName, midiToHz12TET, midiToSciName } from './vocal';

export const PITCH_MIN_HZ = 45;   // cobre G1 (49,00 Hz) com folga
export const PITCH_MAX_HZ = 680;  // cobre E5 (659,25 Hz) com folga

export interface YinOptions {
  minHz?: number;
  maxHz?: number;
  threshold?: number; // limiar CMNDF (0.10–0.20; 0.15 equilibra precisão e imunidade a harmônicos graves)
  minRms?: number;    // porta de ruído para ignorar silêncio
}

export interface PitchDetection {
  hz: number;
  probability: number; // 0..1 (1 - cmndfMin)
  rms: number;
}

/**
 * Implementação clássica do algoritmo YIN (de Cheveigné & Kawahara, 2002) com interpolação parabólica.
 * Requer buffer de pelo menos 2 períodos completos da menor frequência (ex.: 4096–8192 amostras em 44.1/48 kHz para 49 Hz).
 */
export function detectPitchYIN(
  samples: Float32Array,
  sampleRate: number,
  opts: YinOptions = {},
): PitchDetection | null {
  const minHz = opts.minHz ?? PITCH_MIN_HZ;
  const maxHz = opts.maxHz ?? PITCH_MAX_HZ;
  const threshold = opts.threshold ?? 0.15;
  const minRms = opts.minRms ?? 0.008;

  const n = samples.length;
  const minTau = Math.max(2, Math.floor(sampleRate / maxHz));
  const maxTau = Math.min(Math.floor(n / 2) - 2, Math.ceil(sampleRate / minHz));
  if (maxTau <= minTau + 2) return null;

  // 1. Porta de ruído por RMS
  let sumSq = 0;
  for (let i = 0; i < n; i++) sumSq += samples[i] * samples[i];
  const rms = Math.sqrt(sumSq / n);
  if (rms < minRms) return null;

  // Janela de integração (metade do buffer)
  const windowSize = Math.min(n - maxTau - 1, Math.floor(n / 2));
  if (windowSize < 64) return null;

  // 2. Função diferença d(tau) + 3. CMNDF d'(tau)
  const cmndf = new Float32Array(maxTau + 2);
  cmndf[0] = 1;
  let runningSum = 0;

  for (let tau = 1; tau <= maxTau + 1; tau++) {
    let diff = 0;
    for (let j = 0; j < windowSize; j++) {
      const delta = samples[j] - samples[j + tau];
      diff += delta * delta;
    }
    runningSum += diff;
    cmndf[tau] = runningSum > 0 ? (diff * tau) / runningSum : 1;
  }

  // 4. Primeiro mínimo local abaixo do limiar absoluto (evita erros de oitava!)
  let tauEstimate = -1;
  for (let tau = minTau; tau <= maxTau; tau++) {
    if (cmndf[tau] < threshold) {
      while (tau + 1 <= maxTau && cmndf[tau + 1] < cmndf[tau]) tau++;
      tauEstimate = tau;
      break;
    }
  }

  // Fallback suave: se nenhum mergulhou abaixo do limiar, só aceita o mínimo global se for muito limpo (< 0.25)
  if (tauEstimate < 0) {
    let bestTau = minTau;
    for (let tau = minTau + 1; tau <= maxTau; tau++) {
      if (cmndf[tau] < cmndf[bestTau]) bestTau = tau;
    }
    if (cmndf[bestTau] > 0.25) return null;
    tauEstimate = bestTau;
  }

  // 5. Interpolação parabólica para precisão sub-amostra (< 1 cent)
  let refinedTau = tauEstimate;
  if (tauEstimate > 1 && tauEstimate <= maxTau) {
    const s0 = cmndf[tauEstimate - 1];
    const s1 = cmndf[tauEstimate];
    const s2 = cmndf[tauEstimate + 1];
    const denom = 2 * (2 * s1 - s2 - s0);
    if (Math.abs(denom) > 1e-12) {
      const shift = (s2 - s0) / denom;
      if (Math.abs(shift) < 1) refinedTau = tauEstimate + shift;
    }
  }

  const hz = sampleRate / refinedTau;
  if (!Number.isFinite(hz) || hz < minHz * 0.95 || hz > maxHz * 1.05) return null;

  return {
    hz,
    probability: Math.max(0, Math.min(1, 1 - cmndf[tauEstimate])),
    rms,
  };
}

export type IntonationStatus = 'abaixo' | 'cravado' | 'acima';

export interface PitchAnalysis {
  hz: number;
  midi: number;
  sciName: string;
  brName: string;
  /** Desvio em cents em relação à nota 12-TET mais próxima (-50 a +50). */
  cents: number;
  status: IntonationStatus;
  /** Quando há alvo definido (ex.: A2, nota do exercício vocal ou do violoncelo): */
  targetMidi?: number;
  targetHz?: number;
  targetCents?: number;
  targetStatus?: IntonationStatus;
  matchesTarget?: boolean;
}

export function analyzePitch(
  hz: number,
  opts: { targetMidi?: number; targetHz?: number; toleranceCents?: number } = {},
): PitchAnalysis {
  const tolerance = opts.toleranceCents ?? 12;
  const exactMidi = 69 + 12 * Math.log2(hz / 440);
  const midi = Math.round(exactMidi);
  const cents = Math.round((exactMidi - midi) * 100);
  const status: IntonationStatus =
    Math.abs(cents) <= tolerance ? 'cravado' : cents < 0 ? 'abaixo' : 'acima';

  const result: PitchAnalysis = {
    hz,
    midi,
    sciName: midiToSciName(midi),
    brName: midiToBrName(midi),
    cents,
    status,
  };

  if (opts.targetHz !== undefined || opts.targetMidi !== undefined) {
    const refHz = opts.targetHz ?? midiToHz12TET(opts.targetMidi!);
    const targetCents = Math.round(1200 * Math.log2(hz / refHz));
    const targetStatus: IntonationStatus =
      Math.abs(targetCents) <= tolerance ? 'cravado' : targetCents < 0 ? 'abaixo' : 'acima';
    result.targetMidi = opts.targetMidi ?? Math.round(69 + 12 * Math.log2(refHz / 440));
    result.targetHz = refHz;
    result.targetCents = targetCents;
    result.targetStatus = targetStatus;
    result.matchesTarget = Math.abs(targetCents) <= tolerance;
  }

  return result;
}
