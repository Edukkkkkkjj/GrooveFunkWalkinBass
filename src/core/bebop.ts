// Núcleo de Bebop Instrumental para violoncelo (C2–G2–D3–A3):
// - 5 escalas bebop de 8 notas (notas do acorde sempre nas cabeças dos tempos em colcheias)
// - Contorno clássico (subir em arpejo, descer pela escala bebop)
// - Targeting, aproximações cromáticas e Enclosures (Rotações)
// - Progressões ii–V–I e turnarounds em tonalidades ergonômicas (C, G, D, F)
// Toda nota e digitação é validada por src/core/music.ts e src/core/cello.ts (extensão 1-2-4).
import { Spelled, interval, parseKey, parseSpelled, pcOf, pitchName, prefersFlats, romanToChord, spellPc } from './music';
import { Fingering, chooseFingering, frameHand, playable } from './cello';

export type BebopScaleKind =
  | 'dominante'
  | 'maior'
  | 'dorica'
  | 'menor-melodica'
  | 'menor-harmonica';

export type BebopKey = 'C' | 'G' | 'D' | 'F';
export const BEBOP_KEYS: BebopKey[] = ['C', 'G', 'D', 'F'];

export interface BebopScaleSpec {
  id: BebopScaleKind;
  name: string;
  aka?: string;
  chordQuality: string;
  formula: string;
  /** [grau escrito, semitons acima da fundamental, deslocamento diatônico aproximado, pertence ao acorde base] */
  steps: readonly { degree: string; semis: number; isChordTone: boolean; isPassing?: boolean }[];
  why: string;
}

export const BEBOP_SCALES: Record<BebopScaleKind, BebopScaleSpec> = {
  dominante: {
    id: 'dominante',
    name: 'Bebop Dominante',
    chordQuality: '7',
    formula: '1 – 2 – 3 – 4 – 5 – 6 – ♭7 – 7',
    steps: [
      { degree: '1', semis: 0, isChordTone: true },
      { degree: '2', semis: 2, isChordTone: false },
      { degree: '3', semis: 4, isChordTone: true },
      { degree: '4', semis: 5, isChordTone: false },
      { degree: '5', semis: 7, isChordTone: true },
      { degree: '6', semis: 9, isChordTone: false },
      { degree: 'b7', semis: 10, isChordTone: true },
      { degree: '7', semis: 11, isChordTone: false, isPassing: true },
    ],
    why: 'Adiciona a 7ª maior de passagem entre ♭7 e 8: assim, em colcheias descendentes a partir de qualquer nota do acorde dominante (1, 3, 5, ♭7), todas as notas do acorde caem sempre nas cabeças dos tempos.',
  },
  maior: {
    id: 'maior',
    name: 'Bebop Maior',
    aka: 'Barry Harris Major 6th Diminished',
    chordQuality: 'maj7 / 6',
    formula: '1 – 2 – 3 – 4 – 5 – ♯5 – 6 – 7',
    steps: [
      { degree: '1', semis: 0, isChordTone: true },
      { degree: '2', semis: 2, isChordTone: false },
      { degree: '3', semis: 4, isChordTone: true },
      { degree: '4', semis: 5, isChordTone: false },
      { degree: '5', semis: 7, isChordTone: true },
      { degree: '#5', semis: 8, isChordTone: false, isPassing: true },
      { degree: '6', semis: 9, isChordTone: true },
      { degree: '7', semis: 11, isChordTone: false },
    ],
    why: 'Une o acorde maior com sexta (1–3–5–6) ao diminuto de passagem (2–4–♯5–7): a nota cromática ♯5 (ou ♭6) mantém 1, 3, 5 e 6 alinhados aos tempos fortes.',
  },
  dorica: {
    id: 'dorica',
    name: 'Bebop Dórica',
    chordQuality: 'm7',
    formula: '1 – 2 – ♭3 – 3 – 4 – 5 – 6 – ♭7',
    steps: [
      { degree: '1', semis: 0, isChordTone: true },
      { degree: '2', semis: 2, isChordTone: false },
      { degree: 'b3', semis: 3, isChordTone: true },
      { degree: '3', semis: 4, isChordTone: false, isPassing: true },
      { degree: '4', semis: 5, isChordTone: false },
      { degree: '5', semis: 7, isChordTone: true },
      { degree: '6', semis: 9, isChordTone: false },
      { degree: 'b7', semis: 10, isChordTone: true },
    ],
    why: 'Insere a 3ª maior de passagem entre ♭3 e 4 sobre o acorde ii7 (m7), conectando perfeitamente o ii7 ao V7 na cadência ii–V–I.',
  },
  'menor-melodica': {
    id: 'menor-melodica',
    name: 'Bebop Menor Melódica',
    chordQuality: 'm(maj7) / m6',
    formula: '1 – 2 – ♭3 – 4 – 5 – ♯5 – 6 – 7',
    steps: [
      { degree: '1', semis: 0, isChordTone: true },
      { degree: '2', semis: 2, isChordTone: false },
      { degree: 'b3', semis: 3, isChordTone: true },
      { degree: '4', semis: 5, isChordTone: false },
      { degree: '5', semis: 7, isChordTone: true },
      { degree: '#5', semis: 8, isChordTone: false, isPassing: true },
      { degree: '6', semis: 9, isChordTone: true },
      { degree: '7', semis: 11, isChordTone: false },
    ],
    why: 'Versão menor da escala 6th Diminished (1–♭3–5–6 nos tempos fortes), com ♯5/♭6 como passagem cromática entre a 5ª e a 6ª.',
  },
  'menor-harmonica': {
    id: 'menor-harmonica',
    name: 'Bebop Menor Harmônica',
    chordQuality: 'm(maj7) / V7(b9)',
    formula: '1 – 2 – ♭3 – 4 – 5 – ♭6 – ♭7 – 7',
    steps: [
      { degree: '1', semis: 0, isChordTone: true },
      { degree: '2', semis: 2, isChordTone: false },
      { degree: 'b3', semis: 3, isChordTone: true },
      { degree: '4', semis: 5, isChordTone: false },
      { degree: '5', semis: 7, isChordTone: true },
      { degree: 'b6', semis: 8, isChordTone: false },
      { degree: 'b7', semis: 10, isChordTone: true, isPassing: true },
      { degree: '7', semis: 11, isChordTone: false },
    ],
    why: 'Preenche o salto de 2ª aumentada entre ♭6 e 7 acrescentando a ♭7 de passagem, mantendo a condução fluida em colcheias sobre cadências menores.',
  },
};

