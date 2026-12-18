// Plano puro de articulação e timbre dos sopros: o motor só transcreve estes pontos para o Web Audio.
import type { HornArtic, HornEvent, HornInst } from '../data/jazzClub';

export type TrumpetTimbre = 'open' | 'harmon' | 'cup';

/** Ponto de automação: `t` em segundos a partir do ataque. */
export interface Point { t: number; v: number }

export interface HornPlan {
  dur: number;
  release: number;
  /** Desvio de altura em cents (rampas lineares entre os pontos). */
  detune: Point[];
  /** Envelope de volume (rampas lineares). */
  gain: Point[];
  highpass: number;
  lowpass: number;
  peak: { hz: number; q: number; db: number };
  vibrato: { hz: number; cents: number } | null;
}

interface Tone { highpass: number; lowpass: number; peak: { hz: number; q: number; db: number }; level: number }

export const HORN_TONES: Record<Exclude<HornInst, 'trumpet'> | TrumpetTimbre, Tone> = {
  // Aberto: brilhante e cheio
  open: { highpass: 160, lowpass: 3800, peak: { hz: 1450, q: 1.2, db: 3.5 }, level: 1 },
  // Harmon: sem corpo, anasalado e baixinho (clima de barzinho)
  harmon: { highpass: 700, lowpass: 3600, peak: { hz: 2100, q: 4, db: 11 }, level: 0.66 },
  // Cup: abafado e aveludado
  cup: { highpass: 250, lowpass: 1900, peak: { hz: 900, q: 1.6, db: 6 }, level: 0.76 },
  sax: { highpass: 90, lowpass: 2200, peak: { hz: 880, q: 1.6, db: 5 }, level: 1 },
  trombone: { highpass: 60, lowpass: 1400, peak: { hz: 480, q: 1.2, db: 4.5 }, level: 1 },
};

export function hornArticulationPlan(
  ev: Pick<HornEvent, 'inst' | 'artic' | 'vel'>,
  durSec: number,
  trumpetMode: TrumpetTimbre,
): HornPlan {
  const artic: HornArtic = ev.artic;
  const base = Math.max(0.08, durSec);
  const dur =
    artic === 'staccato' ? Math.min(base * 0.45, 0.19) :
    artic === 'marcato' ? Math.min(base * 0.62, 0.28) :
    base * 0.94;
  const tone = HORN_TONES[ev.inst === 'trumpet' ? trumpetMode : ev.inst];
  const release = artic === 'fall' || artic === 'doit' ? 0.14 : artic === 'staccato' ? 0.05 : 0.11;
  const end = dur + release;

  let detune: Point[] = [{ t: 0, v: 0 }];
  if (artic === 'scoop') detune = [{ t: 0, v: -95 }, { t: Math.min(0.09, dur * 0.35), v: 0 }];
  else if (artic === 'rip') {
    // Sobe em degraus, como quem passa pelos harmônicos
    const s = Math.min(0.12, dur * 0.35) / 3;
    detune = [{ t: 0, v: -900 }, { t: s, v: -500 }, { t: 2 * s, v: -200 }, { t: 3 * s, v: 0 }];
  } else if (artic === 'fall') detune = [{ t: 0, v: 0 }, { t: dur * 0.66, v: 0 }, { t: end, v: -420 }];
  else if (artic === 'doit') detune = [{ t: 0, v: 0 }, { t: dur * 0.7, v: 0 }, { t: end, v: 380 }];

  const velScale = artic === 'ghost' ? 0.34 : artic === 'marcato' ? 1.18 : 1;
  const peak = Math.min(0.36, Math.max(0.02, ev.vel * 0.21 * velScale * tone.level));
  const atk = artic === 'marcato' || artic === 'staccato' ? 0.014 : 0.042;
  const gain: Point[] = artic === 'swell'
    ? [
        { t: 0, v: 0 }, { t: 0.03, v: peak * 0.88 }, { t: Math.max(0.035, Math.min(0.12, dur * 0.25)), v: peak * 0.36 },
        { t: Math.max(0.13, dur * 0.88), v: peak * 1.08 }, { t: Math.max(0.14, end), v: 0 },
      ]
    : [{ t: 0, v: 0 }, { t: atk, v: peak }, { t: Math.max(atk, dur - 0.02), v: peak * 0.88 }, { t: end, v: 0 }];

  // Metal brilha mais quando tocado forte: o corte do filtro acompanha a dinâmica
  const bright = 0.5 + 0.65 * Math.min(1, ev.vel) * (artic === 'ghost' ? 0.45 : 1);
  const long = dur > 0.35 && artic !== 'staccato' && artic !== 'ghost';

  return {
    dur,
    release,
    detune,
    gain,
    highpass: tone.highpass,
    lowpass: tone.lowpass * bright,
    peak: tone.peak,
    vibrato: long ? { hz: ev.inst === 'sax' ? 5.2 : 5.6, cents: ev.inst === 'trombone' ? 7 : 11 } : null,
  };
}
