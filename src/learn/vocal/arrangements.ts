// Arranjos originais de estudo em 4 vozes (Tenor 1, Tenor 2, Barítono, Baixo)
// para o motor "Quarteto Minus-One" + Afinação Justa 7-Limit (4:5:6:7).
// Todas as notas de baixo respeitam C2–E4 por padrão e oferecem variação opcional A1/G1 quando liberada.
import { Meter, PPQ, barTicks } from '../../core/music';
import { HarmonicRole, Temperament, VocalTechnique, enforceBassRange } from '../../core/vocal';
import type { QuartetNoteEvent, QuartetSong } from '../../audio/vocalEngine';

export interface QuartetStep {
  tick: number;
  dur: number;
  chord: string;
  rootMidi: number; // MIDI da fundamental para referência 0,00 cents no 7-Limit JI
  tenor1: number;
  tenor2: number;
  baritone: number;
  bass: number;
  bassExtreme?: number; // nota opcional A1/G1/B1 usada apenas com "extensão gravíssima" ligada
  role: HarmonicRole;
  syllable: string;
  technique?: VocalTechnique;
  note?: string;
}

export interface QuartetArrangement {
  id: string;
  title: string;
  style: 'Barbershop' | 'Jubilee' | 'Hard Gospel' | 'Jazz Vocal';
  bpm: number;
  meter: Meter;
  swing: number;
  bars: number;
  defaultTemperament: Temperament;
  summary: string;
  tip: string;
  steps: QuartetStep[];
}

const Q = PPQ;
const E = PPQ / 2;
const H = PPQ * 2;
const W = PPQ * 4;