export interface BebopNote {
  midi: number;
  name: string; // altura científica (ex.: F#2, Bb2)
  degree: string;
  isChordTone: boolean;
  isPassing: boolean;
  onDownbeat: boolean;
  fingering: Fingering;
  role?: string;
}

const ERGONOMIC_ROOT_MIDI: Record<string, number> = {
  C: 36, // C2
  D: 38, // D2 (exercita extensão 1-2-4 em F#2 e C#3)
  E: 40, // E2
  F: 41, // F2
  G: 43, // G2
  A: 45, // A2
  Bb: 46, // Bb2
  B: 47, // B2
};

function rootMidiFor(root: string, octave?: number): number {
  if (octave !== undefined) {
    const sp = parseSpelled(root)!;
    return (octave + 1) * 12 + pcOf(sp);
  }
  if (ERGONOMIC_ROOT_MIDI[root] !== undefined) return ERGONOMIC_ROOT_MIDI[root];
  const sp = parseSpelled(root)!;
  const pc = pcOf(sp);
  return 36 + pc;
}

function spellNote(root: Spelled, midi: number, degree: string, flatKey: boolean): Spelled {
  // Grafia musical coerente com o grau bebop e a armadura da tonalidade
  const degMap: Record<string, [number, number]> = {
    '1': [0, 0], '2': [1, 2], b3: [2, 3], '3': [2, 4], '4': [3, 5],
    '5': [4, 7], '#5': [4, 8], b6: [5, 8], '6': [5, 9], b7: [6, 10], '7': [6, 11], '8': [0, 12],
  };
  const d = degMap[degree];
  if (d) {
    const candidate = interval(root, d[0], d[1]);
    if (Math.abs(candidate.alter) <= 1) return candidate;
  }
  return spellPc(midi, flatKey || degree.startsWith('b'));
}

function applyCelloFingerings(raw: Omit<BebopNote, 'fingering'>[]): BebopNote[] {
  const chosen: Fingering[] = [];
  let prev: Fingering | undefined;
  for (const n of raw) {
    if (!playable(n.midi)) throw new Error(`Nota fora da tessitura do violoncelo: ${n.name} (${n.midi})`);
    const f = chooseFingering(n.midi, prev);
    if (!f) throw new Error(`Sem digitação válida no violoncelo para ${n.name}`);
    chosen.push(f);
    prev = f;
  }
  const framed = frameHand(chosen);
  return raw.map((n, i) => ({ ...n, fingering: framed[i] }));
}

