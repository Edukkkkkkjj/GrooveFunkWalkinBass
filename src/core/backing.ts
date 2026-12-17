// Acompanhamento original (bateria + teclado) gerado a partir da grade de acordes.
import { PPQ, Meter, Segment, barTicks, beatTicks, chordTone, pcOf, mod } from './music';

export type Style = 'simples' | 'swing' | 'funk' | 'soul' | 'bossa';
export type Drum = 'kick' | 'snare' | 'hat' | 'ride' | 'rim';
export interface DrumHit { tick: number; drum: Drum; vel: number }
export interface KeyNote { tick: number; dur: number; midi: number; vel: number }

export function drums(style: Style, bars: number, m: Meter): DrumHit[] {
  const out: DrumHit[] = [];
  const bar = barTicks(m), beat = beatTicks(m), beats = bar / beat;
  const hit = (tick: number, drum: Drum, vel: number) => out.push({ tick, drum, vel });
  for (let b = 0; b < bars; b++) {
    const s = b * bar;
    for (let i = 0; i < beats; i++) {
      const t = s + i * beat;
      const back = i % 2 === 1 && beats % 2 === 0 ? true : beats % 2 === 1 && i === Math.floor(beats / 2) + (beats > 3 ? 1 : 0);
      if (beat === PPQ * 1.5) { // compasso composto
        for (let k = 0; k < 3; k++) hit(t + (k * beat) / 3, 'hat', k ? 0.3 : 0.55);
        hit(t, i % 2 ? 'snare' : 'kick', 0.8);
        continue;
      }
      if (style === 'swing') {
        hit(t, 'ride', 0.6);
        if (i % 2 === 1) { hit(t + beat / 2, 'ride', 0.45); hit(t, 'hat', 0.55); }
        hit(t, 'kick', 0.18);
        continue;
      }
      if (style === 'bossa') {
        hit(t, 'hat', 0.38); hit(t + beat / 2, 'hat', 0.25);
        if (i % 2 === 0) hit(t, 'kick', 0.6); else hit(t + beat / 2, 'kick', 0.5);
        if (i === 0 || i === 3) hit(t, 'rim', 0.5);
        if (i === 1) hit(t + beat / 2, 'rim', 0.48);
        continue;
      }
      const sub = style === 'funk' ? 4 : 2;
      for (let k = 0; k < sub; k++) hit(t + (k * beat) / sub, 'hat', k === 0 ? 0.55 : 0.3);
      if (back) hit(t, style === 'soul' ? 'rim' : 'snare', 0.8);
      else hit(t, 'kick', 0.85);
    }
    if (style === 'funk' && beats === 4) { hit(s + PPQ * 1.75, 'kick', 0.6); hit(s + PPQ * 2.5, 'kick', 0.7); hit(s + PPQ * 1.75, 'snare', 0.2); }
    if (style === 'soul' && beats === 4) hit(s + PPQ * 2.5, 'kick', 0.55);
  }
  return out;
}

/** Voicing médio (G3–F#4) sem a fundamental grave, para não ocupar o registro do baixo. */
export function voicing(seg: Segment): number[] {
  const c = seg.chord;
  const degrees = c.degrees.length > 3 ? c.degrees.filter(d => d !== '5' && d !== '1') : c.degrees;
  return degrees.slice(0, 4).map(d => 55 + mod(pcOf(chordTone(c, d)) - 55, 12)).sort((a, b) => a - b);
}

export function keys(style: Style, segs: Segment[], m: Meter): KeyNote[] {
  const out: KeyNote[] = [];
  const beat = beatTicks(m), bar = barTicks(m);
  for (const seg of segs) {
    const notes = voicing(seg);
    const chord = (tick: number, dur: number, vel: number) => {
      if (tick < seg.end) for (const midi of notes) out.push({ tick, dur: Math.min(dur, seg.end - tick), midi, vel });
    };
    if (style === 'swing' && beat === PPQ) { chord(seg.start, PPQ * 0.75, 0.45); chord(seg.start + PPQ * 1.5, PPQ / 2, 0.35); }
    else if (style === 'funk' && beat === PPQ) for (let t = seg.start - (seg.start % bar); t < seg.end; t += bar) {
      for (const p of [1.5, 2.75, 3.5]) if (t + p * PPQ >= seg.start) chord(t + p * PPQ, PPQ / 4, 0.45);
      if (t >= seg.start) chord(t, PPQ / 4, 0.4);
    }
    else if (style === 'bossa' && beat === PPQ) for (let t = seg.start; t < seg.end; t += PPQ * 2) { chord(t, PPQ / 2, 0.4); chord(t + PPQ * 0.75, PPQ / 2, 0.35); chord(t + PPQ * 1.5, PPQ / 2, 0.35); }
    else chord(seg.start, seg.end - seg.start, 0.4);
  }
  return out;
}
