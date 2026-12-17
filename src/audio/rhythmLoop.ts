// Loop de bateria e percussão por samples reais (CC0) para a aba Ritmos, com agendamento no relógio de áudio e fallback sintético.
import { loadDrums, playDrum } from './instruments';
import { Drum, RhythmDef, VELOCITY, isCompound, stepSeconds, stepsOf } from '../core/rhythms';

// Instrumentos de fundação ficam cravados no pulso; condução/percussão ganha micro-humanização discreta (±3 ms).
const ANCHOR_DRUMS = new Set<Drum>(['kick', 'surdo', 'surdo_mute', 'snare', 'caixa']);

let ctx: AudioContext | null = null;
export class SynthLoop {
  private timer = 0;
  private gain: GainNode | null = null;
  private uiTimers: number[] = [];
  private token = 0;

  async start(def: RhythmDef, bpm: number, onStep?: (step: number) => void, onMode?: (real: boolean) => void) {
    this.stop();
    const myToken = this.token;
    ctx ??= new AudioContext({ latencyHint: 'interactive' });
    await ctx.resume();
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
      while (t < ctx!.currentTime + 0.25) {
        const i = step % n;
        // swing: a colcheia fraca (passo 2 de cada tempo) chega mais tarde
        const late = def.swing && i % Math.round(1 / def.unit) === Math.round(0.5 / def.unit) ? (def.swing - 0.5) * (60 / bpm) : 0;
        const baseWhen = t + late;
        const downbeatBoost = i === 0 ? 1.06 : i % stepsPerBeat === 0 ? 1.02 : 1;
        for (const [drum, line] of tracks) {
          const c = line[i];
          if (!c || c === '.') continue;
          const vel = (VELOCITY[c] ?? 0.7) * downbeatBoost;
          const gainJitter = rand() * 0.05; // ±5% de variação orgânica de intensidade
          const timeJitter = i === 0 || ANCHOR_DRUMS.has(drum) ? 0 : rand() * 0.003; // ±3 ms só em condução/percussão
          const when = Math.max(ctx!.currentTime, baseWhen + timeJitter);
          playDrum(ctx!, out, drum, when, vel, gainJitter);
        }
        if (onStep) {
          const delay = Math.max(0, (baseWhen - ctx!.currentTime) * 1000);
          const id = window.setTimeout(() => onStep(i), delay);
          this.uiTimers.push(id);
        }
        t += dt; step++;
      }
      if (this.uiTimers.length > 64) this.uiTimers = this.uiTimers.slice(-32);
    };
    tick();
    this.timer = window.setInterval(tick, 25);
  }

  stop() {
    this.token++;
    clearInterval(this.timer);
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers = [];
    const g = this.gain;
    this.gain = null;
    if (g && ctx) { g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.03); setTimeout(() => g.disconnect(), 80); }
  }
}