/** Constrói a escala bebop de 8 notas (ou 9 fechando na oitava) com digitação validada pelo cello.ts. */
export function buildBebopScale(
  root: string,
  kind: BebopScaleKind,
  opts: { descending?: boolean; includeOctave?: boolean; octave?: number } = {},
): BebopNote[] {
  const spec = BEBOP_SCALES[kind];
  const rootSp = parseSpelled(root)!;
  const flatKey = prefersFlats(parseKey(root)) || kind === 'dominante' || kind === 'dorica';
  const baseMidi = rootMidiFor(root, opts.octave);

  const ascSteps = [
    ...spec.steps,
    ...(opts.includeOctave ? [{ degree: '8', semis: 12, isChordTone: true, isPassing: false }] : []),
  ];
  const ordered = opts.descending ? [...ascSteps].reverse() : ascSteps;

  const raw: Omit<BebopNote, 'fingering'>[] = ordered.map((st, idx) => {
    const midi = baseMidi + st.semis;
    const sp = spellNote(rootSp, midi, st.degree, flatKey);
    return {
      midi,
      name: pitchName(midi, sp),
      degree: st.degree,
      isChordTone: st.isChordTone,
      isPassing: !!st.isPassing,
      onDownbeat: idx % 2 === 0,
    };
  });

  return applyCelloFingerings(raw);
}

/**
 * Contorno clássico do Bebop:
 * 1º compasso (4 colcheias iniciais): sobe em arpejo do acorde (1 – 3/b3 – 5 – 7/b7)
 * Seguida pela descida pela escala bebop a partir da oitava até a fundamental (8 – ... – 1).
 */
export function buildBebopContour(root: string, kind: BebopScaleKind, octave?: number): BebopNote[] {
  const spec = BEBOP_SCALES[kind];
  const rootSp = parseSpelled(root)!;
  const flatKey = prefersFlats(parseKey(root));
  const baseMidi = rootMidiFor(root, octave);

  // Arpejo ascendente: as 4 notas do acorde (1, 3/b3, 5, 6 ou b7/7)
  const arpSteps = spec.steps.filter(s => s.isChordTone).slice(0, 4);
  // Descida pela escala bebop a partir da oitava até a fundamental
  const descSteps = [
    { degree: '8', semis: 12, isChordTone: true, isPassing: false },
    ...[...spec.steps].reverse(),
  ];
  const combined = [...arpSteps, ...descSteps];

  const raw: Omit<BebopNote, 'fingering'>[] = combined.map((st, idx) => {
    const midi = baseMidi + st.semis;
    const sp = spellNote(rootSp, midi, st.degree, flatKey);
    return {
      midi,
      name: pitchName(midi, sp),
      degree: st.degree,
      isChordTone: st.isChordTone,
      isPassing: !!st.isPassing,
      onDownbeat: idx % 2 === 0,
      role: idx < arpSteps.length ? 'arpejo ↑' : 'escala bebop ↓',
    };
  });

  return applyCelloFingerings(raw);
}

// ---------- Enclosures (Rotações) e Targeting ----------

export type EnclosureStyle = 'diatonico-cromatico' | 'cromatico-duplo' | 'triplo-bebop';

export interface EnclosureSpec {
  style: EnclosureStyle;
  name: string;
  description: string;
  offsets: readonly number[]; // deslocamentos em semitons até o alvo (último = 0)
}

export const ENCLOSURE_STYLES: Record<EnclosureStyle, EnclosureSpec> = {
  'diatonico-cromatico': {
    style: 'diatonico-cromatico',
    name: 'Cerco clássico (tom acima → semitom abaixo → alvo)',
    description: 'Cerca a nota-alvo com 1 tom acima (diatônico) e meio tom abaixo (cromático) antes de pousar no alvo no tempo forte.',
    offsets: [2, -1, 0],
  },
  'cromatico-duplo': {
    style: 'cromatico-duplo',
    name: 'Cerco cromático (semitom acima → semitom abaixo → alvo)',
    description: 'Rodeia o alvo com os dois vizinhos mais próximos (+1 st, −1 st) criando máxima atração para o tempo forte.',
    offsets: [1, -1, 0],
  },
  'triplo-bebop': {
    style: 'triplo-bebop',
    name: 'Rotação bebop de 4 notas (+2 → +1 → −1 → alvo)',
    description: 'Desce dois semitons por cima, cruza por baixo e resolve exatamente na cabeça do tempo sobre a nota-alvo.',
    offsets: [2, 1, -1, 0],
  },
};

