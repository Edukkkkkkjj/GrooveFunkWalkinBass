// Grafo Web Audio de 7 canais independentes (InstrumentEngine runtime) + sintetizadores de Guitarra e Órgão Leslie.
// Invariantes:
// - Cada um dos 7 canais possui GainNode de sessão -> BiquadFilterNode (HPF permanente) -> StereoPannerNode -> GainNode de fader
// - Mutar 1 canal nunca altera nenhum dos outros 6 canais
// - Zero atribuição seca de .gain.value = 0 durante playback (rampas de 20-60 ms)
import {
  BAND_CHANNELS,
  BandChannelId,
  BandMixerState,
  GAIN_RAMP_DEFAULT_SEC,
  LeslieSpeed,
  effectiveChannelGain,
  rampGainSmooth,
} from '../core/instrumentEngine';
import { midiHz } from './instruments';

export interface ChannelStripNodes {
  id: BandChannelId;
  input: GainNode;
  hpf: BiquadFilterNode;
  panner: StereoPannerNode | GainNode;
  fader: GainNode;
  hpfHz: number;
}

export class BandAudioGraph {
  readonly ctx: AudioContext;
  readonly master: DynamicsCompressorNode;
  readonly channels: Record<BandChannelId, ChannelStripNodes>;
  readonly ambienceInput: GainNode;
  readonly ambienceFader: GainNode;
  private disposed = false;

  constructor(ctx: AudioContext, initialMix: BandMixerState, ambienceVol = 0.25) {
    this.ctx = ctx;
    this.master = ctx.createDynamicsCompressor();
    this.master.threshold.value = -10;
    this.master.ratio.value = 3;
    this.master.connect(ctx.destination);

    const strips = {} as Record<BandChannelId, ChannelStripNodes>;
    for (const id of BAND_CHANNELS) {
      const ch = initialMix[id];
      const input = ctx.createGain();
      const hpf = ctx.createBiquadFilter();
      hpf.type = 'highpass';
      hpf.frequency.value = ch.hpfHz;
      hpf.Q.value = 0.707;

      const panner: StereoPannerNode | GainNode =
        typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : ctx.createGain();
      if ('pan' in panner) {
        panner.pan.value = ch.pan;
      }

      const fader = ctx.createGain();
      const g = effectiveChannelGain(ch);
      // Inicialização limpa antes do playback sem cliques
      fader.gain.setValueAtTime(g, ctx.currentTime);

      input.connect(hpf);
      hpf.connect(panner);
      panner.connect(fader);
      fader.connect(this.master);

      strips[id] = { id, input, hpf, panner, fader, hpfHz: ch.hpfHz };
    }
    this.channels = strips;

    this.ambienceInput = ctx.createGain();
    this.ambienceFader = ctx.createGain();
    this.ambienceFader.gain.setValueAtTime(ambienceVol, ctx.currentTime);
    this.ambienceInput.connect(this.ambienceFader);
    this.ambienceFader.connect(this.master);
  }

  /** Atualiza todos os canais com rampas sem clique (20-60 ms). */
  applyMix(mix: BandMixerState, roleScales?: Partial<Record<BandChannelId, number>>, rampSec = GAIN_RAMP_DEFAULT_SEC) {
    if (this.disposed) return;
    const now = this.ctx.currentTime;
    for (const id of BAND_CHANNELS) {
      this.applyChannel(id, mix[id], roleScales?.[id] ?? 1, now, rampSec);
    }
  }

  /** Atualiza apenas 1 canal (independência garantida: nunca toca nos outros 6). */
  applyChannel(
    id: BandChannelId,
    state: BandMixerState[BandChannelId],
    roleScale = 1,
    now = this.ctx.currentTime,
    rampSec = GAIN_RAMP_DEFAULT_SEC,
  ) {
    if (this.disposed) return;
    const strip = this.channels[id];
    const targetGain = effectiveChannelGain(state, roleScale);
    rampGainSmooth(strip.fader.gain, targetGain, now, rampSec, 'linear');

    if (Math.abs(strip.hpfHz - state.hpfHz) > 0.5) {
      strip.hpfHz = state.hpfHz;
      strip.hpf.frequency.setTargetAtTime(state.hpfHz, now, 0.02);
    }
    if ('pan' in strip.panner) {
      strip.panner.pan.setTargetAtTime(state.pan, now, 0.02);
    }
  }

  setAmbience(volume: number, mute: boolean, rampSec = GAIN_RAMP_DEFAULT_SEC) {
    if (this.disposed) return;
    rampGainSmooth(this.ambienceFader.gain, mute ? 0 : volume, this.ctx.currentTime, rampSec, 'linear');
  }

  /** Cria novos barramentos de entrada de sessão e faz fade-out suave nos antigos (sem estalo). */
  resetSessionInputs(): Record<BandChannelId, GainNode> {
    const now = this.ctx.currentTime;
    const nextInputs = {} as Record<BandChannelId, GainNode>;
    for (const id of BAND_CHANNELS) {
      const strip = this.channels[id];
      const oldInput = strip.input;
      rampGainSmooth(oldInput.gain, 0, now, 0.03, 'linear');
      setTimeout(() => {
        try { oldInput.disconnect(); } catch { /* já desconectado */ }
      }, 120);

      const fresh = this.ctx.createGain();
      fresh.gain.setValueAtTime(1, now);
      fresh.connect(strip.hpf);
      strip.input = fresh;
      nextInputs[id] = fresh;
    }
    return nextInputs;
  }

  /** Fade suave ao parar playback. */
  silenceAllSmooth(rampSec = 0.03) {
    const now = this.ctx.currentTime;
    for (const id of BAND_CHANNELS) {
      rampGainSmooth(this.channels[id].input.gain, 0, now, rampSec, 'linear');
    }
  }

