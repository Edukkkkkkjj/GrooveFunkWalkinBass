// Plano puro de articulação e timbre dos sopros: o motor só transcreve estes pontos para o Web Audio.
// Inclui envelope dinâmico de filtro (brass brightness em 30–60 ms), corpo quente do trombone (180–350 Hz),
// suavização de agudos ásperos (> 2,5 kHz no trombone), transiente curto de ar (15–30 ms) e vibrato tardio (>= 1.5 tempos).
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
  /** Frequência de pico do low-pass dinâmico (proporcional à velocity). */
  lowpass: number;
  /** Envelope dinâmico de filtro (brass brightness: abre nos primeiros 30–60 ms). */
  lowpassEnv: Point[];
  /** Reforço de corpo quente (180–350 Hz, especial para Trombone). */
  warmth: { hz: number; q: number; db: number };
  peak: { hz: number; q: number; db: number };
  /** Transiente sutil de ar/embocadura (15–30 ms apenas no ataque). */
  breath: { dur: number; gain: number; freq: number; q: number };
  /** Vibrato tardio leve em notas longas (>= 1.5 tempos). */
  vibrato: { hz: number; cents: number; delaySec: number } | null;
}

interface Tone {
  highpass: number;
  lowpass: number;
  maxLowpass: number;
  warmth: { hz: number; q: number; db: number };
  peak: { hz: number; q: number; db: number };
  breathFreq: number;
  breathDur: number;
  level: number;
}

export const HORN_TONES: Record<Exclude<HornInst, 'trumpet'> | TrumpetTimbre, Tone> = {
  // Trompete aberto: brilhante e vivo, com envelope de filtro abrindo em ~38 ms
  open: {
    highpass: 180,
    lowpass: 3400,
    maxLowpass: 4600,
    warmth: { hz: 280, q: 1.0, db: 1.5 },
    peak: { hz: 1350, q: 1.1, db: 3.0 },
    breathFreq: 2200,
    breathDur: 0.022,
    level: 1,
  },
  // Harmon: fino, anasalado e íntimo (clima de barzinho)
  harmon: {
    highpass: 700,
    lowpass: 3200,
    maxLowpass: 4000,
    warmth: { hz: 260, q: 1.0, db: 0 },
    peak: { hz: 2050, q: 3.8, db: 10.5 },
    breathFreq: 2500,
    breathDur: 0.018,
    level: 0.66,
  },
  // Cup: abafado e aveludado
  cup: {
    highpass: 250,
    lowpass: 1750,
    maxLowpass: 2300,
    warmth: { hz: 290, q: 0.95, db: 2.0 },
    peak: { hz: 880, q: 1.4, db: 5.0 },
    breathFreq: 1650,
    breathDur: 0.022,
    level: 0.76,
  },
  // Sax Tenor: presença cantável em 700 Hz–2,2 kHz acima do teclado + corpo quente
  sax: {
    highpass: 100,
    lowpass: 3150,
    maxLowpass: 3950,
    warmth: { hz: 310, q: 0.9, db: 2.6 },
    peak: { hz: 1420, q: 1.15, db: 6.2 },
    breathFreq: 1650,
    breathDur: 0.024,
    level: 1.16,
  },
  // Trombone Tenor: brilho metálico quente até 3,2–3,8 kHz, presença em 800 Hz–1,8 kHz e corpo em 180–350 Hz
  trombone: {
    highpass: 95,
    lowpass: 2950,
    maxLowpass: 3750,
    warmth: { hz: 240, q: 0.85, db: 4.2 },
    peak: { hz: 1250, q: 1.15, db: 5.5 },
    breathFreq: 1200,
    breathDur: 0.026,
    level: 1.18,
  },
};