/** Gera uma rotação (enclosure) cercando `targetMidi` e valida cada nota no violoncelo. */
export function buildEnclosure(targetMidi: number, style: EnclosureStyle = 'diatonico-cromatico', preferFlat = false): BebopNote[] {
  const spec = ENCLOSURE_STYLES[style];
  const raw: Omit<BebopNote, 'fingering'>[] = spec.offsets.map((off, idx) => {
    const midi = targetMidi + off;
    const sp = spellPc(midi, off > 0 ? true : preferFlat);
    const isTarget = off === 0;
    return {
      midi,
      name: pitchName(midi, sp),
      degree: isTarget ? 'alvo' : off > 0 ? `+${off}st` : `${off}st`,
      isChordTone: isTarget,
      isPassing: !isTarget,
      onDownbeat: isTarget || idx % 2 === 0,
      role: isTarget ? 'nota-alvo' : off > 0 ? 'acima do alvo' : 'abaixo do alvo',
    };
  });
  return applyCelloFingerings(raw);
}

// ---------- Progressões ii–V–I e Turnarounds em C, G, D, F ----------

export interface BebopPracticePhrase {
  id: string;
  key: BebopKey;
  kind: 'ii-V-I' | 'turnaround';
  title: string;
  chords: string[];
  bpm: number;
  notes: (BebopNote & { chord: string })[];
  description: string;
}

/**
 * Gera uma linha de estudo bebop sobre ii–V–I (4 compassos, 2 notas por tempo = colcheias em 4/4 ou 16 notas por frase)
 * na tonalidade ergonômica escolhida (C, G, D ou F):
 * - Compasso 1 (ii7): sobe pelo arpejo de ii7 (1–b3–5–b7)
 * - Compasso 2 (V7): desce pela escala Bebop Dominante (8–7–b7–6–5–4–3–2) com notas do acorde nas cabeças
 * - Compasso 3 (Imaj7): enclosure clássico cercando a 3ª maior do I + resolução na fundamental e 5ª
 */
export function buildBebopIiVI(key: BebopKey): BebopPracticePhrase {
  const k = parseKey(key);
  const flatKey = prefersFlats(k);
  const ii = romanToChord('ii7', k)!;
  const v = romanToChord('V7', k)!;
  const i = romanToChord('Imaj7', k)!;

  const tonicMidi = rootMidiFor(key);
  // Mantém a linha inteira na região ergonômica do violoncelo (C2..D4)
  const iiRoot = tonicMidi + 2; // ii
  const vRoot = tonicMidi + 7 <= 48 ? tonicMidi + 7 : tonicMidi - 5; // V ergonômico
  const iRoot = tonicMidi;

  const mk = (midi: number, chord: string, degree: string, isChordTone: boolean, role: string, idx: number) => ({
    midi,
    name: pitchName(midi, spellPc(midi, flatKey || degree.startsWith('b'))),
    degree,
    isChordTone,
    isPassing: !isChordTone,
    onDownbeat: idx % 2 === 0,
    role,
    chord,
  });

  // 16 colcheias (2 compassos de ii–V + 1 compasso de resolução com enclosure na 3ª de I)
  const rawSeq: (Omit<BebopNote, 'fingering'> & { chord: string })[] = [
    // ii7: arpejo ascendente (1, b3, 5, b7) + descida bebop dórica até 3ª de V7
    mk(iiRoot, ii, '1', true, 'arpejo ↑ (ii7)', 0),
    mk(iiRoot + 3, ii, 'b3', true, 'arpejo ↑ (ii7)', 1),
    mk(iiRoot + 7, ii, '5', true, 'arpejo ↑ (ii7)', 2),
    mk(iiRoot + 10, ii, 'b7', true, 'arpejo ↑ (ii7)', 3),
    // V7: escala bebop dominante descendente (com 7ª maior cromática de passagem)
    mk(vRoot + 12, v, '8', true, 'bebop dom ↓', 4),
    mk(vRoot + 11, v, '7', false, 'passagem bebop', 5),
    mk(vRoot + 10, v, 'b7', true, 'cabeça do tempo', 6),
    mk(vRoot + 9, v, '6', false, 'bebop dom ↓', 7),
    mk(vRoot + 7, v, '5', true, 'cabeça do tempo', 8),
    mk(vRoot + 5, v, '4', false, 'bebop dom ↓', 9),
    // Enclosure cercando a 3ª maior de I (iRoot + 4): +2st (iRoot+6), -1st (iRoot+3) -> alvo (iRoot+4)
    mk(iRoot + 6, v, '+2st', false, 'enclosure (acima)', 10),
    mk(iRoot + 3, v, '-1st', false, 'enclosure (abaixo)', 11),
    // Imaj7: pouso na 3ª maior (targeting!), arpejo descendente para a fundamental
    mk(iRoot + 4, i, '3', true, 'targeting (3ª do I)', 12),
    mk(iRoot + 7, i, '5', true, 'arpejo Imaj7', 13),
    mk(iRoot + 2, i, '2', false, 'aproximação', 14),
    mk(iRoot, i, '1', true, 'resolução (T)', 15),
  ];

  const framed = applyCelloFingerings(rawSeq);
  return {
    id: `bebop-iivi-${key.toLowerCase()}`,
    key,
    kind: 'ii-V-I',
    title: `ii–V–I Bebop em ${key} (${ii} – ${v} – ${i})`,
    chords: [ii, v, i],
    bpm: 96,
    notes: framed.map((n, idx) => ({ ...n, chord: rawSeq[idx].chord })),
    description: `Sobe pelo arpejo de ${ii}, desce pela escala Bebop Dominante de ${v} e usa um enclosure cercando a terça maior de ${i}.`,
  };
}

