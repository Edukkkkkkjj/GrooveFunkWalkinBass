// Motor vocal sincronizado ao relógio único (AudioContext do engine + Scheduler central).
// Suporta:
// - Âncora de Lá natural (A2 110 Hz, A3 220 Hz, A4 440 Hz) em timbre limpo e estável
// - Mixer de 4 vozes (Tenor 1, Tenor 2, Barítono, Baixo guia) com Volume, Mute e Solo em tempo real
// - Alternância real em Hz entre 12-TET (Piano) e Afinação Justa 7-Limit (4:5:6:7)
import { Meter, PPQ, barTicks, beatTicks, secPerTick, swingTick } from '../core/music';
import { Scheduler } from '../core/scheduler';
import { A_ANCHORS, AnchorId, Temperament, VocalVoiceId, midiToHz12TET, vocalFrequencyHz } from '../core/vocal';
import { engine, metronomeEvents } from './engine';
import { playClick } from './instruments';

export const VOCAL_VOICES: { id: VocalVoiceId; name: string; short: string; vowelFreqs: [number, number] }[] = [
  { id: 'tenor1', name: 'Tenor 1', short: 'T1', vowelFreqs: [520, 1450] },
  { id: 'tenor2', name: 'Tenor 2 (Lead)', short: 'T2', vowelFreqs: [480, 1300] },
  { id: 'baritone', name: 'Barítono', short: 'Bar', vowelFreqs: [420, 1150] },
  { id: 'bass', name: 'Baixo (guia)', short: 'Baixo', vowelFreqs: [340, 880] },
];

export interface VoiceMixState {
  volume: number;
  mute: boolean;
  solo: boolean;
}
export type QuartetMix = Record<VocalVoiceId | 'metronome', VoiceMixState>;

export const defaultQuartetMix = (): QuartetMix => ({
  tenor1: { volume: 0.72, mute: false, solo: false },
  tenor2: { volume: 0.82, mute: false, solo: false },
  baritone: { volume: 0.74, mute: false, solo: false },
  bass: { volume: 0.92, mute: false, solo: false },
  metronome: { volume: 0.35, mute: false, solo: false },
});

export function effectiveVocalGain(mix: QuartetMix, id: VocalVoiceId | 'metronome'): number {
  if (id === 'metronome') return mix.metronome.mute ? 0 : mix.metronome.volume;
  const anySolo = VOCAL_VOICES.some(v => mix[v.id].solo);
  return mix[id].mute || (anySolo && !mix[id].solo) ? 0 : mix[id].volume;
}

export interface QuartetNoteEvent {
  tick: number;
  dur: number;
  voice: VocalVoiceId;
  midi: number;
  rootMidi: number;
  vel?: number;
  syllable?: string;
}

type SchedEv =
  | { tick: number; kind: 'voice'; ev: QuartetNoteEvent }
  | { tick: number; kind: 'click'; level: 'um' | 'tempo' | 'sub' };

export interface QuartetSong {
  events: QuartetNoteEvent[];
  meter: Meter;
  bpm: number;
  swing: number;
  totalTicks: number;
  temperament: Temperament;
}

/** Sintetizador vocal quente por formantes: aceita frequência exata em Hz (crucial para 7-Limit JI). */
export function playVocalTone(
  ctx: BaseAudioContext,
  out: AudioNode,
  freqHz: number,
  time: number,
  dur: number,
  vel: number,
  voice: VocalVoiceId = 'bass',
) {
  const safeDur = Math.max(0.08, dur);
  const spec = VOCAL_VOICES.find(v => v.id === voice) ?? VOCAL_VOICES[3];
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  // Mistura sawtooth suavizada + triangle para harmônicos vocais audíveis (permite ouvir batimentos no 12-TET vs travamento no JI)
  osc1.type = 'sawtooth';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(freqHz, time);
  osc2.frequency.setValueAtTime(freqHz, time);

  const mix1 = ctx.createGain();
  const mix2 = ctx.createGain();
  mix1.gain.value = voice === 'bass' ? 0.36 : 0.28;
  mix2.gain.value = 0.52;

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(Math.min(2600, Math.max(650, freqHz * 6)), time);
  lp.Q.value = 0.7;

  const f1 = ctx.createBiquadFilter();
  f1.type = 'peaking';
  f1.frequency.setValueAtTime(spec.vowelFreqs[0], time);
  f1.Q.value = 2.4;
  f1.gain.value = 5.5;

  const f2 = ctx.createBiquadFilter();
  f2.type = 'peaking';
  f2.frequency.setValueAtTime(spec.vowelFreqs[1], time);
  f2.Q.value = 3.0;
  f2.gain.value = 3.5;

  const env = ctx.createGain();
  const peak = Math.min(0.45, Math.max(0.04, vel * 0.24));
  const atk = Math.min(0.045, safeDur * 0.25);
  const rel = Math.min(0.14, safeDur * 0.35);
  const holdEnd = Math.max(time + atk, time + safeDur - rel * 0.4);
  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(peak, time + atk);
  env.gain.setValueAtTime(peak * 0.92, holdEnd);
  env.gain.exponentialRampToValueAtTime(0.0001, holdEnd + rel);

  osc1.connect(mix1).connect(lp);
  osc2.connect(mix2).connect(lp);
  lp.connect(f1).connect(f2).connect(env).connect(out);

  osc1.start(time);
  osc2.start(time);
  const stopAt = holdEnd + rel + 0.03;
  osc1.stop(stopAt);
  osc2.stop(stopAt);
}

