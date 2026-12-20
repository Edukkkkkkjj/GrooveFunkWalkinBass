// Captura de microfone em tempo real via Web Audio API (getUserMedia + AnalyserNode + YIN).
// Pede permissão SOMENTE quando start() é chamado pelo usuário e desliga todas as tracks ao parar/sair.
import { PITCH_MAX_HZ, PITCH_MIN_HZ, PitchDetection, detectPitchYIN } from '../core/pitch';

export interface MicDetection extends PitchDetection {
  /** Atraso entre o som na sala e esta leitura (meia janela de análise + entrada), em segundos. */
  latencySec: number;
  /** Ataque novo: voltou do silêncio, subiu o volume ou trocou de nota. */
  onset: boolean;
}

export interface MicTunerCallbacks {
  onPitch: (detection: MicDetection | null) => void;
  onError: (message: string) => void;
  /** Faixa de detecção YIN calibrada pelo perfil de instrumento (padrão: G1–E5). */
  minHz?: number;
  maxHz?: number;
  /** Modo Bateria: foca em ataques/pulso em vez de afinação melódica. */
  pulseOnly?: boolean;
  onPulse?: (info: { level: number; onset: boolean; latencySec: number }) => void;
}

export class MicTuner {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private raf = 0;
  private running = false;
  private smoothHz: number | null = null;
  /** Invalida um start() que ainda espera a permissão quando stop() é chamado. */
  private token = 0;

  get active() {
    return this.running;
  }

  async start(cb: MicTunerCallbacks): Promise<boolean> {
    this.stop();
    const my = this.token;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      cb.onError('Este navegador não oferece suporte à captura de microfone.');
      return false;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      if (my !== this.token) {
        stream.getTracks().forEach(t => t.stop());
        return false;
      }
      const ctx = new AudioContext({ latencyHint: 'interactive' });
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      // 8192 amostras @ 44.1/48 kHz garante > 8 períodos de G1 (49 Hz) com excelente precisão no YIN
      analyser.fftSize = 8192;
      analyser.smoothingTimeConstant = 0;
      source.connect(analyser);

      const buf = new Float32Array(analyser.fftSize);
      this.stream = stream;
      this.ctx = ctx;
      this.running = true;
      this.smoothHz = null;

      let frame = 0;
      let missCount = 0;
      let prevLevel = 0;
      let prevHz = 0;
      const latencySec = analyser.fftSize / 2 / ctx.sampleRate + (ctx.baseLatency || 0);
      const tick = () => {
        if (!this.running) return;
        this.raf = requestAnimationFrame(tick);
        // Roda YIN a ~15–20 Hz (a cada 3 quadros) para manter a UI sedosa e CPU baixa
        if (frame++ % 3 !== 0) return;
        analyser.getFloatTimeDomainData(buf);
        // Volume só do trecho final do buffer: enxerga o ataque que a janela inteira esconderia
        let sum = 0;
        for (let i = buf.length - 2048; i < buf.length; i++) sum += buf[i] * buf[i];
        const level = Math.sqrt(sum / 2048);
        const jumped = level > 0.01 && level > prevLevel * 1.4;
        prevLevel = level;
        if (cb.pulseOnly) {
          cb.onPulse?.({ level, onset: jumped, latencySec });
          return;
        }
        const det = detectPitchYIN(buf, ctx.sampleRate, {
          minHz: cb.minHz ?? PITCH_MIN_HZ,
          maxHz: cb.maxHz ?? PITCH_MAX_HZ,
          threshold: 0.15,
          minRms: 0.008,
        });
        if (!det) {
          missCount++;
          if (missCount > 5) {
            this.smoothHz = null;
            prevHz = 0;
            cb.onPitch(null);
          }
          return;
        }
        missCount = 0;
        // Suavização exponencial leve apenas quando a nota permanece na mesma vizinhança (< 1 semitom)
        if (this.smoothHz && Math.abs(12 * Math.log2(det.hz / this.smoothHz)) < 0.85) {
          this.smoothHz = this.smoothHz * 0.55 + det.hz * 0.45;
        } else {
          this.smoothHz = det.hz;
        }
        const onset = jumped || !prevHz || Math.abs(12 * Math.log2(det.hz / prevHz)) > 0.7;
        prevHz = det.hz;
        cb.onPitch({ ...det, hz: this.smoothHz, latencySec, onset });
      };
      tick();
      return true;
    } catch {
      if (my !== this.token) return false;
      this.stop();
      cb.onError('Permissão do microfone negada ou dispositivo indisponível.');
      return false;
    }
  }

  stop() {
    this.token++;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.smoothHz = null;
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
