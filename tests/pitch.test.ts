import { describe, expect, it } from 'vitest';
import { PITCH_MAX_HZ, PITCH_MIN_HZ, analyzePitch, detectPitchYIN } from '../src/core/pitch';
import { vocalFrequencyHz } from '../src/core/vocal';
import { BREATH_CYCLE } from '../src/ui/VocalIllustrations';

/** Gera um sinal sintético com fundamental + 2º e 3º harmônicos (mais próximo de voz/violoncelo reais). */
function synthHarmonicWave(hz: number, sampleRate: number, length: number, amp = 0.5): Float32Array {
  const buf = new Float32Array(length);
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    buf[i] =
      amp * (
        0.65 * Math.sin(2 * Math.PI * hz * t) +
        0.25 * Math.sin(2 * Math.PI * 2 * hz * t + 0.3) +
        0.10 * Math.sin(2 * Math.PI * 3 * hz * t + 0.7)
      );
  }
  return buf;
}

describe('Detector de Afinação YIN (Voz e Violoncelo: G1 49 Hz – E5)', () => {
  const SR = 44100;
  const N = 8192;

  it.each([
    { label: 'G1 (gravíssimo)', hz: 49.0, midi: 31, sci: 'G1', br: 'Sol0 BR' },
    { label: 'A1 (sub-harmônico)', hz: 55.0, midi: 33, sci: 'A1', br: 'Lá0 BR' },
    { label: 'C2 (piso seguro / corda Dó)', hz: 65.4064, midi: 36, sci: 'C2', br: 'Dó1 BR' },
    { label: 'A2 (âncora padrão do baixo)', hz: 110.0, midi: 45, sci: 'A2', br: 'Lá1 BR' },
    { label: 'A3 (corda Lá do violoncelo)', hz: 220.0, midi: 57, sci: 'A3', br: 'Lá2 BR' },
    { label: 'E4 (teto vocal do baixo)', hz: 329.6276, midi: 64, sci: 'E4', br: 'Mi3 BR' },
    { label: 'E5 (limite superior calibrado)', hz: 659.2551, midi: 76, sci: 'E5', br: 'Mi4 BR' },
  ])('detecta $label ($hz Hz) com erro abaixo de 5 cents sem erro de oitava', ({ hz, midi, sci, br }) => {
    const wave = synthHarmonicWave(hz, SR, N);
    const det = detectPitchYIN(wave, SR);
    expect(det, sci).not.toBeNull();
    expect(det!.probability).toBeGreaterThan(0.85);

    const centsErr = Math.abs(1200 * Math.log2(det!.hz / hz));
    expect(centsErr, `${sci} (${det!.hz.toFixed(2)} Hz vs ${hz} Hz)`).toBeLessThan(5);

    const res = analyzePitch(det!.hz, { targetMidi: midi });
    expect(res.midi).toBe(midi);
    expect(res.sciName).toBe(sci);
    expect(res.brName).toBe(br);
    expect(res.status).toBe('cravado');
    expect(res.matchesTarget).toBe(true);
    expect(Math.abs(res.cents)).toBeLessThanOrEqual(5);
  });

  it('retorna null para silêncio e ruído abaixo da porta RMS', () => {
    const silence = new Float32Array(N);
    expect(detectPitchYIN(silence, SR)).toBeNull();
    const quiet = synthHarmonicWave(110, SR, N, 0.002);
    expect(detectPitchYIN(quiet, SR)).toBeNull();
  });

  it('classifica desvios abaixo, cravado e acima corretamente e valida alvo 7-Limit JI', () => {
    // 25 cents abaixo de A2 (110 Hz)
    const flatHz = 110 * 2 ** (-25 / 1200);
    const flat = analyzePitch(flatHz, { targetMidi: 45, toleranceCents: 12 });
    expect(flat.sciName).toBe('A2');
    expect(flat.cents).toBe(-25);
    expect(flat.status).toBe('abaixo');
    expect(flat.targetStatus).toBe('abaixo');
    expect(flat.matchesTarget).toBe(false);

    // 22 cents acima de C2 (65.41 Hz)
    const sharpHz = 65.4064 * 2 ** (22 / 1200);
    const sharp = analyzePitch(sharpHz, { targetMidi: 36, toleranceCents: 12 });
    expect(sharp.sciName).toBe('C2');
    expect(sharp.cents).toBe(22);
    expect(sharp.status).toBe('acima');
    expect(sharp.matchesTarget).toBe(false);

    // Validação contra alvo em Afinação Justa 7-Limit (7ª harmônica de C7 = Bb2 a -31.17 cents)
    const jiBb2Hz = vocalFrequencyHz(46, 36, 'ji7');
    const jiCheck = analyzePitch(jiBb2Hz, { targetMidi: 46, targetHz: jiBb2Hz, toleranceCents: 10 });
    expect(jiCheck.matchesTarget).toBe(true);
    expect(jiCheck.targetCents).toBe(0);
    expect(jiCheck.targetStatus).toBe('cravado');
  });

  it('respeita faixa calibrada G1–E5 e define ciclo respiratório Appoggio completo', () => {
    expect(PITCH_MIN_HZ).toBeLessThanOrEqual(49);
    expect(PITCH_MAX_HZ).toBeGreaterThanOrEqual(659);
    expect(BREATH_CYCLE.map(p => p.id)).toEqual(['inspirar', 'sustentar', 'expirar']);
    expect(BREATH_CYCLE.every(p => p.durationSec > 0)).toBe(true);
  });
});