/** Timbre limpo e puro para a Âncora de Lá natural (fundamental + 2º harmônico discreto, zero vibrato). */
export function playCleanAnchorTone(ctx: BaseAudioContext, out: AudioNode, freqHz: number, time: number, dur = 2.5) {
  const osc1 = ctx.createOscillator();
  const osc2 = ctx.createOscillator();
  const g1 = ctx.createGain();
  const g2 = ctx.createGain();
  const env = ctx.createGain();

  osc1.type = 'sine';
  osc2.type = 'triangle';
  osc1.frequency.setValueAtTime(freqHz, time);
  osc2.frequency.setValueAtTime(freqHz * 2, time);
  g1.gain.value = 0.78;
  g2.gain.value = 0.14;

  env.gain.setValueAtTime(0.0001, time);
  env.gain.linearRampToValueAtTime(0.28, time + 0.05);
  env.gain.setValueAtTime(0.26, time + Math.max(0.1, dur - 0.22));
  env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

  osc1.connect(g1).connect(env);
  osc2.connect(g2).connect(env);
  env.connect(out);

  osc1.start(time);
  osc2.start(time);
  osc1.stop(time + dur + 0.03);
  osc2.stop(time + dur + 0.03);
}

const LOOKAHEAD = 0.3;

export class VocalEngine {
  private gains: Record<VocalVoiceId | 'metronome', GainNode> | null = null;
  private bus: Record<VocalVoiceId | 'metronome', GainNode> | null = null;
  private previewBus: GainNode | null = null;
  private worker: Worker | null = null;
  private sched = new Scheduler<SchedEv>();
  private song: QuartetSong | null = null;
  private mix = defaultQuartetMix();
  private token = 0;
  private previewToken = 0;
  playing = false;
  loop = true;