/**
 * Gera um turnaround bebop I – vi – ii – V na tonalidade ergonômica (C, G, D ou F),
 * combinando notas-alvo (targeting) e aproximações cromáticas com digitação validada no cello.
 */
export function buildBebopTurnaround(key: BebopKey): BebopPracticePhrase {
  const k = parseKey(key);
  const flatKey = prefersFlats(k);
  const I = romanToChord('Imaj7', k)!;
  const vi = romanToChord('vi7', k)!;
  const ii = romanToChord('ii7', k)!;
  const V = romanToChord('V7', k)!;

  const rI = rootMidiFor(key);
  const rVI = rI + 9 <= 52 ? rI + 9 : rI - 3;
  const rII = rI + 2;
  const rV = rI + 7 <= 50 ? rI + 7 : rI - 5;

  const mk = (midi: number, chord: string, degree: string, isChordTone: boolean, role: string, idx: number) => ({
    midi,
    name: pitchName(midi, spellPc(midi, flatKey)),
    degree,
    isChordTone,
    isPassing: !isChordTone,
    onDownbeat: idx % 2 === 0,
    role,
    chord,
  });

  const rawSeq: (Omit<BebopNote, 'fingering'> & { chord: string })[] = [
    // Imaj7 (4 colcheias)
    mk(rI, I, '1', true, 'fundamental I', 0),
    mk(rI + 4, I, '3', true, 'arpejo ↑', 1),
    mk(rI + 7, I, '5', true, 'arpejo ↑', 2),
    mk(rVI + 1, I, 'aprox', false, 'cromática ↓ p/ vi', 3),
    // vi7 (4 colcheias)
    mk(rVI, vi, '1', true, 'alvo vi7', 4),
    mk(rVI + 3, vi, 'b3', true, 'arpejo vi7', 5),
    mk(rVI - 2, vi, 'b7', true, 'descida', 6),
    mk(rII + 1, vi, 'aprox', false, 'cromática ↓ p/ ii', 7),
    // ii7 (4 colcheias)
    mk(rII, ii, '1', true, 'alvo ii7', 8),
    mk(rII + 3, ii, 'b3', true, 'arpejo ↑', 9),
    mk(rII + 7, ii, '5', true, 'arpejo ↑', 10),
    mk(rV + 5, ii, 'aprox', false, 'cerco p/ 3ª de V', 11),
    // V7 (4 colcheias com enclosure para a tônica I)
    mk(rV + 4, V, '3', true, '3ª de V7', 12),
    mk(rV + 7, V, '5', true, '5ª de V7', 13),
    mk(rI + 1, V, '+1st', false, 'enclosure (+1st)', 14),
    mk(rI + 11 <= 62 && rI === 36 ? 37 : rI - 1 >= 36 ? rI - 1 : rI + 2, V, 'aprox', false, 'aproximação p/ I', 15),
  ];

  const framed = applyCelloFingerings(rawSeq);
  return {
    id: `bebop-turn-${key.toLowerCase()}`,
    key,
    kind: 'turnaround',
    title: `Turnaround Bebop em ${key} (${I} – ${vi} – ${ii} – ${V})`,
    chords: [I, vi, ii, V],
    bpm: 100,
    notes: framed.map((n, idx) => ({ ...n, chord: rawSeq[idx].chord })),
    description: `Turnaround I–vi–ii–V em ${key}: arpejos ascendentes ligados por aproximações cromáticas e enclosures apontando para cada alvo.`,
  };
}
