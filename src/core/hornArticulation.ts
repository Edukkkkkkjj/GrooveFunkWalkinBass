// Plano puro de articulação e timbre dos sopros: o motor só transcreve estes pontos para o Web Audio.
// Inclui validador físico de slide do Trombone (`isValidTromboneSlide`), restrição de `scoop` < E4 no Trompete,
// abafamento transitório low-pass em ghost notes (Sax Tenor), vibrato tardio (`vib_late`, ~5 Hz, ±25 cents a partir
// de 55–60%), DSP de `fp_swell` (ataque nítido -> recuo ~55% em 0.25 tempo -> crescendo), `slide_to` (~100 ms) e `fall`.
import type { HornArtic, HornEvent, HornInst } from '../data/jazzClub';

export type TrumpetTimbre = 'open' | 'harmon' | 'cup';

/** Harmônicos da 1ª posição do Trombone Tenor em B♭ (Bb2, F3, Bb3, D4, F4, Bb4). */
export const TROMBONE_FIRST_POS_HARMONICS = [46, 53, 58, 62, 65, 70] as const;

/** Nota mínima (E4 = MIDI 64) para execução física de `scoop` no Trompete. */
export const TRUMPET_MIN_SCOOP_MIDI = 64;

/**
 * Validador físico de slide contínuo de vara no Trombone Tenor (posições 1..7 na mesma série harmônica):
 * - Slide descendo `d` semitons (`s -> s - d`, `1 <= d <= 4`): válido se existir harmônico `R` na 1ª posição
 *   com `s <= R <= s + 6 - d`.
 * - Slide subindo `u` semitons (`s -> t = s + u`, `1 <= u <= 4`): válido se existir `R` com `t <= R <= t + 6 - u`.
 * - Fora dessa janela (0 semitons, > 4 semitons ou cruzamento de parcial), retorna `false` (usar lip slur limpo).
 */
export function isValidTromboneSlide(midiFrom: number, midiTo: number): boolean {
  const diff = Math.round(midiTo) - Math.round(midiFrom);
  const dist = Math.abs(diff);
  if (dist < 1 || dist > 4) return false;
  if (diff < 0) {
    const s = Math.round(midiFrom);
    const d = dist;
    return TROMBONE_FIRST_POS_HARMONICS.some(R => s <= R && R <= s + 6 - d);
  }
  const t = Math.round(midiTo);
  const u = dist;
  return TROMBONE_FIRST_POS_HARMONICS.some(R => t <= R && R <= t + 6 - u);
}

/** Verifica se `scoop` é fisicamente permitido no Trompete (bloqueado abaixo de E4 / MIDI 64). */
export function isTrumpetScoopAllowed(midi?: number): boolean {
  return midi === undefined || midi >= TRUMPET_MIN_SCOOP_MIDI;
}

/** Ponto de automação: `t` em segundos a partir do ataque. */
export interface Point { t: number; v: number }

