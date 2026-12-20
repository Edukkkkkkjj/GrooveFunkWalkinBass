// Motor de reprodução: um único relógio (AudioContext, ou o arquivo quando há gravação).
import { Meter, barTicks, beatTicks, secPerTick, swingTick, PPQ } from '../core/music';
import { TimeMap, mediaToTick, tickToMedia } from '../core/transport';
import { Scheduler } from '../core/scheduler';
import { MediaPlaybackController, PlaybackStatus } from '../core/playbackV2';
import { playPitched, playEPiano, playDrum, playClick, loadInstrument, loadDrums, SampleInst, midiHz } from './instruments';
import type { Artic } from '../core/generator';

export const CHANNELS = [
  { id: 'guia', name: 'Violoncelo-guia' },
  { id: 'baixo', name: 'Contrabaixo de referência' },
  { id: 'teclado', name: 'Piano / Piano elétrico' },
  { id: 'bateria', name: 'Bateria (samples reais)' },
  { id: 'gravacao', name: 'Gravação importada' },
  { id: 'metronomo', name: 'Metrônomo' },
] as const;
export type ChannelId = (typeof CHANNELS)[number]['id'];
export interface ChannelState { volume: number; mute: boolean; solo: boolean }
export type Mix = Record<ChannelId, ChannelState>;
export const defaultMix = (): Mix => ({
  guia: { volume: 0.9, mute: false, solo: false }, baixo: { volume: 0.8, mute: true, solo: false },
  teclado: { volume: 0.6, mute: false, solo: false }, bateria: { volume: 0.7, mute: false, solo: false },
  gravacao: { volume: 0.8, mute: false, solo: false }, metronomo: { volume: 0.5, mute: false, solo: false },
});

export const effectiveGain = (mix: Mix, id: ChannelId) => {
  const solo = Object.values(mix).some(c => c.solo);
  return mix[id].mute || (solo && !mix[id].solo) ? 0 : mix[id].volume;
};

export type Ev =
  | { tick: number; kind: 'bass'; midi: number; dur: number; vel: number; artic: Artic }
  | { tick: number; kind: 'key'; midi: number; dur: number; vel: number }
  | { tick: number; kind: 'drum'; drum: string; vel: number }
  | { tick: number; kind: 'click'; level: 'um' | 'tempo' | 'sub' };

export interface Song {
  events: Ev[]; meter: Meter; bpm: number; swing: number; totalTicks: number;
  cello: 'cello' | 'cello-arco'; keys: 'piano' | 'epiano';
}

export interface Recording extends TimeMap { url: string }

export function metronomeEvents(meter: Meter, totalTicks: number, subdivision: number): Ev[] {
  const out: Ev[] = [];
  const bar = barTicks(meter), beat = beatTicks(meter);
  const sub = subdivision === 1 ? beat : beat / subdivision;
  for (let t = 0; t < totalTicks - 0.5; t += sub) {
    const inBar = t % bar;
    const level = inBar < 0.5 ? 'um' : Math.abs(inBar % beat) < 0.5 ? 'tempo' : 'sub';
    out.push({ tick: Math.round(t), kind: 'click', level });
  }
  return out;
}

export function playEvent(ctx: BaseAudioContext, out: Record<ChannelId, AudioNode>, song: Song, ev: Ev, time: number, spt: number) {
  if (ev.kind === 'bass') {
    const dur = ev.dur * spt;
    playPitched(ctx, out.guia, song.cello, ev.midi, time, dur, ev.vel, ev.artic);
    // o contrabaixo de referência toca na altura do cello, como alternativa de timbre
    playPitched(ctx, out.baixo, 'double-bass', ev.midi, time, dur, ev.vel, ev.artic);
  } else if (ev.kind === 'key') {
    if (song.keys === 'piano') playPitched(ctx, out.teclado, 'piano', ev.midi, time, ev.dur * spt, ev.vel * 0.55);
    else playEPiano(ctx, out.teclado, ev.midi, time, ev.dur * spt, ev.vel);
  } else if (ev.kind === 'drum') playDrum(ctx, out.bateria, ev.drum, time, ev.vel);
  else playClick(ctx, out.metronomo, ev.level, time);
}

// Folga suficiente para a interface redesenhar a partitura sem atrasar notas.
const LOOKAHEAD = 0.35;

