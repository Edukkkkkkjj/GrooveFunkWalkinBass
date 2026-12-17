// Agendador musical puro: UMA grade de tempo, sem reancorar ao trocar de linha.
// Recebe o instante do relógio de áudio; nunca usa timers como referência.
import { eventsBetween, wrapTick } from './transport';

export interface Timed { tick: number }
export interface Plan<E extends Timed> { events: E[]; spt: number } // spt = segundos por tick
export interface Emitted<E> { ev: E; at: number; time: number; spt: number }

export class Scheduler<E extends Timed> {
  private anchorTick = 0;
  private anchorTime = 0;
  private spt = 1;
  private before: { tick: number; time: number; spt: number } | null = null;
  private pending: { tick: number; plan: Plan<E> } | null = null;
  private events: E[] = [];
  private startTick = 0;
  scheduledTo = 0;
  pass = 0;
  loopStart = 0;
  loopEnd = 0;
  loop = true;
  /** Chamado ao agendar a virada do loop; pode devolver outro plano (comparar linhas, +BPM). */
  onBoundary: ((pass: number, audibleAt: number) => Plan<E> | void) | null = null;

  start(plan: Plan<E>, tick: number, time: number) {
    this.events = plan.events;
    this.spt = plan.spt;
    this.anchorTick = this.scheduledTo = this.startTick = tick;
    this.anchorTime = time;
    this.before = this.pending = null;
    this.pass = 0;
  }

  timeOf(tick: number) { return this.anchorTime + (tick - this.anchorTick) * this.spt; }
  get tempo() { return this.spt; }

  /** Posição (ticks "desenrolados") no instante `time` do relógio de áudio. */
  unrolledAt(time: number) {
    const a = time < this.anchorTime && this.before ? this.before : { tick: this.anchorTick, time: this.anchorTime, spt: this.spt };
    return Math.max(this.startTick, a.tick + (time - a.time) / a.spt);
  }
  positionAt(time: number) {
    const u = this.unrolledAt(time);
    return this.loop ? wrapTick(u, this.loopStart, this.loopEnd) : u;
  }

  /**
   * Novo material. Só notas: vale a partir do que ainda não foi agendado, na mesma grade.
   * Novo andamento: passa a valer no próximo pulso ainda não agendado.
   */
  update(plan: Plan<E>, ticksPerBeat: number) {
    if (Math.abs(plan.spt - this.spt) < 1e-12) {
      this.events = plan.events;
      this.pending = null;
    } else {
      this.pending = { tick: Math.ceil(this.scheduledTo / ticksPerBeat) * ticksPerBeat, plan };
    }
  }

  private apply(tick: number, plan: Plan<E>) {
    if (Math.abs(plan.spt - this.spt) >= 1e-12) {
      this.before = { tick: this.anchorTick, time: this.anchorTime, spt: this.spt };
      this.anchorTime = this.timeOf(tick);
      this.anchorTick = tick;
      this.spt = plan.spt;
    }
    this.events = plan.events;
  }

  private nextBoundary() {
    if (!this.loop) return Infinity;
    const len = this.loopEnd - this.loopStart;
    if (this.scheduledTo < this.loopEnd) return this.loopEnd;
    return this.loopEnd + (Math.floor((this.scheduledTo - this.loopEnd) / len) + 1) * len;
  }

  /** Agenda tudo que começa antes de `time`. Cada evento sai exatamente uma vez. */
  advance(time: number, emit: (e: Emitted<E>) => void) {
    for (let guard = 0; guard < 64; guard++) {
      if (this.pending && this.scheduledTo >= this.pending.tick) { this.apply(this.scheduledTo, this.pending.plan); this.pending = null; }
      const horizon = this.anchorTick + (time - this.anchorTime) / this.spt;
      const boundary = this.nextBoundary();
      const stop = Math.min(horizon, boundary, this.pending?.tick ?? Infinity);
      if (stop <= this.scheduledTo) return;
      const end = this.loop ? this.loopEnd : Number.MAX_SAFE_INTEGER;
      for (const { ev, at } of eventsBetween(this.events, this.scheduledTo, stop, this.loopStart, end, this.loop))
        emit({ ev, at, time: this.timeOf(at), spt: this.spt });
      this.scheduledTo = stop;
      if (stop === boundary) {
        const plan = this.onBoundary?.(++this.pass, this.timeOf(boundary));
        if (plan) { this.apply(boundary, plan); this.pending = null; }
      }
    }
  }
}