export function hornArticulationPlan(
  ev: Pick<HornEvent, 'inst' | 'artic' | 'vel'>,
  durSec: number,
  trumpetMode: TrumpetTimbre,
  beatSec = 0.5,
): HornPlan {
  const artic: HornArtic = ev.artic;
  const base = Math.max(0.08, durSec);
  const dur =
    artic === 'staccato' ? Math.min(base * 0.45, 0.19) :
    artic === 'marcato' ? Math.min(base * 0.62, 0.28) :
    base * 0.94;
  const tone = HORN_TONES[ev.inst === 'trumpet' ? trumpetMode : ev.inst];
  const release = artic === 'fall' || artic === 'doit' ? 0.14 : artic === 'staccato' ? 0.055 : 0.12;
  const end = dur + release;

  let detune: Point[] = [{ t: 0, v: 0 }];
  if (artic === 'scoop') detune = [{ t: 0, v: -95 }, { t: Math.min(0.09, dur * 0.35), v: 0 }];
  else if (artic === 'slide') {
    // Glissando / slide longo de vara de trombone chegando suavemente à nota
    detune = [{ t: 0, v: -260 }, { t: Math.min(0.19, dur * 0.48), v: 0 }];
  } else if (artic === 'rip') {
    const s = Math.min(0.12, dur * 0.35) / 3;
    detune = [{ t: 0, v: -900 }, { t: s, v: -500 }, { t: 2 * s, v: -200 }, { t: 3 * s, v: 0 }];
  } else if (artic === 'fall') detune = [{ t: 0, v: 0 }, { t: dur * 0.66, v: 0 }, { t: end, v: -420 }];
  else if (artic === 'doit') detune = [{ t: 0, v: 0 }, { t: dur * 0.7, v: 0 }, { t: end, v: 380 }];

  const velClamped = Math.max(0.1, Math.min(1, ev.vel));
  const velScale = artic === 'ghost' ? 0.34 : artic === 'marcato' ? 1.18 : 1;
  const peak = Math.min(0.42, Math.max(0.02, velClamped * 0.22 * velScale * tone.level));

  // Ataque arredondado no trombone (~52 ms), ágil no trompete (~36 ms)
  const atk =
    artic === 'marcato' || artic === 'staccato'
      ? ev.inst === 'trombone' ? 0.022 : 0.015
      : ev.inst === 'trombone' ? 0.052 : 0.038;

  const gain: Point[] = artic === 'swell'
    ? [
        { t: 0, v: 0 },
        { t: 0.035, v: peak * 0.86 },
        { t: Math.max(0.04, Math.min(0.13, dur * 0.26)), v: peak * 0.36 },
        { t: Math.max(0.14, dur * 0.88), v: peak * 1.08 },
        { t: Math.max(0.15, end), v: 0 },
      ]
    : [
        { t: 0, v: 0 },
        { t: atk, v: peak },
        { t: Math.max(atk, dur - 0.02), v: peak * 0.88 },
        { t: end, v: 0 },
      ];

  // Brass brightness: corte de low-pass proporcional à velocity, abrindo nos primeiros 30–60 ms
  const brightFactor = 0.48 + 0.68 * velClamped * (artic === 'ghost' ? 0.45 : 1);
  const lowpassPeak = Math.min(tone.maxLowpass, tone.lowpass * brightFactor);
  const startRatio = ev.inst === 'trombone' ? 0.36 : 0.42;
  const bloomSec =
    artic === 'marcato' || artic === 'staccato'
      ? 0.032
      : ev.inst === 'trombone'
        ? 0.056
        : ev.inst === 'sax'
          ? 0.046
          : 0.038; // 30–60 ms
  const openAt = Math.min(bloomSec, dur * 0.55);
  const lowpassEnv: Point[] = artic === 'swell'
    ? [
        { t: 0, v: lowpassPeak * startRatio },
        { t: openAt, v: lowpassPeak * 0.78 },
        { t: Math.max(openAt + 0.02, dur * 0.3), v: lowpassPeak * 0.52 },
        { t: Math.max(openAt + 0.04, dur * 0.88), v: Math.min(tone.maxLowpass, lowpassPeak * 1.08) },
        { t: end, v: lowpassPeak * 0.45 },
      ]
    : [
        { t: 0, v: lowpassPeak * startRatio },
        { t: openAt, v: lowpassPeak },
        { t: Math.max(openAt + 0.01, dur * 0.85), v: lowpassPeak * 0.84 },
        { t: end, v: lowpassPeak * 0.45 },
      ];

  // Transiente curto de ar/embocadura (15–30 ms)
  const breathGain = Math.min(0.055, Math.max(0.012, velClamped * (artic === 'ghost' ? 0.018 : 0.042)));
  const breath = {
    dur: tone.breathDur, // 18–26 ms (dentro de 15–30 ms)
    gain: breathGain,
    freq: tone.breathFreq,
    q: ev.inst === 'trombone' ? 1.4 : 2.0,
  };

  // Vibrato tardio leve apenas em notas longas (>= 1.5 tempos)
  const minLongSec = Math.max(0.25, beatSec * 1.5);
  const isLong = base >= minLongSec && artic !== 'staccato' && artic !== 'ghost';
  const vibrato = isLong
    ? {
        hz: ev.inst === 'sax' ? 5.1 : ev.inst === 'trombone' ? 4.9 : 5.4,
        cents: ev.inst === 'trombone' ? 6 : ev.inst === 'sax' ? 9.5 : 8.5,
        delaySec: Math.min(0.32, dur * 0.35),
      }
    : null;

  return {
    dur,
    release,
    detune,
    gain,
    highpass: tone.highpass,
    lowpass: lowpassPeak,
    lowpassEnv,
    warmth: tone.warmth,
    peak: tone.peak,
    breath,
    vibrato,
  };
}
