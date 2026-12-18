// Laboratório didático de Black Gospel, Worship e Corinho de Fogo:
// - Comparativo "Quadrado vs. Redondo vs. Balanço Brasileiro (síncope reta)"
// - Exercício de "Troca de Subdivisão" em tempo real sobre a mesma progressão/hino base
//   (Reto marcha → Gospel Shuffle tercina → Balada 12/8 lenta), alimentando o engine/Scheduler único
// - Demonstrações das ferramentas transversais de culto: Vamp, Chamada e Resposta, Walk-ups e Step Up (+½ tom via V7)
import { Meter, PPQ, barTicks } from './music';
import type { Ev, Song } from '../audio/engine';
import type { RhythmFeel } from './rhythms';

export type SubdivisionFeel = 'reto' | 'shuffle' | 'gospel128';
export type WorshipToolId = 'vamp' | 'chamada-resposta' | 'walk-ups' | 'step-up';

export interface FeelConceptCard {
  id: RhythmFeel;
  title: string;
  badge: string;
  meterLabel: string;
  rhythmId: string;
  summary: string;
  examples: string;
  gridLabels: string[];
  accentIndices: number[];
}

export const FEEL_CONCEPTS: FeelConceptCard[] = [
  {
    id: 'quadrado',
    title: 'Quadrado (Reto)',
    badge: 'Subdivisão binária exata · 50 / 50',
    meterLabel: '4/4 em colcheias retas',
    rhythmId: 'worship-reto',
    summary: 'Cada tempo se divide em duas partes rigorosamente iguais (1 e 2 e 3 e 4 e), sem swing. Pulso firme, previsível e direto.',
    examples: 'Worship contemporâneo (“parede preta” com click firme) e Hino da Harpa tocado em marcha.',
    gridLabels: ['1', 'e', '2', 'e', '3', 'e', '4', 'e'],
    accentIndices: [0, 2, 4, 6],
  },
  {
    id: 'redondo',
    title: 'Redondo (Tercinado / Swingado)',
    badge: 'Subdivisão em 3 · base do Black Gospel',
    meterLabel: '12/8 · Shuffle · 16ths swingadas',
    rhythmId: 'gospel-shuffle',
    summary: 'O tempo gira em três partes (1-la-li · 2-la-li) ou desloca a subdivisão fraca ("tum-ta"). A caixa e as palmas abraçam o 2 e o 4.',
    examples: 'Gospel Tradicional (Dorsey), Gospel Shuffle, Balada Gospel 12/8, Shout e Gospel Contemporâneo.',
    gridLabels: ['1', 'la', 'li', '2', 'la', 'li', '3', 'la', 'li', '4', 'la', 'li'],
    accentIndices: [0, 3, 6, 9],
  },
  {
    id: 'sincope-br',
    title: 'Balanço Brasileiro (Síncope Reta)',
    badge: 'NÃO é tercina · balanço pela síncope',
    meterLabel: '2/4 em semicolcheias sincopadas',
    rhythmId: 'corinho-de-fogo',
    summary: 'A grade continua reta (4 semicolcheias por tempo), mas os acentos caem fora da cabeça do pulso ("1 · · a · e ·"). O gingado nasce da síncope, não da tercina.',
    examples: 'Corinho de Fogo (AD / Brasil), Baião, Forró e Samba com pandeiro de nylon.',
    gridLabels: ['1', 'i', 'e', 'a', '2', 'i', 'e', 'a'],
    accentIndices: [0, 3, 6],
  },
];

export interface SubdivisionModeSpec {
  id: SubdivisionFeel;
  label: string;
  feelTag: 'Quadrado' | 'Redondo';
  meter: Meter;
  baseBpm: number;
  swing: number;
  summary: string;
  countHint: string;
}