export class Engine {
  ctx: AudioContext | null = null;
  private gains = {} as Record<ChannelId, GainNode>;
  private demoBus: GainNode | null = null;
  private bus: Record<ChannelId, GainNode> | null = null;
  private song: Song | null = null;
  private worker: Worker | null = null;
  private mix = defaultMix();
  private media: HTMLAudioElement | null = null;
  private mediaCtrl = new MediaPlaybackController();
  private recording: Recording | null = null;
  private sched = new Scheduler<Ev>();
  private songs = new WeakMap<Ev[], Song>();
  private mediaScheduledTo = 0;
  private mediaOffset: number | null = null;
  private lastPass = 0;
  private pausedTick = 0;
  private drone: OscillatorNode[] = [];
  private countGain: GainNode | null = null;
  private countTimer = 0;
  private uiTimers: number[] = [];
  private playToken = 0;
  private loopTransitioning = false;
  playing = false;
  status: PlaybackStatus = 'idle';
  lastError: string | null = null;
  loop = { on: true, start: 0, end: 0 };
  /** Diagnóstico: eventos agendados e quantos chegaram atrasados ao relógio de áudio. */
  stats = { events: 0, late: 0, maxLateMs: 0 };
  onPass: ((pass: number) => void) | null = null;
  onStop: (() => void) | null = null;
  onError: ((message: string) => void) | null = null;
  onStateChange: ((status: PlaybackStatus, error?: string | null) => void) | null = null;
  /** Material da próxima volta (comparar linhas, +BPM por volta). */
  nextPass: ((pass: number) => Song | null) | null = null;

  private setPlaybackState(next: PlaybackStatus, error: string | null = null) {
    this.status = next;
    this.lastError = error;
    this.playing = next === 'playing';
    this.onStateChange?.(next, error);
  }

  private failPlayback(message: string) {
    this.playToken++;
    this.loopTransitioning = false;
    this.halt();
    this.setPlaybackState('error', message);
    this.onError?.(message);
    this.onStop?.();
  }

  async init() {
    if (!this.ctx) {
      this.ctx = new AudioContext({ latencyHint: 'interactive' });
      const comp = this.ctx.createDynamicsCompressor();
      comp.connect(this.ctx.destination);
      for (const c of CHANNELS) {
        this.gains[c.id] = this.ctx.createGain();
        this.gains[c.id].connect(comp);
      }
      this.demoBus = this.ctx.createGain();
      this.demoBus.gain.value = 0.9;
      this.demoBus.connect(comp);
      this.setMix(this.mix);
      this.connectMedia();
      // o Worker só acorda o agendador; o tempo vem sempre do ctx
      const src = 'let t;onmessage=e=>{clearInterval(t);if(e.data)t=setInterval(()=>postMessage(0),25)}';
      this.worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
      this.worker.onmessage = () => this.schedule();
      void loadDrums(this.ctx, ['kick', 'snare', 'hat', 'ride', 'rim', 'tom']);
    }
    await this.ctx.resume();
  }

  load(instruments: SampleInst[]) {
    return Promise.all(instruments.map(i => loadInstrument(this.ctx!, i)));
  }

  setMix(mix: Mix) {
    this.mix = mix;
    if (!this.ctx) return;
    for (const c of CHANNELS) this.gains[c.id].gain.setTargetAtTime(effectiveGain(mix, c.id), this.ctx.currentTime, 0.02);
  }

  private connected = new WeakSet<HTMLAudioElement>();
  private connectMedia() {
    if (!this.ctx || !this.media || this.connected.has(this.media)) return;
    this.ctx.createMediaElementSource(this.media).connect(this.gains.gravacao);
    this.connected.add(this.media);
  }

  setRecording(rec: Recording | null) {
    if (rec?.url !== this.recording?.url) {
      this.stop();
      this.media = null;
      this.mediaCtrl.onStatusChange = null;
      this.mediaCtrl.attach(null);
      if (rec) {
        this.media = new Audio(rec.url);
        this.media.preload = 'auto';
        this.media.preservesPitch = true;
        this.mediaCtrl.attach(this.media);
        this.mediaCtrl.onStatusChange = (st, err) => {
          if (st === 'error' && err && (this.playing || this.status === 'loading')) {
            this.failPlayback(err);
          }
        };
        this.connectMedia();
      }
    }
    this.recording = rec;
    this.mediaOffset = null;
    if (this.media && rec && this.song) this.media.playbackRate = this.song.bpm / rec.baseBpm;
  }

