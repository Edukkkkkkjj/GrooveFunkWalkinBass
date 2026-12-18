// Loop de bateria e percussão por samples reais (CC0) para a aba Ritmos,
// usando o MESMO AudioContext central do engine (relógio único) com fallback sintético.
import { engine } from './engine';
import { loadDrums, playDrum } from './instruments';
import { Drum, RhythmDef, VELOCITY, isCompound, stepSeconds, stepsOf } from '../core/rhythms';

// Instrumentos de fundação ficam cravados no pulso; condução/percussão ganha micro-humanização discreta (±3 ms).
const ANCHOR_DRUMS = new Set<Drum>(['kick', 'surdo', 'surdo_mute', 'snare', 'caixa']);

export class SynthLoop {
  private worker: Worker | null = null;
  private gain: GainNode | null = null;
  private uiTimers: number[] = [];
  private token = 0;

  async start(def: RhythmDef, bpm: number, onStep?: (step: number) => void, onMode?: (real: boolean) => void) {
    this.stop();
    const myToken = this.token;
    await engine.init();
    const ctx = engine.ctx!;
    const tracks = Object.entries(def.tracks) as [Drum, string][];
    const needed = tracks.map(([d]) => d);
    const hasSamples = needed.length > 0 ? await loadDrums(ctx, needed) : false;
    if (myToken !== this.token) return; // usuário parou ou trocou de ritmo enquanto carregava
    onMode?.(hasSamples);

    const out = (this.gain = ctx.createGain());
    out.gain.value = 0.92;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.003;
    comp.release.value = 0.12;
    out.connect(comp).connect(ctx.destination);

    const n = stepsOf(def), dt = stepSeconds(def, bpm);
    const stepsPerBeat = isCompound(def) ? 3 : Math.round(1 / def.unit);
    let step = 0, t = ctx.currentTime + 0.12;
    // PRNG leve e determinístico para microvariação orgânica (±5% ganho, ±3 ms em condução)
    let seed = 1337;
    const rand = () => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647) * 2 - 1; };

    const tick = () => {
      if (myToken !== this.token) return;
      while (t < ctx.currentTime + 0.25) {
        const i = step % n;
        // Swing de colcheia (shuffle) ou de semicolcheia (gospel contemporâneo)
        let late = 0;
        if (def.swing && i % Math.round(1 / def.unit) === Math.round(0.5 / def.unit)) {
          late = (def.swing - 0.5) * (60 / bpm);
        } else if (def.swing16 && def.unit === 0.25 && i % 2 === 1) {
          late = (def.swing16 - 0.5) * (30 / bpm);
        }
        const baseWhen = t + late;
        const downbeatBoost = i === 0 ? 1.06 : i % stepsPerBeat === 0 ? 1.02 : 1;
        for (const [drum, line] of tracks) {
          const c = line[i];
          if (!c || c === '.') continue;
          const vel = (VELOCITY[c] ?? 0.7) * downbeatBoost;
          const gainJitter = rand() * 0.05; // ±5% de variação orgânica de intensidade
          const timeJitter = i === 0 || ANCHOR_DRUMS.has(drum) ? 0 : rand() * 0.003; // ±3 ms só em condução/percussão
          const when = Math.max(ctx.currentTime, baseWhen + timeJitter);
          playDrum(ctx, out, drum, when, vel, gainJitter);
        }
        if (onStep) {
          const delay = Math.max(0, (baseWhen - ctx.currentTime) * 1000);
          const id = window.setTimeout(() => onStep(i), delay);
          this.uiTimers.push(id);
        }
        t += dt; step++;
      }
      if (this.uiTimers.length > 64) this.uiTimers = this.uiTimers.slice(-32);
    };

    if (!this.worker) {
      const src = 'let t;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),25)}';
      this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    }
    this.worker.onmessage = tick;
    tick();
    this.worker.postMessage(1);
  }

  stop() {
    this.token++;
    this.worker?.postMessage(0);
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers = [];
    const g = this.gain;
    this.gain = null;
    if (g && engine.ctx) {
      g.gain.setValueAtTime(g.gain.value, engine.ctx.currentTime);
      g.gain.linearRampToValueAtTime(0, engine.ctx.currentTime + 0.03);
      setTimeout(() => g.disconnect(), 80);
    }
  }
}
