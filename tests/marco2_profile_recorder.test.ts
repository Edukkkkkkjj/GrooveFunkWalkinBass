import { describe, expect, it } from 'vitest';
import { createDefaultBandMixer } from '../src/core/instrumentEngine';
import { applyHumanTakeover } from '../src/core/arrangementEngine';
import type { StorageLike } from '../src/core/jazzCustomThemes';
import {
  INSTRUMENT_PROFILES,
  canAutoSaveLocally,
  getInstrumentProfile,
  isCelloMode,
  loadConsentStatus,
  loadHumanInstrument,
  saveConsentStatus,
  saveHumanInstrument,
  visibleMoreTabsForProfile,
  visibleTabsForProfile,
} from '../src/core/userProfile';
import {
  LATENCY_MAX_MS,
  LATENCY_MIN_MS,
  alignUserStemToBand,
  clampLatencyMs,
  concatFloat32,
  encodeWav16,
  estimateAutoLatencyMs,
  evaluatePulseFromOnsets,
  mixBandAndUserStems,
} from '../src/core/recordingMath';
import { PPQ } from '../src/core/music';

function makeMemStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe('Marco 2 — Perfil Multi-Instrumento, Modo Violoncelo e HUMAN_TAKEOVER', () => {
  it('oferece os 9 perfis, separa o modo Violoncelo e calibra faixa YIN / pulso por instrumento', () => {
    expect(INSTRUMENT_PROFILES.map(p => p.id)).toEqual([
      'cello', 'bass', 'trumpet', 'trombone', 'sax', 'drums', 'keys', 'guitar', 'voice',
    ]);

    // Modo Violoncelo mantém trilhas exclusivas de violoncelo visíveis
    expect(isCelloMode('cello')).toBe(true);
    expect(visibleTabsForProfile('cello', false)).toContain('Aprender');
    expect(visibleTabsForProfile('cello', false)).toContain('Praticar');
    expect(visibleTabsForProfile('cello', false)).toContain('Laboratório');
    expect(visibleMoreTabsForProfile('cello')).toContain('Técnica');

    // Outros instrumentos ocultam abas/trilhas exclusivas de violoncelo e exibem o Hub Início + módulos compatíveis
    expect(isCelloMode('trumpet')).toBe(false);
    expect(visibleTabsForProfile('trumpet', false)).toEqual(['Início', 'Clube de Jazz', 'Laboratório', 'Ritmos']);
    expect(visibleTabsForProfile('trumpet', false)).not.toContain('Aprender');
    expect(visibleTabsForProfile('trumpet', true)).toEqual(['Clube de Jazz']);
    expect(visibleMoreTabsForProfile('trumpet')).not.toContain('Técnica');
    expect(visibleTabsForProfile('voice', false)).toContain('Canto');

    // Calibração YIN e modo pulso para Bateria
    expect(getInstrumentProfile('bass').yinMinHz).toBeLessThanOrEqual(41);
    expect(getInstrumentProfile('trumpet').yinMaxHz).toBeGreaterThanOrEqual(1000);
    expect(getInstrumentProfile('drums').pulseOnly).toBe(true);
  });

  it('ativa HUMAN_TAKEOVER corretamente ao selecionar cada instrumento', () => {
    // Humano no Trompete: muta Trompete virtual, liga Baixo virtual, Sax/Trombone em BACKGROUND
    const tpt = applyHumanTakeover(createDefaultBandMixer(true), 'trumpet');
    expect(tpt.mutedChannel).toBe('trumpet');
    expect(tpt.mixer.trumpet.mute).toBe(true);
    expect(tpt.mixer.bass.mute).toBe(false);
    expect(tpt.mixer.sax.role).toBe('BACKGROUND');
    expect(tpt.mixer.trombone.role).toBe('BACKGROUND');

    // Humano na Bateria: muta Bateria virtual e liga Baixo virtual
    const drm = applyHumanTakeover(createDefaultBandMixer(true), 'drums');
    expect(drm.mutedChannel).toBe('drums');
    expect(drm.mixer.drums.mute).toBe(true);
    expect(drm.mixer.bass.mute).toBe(false);

    // Humano no Violoncelo ou Contrabaixo: muta Baixo virtual (espaço livre)
    const cello = applyHumanTakeover(createDefaultBandMixer(false), 'cello');
    expect(cello.humanPlaysBass).toBe(true);
    expect(cello.mixer.bass.mute).toBe(true);
  });

  it('respeita Consentimento Local: recusa bloqueia salvamento automático em localStorage', () => {
    const storage = makeMemStorage();
    expect(loadConsentStatus(storage)).toBe('undecided');
    expect(canAutoSaveLocally('undecided')).toBe(false);

    // Recusado: não salva preferência de instrumento no storage
    saveConsentStatus('denied', storage);
    expect(loadConsentStatus(storage)).toBe('denied');
    expect(canAutoSaveLocally('denied')).toBe(false);
    expect(saveHumanInstrument('trumpet', 'denied', storage)).toBe(false);
    expect(loadHumanInstrument(storage)).toBe('cello');

    // Permitido: salva normalmente 100% local
    saveConsentStatus('granted', storage);
    expect(canAutoSaveLocally('granted')).toBe(true);
    expect(saveHumanInstrument('sax', 'granted', storage)).toBe(true);
    expect(loadHumanInstrument(storage)).toBe('sax');
  });
});