  private async ensureAudio(): Promise<AudioContext> {
    await engine.init();
    const ctx = engine.ctx!;
    if (!this.gains) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -12;
      comp.ratio.value = 3;
      comp.connect(ctx.destination);
      const ids: (VocalVoiceId | 'metronome')[] = ['tenor1', 'tenor2', 'baritone', 'bass', 'metronome'];
      this.gains = Object.fromEntries(ids.map(id => {
        const g = ctx.createGain();
        g.connect(comp);
        return [id, g];
      })) as Record<VocalVoiceId | 'metronome', GainNode>;
      this.setMix(this.mix);
      const src = 'let t;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),25)}';
      this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      this.worker.onmessage = () => this.schedule();
    }
    return ctx;
  }

  setMix(mix: QuartetMix) {
    this.mix = mix;
    const ctx = engine.ctx;
    if (!ctx || !this.gains) return;
    for (const id of Object.keys(this.gains) as (VocalVoiceId | 'metronome')[]) {
      this.gains[id].gain.setTargetAtTime(effectiveVocalGain(mix, id), ctx.currentTime, 0.02);
    }
  }

  private newBus(ctx: AudioContext) {
    if (this.bus) {
      const old = this.bus;
      for (const g of Object.values(old)) g.gain.setTargetAtTime(0, ctx.currentTime, 0.015);
      setTimeout(() => Object.values(old).forEach(g => g.disconnect()), 120);
    }
    const ids: (VocalVoiceId | 'metronome')[] = ['tenor1', 'tenor2', 'baritone', 'bass', 'metronome'];
    this.bus = Object.fromEntries(ids.map(id => {
      const g = ctx.createGain();
      g.connect(this.gains![id]);
      return [id, g];
    })) as Record<VocalVoiceId | 'metronome', GainNode>;
  }

  stopPreview() {
    this.previewToken++;
    const old = this.previewBus;
    this.previewBus = null;
    if (!old || !engine.ctx) return;
    const t = engine.ctx.currentTime;
    old.gain.setValueAtTime(old.gain.value, t);
    old.gain.linearRampToValueAtTime(0, t + 0.02);
    setTimeout(() => old.disconnect(), 80);
  }

  stop() {
    this.token++;
    this.playing = false;
    this.worker?.postMessage(0);
    if (engine.ctx && this.bus) this.newBus(engine.ctx);
  }

  stopAll() {
    this.stop();
    this.stopPreview();
  }

  /** Toca a âncora fixa de Lá natural (~2,5 s em timbre limpo). */
  async playAnchor(anchorId: AnchorId, dur = 2.5): Promise<{ start: number; end: number } | null> {
    engine.stopPreview();
    if (engine.playing) engine.stop();
    this.stopPreview();
    const my = this.previewToken;
    const ctx = await this.ensureAudio();
    if (my !== this.previewToken) return null;
    const out = ctx.createGain();
    out.connect(ctx.destination);
    this.previewBus = out;
    const start = ctx.currentTime + 0.04;
    playCleanAnchorTone(ctx, out, A_ANCHORS[anchorId].hz, start, dur);
    return { start, end: start + dur };
  }

  /**
   * Toca uma sequência de notas vocais (ex.: vocalize, escala, arpejo, intervalo ou acorde A/B),
   * opcionalmente precedida pela Âncora de Lá + contagem rítmica, tudo no mesmo relógio AudioContext.
   */
  async playVocalExercise(opts: {
    notes: { midi: number; atSec: number; durSec: number; voice?: VocalVoiceId; rootMidi?: number; vel?: number }[];
    bpm: number;
    meterClicks?: number;
    pulseBeats?: number;
    anchorBefore?: AnchorId | null;
    temperament?: Temperament;
    withMetronome?: boolean;
  }): Promise<{ anchorEnd: number; exerciseStart: number; starts: number[]; end: number } | null> {
    engine.stopPreview();
    if (engine.playing) engine.stop();
    this.stop();
    this.stopPreview();
    const my = this.previewToken;
    const ctx = await this.ensureAudio();
    if (my !== this.previewToken) return null;

    const out = ctx.createGain();
    out.connect(ctx.destination);
    this.previewBus = out;

    const tNow = ctx.currentTime + 0.06;
    const anchorDur = opts.anchorBefore ? 1.85 : 0;
    const anchorGap = opts.anchorBefore ? 0.25 : 0;
    if (opts.anchorBefore) {
      playCleanAnchorTone(ctx, out, A_ANCHORS[opts.anchorBefore].hz, tNow, anchorDur);
    }

    const countStart = tNow + anchorDur + anchorGap;
    const beatSec = 60 / opts.bpm;
    const pulseSec = beatSec * (opts.pulseBeats ?? 1);
    const clicks = opts.meterClicks ?? 0;
    const exerciseStart = countStart + clicks * pulseSec;

    for (let i = 0; i < clicks; i++) {
      playClick(ctx, out, i === 0 ? 'um' : 'tempo', countStart + i * pulseSec);
    }

    const totalExerciseSec = opts.notes.reduce((m, n) => Math.max(m, n.atSec + n.durSec), 0);
    if (opts.withMetronome && clicks > 0) {
      const extraClicks = Math.ceil(totalExerciseSec / pulseSec);
      for (let i = 0; i < extraClicks; i++) {
        playClick(ctx, out, i % clicks === 0 ? 'um' : 'tempo', exerciseStart + i * pulseSec);
      }
    }

    const temp = opts.temperament ?? '12tet';
    const starts = opts.notes.map(n => {
      const t = exerciseStart + n.atSec;
      const hz = n.rootMidi !== undefined ? vocalFrequencyHz(n.midi, n.rootMidi, temp) : midiToHz12TET(n.midi);
      playVocalTone(ctx, out, hz, t, n.durSec, n.vel ?? 0.85, n.voice ?? 'bass');
      return t;
    });

    return { anchorEnd: tNow + anchorDur, exerciseStart, starts, end: exerciseStart + totalExerciseSec + 0.15 };
  }

  /** Comparação A/B de um acorde de Barbershop (12-TET vs 7-Limit JI) no mesmo relógio. */
  async playChordTemperament(
    voices: { voice: VocalVoiceId; midi: number }[],
    rootMidi: number,
    temperament: Temperament,
    dur = 2.6,
  ): Promise<void> {
    engine.stopPreview();
    if (engine.playing) engine.stop();
    this.stop();
    this.stopPreview();
    const my = this.previewToken;
    const ctx = await this.ensureAudio();
    if (my !== this.previewToken) return;
    const out = ctx.createGain();
    out.connect(ctx.destination);
    this.previewBus = out;
    const t0 = ctx.currentTime + 0.05;
    for (const v of voices) {
      const hz = vocalFrequencyHz(v.midi, rootMidi, temperament);
      playVocalTone(ctx, out, hz, t0, dur, v.voice === 'bass' ? 0.95 : 0.78, v.voice);
    }
  }

  private buildPlan(song: QuartetSong) {
    const clicks: SchedEv[] = metronomeEvents(song.meter, song.totalTicks, 1).map(e => ({
      tick: e.tick,
      kind: 'click',
      level: e.kind === 'click' ? e.level : 'tempo',
    }));
    const notes: SchedEv[] = song.events.map(ev => ({ tick: ev.tick, kind: 'voice', ev }));
    const events = [...notes, ...clicks].sort((a, b) => a.tick - b.tick);
    return { events, spt: secPerTick(song.bpm, song.meter) };
  }

  /** Atualiza andamento ou temperamento sem derrubar a grade do Scheduler. */
  updateSong(song: QuartetSong) {
    this.song = song;
    if (this.playing) this.sched.update(this.buildPlan(song), beatTicks(song.meter));
  }

  /** Inicia o Quarteto Minus-One em loop sincronizado pelo Scheduler central. */
  async playQuartet(song: QuartetSong, anchorBefore: AnchorId | null = null): Promise<void> {
    engine.stopPreview();
    if (engine.playing) engine.stop();
    this.stopAll();
    const my = this.token;
    const ctx = await this.ensureAudio();
    if (my !== this.token) return;

    this.song = song;
    this.newBus(ctx);
    const spt = secPerTick(song.bpm, song.meter);
    const bar = barTicks(song.meter);
    const now = ctx.currentTime + 0.06;

    const anchorDur = anchorBefore ? 1.8 : 0;
    const anchorGap = anchorBefore ? 0.2 : 0;
    if (anchorBefore) {
      playCleanAnchorTone(ctx, this.bus!.bass, A_ANCHORS[anchorBefore].hz, now, anchorDur);
    }

    const countStart = now + anchorDur + anchorGap;
    const countClicks = metronomeEvents(song.meter, bar, 1);
    for (const c of countClicks) {
      if (c.kind === 'click') playClick(ctx, this.bus!.metronome, c.level, countStart + c.tick * spt);
    }
    const startAt = countStart + bar * spt;

    this.sched.loop = this.loop;
    this.sched.loopStart = 0;
    this.sched.loopEnd = song.totalTicks;
    this.sched.onBoundary = null;
    this.sched.start(this.buildPlan(song), 0, startAt);
    this.playing = true;
    this.schedule();
    this.worker!.postMessage(1);
  }

  position(): number {
    if (!this.playing || !engine.ctx) return 0;
    const latency = engine.ctx.outputLatency || engine.ctx.baseLatency || 0;
    return this.sched.positionAt(engine.ctx.currentTime - latency);
  }

  private schedule() {
    if (!this.playing || !this.song || !engine.ctx || !this.bus) return;
    const ctx = engine.ctx;
    const song = this.song;
    const horizon = ctx.currentTime + LOOKAHEAD;
    this.sched.advance(horizon, ({ ev, time, spt }) => {
      const swung = time + (swingTick(ev.tick, song.swing, song.meter) - ev.tick) * spt;
      const when = Math.max(ctx.currentTime, swung);
      if (ev.kind === 'click') {
        playClick(ctx, this.bus!.metronome, ev.level, when);
      } else {
        const hz = vocalFrequencyHz(ev.ev.midi, ev.ev.rootMidi, song.temperament);
        playVocalTone(ctx, this.bus![ev.ev.voice], hz, when, ev.ev.dur * spt, ev.ev.vel ?? 0.85, ev.ev.voice);
      }
    });
  }
}

export const vocalEngine = new VocalEngine();
export const VOCAL_PPQ = PPQ;