export const SUBDIVISION_MODES: Record<SubdivisionFeel, SubdivisionModeSpec> = {
  reto: {
    id: 'reto',
    label: '1. Reto (Marcha / Quadrado)',
    feelTag: 'Quadrado',
    meter: { num: 4, den: 4 },
    baseBpm: 84,
    swing: 0.5,
    summary: 'Mesma progressão de hino (C | F | C/E | G7) tocada em 4/4 reto: colcheias iguais, sensação de marcha / worship quadrado.',
    countHint: '1 e · 2 e · 3 e · 4 e (colcheias iguais)',
  },
  shuffle: {
    id: 'shuffle',
    label: '2. Gospel Shuffle (Tercina / Redondo)',
    feelTag: 'Redondo',
    meter: { num: 4, den: 4 },
    baseBpm: 84,
    swing: 0.667,
    summary: 'Mesmo andamento e mesmos acordes, mas agora as colcheias balançam em tercina ("tum-ta") e pandeiro + caixa apoiam o 2 e o 4.',
    countHint: '1 — li · 2 — li · 3 — li · 4 — li (longa-curta)',
  },
  gospel128: {
    id: 'gospel128',
    label: '3. Balada Gospel 12/8 (Redondo Lento)',
    feelTag: 'Redondo',
    meter: { num: 12, den: 8 },
    baseBpm: 66,
    swing: 0.5,
    summary: 'A mesma harmonia aberta em 12/8 (4 tempos de 3 colcheias): caixa nas colcheias 4 e 10 (tempos 2 e 4) e walk-up do baixo levando ao próximo acorde.',
    countHint: '1-e-a · 2-e-a (caixa) · 3-e-a · 4-e-a (caixa)',
  },
};

// Progressão de hino base compartilhada pelos 3 modos: C | F | C/E | G7
const HYMN_BARS = [
  { chord: 'C', bass: 36, walkUp: [36, 38, 40], keys: [60, 64, 67] },       // C2 -> D2 -> E2 -> F2
  { chord: 'F', bass: 41, walkUp: [41, 43, 41], keys: [60, 65, 69] },       // F2 -> G2 -> F2 -> E2
  { chord: 'C/E', bass: 40, walkUp: [40, 41, 42], keys: [60, 64, 67] },     // E2 -> F2 -> F#2 -> G2
  { chord: 'G7', bass: 43, walkUp: [43, 41, 38], keys: [59, 62, 65, 67] },  // G2 -> F2 -> D2 -> C2
];

