// Matemática do transporte (pura e testável): loop "desenrolado" e posição.

/** Converte um tick que só cresce em posição dentro da música, respeitando o loop. */
export function wrapTick(unrolled: number, loopStart: number, loopEnd: number): number {
  if (unrolled < loopEnd) return unrolled;
  return loopStart + ((unrolled - loopStart) % (loopEnd - loopStart));
}

/** Eventos cujo instante desenrolado cai em [from, to). */
export function eventsBetween<T extends { tick: number }>(events: T[], from: number, to: number, loopStart: number, loopEnd: number, loop: boolean): { ev: T; at: number }[] {
  const out: { ev: T; at: number }[] = [];
  const len = loopEnd - loopStart;
  for (const ev of events) {
    if (ev.tick >= loopEnd) continue;
    if (ev.tick >= from && ev.tick < to) out.push({ ev, at: ev.tick });
    if (!loop || ev.tick < loopStart) continue;
    for (let k = Math.max(1, Math.ceil((from - ev.tick) / len)); ev.tick + k * len < to; k++) out.push({ ev, at: ev.tick + k * len });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Como o tempo de uma gravação se relaciona com a grade. Com `beats` o andamento pode variar. */
export interface TimeMap { baseBpm: number; offsetSec: number; beats?: number[]; shiftBeats?: number }

export function mediaToTick(sec: number, map: TimeMap, ticksPerBeat: number): number {
  const shift = map.shiftBeats ?? 0, b = map.beats;
  if (!b || b.length < 2) return ((sec - map.offsetSec) * (map.baseBpm / 60) - shift) * ticksPerBeat;
  let lo = 0, hi = b.length - 2;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (b[m] <= sec) lo = m; else hi = m - 1; }
  return (lo + (sec - b[lo]) / (b[lo + 1] - b[lo]) - shift) * ticksPerBeat;
}

export function tickToMedia(tick: number, map: TimeMap, ticksPerBeat: number): number {
  const beat = tick / ticksPerBeat + (map.shiftBeats ?? 0), b = map.beats;
  if (!b || b.length < 2) return map.offsetSec + (beat * 60) / map.baseBpm;
  const i = Math.max(0, Math.min(b.length - 2, Math.floor(beat)));
  return b[i] + (beat - i) * (b[i + 1] - b[i]);
}