export const QUARTET_ARRANGEMENTS: QuartetArrangement[] = [
  {
    id: 'barbershop-tag',
    title: 'Barbershop Tag — Círculo das Quintas (Lock & Ring)',
    style: 'Barbershop',
    bpm: 72,
    meter: { num: 4, den: 4 },
    swing: 0.5,
    bars: 4,
    defaultTemperament: 'ji7',
    summary: 'Progressão clássica de dominantes em círculo das quintas (D7 → G7 → C7 → F → C) com swipe e acorde sétima de barbershop 4:5:6:7.',
    tip: 'Sustente o baixo firme em 0 cents como âncora; alterne 12-TET ↔ Afinação Justa 7-Limit para ouvir os batimentos sumirem e o acorde "travar e soar" (lock & ring).',
    steps: [
      // Compasso 1: D7 (D2, A2, C3, F#3) — 4:5:6:7
      { tick: 0, dur: H, chord: 'D7', rootMidi: 38, bass: 38, baritone: 45, tenor2: 48, tenor1: 54, role: 'T', syllable: 'ah', note: 'Acorde 4:5:6:7 sobre Ré: fundamental em 0 cents.' },
      { tick: H, dur: H, chord: 'D7 (swipe)', rootMidi: 38, bass: 42, baritone: 48, tenor2: 50, tenor1: 57, role: '3ª', syllable: 'oo', note: 'Swipe interno mantendo a tensão de D7.' },
      // Compasso 2: G7 (G2, D3, F3, B3) — opcional G1 (31) com extensão gravíssima
      { tick: W, dur: H, chord: 'G7', rootMidi: 43, bass: 43, bassExtreme: 31, baritone: 50, tenor2: 53, tenor1: 59, role: 'T', syllable: 'ah', note: 'Descida de quinta para G7 (opcional G1 gravíssimo com chave ligada).' },
      { tick: W + H, dur: H, chord: 'G7/B', rootMidi: 43, bass: 47, baritone: 53, tenor2: 55, tenor1: 62, role: '3ª', syllable: 'oh', note: 'Terça maior ajustada −13,69 cents no 7-limit.' },
      // Compasso 3: C7 (C2, G2, Bb2, E3) -> F (F2, C3, F3, A3)
      { tick: 2 * W, dur: H, chord: 'C7', rootMidi: 36, bass: 36, baritone: 43, tenor2: 46, tenor1: 52, role: 'T', syllable: 'dum', note: 'C2 em M1 estável: 7ª harmônica (B♭) cai −31,17 cents para travar.' },
      { tick: 2 * W + H, dur: H, chord: 'F', rootMidi: 41, bass: 41, baritone: 48, tenor2: 53, tenor1: 57, role: 'T', syllable: 'ah', note: 'Resolução quente em Fá maior (5:4 e 3:2 puros).' },
      // Compasso 4: Tag final G7 → C (C2, G2, C3, E3)
      { tick: 3 * W, dur: H, chord: 'G7', rootMidi: 43, bass: 43, baritone: 50, tenor2: 53, tenor1: 59, role: 'T', syllable: 'oo', note: 'Dominante final preparando o anel harmônico.' },
      { tick: 3 * W + H, dur: H, chord: 'C', rootMidi: 36, bass: 36, baritone: 43, tenor2: 48, tenor1: 52, role: 'T', syllable: 'hm', note: 'Tag resolvida em Dó maior (C2 âncora).' },
    ],
  },
  {
    id: 'jubilee-train',
    title: 'Jubilee Motor — Estilo Golden Gate / Jubalaires',
    style: 'Jubilee',
    bpm: 112,
    meter: { num: 4, den: 4 },
    swing: 0.64,
    bars: 4,
    defaultTemperament: 'ji7',
    summary: 'Harmonia fechada com balanço "jump, glide, bounce and swing" e baixo vocal percussivo ("dum", "da-ba", "bop", "pah") funcionando como motor rítmico.',
    tip: 'Deixe as consoantes labiais e dentais ("d", "b", "p") leves e elásticas para dar impulso no 2 e no 4 sem perder a altura exata.',
    steps: [
      // Compasso 1: C
      { tick: 0, dur: Q, chord: 'C', rootMidi: 36, bass: 36, baritone: 48, tenor2: 52, tenor1: 55, role: 'T', syllable: 'dum' },
      { tick: Q, dur: E, chord: 'C', rootMidi: 36, bass: 40, baritone: 48, tenor2: 52, tenor1: 55, role: '3ª', syllable: 'da' },
      { tick: Q + E, dur: E, chord: 'C', rootMidi: 36, bass: 43, baritone: 48, tenor2: 52, tenor1: 55, role: '5ª', syllable: 'ba' },
      { tick: H, dur: Q, chord: 'C', rootMidi: 36, bass: 45, baritone: 52, tenor2: 55, tenor1: 57, role: 'passagem', syllable: 'bop' },
      { tick: H + Q, dur: Q, chord: 'C', rootMidi: 36, bass: 43, baritone: 48, tenor2: 52, tenor1: 55, role: '5ª', syllable: 'pah' },
      // Compasso 2: F
      { tick: W, dur: Q, chord: 'F', rootMidi: 41, bass: 41, baritone: 48, tenor2: 53, tenor1: 57, role: 'T', syllable: 'dum' },
      { tick: W + Q, dur: E, chord: 'F', rootMidi: 41, bass: 45, baritone: 48, tenor2: 53, tenor1: 57, role: '3ª', syllable: 'da' },
      { tick: W + Q + E, dur: E, chord: 'F', rootMidi: 41, bass: 48, baritone: 53, tenor2: 57, tenor1: 60, role: '5ª', syllable: 'ba' },
      { tick: W + H, dur: Q, chord: 'F', rootMidi: 41, bass: 45, baritone: 50, tenor2: 53, tenor1: 57, role: '3ª', syllable: 'bop' },
      { tick: W + H + Q, dur: Q, chord: 'F#dim7', rootMidi: 42, bass: 42, baritone: 48, tenor2: 51, tenor1: 57, role: 'passagem', syllable: 'pah', note: 'Passagem cromática F → F♯ → G típica do Jubilee.' },
      // Compasso 3: C/G → A7
      { tick: 2 * W, dur: Q, chord: 'C/G', rootMidi: 36, bass: 43, baritone: 48, tenor2: 52, tenor1: 55, role: '5ª', syllable: 'dum' },
      { tick: 2 * W + Q, dur: Q, chord: 'C/G', rootMidi: 36, bass: 40, baritone: 48, tenor2: 52, tenor1: 55, role: '3ª', syllable: 'bop' },
      { tick: 2 * W + H, dur: Q, chord: 'A7', rootMidi: 45, bass: 45, bassExtreme: 33, baritone: 49, tenor2: 55, tenor1: 57, role: 'T', syllable: 'dum', note: 'A2 âncora (ou A1 gravíssimo se chave liberada).' },
      { tick: 2 * W + H + Q, dur: Q, chord: 'A7', rootMidi: 45, bass: 43, baritone: 49, tenor2: 55, tenor1: 57, role: '7ª', syllable: 'pah' },
      // Compasso 4: D7 → G7
      { tick: 3 * W, dur: Q, chord: 'D7', rootMidi: 38, bass: 38, baritone: 48, tenor2: 50, tenor1: 54, role: 'T', syllable: 'dum' },
      { tick: 3 * W + Q, dur: Q, chord: 'D7', rootMidi: 38, bass: 42, baritone: 48, tenor2: 50, tenor1: 54, role: '3ª', syllable: 'bop' },
      { tick: 3 * W + H, dur: Q, chord: 'G7', rootMidi: 43, bass: 43, baritone: 50, tenor2: 53, tenor1: 59, role: 'T', syllable: 'dum' },
      { tick: 3 * W + H + Q, dur: Q, chord: 'G7', rootMidi: 43, bass: 38, baritone: 47, tenor2: 53, tenor1: 55, role: '5ª', syllable: 'pah' },
    ],
  },
  {
    id: 'hard-gospel-vamp',
    title: 'Hard Gospel Vamp — Estilo Soul Stirrers / Dixie Hummingbirds',
    style: 'Hard Gospel',
    bpm: 88,
    meter: { num: 4, den: 4 },
    swing: 0.65,
    bars: 4,
    defaultTemperament: 'ji7',
    summary: 'Backing vocal repetindo um riff curto ("vamp vocal") enquanto o baixo forte ancora a harmonia e abre caminho com walk-ups para o solista improvisar.',
    tip: 'No Hard Gospel o baixo segura o chão com firmeza e respira junto ao contratempo (2 e 4); mute o canal Baixo para segurar o quarteto inteiro sozinho!',
    steps: [
      // Compasso 1: G → G/B
      { tick: 0, dur: Q, chord: 'G', rootMidi: 43, bass: 43, bassExtreme: 31, baritone: 47, tenor2: 50, tenor1: 55, role: 'T', syllable: 'hm' },
      { tick: Q, dur: Q, chord: 'G', rootMidi: 43, bass: 43, baritone: 47, tenor2: 50, tenor1: 55, role: 'T', syllable: 'pah' },
      { tick: H, dur: Q, chord: 'G/B', rootMidi: 43, bass: 47, baritone: 50, tenor2: 55, tenor1: 59, role: '3ª', syllable: 'dum' },
      { tick: H + Q, dur: Q, chord: 'G/B', rootMidi: 43, bass: 47, baritone: 50, tenor2: 55, tenor1: 59, role: '3ª', syllable: 'bop' },
      // Compasso 2: C → C#dim7 (walk-up cromático)
      { tick: W, dur: Q, chord: 'C', rootMidi: 48, bass: 48, baritone: 52, tenor2: 55, tenor1: 60, role: 'T', syllable: 'hm' },
      { tick: W + Q, dur: Q, chord: 'C', rootMidi: 48, bass: 48, baritone: 52, tenor2: 55, tenor1: 60, role: 'T', syllable: 'pah' },
      { tick: W + H, dur: H, chord: 'C#dim7', rootMidi: 49, bass: 49, baritone: 52, tenor2: 55, tenor1: 58, role: 'passagem', syllable: 'dum', note: 'Walk-up cromático C → C♯ → D.' },
      // Compasso 3: G/D → E7
      { tick: 2 * W, dur: H, chord: 'G/D', rootMidi: 43, bass: 50, baritone: 55, tenor2: 59, tenor1: 62, role: '5ª', syllable: 'hm' },
      { tick: 2 * W + H, dur: H, chord: 'E7', rootMidi: 40, bass: 40, baritone: 47, tenor2: 50, tenor1: 56, role: 'T', syllable: 'dum' },
      // Compasso 4: Am7 → D7
      { tick: 3 * W, dur: H, chord: 'Am7', rootMidi: 45, bass: 45, bassExtreme: 33, baritone: 48, tenor2: 52, tenor1: 55, role: 'T', syllable: 'hm', note: 'Âncora A2 (ou A1 sub-harmônico com extensão liberada).' },
      { tick: 3 * W + H, dur: Q, chord: 'D7', rootMidi: 38, bass: 38, baritone: 48, tenor2: 50, tenor1: 54, role: 'T', syllable: 'dum' },
      { tick: 3 * W + H + Q, dur: Q, chord: 'D7', rootMidi: 38, bass: 42, baritone: 48, tenor2: 50, tenor1: 54, role: '3ª', syllable: 'bop' },
    ],
  },
  {
    id: 'jazz-quartet-walking',
    title: 'Jazz Vocal de Quarteto — Walking Bass em ii–V–I',
    style: 'Jazz Vocal',
    bpm: 104,
    meter: { num: 4, den: 4 },
    swing: 0.63,
    bars: 4,
    defaultTemperament: '12tet',
    summary: 'Walking bass cantado em semínimas com swing sobre Dm7 – G7 – Cmaj7 – A7 enquanto as 3 vozes superiores sustentam voicings fechados de jazz.',
    tip: 'Cante cada semínima ligada ("dum-dum-dum-bop") apontando o tempo 4 para a próxima fundamental por meio tom.',
    steps: [
      // Compasso 1: Dm7 (D2, F2, A2, Ab2)
      { tick: 0, dur: Q, chord: 'Dm7', rootMidi: 38, bass: 38, baritone: 48, tenor2: 53, tenor1: 57, role: 'T', syllable: 'dum' },
      { tick: Q, dur: Q, chord: 'Dm7', rootMidi: 38, bass: 41, baritone: 48, tenor2: 53, tenor1: 57, role: '3ª', syllable: 'dum' },
      { tick: H, dur: Q, chord: 'Dm7', rootMidi: 38, bass: 45, baritone: 48, tenor2: 53, tenor1: 57, role: '5ª', syllable: 'dum' },
      { tick: H + Q, dur: Q, chord: 'Dm7', rootMidi: 38, bass: 44, baritone: 48, tenor2: 53, tenor1: 57, role: 'passagem', syllable: 'bop', note: 'Aproximação cromática por cima (A♭2 → G2).' },
      // Compasso 2: G7 (G2, F2, E2, D2)
      { tick: W, dur: Q, chord: 'G7', rootMidi: 43, bass: 43, baritone: 47, tenor2: 53, tenor1: 57, role: 'T', syllable: 'dum' },
      { tick: W + Q, dur: Q, chord: 'G7', rootMidi: 43, bass: 41, baritone: 47, tenor2: 53, tenor1: 57, role: '7ª', syllable: 'dum' },
      { tick: W + H, dur: Q, chord: 'G7', rootMidi: 43, bass: 40, baritone: 47, tenor2: 53, tenor1: 57, role: 'passagem', syllable: 'da-ba' },
      { tick: W + H + Q, dur: Q, chord: 'G7', rootMidi: 43, bass: 38, baritone: 47, tenor2: 53, tenor1: 57, role: '5ª', syllable: 'bop' },
      // Compasso 3: Cmaj7 (C2, E2, G2, B2)
      { tick: 2 * W, dur: Q, chord: 'Cmaj7', rootMidi: 36, bass: 36, baritone: 47, tenor2: 52, tenor1: 55, role: 'T', syllable: 'dum' },
      { tick: 2 * W + Q, dur: Q, chord: 'Cmaj7', rootMidi: 36, bass: 40, baritone: 47, tenor2: 52, tenor1: 55, role: '3ª', syllable: 'dum' },
      { tick: 2 * W + H, dur: Q, chord: 'Cmaj7', rootMidi: 36, bass: 43, baritone: 47, tenor2: 52, tenor1: 55, role: '5ª', syllable: 'dum' },
      { tick: 2 * W + H + Q, dur: Q, chord: 'Cmaj7', rootMidi: 36, bass: 47, baritone: 50, tenor2: 52, tenor1: 55, role: '7ª', syllable: 'bop' },
      // Compasso 4: A7 (A2, G2, E2, Eb2 → Dm7) — opcional A1 na cabeça
      { tick: 3 * W, dur: Q, chord: 'A7', rootMidi: 45, bass: 45, bassExtreme: 33, baritone: 49, tenor2: 55, tenor1: 57, role: 'T', syllable: 'dum' },
      { tick: 3 * W + Q, dur: Q, chord: 'A7', rootMidi: 45, bass: 43, baritone: 49, tenor2: 55, tenor1: 57, role: '7ª', syllable: 'dum' },
      { tick: 3 * W + H, dur: Q, chord: 'A7', rootMidi: 45, bass: 40, baritone: 49, tenor2: 55, tenor1: 57, role: '5ª', syllable: 'da-ba' },
      { tick: 3 * W + H + Q, dur: Q, chord: 'A7', rootMidi: 45, bass: 39, baritone: 49, tenor2: 55, tenor1: 57, role: 'passagem', syllable: 'pah', note: 'Aproximação cromática E♭2 → D2 reiniciando o loop.' },
    ],
  },
];

