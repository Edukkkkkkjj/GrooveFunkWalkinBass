// Núcleo vocal para Canto de Quarteto (Baixo Vocal):
// - Notação científica + brasileira (C4 = Dó3 BR, A2 = Lá1 BR)
// - Âncora fixa de Lá natural (A2 = 110 Hz padrão, A3 = 220 Hz, A4 = 440 Hz instrumental)
// - Classificação de registros vocais do baixo (M0, M1, Mix/Passaggio, M2, Sub-harmônico F0/2)
// - Trava de tessitura grave (C2–E4 padrão seguro; A1/G1 apenas com extensão gravíssima liberada)
// - Afinação Justa 7-Limit Barbershop (4:5:6:7: 0, +1.96, -13.69, -31.17 cents)

export type AnchorId = 'A2' | 'A3' | 'A4';
export type Temperament = '12tet' | 'ji7';
export type VocalTechnique = 'normal' | 'fry' | 'chest-fry' | 'subharmonic' | 'falsete';
export type VocalRegisterId = 'M0' | 'M1' | 'mix' | 'M2' | 'subharmonic';
export type HarmonicRole = 'T' | '3ª' | '5ª' | '7ª' | 'passagem';
export type VocalVoiceId = 'tenor1' | 'tenor2' | 'baritone' | 'bass';

export interface AnchorOption {
  id: AnchorId;
  midi: number;
  hz: number;
  sciName: string;
  brName: string;
  label: string;
  shortLabel: string;
  note: string;
  instrumentalOnly: boolean;
}

export const A_ANCHORS: Record<AnchorId, AnchorOption> = {
  A2: {
    id: 'A2',
    midi: 45,
    hz: 110,
    sciName: 'A2',
    brName: 'Lá1 BR',
    label: 'Lá natural · A2 · 110 Hz (Lá1 BR)',
    shortLabel: 'A2 · 110 Hz (Lá1 BR)',
    note: 'Centro confortável de M1 para baixo vocal — 1 oitava abaixo da corda Lá do violoncelo e 1 oitava acima de A1.',
    instrumentalOnly: false,
  },
  A3: {
    id: 'A3',
    midi: 57,
    hz: 220,
    sciName: 'A3',
    brName: 'Lá2 BR',
    label: 'Lá natural · A3 · 220 Hz (Lá2 BR · corda Lá do cello)',
    shortLabel: 'A3 · 220 Hz (Lá2 BR)',
    note: 'Mesma altura da corda Lá solta do violoncelo; útil para localizar o primeiro passaggio e ouvir uma oitava acima.',
    instrumentalOnly: false,
  },
  A4: {
    id: 'A4',
    midi: 69,
    hz: 440,
    sciName: 'A4',
    brName: 'Lá3 BR',
    label: 'Lá de concerto · A4 · 440 Hz (Lá3 BR · apenas escuta instrumental)',
    shortLabel: 'A4 · 440 Hz (Lá3 BR · escuta)',
    note: 'Padrão instrumental de afinação (apenas escuta de referência — não tente cantar em voz de peito nesta oitava).',
    instrumentalOnly: true,
  },
};

export const DEFAULT_ANCHOR: AnchorId = 'A2';

// Tessitura do baixo vocal
export const BASS_SAFE_MIN = 36; // C2 (65.41 Hz)
export const BASS_SAFE_MAX = 64; // E4 (329.63 Hz)
export const BASS_EXTREME_MIN = 31; // G1 (49.00 Hz) — libera B1 (35), A1 (33 / 55 Hz) e G1 (31 / 49 Hz)

const NOTE_SCI = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'] as const;
const NOTE_PT = ['Dó', 'Dó♯', 'Ré', 'Mi♭', 'Mi', 'Fá', 'Fá♯', 'Sol', 'Lá♭', 'Lá', 'Si♭', 'Si'] as const;

export const midiToHz12TET = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);

export function midiToSciName(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  return `${NOTE_SCI[pc]}${oct}`;
}

export function midiToBrName(midi: number): string {
  const pc = ((midi % 12) + 12) % 12;
  const brOct = Math.floor(midi / 12) - 2; // C4 (60) = Dó3 BR; A2 (45) = Lá1 BR; A1 (33) = Lá0 BR
  return `${NOTE_PT[pc]}${brOct} BR`;
}

