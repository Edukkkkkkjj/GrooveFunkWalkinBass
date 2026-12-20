// Reconhecimento puro de cifras a partir de notas MIDI simultâneas (Web MIDI API -> Grade do Clube de Jazz).
import { mod, spellPc, spelledName } from './music';

interface ChordPattern {
  suffix: string;
  intervals: number[];
  priority: number;
}

const PATTERNS: readonly ChordPattern[] = [
  // Tétrades (maior prioridade quando 4+ notas)
  { suffix: 'maj7', intervals: [0, 4, 7, 11], priority: 10 },
  { suffix: '7', intervals: [0, 4, 7, 10], priority: 10 },
  { suffix: 'm7', intervals: [0, 3, 7, 10], priority: 10 },
  { suffix: 'm7(b5)', intervals: [0, 3, 6, 10], priority: 10 },
  { suffix: 'dim7', intervals: [0, 3, 6, 9], priority: 9 },
  { suffix: 'm(maj7)', intervals: [0, 3, 7, 11], priority: 9 },
  { suffix: '6', intervals: [0, 4, 7, 9], priority: 8 },
  { suffix: 'm6', intervals: [0, 3, 7, 9], priority: 8 },
  { suffix: '7sus4', intervals: [0, 5, 7, 10], priority: 8 },
  // Tétrades sem quinta (voicings jazz rootless/shell comuns no piano!)
  { suffix: 'maj7', intervals: [0, 4, 11], priority: 7 },
  { suffix: '7', intervals: [0, 4, 10], priority: 7 },
  { suffix: 'm7', intervals: [0, 3, 10], priority: 7 },
  // Tríades
  { suffix: '', intervals: [0, 4, 7], priority: 6 },
  { suffix: 'm', intervals: [0, 3, 7], priority: 6 },
  { suffix: 'dim', intervals: [0, 3, 6], priority: 6 },
  { suffix: 'aug', intervals: [0, 4, 8], priority: 5 },
  { suffix: 'sus4', intervals: [0, 5, 7], priority: 5 },
  { suffix: 'sus2', intervals: [0, 2, 7], priority: 4 },
];

/**
 * Detecta a cifra mais provável a partir de um conjunto de notas MIDI simultâneas (ex.: [60, 64, 67, 70] -> "C7").
 * Retorna `null` se houver menos de 2 notas distintas ou nenhum padrão coerente.
 */
export function detectChordFromMidiNotes(midis: readonly number[], preferFlat = true): string | null {
  if (midis.length < 2) return null;
  const sorted = [...midis].sort((a, b) => a - b);
  const bassPc = mod(sorted[0], 12);
  const pcs = [...new Set(sorted.map(m => mod(m, 12)))];
  if (pcs.length < 2) return null;

  // Caso de apenas 2 notas (intervalo de 3ª ou 7ª): usa nota mais grave como fundamental aproximada
  if (pcs.length === 2) {
    const semi = mod(pcs[1] - bassPc, 12);
    const rootName = spelledName(spellPc(bassPc, preferFlat));
    if (semi === 4 || semi === 7) return rootName;
    if (semi === 3) return `${rootName}m`;
    if (semi === 10) return `${rootName}7`;
    if (semi === 11) return `${rootName}maj7`;
    return null;
  }

  let best: { rootPc: number; suffix: string; score: number } | null = null;

  for (const rootPc of pcs) {
    const rel = new Set(pcs.map(pc => mod(pc - rootPc, 12)));
    for (const pat of PATTERNS) {
      const matched = pat.intervals.every(iv => rel.has(iv));
      if (!matched) continue;
      // Penaliza notas extras não cobertas (mas tolera 9ª/13ª como extensões!)
      const extras = [...rel].filter(iv => !pat.intervals.includes(iv));
      const allExtrasAreTensions = extras.every(iv => iv === 2 || iv === 9 || iv === 5);
      if (extras.length > 0 && !allExtrasAreTensions) continue;

      const rootInBassBonus = rootPc === bassPc ? 4 : 0;
      const exactBonus = extras.length === 0 ? 3 : 0;
      const sizeBonus = pat.intervals.length * 2;
      const score = pat.priority + rootInBassBonus + exactBonus + sizeBonus;

      if (!best || score > best.score) {
        best = { rootPc, suffix: pat.suffix, score };
      }
    }
  }

  if (!best) return null;
  const rootName = spelledName(spellPc(best.rootPc, preferFlat));
  const bassSuffix =
    best.rootPc !== bassPc && pcs.length >= 3
      ? `/${spelledName(spellPc(bassPc, preferFlat))}`
      : '';
  return `${rootName}${best.suffix}${bassSuffix}`;
}