/** Constrói a música completa (samples reais CC0 de bateria + piano + baixo cello) para o exercício de Troca de Subdivisão. */
export function buildSubdivisionSong(feel: SubdivisionFeel, speed = 1): Song {
  const spec = SUBDIVISION_MODES[feel];
  const bar = barTicks(spec.meter);
  const events: Ev[] = [];

  HYMN_BARS.forEach((b, bi) => {
    const t0 = bi * bar;
    if (feel === 'gospel128') {
      // 12/8: 12 colcheias por compasso (240 ticks cada = 2880 ticks por compasso)
      const eighth = PPQ / 2; // 240
      // Piano em blocos redondos no 1, 4, 7, 10 (cada pulso composto = 720 ticks)
      for (const beat of [0, 3, 6, 9]) {
        for (const m of b.keys) events.push({ tick: t0 + beat * eighth, kind: 'key', midi: m, dur: eighth * 2.7, vel: beat === 0 ? 0.72 : 0.56 });
      }
      // Baixo com walk-up na segunda metade do compasso
      events.push({ tick: t0, kind: 'bass', midi: b.bass, dur: eighth * 5.5, vel: 0.9, artic: 'normal' });
      events.push({ tick: t0 + 6 * eighth, kind: 'bass', midi: b.walkUp[0], dur: eighth * 2.8, vel: 0.82, artic: 'normal' });
      events.push({ tick: t0 + 9 * eighth, kind: 'bass', midi: b.walkUp[1], dur: eighth * 1.9, vel: 0.82, artic: 'normal' });
      events.push({ tick: t0 + 11 * eighth, kind: 'bass', midi: b.walkUp[2], dur: eighth * 0.95, vel: 0.86, artic: 'normal' });
      // Bateria 12/8: ride em todas as 12 colcheias, kick em 1 e 7, caixa + pandeiro em 4 e 10 (tempos 2 e 4)
      for (let e = 0; e < 12; e++) {
        events.push({ tick: t0 + e * eighth, kind: 'drum', drum: 'ride', vel: e % 3 === 0 ? 0.78 : 0.36 });
      }
      events.push({ tick: t0, kind: 'drum', drum: 'kick', vel: 0.95 });
      events.push({ tick: t0 + 6 * eighth, kind: 'drum', drum: 'kick', vel: 0.85 });
      events.push({ tick: t0 + 11 * eighth, kind: 'drum', drum: 'kick', vel: 0.45 });
      events.push({ tick: t0 + 3 * eighth, kind: 'drum', drum: 'snare', vel: 0.9 });
      events.push({ tick: t0 + 9 * eighth, kind: 'drum', drum: 'snare', vel: 0.92 });
      events.push({ tick: t0 + 3 * eighth, kind: 'drum', drum: 'pandeiro', vel: 0.7 });
      events.push({ tick: t0 + 9 * eighth, kind: 'drum', drum: 'pandeiro', vel: 0.72 });
    } else {
      // 4/4 (Reto ou Gospel Shuffle via spec.swing)
      const q = PPQ;
      const e = PPQ / 2;
      // Acordes de piano
      for (const beat of [0, 1, 2, 3]) {
        for (const m of b.keys) {
          events.push({ tick: t0 + beat * q, kind: 'key', midi: m, dur: q * 0.88, vel: beat % 2 === 1 ? 0.72 : 0.58 });
        }
      }
      // Baixo (reto em semínimas/colcheias iguais; no shuffle o mesmo padrão ganha o "tum-ta" via swing=0.667)
      events.push({ tick: t0, kind: 'bass', midi: b.bass, dur: q * 1.4, vel: 0.9, artic: 'normal' });
      events.push({ tick: t0 + q + e, kind: 'bass', midi: b.bass, dur: e * 0.9, vel: 0.76, artic: 'normal' });
      events.push({ tick: t0 + 2 * q, kind: 'bass', midi: b.walkUp[1], dur: q * 0.92, vel: 0.84, artic: 'normal' });
      events.push({ tick: t0 + 3 * q, kind: 'bass', midi: b.walkUp[2], dur: q * 0.92, vel: 0.86, artic: 'normal' });
      // Bateria (samples CC0)
      for (let s = 0; s < 8; s++) {
        events.push({
          tick: t0 + s * e,
          kind: 'drum',
          drum: feel === 'shuffle' ? 'ride' : 'hat',
          vel: s % 2 === 0 ? 0.78 : feel === 'shuffle' ? 0.58 : 0.52,
        });
      }
      events.push({ tick: t0, kind: 'drum', drum: 'kick', vel: 0.95 });
      events.push({ tick: t0 + 2 * q, kind: 'drum', drum: 'kick', vel: 0.86 });
      if (feel === 'shuffle') {
        events.push({ tick: t0 + q + e, kind: 'drum', drum: 'kick', vel: 0.42 });
        events.push({ tick: t0 + 3 * q + e, kind: 'drum', drum: 'kick', vel: 0.46 });
        events.push({ tick: t0 + q, kind: 'drum', drum: 'pandeiro', vel: 0.76 });
        events.push({ tick: t0 + 3 * q, kind: 'drum', drum: 'pandeiro', vel: 0.78 });
      }
      events.push({ tick: t0 + q, kind: 'drum', drum: 'snare', vel: 0.9 });
      events.push({ tick: t0 + 3 * q, kind: 'drum', drum: 'snare', vel: 0.92 });
    }
  });

  events.sort((a, b) => a.tick - b.tick);
  return {
    events,
    meter: spec.meter,
    bpm: Math.max(28, Math.round(spec.baseBpm * speed)),
    swing: spec.swing,
    totalTicks: HYMN_BARS.length * bar,
    cello: 'cello',
    keys: 'piano',
  };
}

// ---------- Ferramentas Transversais de Culto ----------

export interface WorshipToolDemo {
  id: WorshipToolId;
  title: string;
  tag: string;
  description: string;
  chordsLabel: string;
  buildSong: (speed?: number) => Song;
}

const M44: Meter = { num: 4, den: 4 };