describe('Marco 2 — Compensação de Latência, Mixagem de Stems e Exportação WAV 16-bit', () => {
  it('estima latência automática e compensa com precisão de amostra entre -150 ms e +150 ms', () => {
    expect(clampLatencyMs(-300)).toBe(LATENCY_MIN_MS);
    expect(clampLatencyMs(300)).toBe(LATENCY_MAX_MS);
    expect(clampLatencyMs(42.4)).toBe(42);

    expect(estimateAutoLatencyMs({ outputLatency: 0.032, baseLatency: 0.01 })).toBe(37);
    expect(estimateAutoLatencyMs(null)).toBe(0);

    // Impulso gravado 50 ms atrasado (@ 1000 Hz = índice 50) é puxado exatamente para o índice 0
    const sr = 1000;
    const delayed = new Float32Array(200);
    delayed[50] = 1.0;
    const aligned = alignUserStemToBand(delayed, 200, sr, 50);
    expect(aligned[0]).toBe(1.0);
    expect(aligned[50]).toBe(0);

    // Deslocamento negativo (-25 ms) atrasa o impulso do índice 0 para o índice 25
    const early = new Float32Array(200);
    early[0] = 0.8;
    const shifted = alignUserStemToBand(early, 200, sr, -25);
    expect(shifted[25]).toBeCloseTo(0.8, 5);
  });

  it('mixa stems (Seu Instrumento vs Banda) com anti-clipping e codifica WAV PCM 16-bit válido', () => {
    const band = concatFloat32([new Float32Array([0.8, -0.8]), new Float32Array([0.6, -0.6])]);
    const user = new Float32Array([0.7, -0.7, 0.5, -0.5]);

    const mixed = mixBandAndUserStems(band, user, {
      bandGain: 1.0,
      userGain: 1.0,
      latencyMs: 0,
      sampleRate: 44100,
    });
    expect(mixed.length).toBe(4);
    // Soma bruta seria 1.5 -> normalização anti-clipping limita o pico a <= 0.98
    const maxAbs = Math.max(...Array.from(mixed, Math.abs));
    expect(maxAbs).toBeLessThanOrEqual(0.9801);
    expect(maxAbs).toBeGreaterThan(0.95);

    // Exportação WAV PCM 16-bit: cabeçalho RIFF/WAVE exato + tamanho 44 + N*2
    const wav = encodeWav16(mixed, 44100);
    expect(wav.byteLength).toBe(44 + mixed.length * 2);
    const view = new DataView(wav);
    const tag = (off: number) =>
      String.fromCharCode(view.getUint8(off), view.getUint8(off + 1), view.getUint8(off + 2), view.getUint8(off + 3));
    expect(tag(0)).toBe('RIFF');
    expect(tag(8)).toBe('WAVE');
    expect(tag(12)).toBe('fmt ');
    expect(view.getUint16(20, true)).toBe(1); // PCM
    expect(view.getUint16(22, true)).toBe(1); // Mono
    expect(view.getUint32(24, true)).toBe(44100);
    expect(view.getUint16(34, true)).toBe(16); // 16-bit
    expect(tag(36)).toBe('data');
    expect(view.getUint32(40, true)).toBe(mixed.length * 2);
  });

  it('avalia constância de pulso para Bateria e feedback pós-gravação', () => {
    const steady = [0, PPQ, 2 * PPQ, 3 * PPQ, 4 * PPQ, 5 * PPQ, 6 * PPQ, 7 * PPQ];
    const fbGood = evaluatePulseFromOnsets(steady, 8, PPQ);
    expect(fbGood.pulseConsistencyPct).toBe(100);
    expect(fbGood.activeBeats).toBe(8);

    const sparse = [0, 4 * PPQ];
    const fbSparse = evaluatePulseFromOnsets(sparse, 8, PPQ);
    expect(fbSparse.pulseConsistencyPct).toBe(25);
  });
});
