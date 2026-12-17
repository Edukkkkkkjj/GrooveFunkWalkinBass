// Loop de percussão sintetizada para a aba Ritmos (usa a mesma bateria do resto do app), com agendamento no relógio de áudio.
import { playDrum } from './instruments';
import { Drum, RhythmDef, VELOCITY, stepSeconds, stepsOf } from '../core/rhythms';

let ctx: AudioContext | null = null;
export class SynthLoop {
  private timer = 0;
  private gain: GainNode | null = null;
  start(def: RhythmDef, bpm: number) {
    this.stop();
    ctx ??= new AudioContext();
    void ctx.resume();
    const out = (this.gain = ctx.createGain());
    out.gain.value = 0.9;
    out.connect(ctx.destination);
    const n = stepsOf(def), dt = stepSeconds(def, bpm), tracks = Object.entries(def.tracks) as [Drum, string][];
    let step = 0, t = ctx.currentTime + 0.12;
    const tick = () => {
      while (t < ctx!.currentTime + 0.25) {
        const i = step % n;
        // swing: a colcheia fraca (passo 2 de cada tempo) chega mais tarde
        const late = def.swing && i % Math.round(1 / def.unit) === Math.round(0.5 / def.unit) ? (def.swing - 0.5) * (60 / bpm) : 0;
        for (const [drum, line] of tracks) { const c = line[i]; if (c && c !== '.') playDrum(ctx!, out, drum, t + late, VELOCITY[c] ?? 0.7); }
        t += dt; step++;
      }
    };
    tick();
    this.timer = window.setInterval(tick, 25);
  }
  stop() {
    clearInterval(this.timer);
    const g = this.gain;
    this.gain = null;
    if (g && ctx) { g.gain.setValueAtTime(g.gain.value, ctx.currentTime); g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.03); setTimeout(() => g.disconnect(), 80); }
  }
}
