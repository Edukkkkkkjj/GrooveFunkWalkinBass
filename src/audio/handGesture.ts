// Controlador local e sob demanda de Câmera + Gestos de Bandleader (MediaPipe Hands).
// - Roda 100% no navegador (zero vídeo enviado a servidores)
// - Carrega MediaPipe Tasks Vision dinamicamente SOMENTE quando o usuário clica para ativar a câmera
// - Reconhece "Punho cerrado levantado" via isRaisedClosedFist() para agendar Conversa (Trading Fours)
// - Desliga câmera e libera recursos automaticamente ao parar/sair da tela
import { HandLandmark, isRaisedClosedFist } from '../core/gestures';

export interface BandleaderCallbacks {
  onFistSignal: () => void;
  onStatus: (status: string) => void;
  onError: (msg: string) => void;
}

interface MediaPipeLandmarker {
  detectForVideo(video: HTMLVideoElement, timestampMs: number): { landmarks?: HandLandmark[][] };
  close?: () => void;
}

const MEDIAPIPE_ESM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs';
const MEDIAPIPE_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// Import dinâmico em runtime que o Vite não tenta empacotar no bundle inicial
const dynamicImport = (url: string) => (new Function('u', 'return import(u)') as (u: string) => Promise<Record<string, unknown>>)(url);

export class BandleaderCamera {
  private stream: MediaStream | null = null;
  private landmarker: MediaPipeLandmarker | null = null;
  private raf = 0;
  private running = false;
  private videoEl: HTMLVideoElement | null = null;
  /** Invalida um start() que ainda espera câmera ou modelo quando stop() é chamado. */
  private token = 0;

  async start(videoEl: HTMLVideoElement, cb: BandleaderCallbacks): Promise<boolean> {
    this.stop();
    const my = this.token;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      cb.onError('Câmera não suportada neste navegador. Use Espaço ou a tecla C para chamar a Conversa.');
      return false;
    }

    cb.onStatus('Solicitando câmera local…');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 320, height: 240, facingMode: 'user' },
        audio: false,
      });
      if (my !== this.token) {
        stream.getTracks().forEach(t => t.stop());
        return false;
      }
      this.stream = stream;
      this.videoEl = videoEl;
      videoEl.srcObject = stream;
      await videoEl.play();
      if (my !== this.token) return false;
    } catch {
      if (my !== this.token) return false;
      this.stop();
      cb.onError('Permissão de câmera negada ou indisponível. Use Espaço ou a tecla C.');
      return false;
    }

    cb.onStatus('Carregando MediaPipe Hands localmente…');
    try {
      const vision = await dynamicImport(MEDIAPIPE_ESM);
      const FilesetResolver = vision.FilesetResolver as { forVisionTasks: (wasm: string) => Promise<unknown> };
      const HandLandmarker = vision.HandLandmarker as { createFromOptions: (fs: unknown, opts: unknown) => Promise<MediaPipeLandmarker> };
      const fileset = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM);
      const landmarker = await HandLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: HAND_MODEL },
        runningMode: 'VIDEO',
        numHands: 1,
      });
      if (my !== this.token) {
        landmarker.close?.();
        return false;
      }
      this.landmarker = landmarker;
    } catch {
      if (my !== this.token) return false;
      this.stop();
      cb.onError('Não foi possível carregar o modelo MediaPipe Hands (sem internet?). Use Espaço ou C como atalho.');
      return false;
    }

    this.running = true;
    cb.onStatus('Câmera ativa · Levante o punho cerrado para chamar a Conversa (4×4)');

    let consecutiveFists = 0;
    let lastTriggerMs = 0;
    let lastVideoTime = -1;

    const loop = () => {
      if (!this.running || !this.videoEl || !this.landmarker) return;
      this.raf = requestAnimationFrame(loop);

      const vid = this.videoEl;
      if (vid.readyState < 2 || vid.currentTime === lastVideoTime) return;
      lastVideoTime = vid.currentTime;

      const nowMs = performance.now();
      try {
        const res = this.landmarker.detectForVideo(vid, nowMs);
        const hand = res.landmarks?.[0];
        if (hand && isRaisedClosedFist(hand)) {
          consecutiveFists++;
          if (consecutiveFists >= 3 && nowMs - lastTriggerMs > 3000) {
            lastTriggerMs = nowMs;
            consecutiveFists = 0;
            cb.onFistSignal();
          }
        } else {
          consecutiveFists = 0;
        }
      } catch {
        // ignora frame isolado inválido
      }
    };
    loop();
    return true;
  }

  stop() {
    this.token++;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    if (this.videoEl) {
      this.videoEl.srcObject = null;
      this.videoEl = null;
    }
    if (this.landmarker) {
      try { this.landmarker.close?.(); } catch { /* noop */ }
      this.landmarker = null;
    }
  }
}
