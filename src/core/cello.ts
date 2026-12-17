// Mapeamento para violoncelo afinado em quintas: C2 G2 D3 A3.

export const STRINGS = [
  { name: 'C', midi: 36, label: 'corda Dó (IV)' },
  { name: 'G', midi: 43, label: 'corda Sol (III)' },
  { name: 'D', midi: 50, label: 'corda Ré (II)' },
  { name: 'A', midi: 57, label: 'corda Lá (I)' },
] as const;

export const CELLO_MIN = 36; // C2
export const CELLO_MAX = 67; // G4: limite usado pelo app nas linhas de baixo

export interface Fingering {
  string: number; // 0 = C ... 3 = A
  offset: number; // semitons acima da corda solta
  finger: 0 | 1 | 2 | 3 | 4;
  position: string;
  note?: string; // aviso técnico
  cost: number;
}

function option(string: number, offset: number): Fingering | null {
  const f = (finger: Fingering['finger'], position: string, cost: number, note?: string): Fingering => ({ string, offset, finger, position, cost, note });
  switch (offset) {
    case 0: return f(0, 'corda solta', 0);
    case 1: return f(1, 'meia posição', 4, 'meia posição (ou extensão para trás do dedo 1)');
    case 2: return f(1, '1ª posição', 1);
    case 3: return f(2, '1ª posição', 1);
    case 4: return f(3, '1ª posição', 1);
    case 5: return f(4, '1ª posição', 1.2);
    case 6: return f(4, '1ª posição com extensão', 3.5, 'extensão para a frente: abra 1–2, leve o polegar junto, sem forçar');
  }
  if (string !== 3) return offset === 7 ? f(4, '2ª posição', 6, 'mudança de posição; a próxima corda solta costuma ser mais fácil') : null;
  if (offset >= 7 && offset <= 10) return f((offset - 6) as 1 | 2 | 3 | 4, '4ª posição', 5 + (offset - 7) * 0.2, 'mudança para a 4ª posição');
  return null;
}

export function fingerings(midi: number): Fingering[] {
  const out: Fingering[] = [];
  STRINGS.forEach((s, i) => {
    const offset = midi - s.midi;
    if (offset < 0) return;
    const o = option(i, offset);
    if (o) out.push(o);
  });
  return out.sort((a, b) => a.cost - b.cost);
}

export const playable = (midi: number) => midi >= CELLO_MIN && midi <= CELLO_MAX && fingerings(midi).length > 0;

/** Escolhe corda/dedo minimizando dificuldade e saltos a partir da nota anterior. */
export function chooseFingering(midi: number, prev?: Fingering): Fingering | null {
  const opts = fingerings(midi);
  if (!opts.length) return null;
  if (!prev) return opts[0];
  const score = (o: Fingering) => {
    const jump = Math.abs(o.string - prev.string);
    // permanecer na mesma posição vale mais que a corda solta distante
    return o.cost + Math.max(0, jump - 1) * 2 + jump * 0.3;
  };
  return opts.reduce((best, o) => (score(o) < score(best) ? o : best));
}

export const fingeringText = (f: Fingering) =>
  `${STRINGS[f.string].label}, ${f.finger === 0 ? 'solta' : `dedo ${f.finger}`}, ${f.position}`;

/**
 * Formas da mão nas cordas graves (semitons acima da corda solta → dedo).
 * Fechada: 1-2-3-4 em semitons. Extensão: um tom entre 1 e 2. Segunda posição baixa: fechada, meio tom acima.
 */
const FRAMES: { fingers: Record<number, Fingering['finger']>; position: string; note?: string }[] = [
  { fingers: { 2: 1, 3: 2, 4: 3, 5: 4 }, position: '1ª posição' },
  { fingers: { 2: 1, 4: 2, 5: 3, 6: 4 }, position: '1ª posição com extensão', note: 'extensão para a frente: a abertura fica entre os dedos 1 e 2, sem forçar' },
  { fingers: { 3: 1, 4: 2, 5: 3, 6: 4 }, position: '2ª posição (baixa)', note: 'mudança de posição: a mão sobe meio tom, fechada' },
];

/**
 * Ajusta a forma da mão numa passagem: cada trecho na mesma corda usa UMA forma que comporte todas
 * as notas; quando nenhuma comporta, há mudança de forma. Corda solta não prende a mão.
 */
export function frameHand(line: Fingering[], bars?: number[]): Fingering[] {
  const out = [...line];
  let run: number[] = [], candidates = FRAMES, string = -1;
  const close = () => {
    const frame = candidates[0];
    // a primeira forma compatível é a fechada; as outras só entram quando o trecho pede o 6º semitom
    for (const i of run) {
      const o = line[i].offset;
      out[i] = { ...line[i], finger: frame.fingers[o], position: frame.position, note: frame.note };
    }
    run = [];
    candidates = FRAMES;
  };
  line.forEach((f, i) => {
    if (bars && i > 0 && bars[i] !== bars[i - 1]) close(); // a forma não passa de um compasso para outro
    if (f.offset === 0) return;
    if (f.offset < 2 || f.offset > 6) { close(); string = -1; return; }
    let next = candidates.filter(c => c.fingers[f.offset] !== undefined);
    if (f.string !== string || !next.length) {
      close();
      next = FRAMES.filter(c => c.fingers[f.offset] !== undefined);
    }
    candidates = next;
    string = f.string;
    run.push(i);
  });
  close();
  return out;
}