  private plan(song: Song) {
    this.songs.set(song.events, song);
    return { events: song.events, spt: secPerTick(song.bpm, song.meter) };
  }

  /** Troca o material SEM mexer na grade de tempo. */
  setSong(song: Song) {
    this.song = song;
    if (this.loop.end <= 0 || this.loop.end > song.totalTicks) this.loop = { ...this.loop, start: 0, end: song.totalTicks };
    if (this.media && this.recording) {
      this.media.playbackRate = song.bpm / this.recording.baseBpm;
      this.mediaOffset = null;
    } else if (this.playing) this.sched.update(this.plan(song), beatTicks(song.meter));
  }

  private newBus() {
    if (this.bus) {
      const old = this.bus;
      for (const g of Object.values(old)) g.gain.setTargetAtTime(0, this.ctx!.currentTime, 0.01);
      setTimeout(() => Object.values(old).forEach(g => g.disconnect()), 300);
    }
    this.bus = Object.fromEntries(CHANNELS.map(c => {
      const g = this.ctx!.createGain();
      g.connect(this.gains[c.id]);
      return [c.id, g];
    })) as Record<ChannelId, GainNode>;
  }

  private async restartMediaAt(tick: number, token: number): Promise<boolean> {
    const song = this.song;
    if (!song || !this.media || !this.recording || token !== this.playToken) return false;
    this.newBus();
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers = [];
    this.mediaScheduledTo = tick;
    this.mediaOffset = null;
    const targetSec = Math.max(0, tickToMedia(tick, this.recording, beatTicks(song.meter)));
    const ctrlToken = this.mediaCtrl.cancel();
    const res = await this.mediaCtrl.startAt(targetSec, ctrlToken);
    if (token !== this.playToken) {
      this.mediaCtrl.pause();
      return false;
    }
    if (!res.ok) {
      if (!res.cancelled) this.failPlayback(res.message);
      return false;
    }
    return true;
  }

  private restartAt(tick: number, delay = 0.05) {
    const song = this.song!;
    this.newBus();
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers = [];
    if (this.media && this.recording) {
      void this.restartMediaAt(tick, this.playToken);
    } else {
      this.sched.loop = this.loop.on;
      this.sched.loopStart = this.loop.start;
      this.sched.loopEnd = this.loop.end;
      this.sched.onBoundary = (pass, at) => {
        this.uiTimers.push(window.setTimeout(() => this.onPass?.(pass), Math.max(0, (at - this.ctx!.currentTime) * 1000)));
        const next = this.nextPass?.(pass);
        if (next) { this.song = next; return this.plan(next); }
      };
      this.sched.start(this.plan(song), tick, this.ctx!.currentTime + delay);
      this.sched.advance(this.ctx!.currentTime + LOOKAHEAD, ({ ev, at, time, spt }) => this.emit(ev, at, time, spt, this.song!));
    }
  }

  /** Aplica mudança do trecho de loop durante a execução. */
  setLoop(on: boolean, start: number, end: number) {
    const changed = on !== this.loop.on || start !== this.loop.start || end !== this.loop.end;
    this.loop = { on, start, end };
    if (changed && this.playing) {
      const pos = this.position();
      const nextTick = on && (pos < start || pos >= end) ? start : pos;
      if (this.media && this.recording) {
        this.loopTransitioning = true;
        const token = ++this.playToken;
        void this.restartMediaAt(nextTick, token).finally(() => {
          if (token === this.playToken) this.loopTransitioning = false;
        });
      } else {
        this.restartAt(nextTick);
      }
    }
  }