export interface HornPlan {
  dur: number;
  release: number;
  /** Articulação efetiva após restrições físicas (ex.: `scoop` < E4 no trompete -> `normal`; `slide_to` inválido -> `normal`). */
  effectiveArtic: HornArtic;
  /** Verdadeiro quando o filtro low-pass aplica abafamento transitório de língua/palheta (ghost note real). */
  ghostMuffled: boolean;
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
  /** Vibrato tardio em notas longas (>= 1.5 tempos). */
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
  ev: Pick<HornEvent, 'inst' | 'artic' | 'vel'> & { midi?: number; slideToMidi?: number },
  durSec: number,
  trumpetMode: TrumpetTimbre,
  beatSec = 0.5,
): HornPlan {
  // Restrições físicas por instrumento antes de montar envelopes DSP
  let artic: HornArtic = ev.artic;
  if (ev.inst === 'trumpet' && artic === 'scoop' && !isTrumpetScoopAllowed(ev.midi)) {
    artic = 'normal';
  }
  if (ev.inst === 'trombone' && artic === 'slide_to') {
    if (ev.midi === undefined || ev.slideToMidi === undefined || !isValidTromboneSlide(ev.midi, ev.slideToMidi)) {
      artic = 'normal'; // salto limpo (lip slur) quando a vara não alcança na mesma série harmônica
    }
  }

  const base = Math.max(0.08, durSec);
  const dur =
    artic === 'staccato' ? Math.min(base * 0.45, 0.22) :
    artic === 'marcato' ? Math.min(base * 0.62, 0.28) :
    artic === 'ghost' ? Math.min(base * 0.58, 0.22) :
    base * 0.94;
  const tone = HORN_TONES[ev.inst === 'trumpet' ? trumpetMode : ev.inst];
  const release = artic === 'fall' || artic === 'doit' ? 0.14 : artic === 'staccato' || artic === 'ghost' ? 0.055 : 0.12;
  const end = dur + release;

  // Ponto de início do `fall`: sustenta pelo menos metade da nota e cai ~4 semitons nos últimos 0.4 tempos
  const fallWindow = Math.min(dur * 0.48, Math.max(0.08, 0.4 * beatSec));
  const fallStart = Math.max(dur * 0.5, dur - fallWindow);

  let detune: Point[] = [{ t: 0, v: 0 }];
  if (artic === 'scoop') {
    if (ev.inst === 'trombone') {
      // Trombone scoop: 2–3 semitons abaixo (-250 cents) em 80–150 ms
      const scoopSec = Math.min(dur * 0.7, Math.max(0.08, Math.min(0.15, dur * 0.35)));
      detune = [{ t: 0, v: -250 }, { t: scoopSec, v: 0 }];
    } else {
      detune = [{ t: 0, v: -95 }, { t: Math.min(0.09, dur * 0.35), v: 0 }];
    }
  } else if (artic === 'slide') {
    // Glissando / slide longo de vara de trombone chegando suavemente à nota
    detune = [{ t: 0, v: -260 }, { t: Math.min(0.19, dur * 0.48), v: 0 }];
  } else if (artic === 'slide_to' && ev.midi !== undefined && ev.slideToMidi !== undefined) {
    // Glide contínuo nos últimos ~100 ms em direção à próxima nota na mesma parcial
    const glideSec = Math.min(0.10, dur * 0.42);
    const semiCents = (ev.slideToMidi - ev.midi) * 100;
    detune = [
      { t: 0, v: 0 },
      { t: Math.max(0.015, dur - glideSec), v: 0 },
      { t: dur, v: semiCents },
    ];
  } else if (artic === 'rip') {
    const s = Math.min(0.12, dur * 0.35) / 3;
    detune = [{ t: 0, v: -900 }, { t: s, v: -500 }, { t: 2 * s, v: -200 }, { t: 3 * s, v: 0 }];
  } else if (artic === 'fall') {
    detune = [
      { t: 0, v: 0 },
      { t: fallStart, v: 0 },
      { t: dur, v: -400 },
      { t: end, v: -420 },
    ];
  } else if (artic === 'doit') {
    detune = [{ t: 0, v: 0 }, { t: dur * 0.7, v: 0 }, { t: end, v: 380 }];
  }

  const velClamped = Math.max(0.1, Math.min(1, ev.vel));
  const velScale = artic === 'ghost' ? 0.42 : artic === 'marcato' ? 1.18 : 1;
  const peak = Math.min(0.42, Math.max(0.02, velClamped * 0.22 * velScale * tone.level));

  // Ataque arredondado no trombone (~52 ms), ágil no trompete (~38 ms)
  const atk =
    artic === 'marcato' || artic === 'staccato'
      ? ev.inst === 'trombone' ? 0.022 : 0.015
      : artic === 'fp_swell'
        ? 0.024
        : ev.inst === 'trombone' ? 0.052 : 0.038;

  // Ponto de recuo do fp_swell: 0.25 tempo após o ataque, recuando para ~55%
  const fpDipAt = Math.min(dur * 0.48, Math.max(atk + 0.02, 0.25 * beatSec));

  const gain: Point[] =
    artic === 'fp_swell'
      ? [
          { t: 0, v: 0 },
          { t: atk, v: peak * 0.94 },
          { t: fpDipAt, v: peak * 0.94 * 0.55 },
          { t: Math.max(fpDipAt + 0.04, dur * 0.9), v: peak * 1.12 },
          { t: Math.max(fpDipAt + 0.06, end), v: 0 },
        ]
      : artic === 'swell'
        ? [
            { t: 0, v: 0 },
            { t: 0.035, v: peak * 0.86 },
            { t: Math.max(0.04, Math.min(0.13, dur * 0.26)), v: peak * 0.36 },
            { t: Math.max(0.14, dur * 0.88), v: peak * 1.08 },
            { t: Math.max(0.15, end), v: 0 },
          ]
        : artic === 'fall'
          ? [
              { t: 0, v: 0 },
              { t: atk, v: peak },
              { t: Math.max(atk + 0.01, fallStart), v: peak * 0.88 },
              { t: dur, v: peak * 0.26 },
              { t: end, v: 0 },
            ]
          : [
              { t: 0, v: 0 },
              { t: atk, v: peak },
              { t: Math.max(atk, dur - 0.02), v: peak * 0.88 },
              { t: end, v: 0 },
            ];

  // Brass brightness: corte de low-pass proporcional à velocity, abrindo nos primeiros 30–60 ms.
  // Em ghost notes (língua abafando a palheta/embocadura), aplica abafamento transitório forte no low-pass.
  const ghostMuffled = artic === 'ghost';
  const brightFactor = 0.48 + 0.68 * velClamped * (ghostMuffled ? 0.5 : 1);
  const ghostCutoffScale = ghostMuffled ? (ev.inst === 'sax' ? 0.38 : 0.46) : 1;
  const lowpassPeak = Math.min(tone.maxLowpass, tone.lowpass * brightFactor * ghostCutoffScale);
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

  const lowpassEnv: Point[] = ghostMuffled
    ? [
        // Abafamento transitório no filtro low-pass: ataque já escuro seguido de fechamento imediato da língua na palheta
        { t: 0, v: Math.max(380, lowpassPeak * 0.58) },
        { t: Math.min(0.022, dur * 0.3), v: lowpassPeak },
        { t: Math.max(0.03, dur * 0.62), v: Math.max(360, lowpassPeak * 0.52) },
        { t: end, v: Math.max(320, lowpassPeak * 0.4) },
      ]
    : artic === 'fp_swell'
      ? [
          { t: 0, v: lowpassPeak * startRatio },
          { t: atk, v: lowpassPeak * 0.86 },
          { t: fpDipAt, v: lowpassPeak * 0.54 },
          { t: Math.max(fpDipAt + 0.04, dur * 0.9), v: Math.min(tone.maxLowpass, lowpassPeak * 1.1) },
          { t: end, v: lowpassPeak * 0.45 },
        ]
      : artic === 'swell'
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
  const breathGain = Math.min(0.055, Math.max(0.012, velClamped * (ghostMuffled ? 0.024 : 0.042)));
  const breath = {
    dur: tone.breathDur, // 18–26 ms (dentro de 15–30 ms)
    gain: breathGain,
    freq: ghostMuffled ? Math.min(1150, tone.breathFreq * 0.65) : tone.breathFreq,
    q: ev.inst === 'trombone' ? 1.4 : 2.0,
  };

  // Vibrato tardio em notas longas (>= 1.5 tempos):
  // - Sax Tenor (`vib_late` ou longa >= 1.5 tempos): entra reto e aplica ~5 Hz, ±25 cents a partir de 55–60% (57%) da duração.
  // - Demais sopros longos: vibrato sutil tardio preservado.
  const minLongSec = Math.max(0.25, beatSec * 1.5);
  const isLong = base >= minLongSec && artic !== 'staccato' && !ghostMuffled;
  const isSaxLateVib = (artic === 'vib_late' && base >= Math.max(0.25, beatSec * 1.25)) || (ev.inst === 'sax' && isLong);
  const vibrato = isSaxLateVib
    ? {
        hz: 5.0,
        cents: 25,
        delaySec: dur * 0.57, // 57% da duração (faixa 55–60%)
      }
    : isLong
      ? {
          hz: ev.inst === 'trombone' ? 4.9 : 5.4,
          cents: ev.inst === 'trombone' ? 6 : 8.5,
          delaySec: Math.min(0.32, dur * 0.35),
        }
      : null;

  return {
    dur,
    release,
    effectiveArtic: artic,
    ghostMuffled,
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