export function effectiveBassMidi(step: QuartetStep, allowExtremeLow: boolean): number {
  const raw = allowExtremeLow && step.bassExtreme !== undefined ? step.bassExtreme : step.bass;
  return enforceBassRange(raw, allowExtremeLow);
}

/** Constrói a música de 4 vozes pronta para o VocalEngine, respeitando velocidade, temperamento e trava de extensão grave. */
export function buildQuartetSong(
  arr: QuartetArrangement,
  opts: { speed: number; temperament: Temperament; allowExtremeLow: boolean },
): QuartetSong {
  const events: QuartetNoteEvent[] = [];
  for (const s of arr.steps) {
    const bassMidi = effectiveBassMidi(s, opts.allowExtremeLow);
    const rootMidi = s.rootMidi;
    events.push(
      { tick: s.tick, dur: s.dur, voice: 'tenor1', midi: s.tenor1, rootMidi, vel: 0.78 },
      { tick: s.tick, dur: s.dur, voice: 'tenor2', midi: s.tenor2, rootMidi, vel: 0.85 },
      { tick: s.tick, dur: s.dur, voice: 'baritone', midi: s.baritone, rootMidi, vel: 0.8 },
      { tick: s.tick, dur: s.dur, voice: 'bass', midi: bassMidi, rootMidi, vel: 0.96, syllable: s.syllable },
    );
  }
  return {
    events,
    meter: arr.meter,
    bpm: Math.max(36, Math.round(arr.bpm * opts.speed)),
    swing: arr.swing,
    totalTicks: arr.bars * barTicks(arr.meter),
    temperament: opts.temperament,
  };
}