  private waitCancellable(ms: number, token: number): Promise<boolean> {
    if (ms <= 0) return Promise.resolve(token === this.playToken);
    return new Promise(resolve => {
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        clearTimeout(this.countTimer);
        clearInterval(poll);
        resolve(ok);
      };
      const poll = window.setInterval(() => {
        if (token !== this.playToken) finish(false);
      }, 25);
      this.countTimer = window.setTimeout(() => finish(token === this.playToken), ms);
    });
  }

  async play(countInBars = 0): Promise<boolean> {
    if (!this.song || this.playing || this.status === 'loading') return false;
    const token = ++this.playToken;
    this.loopTransitioning = false;
    this.setPlaybackState('loading', null);
    await this.init();
    if (token !== this.playToken || !this.song) return false;

    const from = this.pausedTick || (this.loop.on ? this.loop.start : 0);
    const spt = secPerTick(this.song.bpm, this.song.meter);
    const bar = barTicks(this.song.meter);
    const lead = countInBars * bar * spt + 0.08;
    this.stats = { events: 0, late: 0, maxLateMs: 0 };

    if (this.media && this.recording) {
      this.media.pause();
      this.newBus();
      // 1) Valida e aguarda carregamento (loadedmetadata/canplay) ANTES de disparar contagem ou metrônomo
      const readyToken = this.mediaCtrl.cancel();
      const ready = await this.mediaCtrl.ensureReady(readyToken);
      if (token !== this.playToken) return false;
      if (!ready.ok) {
        if (!ready.cancelled) this.failPlayback(ready.message);
        return false;
      }

      // 2) Contagem regressiva opcional (cancelável se o usuário pausar/parar/trocar de faixa)
      if (countInBars > 0) {
        const start = this.ctx!.currentTime + 0.08;
        const out = this.ctx!.createGain();
        out.connect(this.gains.metronomo);
        this.countGain = out;
        metronomeEvents(this.song.meter, countInBars * bar, 1).forEach(
          e => e.kind === 'click' && playClick(this.ctx!, out, e.level, start + e.tick * spt),
        );
        const stillValid = await this.waitCancellable(lead * 1000, token);
        if (!stillValid) return false;
      }

      // 3) Posiciona (seeked) e aguarda media.play() resolver antes de marcar `playing = true`
      const ok = await this.restartMediaAt(from, token);
      if (!ok || token !== this.playToken) return false;

      this.setPlaybackState('playing', null);
      this.worker!.postMessage(1);
      return true;
    }

    // Sem gravação externa: modo sintetizado (AudioContext é o relógio único)
    if (countInBars > 0) {
      const start = this.ctx!.currentTime + 0.08;
      const out = this.ctx!.createGain();
      out.connect(this.gains.metronomo);
      this.countGain = out;
      metronomeEvents(this.song.meter, countInBars * bar, 1).forEach(
        e => e.kind === 'click' && playClick(this.ctx!, out, e.level, start + e.tick * spt),
      );
    }
    this.restartAt(from, lead);
    this.setPlaybackState('playing', null);
    this.worker!.postMessage(1);
    return true;
  }

  pause() {
    if (!this.playing && this.status !== 'loading') return;
    const pos = this.playing ? this.position() : this.pausedTick;
    this.playToken++;
    this.loopTransitioning = false;
    this.halt();
    this.pausedTick = pos;
    this.setPlaybackState('paused', null);
  }

  stop() {
    this.playToken++;
    this.loopTransitioning = false;
    this.halt();
    this.pausedTick = 0;
    this.setPlaybackState('idle', null);
    this.onStop?.();
  }

  seek(tick: number) {
    this.pausedTick = tick;
    if (this.playing) {
      if (this.media && this.recording) {
        this.loopTransitioning = true;
        const token = ++this.playToken;
        void this.restartMediaAt(tick, token).finally(() => {
          if (token === this.playToken) this.loopTransitioning = false;
        });
      } else {
        this.restartAt(tick);
      }
    }
  }

  private halt() {
    this.playing = false;
    this.worker?.postMessage(0);
    clearTimeout(this.countTimer);
    this.uiTimers.forEach(clearTimeout);
    this.uiTimers = [];
    this.countGain?.disconnect();
    this.countGain = null;
    this.mediaCtrl.cancel();
    this.media?.pause();
    if (this.ctx && this.bus) this.newBus();
  }

  private mediaTick(): number {
    return mediaToTick(this.media!.currentTime, this.recording!, beatTicks(this.song!.meter));
  }

  /** Posição audível dentro da música, em ticks (cursor, acorde e braço leem daqui). */
  position(): number {
    if (!this.playing || !this.song || !this.ctx) return this.pausedTick;
    const latency = this.ctx.outputLatency || this.ctx.baseLatency || 0;
    if (this.media) return Math.max(0, mediaToTick(this.media.currentTime - latency * this.media.playbackRate, this.recording!, beatTicks(this.song.meter)));
    return this.sched.positionAt(this.ctx.currentTime - latency);
  }

  private emit(ev: Ev, at: number, time: number, spt: number, song: Song) {
    const ctx = this.ctx!;
    const late = ctx.currentTime - time;
    this.stats.events++;
    if (late > 0.005) { this.stats.late++; this.stats.maxLateMs = Math.max(this.stats.maxLateMs, late * 1000); }
    const swung = time + (swingTick(ev.tick, song.swing, song.meter) - ev.tick) * spt;
    void at;
    playEvent(ctx, this.bus!, song, ev, Math.max(ctx.currentTime, swung), spt);
  }

  private schedule() {
    if (!this.playing || !this.song || !this.ctx || !this.bus) return;
    if (this.media && this.recording) return this.scheduleMedia();
    const horizon = this.ctx.currentTime + LOOKAHEAD;
    this.sched.advance(horizon, ({ ev, at, time, spt }) => this.emit(ev, at, time, spt, this.song!));
    if (!this.loop.on && this.sched.unrolledAt(this.ctx.currentTime) >= this.song.totalTicks) this.stop();
  }

  // Com gravação, o arquivo é o relógio. A diferença ctx↔arquivo é suavizada para o clique não tremer.
  private scheduleMedia() {
    const song = this.song!, media = this.media!, rec = this.recording!, ctx = this.ctx!;
    if (media.error) {
      this.failPlayback('Erro durante a reprodução do áudio do playback.');
      return;
    }
    if (this.loopTransitioning) return;
    const tpb = beatTicks(song.meter), spt = secPerTick(song.bpm, song.meter);
    const now = this.mediaTick();
    const end = this.loop.on ? this.loop.end : song.totalTicks;
    if (now >= end || media.ended) {
      if (!this.loop.on) return this.stop();
      this.loopTransitioning = true;
      const pass = ++this.lastPass;
      this.onPass?.(pass);
      const next = this.nextPass?.(pass);
      if (next) {
        this.song = next;
        media.playbackRate = next.bpm / rec.baseBpm;
        this.mediaOffset = null;
      }
      const token = this.playToken;
      void this.restartMediaAt(this.loop.start, token).finally(() => {
        if (token === this.playToken) this.loopTransitioning = false;
      });
      return;
    }
    if (media.paused || media.seeking) return;
    const rate = media.playbackRate;
    const measured = ctx.currentTime - media.currentTime / rate;
    this.mediaOffset = this.mediaOffset === null || Math.abs(measured - this.mediaOffset) > 0.08 ? measured : this.mediaOffset + (measured - this.mediaOffset) * 0.05;
    const to = Math.min(end, mediaToTick(media.currentTime + LOOKAHEAD * rate, rec, tpb));
    if (to <= this.mediaScheduledTo) return;
    for (const ev of song.events) {
      if (ev.tick < this.mediaScheduledTo || ev.tick >= to) continue;
      this.emit(ev, ev.tick, tickToMedia(ev.tick, rec, tpb) / rate + this.mediaOffset, spt, song);
    }
    this.mediaScheduledTo = to;
  }

  private demo: GainNode | null = null;

  private demoToken = 0;

  /** Cala o exemplo atual (com rampa curta, sem estalo) e cancela o que ainda estiver carregando. */
  stopPreview() {
    this.demoToken++;
    const old = this.demo;
    this.demo = null;
    if (!old || !this.ctx) return;
    const t = this.ctx.currentTime;
    old.gain.setValueAtTime(old.gain.value, t);
    old.gain.linearRampToValueAtTime(0, t + 0.015);
    setTimeout(() => old.disconnect(), 60);
  }

  /**
   * Dono único do som das aulas: todo pedido novo cala o anterior na hora.
   * Devolve a saída nova, ou null se outro pedido chegou enquanto carregava.
   */
  private async claim(instruments: SampleInst[] = []) {
    this.stopPreview();
    const token = this.demoToken;
    await this.init();
    if (instruments.length) await this.load(instruments);
    if (token !== this.demoToken) return null;
    this.demo = this.ctx!.createGain();
    this.demo.connect(this.demoBus!);
    return this.demo;
  }

  /** Exemplo de aula: notas agendadas de uma vez no relógio de áudio. Devolve os instantes (null se cancelado). */
  async playSequence(midis: number[], bpm: number, together = false, inst: 'cello' | 'cello-arco' = 'cello', gaps?: number[]) {
    if (this.playing) this.stop();
    const out = await this.claim([inst]);
    if (!out) return null;
    const beat = 60 / bpm, t0 = this.ctx!.currentTime + 0.1;
    let at = t0;
    const starts = midis.map((_, i) => { const t = together ? t0 : at; at += gaps?.[i] ?? beat; return t; });
    midis.forEach((m, i) => playPitched(this.ctx!, out, inst, m, starts[i], (gaps ? Math.min(gaps[i], beat) : beat) * (together ? 2 : 0.95), 0.85));
    return { starts, end: starts[starts.length - 1] + beat };
  }

  /** Notas com início e duração em segundos, todas agendadas no relógio de áudio. */
  async playTimed(notes: { midi: number; at: number; dur: number; inst?: 'cello' | 'piano' }[]) {
    if (this.playing) this.stop();
    const out = await this.claim(['cello', 'piano']);
    if (!out) return null;
    const t0 = this.ctx!.currentTime + 0.1;
    notes.forEach(n => playPitched(this.ctx!, out, n.inst ?? 'cello', n.midi, t0 + n.at, n.dur, n.inst === 'piano' ? 0.5 : 0.85));
    return t0;
  }

  /** Ritmo de aula com metrônomo no mesmo relógio. `events` em tempos; `midi` nulo = só o metrônomo. */
  /** Piano por padrão: nota que decai naturalmente e soa limpa; o arco continua disponível. */
  /** `meter` = cliques por compasso e `pulse` = tempos de semínima entre cliques (1 em compasso simples, 1,5 em 6/8 e 12/8). */
  async playRhythm(events: { midi: number | null; at: number; beats: number; vel?: number; ratio?: number }[], bpm: number, meter: number, total: number, inst: SampleInst = 'piano', pulse = 1) {
    if (this.playing) this.stop();
    const out = await this.claim([inst]);
    if (!out) return null;
    const beat = 60 / bpm, count = this.ctx!.currentTime + 0.3, t0 = count + meter * pulse * beat;
    for (let i = 0; i < meter + Math.ceil(total / pulse); i++) playClick(this.ctx!, out, i % meter === 0 ? 'um' : 'tempo', count + i * pulse * beat);
    events.forEach(e => { if (e.midi !== null) playPitched(this.ctx!, out, inst, e.midi, t0 + e.at * beat, e.beats * beat * (e.ratio ?? 0.92), e.vel ?? 0.85); });
    return { count, starts: events.map(e => t0 + e.at * beat), end: t0 + total * beat };
  }

  async playClicks(bpm: number, count: number) {
    if (this.playing) this.stop();
    const out = await this.claim();
    if (!out) return null;
    const beat = 60 / bpm, t0 = this.ctx!.currentTime + 0.3;
    const starts = Array.from({ length: count }, (_, i) => t0 + i * beat);
    starts.forEach((t, i) => playClick(this.ctx!, out, i < 4 ? 'um' : 'tempo', t));
    return { starts, end: starts[count - 1] + beat };
  }

  /** Converte o instante de um toque (event.timeStamp) no tempo de áudio que se ouvia então. */
  audibleTimeAt(eventTimeStamp: number) {
    const ctx = this.ctx!;
    const ts = ctx.getOutputTimestamp();
    if (ts.contextTime && ts.performanceTime) return ts.contextTime + (eventTimeStamp - ts.performanceTime) / 1000;
    return ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0) - (performance.now() - eventTimeStamp) / 1000;
  }

  /** Toca uma nota avulsa (clique no braço ou na grade). */
  async preview(midi: number, inst: SampleInst = 'cello', dur = 0.9) {
    const out = await this.claim([inst]);
    if (out) playPitched(this.ctx!, out, inst, midi, this.ctx!.currentTime + 0.01, dur, 0.85);
  }

  async setDrone(midi: number | null) {
    await this.init();
    this.drone.forEach(o => o.stop());
    this.drone = [];
    if (midi === null) return;
    const g = this.ctx!.createGain();
    g.gain.value = 0.08;
    g.connect(this.ctx!.destination);
    this.drone = [1, 2].map(h => {
      const o = this.ctx!.createOscillator();
      o.type = h === 1 ? 'triangle' : 'sine';
      o.frequency.value = midiHz(midi) * h;
      o.connect(g);
      o.start();
      return o;
    });
  }
}

export const engine = new Engine();
export const BEAT = PPQ;

if (import.meta.hot) import.meta.hot.accept(() => location.reload());