  dispose() {
    this.disposed = true;
    const now = this.ctx.currentTime;
    for (const id of BAND_CHANNELS) {
      rampGainSmooth(this.channels[id].fader.gain, 0, now, 0.025, 'linear');
    }
    rampGainSmooth(this.ambienceFader.gain, 0, now, 0.025, 'linear');
  }
}

// =========================================================================
// SÍNTESE MUSICAL: GUITARRA (JAZZ / GOSPEL) E ÓRGÃO HAMMOND COM LESLIE
// =========================================================================

/** Guitarra limpa (jazz archtop / gospel clean-crunch) agendada no relógio único. */
export function playGuitarNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  midi: number,
  time: number,
  dur: number,
  vel: number,
  style: 'jazz' | 'gospel' = 'jazz',
) {
  const f0 = midiHz(midi);
  const safeDur = Math.max(0.06, dur);
  const release = style === 'gospel' ? 0.09 : 0.14;
  const stopAt = time + safeDur + release + 0.03;

  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  osc1.type = 'triangle';
  osc2.type = 'sawtooth';
  osc1.frequency.setValueAtTime(f0, time);
  osc2.frequency.setValueAtTime(f0 * 2, time); // 2º harmônico dá brilho de palheta

  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  g1.gain.setValueAtTime(0.72, time);
  g2.gain.setValueAtTime(style === 'gospel' ? 0.24 : 0.14, time);
  g2.gain.exponentialRampToValueAtTime(0.02, time + Math.min(0.18, safeDur));

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  const bright = style === 'gospel' ? 3200 : 1950;
  lp.frequency.setValueAtTime(bright * (0.7 + 0.45 * vel), time);
  lp.frequency.exponentialRampToValueAtTime(style === 'gospel' ? 1100 : 680, time + Math.min(0.45, safeDur + 0.1));

  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = style === 'gospel' ? 1400 : 420;
  body.Q.value = 1.1;
  body.gain.value = 3;

  const env = ctx.createGain();
  const peak = Math.min(0.32, Math.max(0.02, vel * 0.26));
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.006);
  env.gain.exponentialRampToValueAtTime(Math.max(0.001, peak * 0.42), time + Math.min(0.35, safeDur));
  env.gain.setValueAtTime(Math.max(0.001, peak * 0.35), time + safeDur);
  env.gain.linearRampToValueAtTime(0.0001, time + safeDur + release);

  osc1.connect(g1).connect(lp);
  osc2.connect(g2).connect(lp);
  lp.connect(body).connect(env).connect(out);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

/** Órgão Hammond B3-inspired com drawbars e efeito Leslie (slow ~0.85 Hz / fast ~6.4 Hz). */
export function playOrganNote(
  ctx: BaseAudioContext,
  out: AudioNode,
  midi: number,
  time: number,
  dur: number,
  vel: number,
  leslie: LeslieSpeed = 'slow',
) {
  const f0 = midiHz(midi);
  const safeDur = Math.max(0.07, dur);
  const release = 0.09;
  const stopAt = time + safeDur + release + 0.03;

  // Drawbars: 8' (1x), 4' (2x), 2 2/3' (3x), 2' (4x)
  const ratios = [1, 2, 3, 4];
  const weights = [0.55, 0.28, 0.12, 0.09];

  const sum = ctx.createGain();
  sum.gain.setValueAtTime(1, time);

  const oscs: OscillatorNode[] = [];
  ratios.forEach((r, idx) => {
    const o = ctx.createOscillator();
    o.type = idx === 0 ? 'sine' : 'triangle';
    o.frequency.setValueAtTime(f0 * r, time);
    const g = ctx.createGain();
    g.gain.setValueAtTime(weights[idx], time);
    o.connect(g).connect(sum);
    oscs.push(o);
  });

  // Leslie: modulação suave de amplitude + filtro giratório
  const leslieHz = leslie === 'fast' ? 6.4 : 0.85;
  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.setValueAtTime(leslieHz, time);

  const lfoDepth = ctx.createGain();
  lfoDepth.gain.setValueAtTime(leslie === 'fast' ? 0.18 : 0.08, time);

  const modGain = ctx.createGain();
  modGain.gain.setValueAtTime(1, time);
  lfo.connect(lfoDepth).connect(modGain.gain);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(leslie === 'fast' ? 3400 : 2300, time);

  const env = ctx.createGain();
  const peak = Math.min(0.28, Math.max(0.02, vel * 0.22));
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + 0.015);
  env.gain.setValueAtTime(peak * 0.92, time + safeDur);
  env.gain.linearRampToValueAtTime(0.0001, time + safeDur + release);

  sum.connect(lp).connect(modGain).connect(env).connect(out);

  lfo.start(time);
  lfo.stop(stopAt);
  for (const o of oscs) {
    o.start(time);
    o.stop(stopAt);
  }
}

/**
 * Palm Smear (glissando característico de órgão gospel) terminando cravado no tempo 1 (`landingTime`).
 * Agenda notas cromáticas/diatônicas curtíssimas ascendentes convergindo exatamente em `targetMidi`.
 */
export function playOrganPalmSmear(
  ctx: BaseAudioContext,
  out: AudioNode,
  targetMidi: number,
  landingTime: number,
  vel: number,
  leslie: LeslieSpeed = 'fast',
  steps = 7,
) {
  const stepDur = 0.028;
  const startMidi = Math.max(52, targetMidi - steps);
  for (let i = 0; i < steps; i++) {
    const t = landingTime - (steps - i) * stepDur;
    if (t < ctx.currentTime) continue;
    const m = startMidi + i;
    playOrganNote(ctx, out, m, t, stepDur * 1.4, vel * (0.55 + 0.45 * (i / steps)), leslie);
  }
}