export function formatVocalPitch(midi: number): string {
  return `${midiToSciName(midi)} · ${midiToBrName(midi)}`;
}

export function sciNameToMidi(name: string): number {
  const m = /^([A-G])(#|♯|b|♭)?(-?\d)$/.exec(name.trim());
  if (!m) throw new Error(`Nota inválida: ${name}`);
  const base: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const alter = m[2] === '#' || m[2] === '♯' ? 1 : m[2] === 'b' || m[2] === '♭' ? -1 : 0;
  return (Number(m[3]) + 1) * 12 + base[m[1]] + alter;
}

const INTERVAL_NAMES = [
  'uníssono', '2ª menor', '2ª maior', '3ª menor', '3ª maior', '4ª justa',
  'trítono', '5ª justa', '6ª menor', '6ª maior', '7ª menor', '7ª maior', 'oitava',
];

/** Descreve o intervalo exato entre o Lá de referência e a primeira nota do exercício. */
export function intervalFromAnchor(anchorMidi: number, targetMidi: number): string {
  const diff = targetMidi - anchorMidi;
  if (diff === 0) return 'uníssono (mesma nota do Lá de referência)';
  const dir = diff > 0 ? 'acima' : 'abaixo';
  const abs = Math.abs(diff);
  const octs = Math.floor(abs / 12);
  const rem = abs % 12;
  const sign = diff > 0 ? '+' : '−';
  if (abs <= 12) return `${INTERVAL_NAMES[abs]} ${dir} (${sign}${abs} st)`;
  if (rem === 0) return `${octs} oitava${octs > 1 ? 's' : ''} ${dir} (${sign}${abs} st)`;
  return `${octs} oitava${octs > 1 ? 's' : ''} + ${INTERVAL_NAMES[rem]} ${dir} (${sign}${abs} st)`;
}

// ---------- Classificação de registros vocais e trava de extensão grave ----------

export interface VocalRegisterInfo {
  id: VocalRegisterId;
  label: string;
  shortLabel: string;
  guidance: string;
}

export function isVocalMidiAllowed(midi: number, allowExtremeLow: boolean): boolean {
  const min = allowExtremeLow ? BASS_EXTREME_MIN : BASS_SAFE_MIN;
  return midi >= min && midi <= BASS_SAFE_MAX;
}

/**
 * Garante respeito absoluto ao piso C2 quando a extensão gravíssima (A1/G1) está desligada.
 * Quando desligada, qualquer nota abaixo de C2 é elevada em uma oitava (+12) para manter
 * a mesma função harmônica dentro da região segura (C2–E4).
 */
export function enforceBassRange(midi: number, allowExtremeLow: boolean): number {
  const min = allowExtremeLow ? BASS_EXTREME_MIN : BASS_SAFE_MIN;
  let m = midi;
  while (m < min) m += 12;
  while (m > BASS_SAFE_MAX) m -= 12;
  return m;
}

export function classifyBassRegister(midi: number, technique: VocalTechnique = 'normal'): VocalRegisterInfo {
  if (technique === 'subharmonic') {
    return {
      id: 'subharmonic',
      label: 'Sub-harmônico F0/2',
      shortLabel: 'Sub-harmônico F0/2',
      guidance: 'Referência pedagógica aproximada (varia de voz para voz): comece uma oitava acima em M1 leve, reduza a pressão de ar e deixe o sub-harmônico acoplar sem apertar a garganta nem empurrar a base da língua.',
    };
  }
  if (technique === 'falsete' || midi >= 63) {
    return {
      id: 'M2',
      label: 'M2 · Cabeça/Falsete',
      shortLabel: 'M2 · Cabeça/Falsete',
      guidance: 'Mecanismo leve (M2 · faixa aproximada, variando conforme a anatomia vocal). Use pouco peso vocal; excelente para reset vocal após passagens muito graves.',
    };
  }
  if (technique === 'fry' || technique === 'chest-fry' || midi < BASS_SAFE_MIN) {
    return {
      id: 'M0',
      label: 'M0 · Fry',
      shortLabel: 'M0 · Fry',
      guidance: 'Extensão gravíssima (guia aproximado abaixo de C2; varia entre cantores): use baixíssimo fluxo de ar, garganta e mandíbula relaxadas (chest-fry mix) e nunca force volume.',
    };
  }
  if (midi >= 55 && midi <= 62) {
    return {
      id: 'mix',
      label: 'Mix / Passaggio',
      shortLabel: 'Mix / Passaggio',
      guidance: 'Zona aproximada de passaggio do baixo (referência didática típica: 1º passaggio ~G3–A3, 2º passaggio ~C4–D4; varia individualmente e não é diagnóstico): modifique para vogais arredondadas (/u/, /o/) e alivie o peso de peito.',
    };
  }
  return {
    id: 'M1',
    label: 'M1 · Peito',
    shortLabel: 'M1 · Peito',
    guidance: 'Região central de voz de peito do baixo: ressonância cheia, apoio livre e postura solta, sem pressionar a laringe para baixo.',
  };
}

// ---------- Afinação Justa Barbershop (7-Limit Just Intonation: 4:5:6:7) ----------

/**
 * Razões puras 7-limit em relação à fundamental do acorde (que fica em 0,00 cents):
 * - 0 st (T / fundamental):   1/1  →   0.00 cents
 * - 4 st (3ª maior):          5/4  → -13.69 cents (-13.686286...)
 * - 7 st (5ª justa):          3/2  →  +1.96 cents (+1.955000...)
 * - 10 st (7ª harmônica):     7/4  → -31.17 cents (-31.174093...)
 */
export const JI7_RATIOS: Record<number, { num: number; den: number; name: string }> = {
  0: { num: 1, den: 1, name: 'Fundamental (4:4)' },
  1: { num: 16, den: 15, name: '2ª menor justa (16:15)' },
  2: { num: 9, den: 8, name: '2ª maior justa (9:8)' },
  3: { num: 6, den: 5, name: '3ª menor justa (6:5)' },
  4: { num: 5, den: 4, name: 'Terça Maior (5:4)' },
  5: { num: 4, den: 3, name: '4ª justa (4:3)' },
  6: { num: 7, den: 5, name: 'Trítono 7-limit (7:5)' },
  7: { num: 3, den: 2, name: 'Quinta Justa (6:4 = 3:2)' },
  8: { num: 8, den: 5, name: '6ª menor justa (8:5)' },
  9: { num: 5, den: 3, name: '6ª maior justa (5:3)' },
  10: { num: 7, den: 4, name: 'Sétima Harmônica (7:4)' },
  11: { num: 15, den: 8, name: '7ª maior justa (15:8)' },
};

export const BARBERSHOP_7TH_CENTS = {
  root: 0,
  fifth: Number((1200 * Math.log2(3 / 2) - 700).toFixed(2)), // +1.96
  majorThird: Number((1200 * Math.log2(5 / 4) - 400).toFixed(2)), // -13.69
  harmonicSeventh: Number((1200 * Math.log2(7 / 4) - 1000).toFixed(2)), // -31.17
} as const;

/** Desvio exato em cents da Afinação Justa 7-limit em relação ao 12-TET para um intervalo de `semis` semitons acima da fundamental. */
export function ji7CentsOffset(semisFromRoot: number): number {
  const pc = ((semisFromRoot % 12) + 12) % 12;
  const r = JI7_RATIOS[pc];
  return 1200 * Math.log2(r.num / r.den) - pc * 100;
}

/** Frequência em Hz de uma nota MIDI em 12-TET ou 7-Limit JI ancorada em `rootMidi` (fundamental = 0,00 cents). */
export function vocalFrequencyHz(midi: number, rootMidi: number, temperament: Temperament): number {
  const eqHz = midiToHz12TET(midi);
  if (temperament === '12tet') return eqHz;
  const cents = ji7CentsOffset(midi - rootMidi);
  return eqHz * 2 ** (cents / 1200);
}

export function formatCents(cents: number): string {
  const rounded = Math.abs(cents) < 0.005 ? 0 : Number(cents.toFixed(2));
  const sign = rounded > 0 ? '+' : rounded < 0 ? '−' : '';
  return `${sign}${Math.abs(rounded).toFixed(2).replace('.', ',')} cents`;
}