function simpleGrooveDrums(barStart: number, swingFeel = true): Ev[] {
  const q = PPQ, e = PPQ / 2;
  const out: Ev[] = [];
  for (let s = 0; s < 8; s++) out.push({ tick: barStart + s * e, kind: 'drum', drum: swingFeel ? 'ride' : 'hat', vel: s % 2 === 0 ? 0.72 : 0.46 });
  out.push(
    { tick: barStart, kind: 'drum', drum: 'kick', vel: 0.92 },
    { tick: barStart + q, kind: 'drum', drum: 'snare', vel: 0.88 },
    { tick: barStart + q, kind: 'drum', drum: 'pandeiro', vel: 0.66 },
    { tick: barStart + 2 * q, kind: 'drum', drum: 'kick', vel: 0.84 },
    { tick: barStart + 3 * q, kind: 'drum', drum: 'snare', vel: 0.9 },
    { tick: barStart + 3 * q, kind: 'drum', drum: 'pandeiro', vel: 0.68 },
  );
  return out;
}

export const WORSHIP_TOOLS: WorshipToolDemo[] = [
  {
    id: 'vamp',
    title: 'Vamp (Loop de 2–4 compassos)',
    tag: 'Loop contínuo',
    chordsLabel: 'G | G/B | C | D7',
    description: 'Ciclo harmônico curto repetido em loop enquanto o dirigente ministra, o coral entra em camadas e a intensidade sobe sem trocar de seção.',
    buildSong: (speed = 1) => {
      const bars = [
        { bass: 43, keys: [59, 62, 67] },
        { bass: 47, keys: [59, 62, 67] },
        { bass: 48, keys: [60, 64, 67] },
        { bass: 38, keys: [60, 62, 66, 69] },
      ];
      const bar = barTicks(M44);
      const events: Ev[] = [];
      bars.forEach((b, i) => {
        const t0 = i * bar;
        events.push(...simpleGrooveDrums(t0, true));
        for (const m of b.keys) {
          events.push({ tick: t0, kind: 'key', midi: m, dur: PPQ * 1.8, vel: 0.66 });
          events.push({ tick: t0 + PPQ * 2, kind: 'key', midi: m, dur: PPQ * 1.8, vel: 0.62 });
        }
        events.push({ tick: t0, kind: 'bass', midi: b.bass, dur: PPQ * 1.5, vel: 0.92, artic: 'normal' });
        events.push({ tick: t0 + PPQ * 2, kind: 'bass', midi: b.bass, dur: PPQ * 1.4, vel: 0.86, artic: 'normal' });
        events.push({ tick: t0 + PPQ * 3.5, kind: 'bass', midi: b.bass + 1, dur: PPQ * 0.45, vel: 0.78, artic: 'normal' });
      });
      events.sort((a, b) => a.tick - b.tick);
      return { events, meter: M44, bpm: Math.round(92 * speed), swing: 0.63, totalTicks: 4 * bar, cello: 'cello', keys: 'piano' };
    },
  },
  {
    id: 'chamada-resposta',
    title: 'Chamada e Resposta (Call & Response)',
    tag: 'Diálogo musical',
    chordsLabel: 'Solo (C) → Resposta cheia (F – G7 – C)',
    description: 'Frase curta puxada pelo solista/baixo (compassos 1 e 3) respondida imediatamente pelo coro/harmonia cheia (compassos 2 e 4).',
    buildSong: (speed = 1) => {
      const bar = barTicks(M44);
      const events: Ev[] = [];
      // Compasso 1: Chamada (solo linha expressiva + palmas leves)
      events.push(
        { tick: 0, kind: 'bass', midi: 48, dur: PPQ * 0.9, vel: 0.9, artic: 'normal' },
        { tick: PPQ, kind: 'bass', midi: 51, dur: PPQ * 0.9, vel: 0.88, artic: 'normal' },
        { tick: PPQ * 2, kind: 'bass', midi: 52, dur: PPQ * 1.5, vel: 0.94, artic: 'acento' },
        { tick: PPQ, kind: 'drum', drum: 'pandeiro', vel: 0.55 },
        { tick: PPQ * 3, kind: 'drum', drum: 'pandeiro', vel: 0.55 },
      );
      // Compasso 2: Resposta cheia (F -> G7)
      events.push(...simpleGrooveDrums(bar, true));
      for (const m of [60, 65, 69]) events.push({ tick: bar, kind: 'key', midi: m, dur: PPQ * 1.8, vel: 0.72 });
      for (const m of [59, 62, 65, 67]) events.push({ tick: bar + PPQ * 2, kind: 'key', midi: m, dur: PPQ * 1.8, vel: 0.72 });
      events.push(
        { tick: bar, kind: 'bass', midi: 41, dur: PPQ * 1.9, vel: 0.9, artic: 'normal' },
        { tick: bar + PPQ * 2, kind: 'bass', midi: 43, dur: PPQ * 1.9, vel: 0.9, artic: 'normal' },
      );
      // Compasso 3: 2ª Chamada
      const b2 = 2 * bar;
      events.push(
        { tick: b2, kind: 'bass', midi: 55, dur: PPQ * 0.9, vel: 0.9, artic: 'normal' },
        { tick: b2 + PPQ, kind: 'bass', midi: 52, dur: PPQ * 0.9, vel: 0.88, artic: 'normal' },
        { tick: b2 + PPQ * 2, kind: 'bass', midi: 48, dur: PPQ * 1.5, vel: 0.92, artic: 'acento' },
        { tick: b2 + PPQ, kind: 'drum', drum: 'pandeiro', vel: 0.55 },
        { tick: b2 + PPQ * 3, kind: 'drum', drum: 'pandeiro', vel: 0.55 },
      );
      // Compasso 4: Resposta resolvida em C
      const b3 = 3 * bar;
      events.push(...simpleGrooveDrums(b3, true));
      for (const m of [60, 64, 67, 72]) events.push({ tick: b3, kind: 'key', midi: m, dur: PPQ * 3.6, vel: 0.74 });
      events.push({ tick: b3, kind: 'bass', midi: 36, dur: PPQ * 3.6, vel: 0.94, artic: 'normal' });
      events.sort((a, b) => a.tick - b.tick);
      return { events, meter: M44, bpm: Math.round(84 * speed), swing: 0.65, totalTicks: 4 * bar, cello: 'cello', keys: 'piano' };
    },
  },
  {
    id: 'walk-ups',
    title: 'Walk-ups de Baixo (Diatônico e Cromático)',
    tag: 'Condução gospel',
    chordsLabel: 'C → D → E → F | F → F♯ → G → C',
    description: 'Escadinhas ascendentes no baixo que conectam o I ao IV (diatônico C–D–E–F) e o IV ao V (cromático F–F♯–G), marca registrada do black gospel.',
    buildSong: (speed = 1) => {
      const bar = barTicks(M44);
      const events: Ev[] = [];
      // Compasso 1: C caminhando C2 -> D2 -> E2 -> F2
      events.push(...simpleGrooveDrums(0, true));
      for (const m of [60, 64, 67]) events.push({ tick: 0, kind: 'key', midi: m, dur: PPQ * 3.6, vel: 0.66 });
      [36, 38, 40, 41].forEach((m, i) => events.push({ tick: i * PPQ, kind: 'bass', midi: m, dur: PPQ * 0.92, vel: i === 0 ? 0.94 : 0.85, artic: 'normal' }));
      // Compasso 2: F caminhando F2 -> F#2 -> G2 -> G2
      events.push(...simpleGrooveDrums(bar, true));
      for (const m of [60, 65, 69]) events.push({ tick: bar, kind: 'key', midi: m, dur: PPQ * 1.8, vel: 0.68 });
      for (const m of [60, 63, 66, 69]) events.push({ tick: bar + PPQ * 2, kind: 'key', midi: m, dur: PPQ * 1.8, vel: 0.68 }); // F#dim7
      [41, 41, 42, 43].forEach((m, i) => events.push({ tick: bar + i * PPQ, kind: 'bass', midi: m, dur: PPQ * 0.92, vel: 0.88, artic: 'normal' }));
      // Compasso 3: G7 descendo/preparando C
      const b2 = 2 * bar;
      events.push(...simpleGrooveDrums(b2, true));
      for (const m of [59, 62, 65, 67]) events.push({ tick: b2, kind: 'key', midi: m, dur: PPQ * 3.6, vel: 0.68 });
      [43, 45, 47, 48].forEach((m, i) => events.push({ tick: b2 + i * PPQ, kind: 'bass', midi: m, dur: PPQ * 0.92, vel: 0.88, artic: 'normal' }));
      // Compasso 4: C firme
      const b3 = 3 * bar;
      events.push(...simpleGrooveDrums(b3, true));
      for (const m of [60, 64, 67]) events.push({ tick: b3, kind: 'key', midi: m, dur: PPQ * 3.6, vel: 0.72 });
      events.push({ tick: b3, kind: 'bass', midi: 36, dur: PPQ * 3.6, vel: 0.95, artic: 'normal' });
      events.sort((a, b) => a.tick - b.tick);
      return { events, meter: M44, bpm: Math.round(88 * speed), swing: 0.64, totalTicks: 4 * bar, cello: 'cello', keys: 'piano' };
    },
  },
  {
    id: 'step-up',
    title: 'Modulação de Meio Tom (Step Up via V7)',
    tag: '+½ tom · Clímax',
    chordsLabel: 'C | F – G7 | C → A♭7 (V7 de D♭!) | D♭ | G♭ – A♭7 | D♭',
    description: 'Eleva a música meio tom acima (C → D♭) usando o acorde dominante da NOVA tonalidade (A♭7) como trampolim — clássico do gospel, shout e corinho de fogo.',
    buildSong: (speed = 1) => {
      const bar = barTicks(M44);
      const events: Ev[] = [];
      const chordBars: { bass: number; keys: number[]; bass2?: number; keys2?: number[] }[] = [
        // Compasso 1: C
        { bass: 36, keys: [60, 64, 67] },
        // Compasso 2: F | G7
        { bass: 41, keys: [60, 65, 69], bass2: 43, keys2: [59, 62, 65, 67] },
        // Compasso 3: C | Ab7 (V7 da nova tonalidade Db!)
        { bass: 36, keys: [60, 64, 67], bass2: 44, keys2: [60, 63, 66, 68] },
        // Compasso 4: Db (meio tom acima!)
        { bass: 37, keys: [61, 65, 68] },
        // Compasso 5: Gb | Ab7
        { bass: 42, keys: [61, 66, 70], bass2: 44, keys2: [60, 63, 66, 68] },
        // Compasso 6: Db
        { bass: 37, keys: [61, 65, 68, 73] },
      ];
      chordBars.forEach((b, i) => {
        const t0 = i * bar;
        events.push(...simpleGrooveDrums(t0, true));
        if (i === 3) events.push({ tick: t0, kind: 'drum', drum: 'crash', vel: 0.85 }); // prato marcando o step up!
        if (b.bass2 && b.keys2) {
          for (const m of b.keys) events.push({ tick: t0, kind: 'key', midi: m, dur: PPQ * 1.85, vel: 0.7 });
          for (const m of b.keys2) events.push({ tick: t0 + PPQ * 2, kind: 'key', midi: m, dur: PPQ * 1.85, vel: 0.78 });
          events.push({ tick: t0, kind: 'bass', midi: b.bass, dur: PPQ * 1.9, vel: 0.9, artic: 'normal' });
          events.push({ tick: t0 + PPQ * 2, kind: 'bass', midi: b.bass2, dur: PPQ * 1.9, vel: 0.94, artic: 'acento' });
        } else {
          for (const m of b.keys) events.push({ tick: t0, kind: 'key', midi: m, dur: PPQ * 3.6, vel: 0.72 });
          events.push({ tick: t0, kind: 'bass', midi: b.bass, dur: PPQ * 3.6, vel: 0.94, artic: 'normal' });
        }
      });
      events.sort((a, b) => a.tick - b.tick);
      return { events, meter: M44, bpm: Math.round(96 * speed), swing: 0.64, totalTicks: 6 * bar, cello: 'cello', keys: 'piano' };
    },
  },
];
