// Gerador de linhas de baixo: regras musicais explícitas, com justificativa por nota.
import {
  PPQ, Meter, Segment, Spelled, Chord, Key, Degree, DEGREE_NAME, barTicks, beatTicks, beatsPerBar, chordTone, third, fifth,
  seventhOrSixth, pcOf, pitchName, spelledName, spellPc, scaleOf, analyzeBass, positionLabel, mod,
} from './music';
import { CELLO_MAX, CELLO_MIN, Fingering, chooseFingering, frameHand, playable } from './cello';

export type Artic = 'normal' | 'staccato' | 'ghost' | 'acento' | 'slide';

export interface Note {
  tick: number;
  dur: number;
  midi: number;
  spelled: Spelled;
  vel: number; // 0..1
  artic: Artic;
  role: string;
  why: string;
  fingering: Fingering;
  chord: string;
}

export const VERSIONS = [
  { id: 'raiz', letter: 'A', name: 'Fundamental na troca', level: 1, desc: 'Uma nota longa em cada acorde.' },
  { id: 'pulso', letter: 'A2', name: 'Fundamental em cada tempo', level: 1, desc: 'Uma nota por pulso: sinta o tempo.' },
  { id: 'two', letter: 'B', name: 'Fundamental e quinta (two-feel)', level: 1, desc: 'Duas notas por compasso, com movimento simples.' },
  { id: 'arpejo', letter: 'C', name: 'Arpejos do acorde', level: 2, desc: 'Fundamental, terça, quinta, sétima.' },
  { id: 'walking', letter: 'D', name: 'Walking bass', level: 3, desc: 'Semínimas com notas do acorde e da escala.' },
  { id: 'cromatico', letter: 'E', name: 'Walking com cromatismos', level: 4, desc: 'Aproximações cromáticas e enclosures.' },
  { id: 'inversoes', letter: 'F', name: 'Inversões e condução suave', level: 2, desc: 'O baixo anda o mínimo possível.' },
  { id: 'groove', letter: 'G', name: 'Groove sincopado', level: 3, desc: 'Pausas, contratempos e antecipações.' },
  { id: 'ghost', letter: 'H', name: 'Groove com ghost notes', level: 4, desc: 'Notas abafadas preenchem a subdivisão.' },
  { id: 'licks', letter: 'I', name: 'Licks e frases de ligação', level: 4, desc: 'Frases curtas antes das mudanças.' },
  { id: 'improviso', letter: 'J', name: 'Improvisação (exemplo)', level: 4, desc: 'Um exemplo diferente a cada semente.' },
  { id: 'antecipacao', letter: 'K', name: 'Antecipações', level: 2, desc: 'A próxima fundamental chega meio tempo antes.' },
  { id: 'espacos', letter: 'L', name: 'Espaços (menos é mais)', level: 1, desc: 'Poucas notas curtas, muito silêncio.' },
  { id: 'chamada', letter: 'P', name: 'Chamada e Resposta', level: 2, desc: 'Compassos ímpares puxam a chamada aberta; pares respondem fechando a frase.' },
  { id: 'terca', letter: 'M', name: 'Só terças (comparação)', level: 2, desc: 'Ouça como soa o acorde com a terça no baixo.' },
  { id: 'quintas', letter: 'N', name: 'Só quintas (comparação)', level: 1, desc: 'Ouça a quinta no baixo.' },
  { id: 'setimas', letter: 'O', name: 'Só sétimas (comparação)', level: 2, desc: 'Ouça a tensão da sétima no baixo.' },
] as const;
export type VersionId = (typeof VERSIONS)[number]['id'];

export type CallResponseMode = 'completo' | 'voce-chamada' | 'voce-resposta';
export type CallResponseBarRole = 'chamada' | 'resposta';
/** Compassos ímpares (índice 0, 2, 4...) = Chamada; compassos pares (1, 3, 5...) = Resposta. */
export const barRoleOf = (barIndex: number): CallResponseBarRole => (barIndex % 2 === 0 ? 'chamada' : 'resposta');
export function isStudentTurn(barIndex: number, mode: CallResponseMode): boolean {
  const role = barRoleOf(barIndex);
  return (mode === 'voce-chamada' && role === 'chamada') || (mode === 'voce-resposta' && role === 'resposta');
}

export interface GenOptions {
  meter: Meter;
  key: Key;
  version: VersionId;
  seed: number;
  barSeeds?: Record<number, number>;
}

function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Altura da classe `pc` mais próxima de `near`, dentro da tessitura. */
export function nearest(pc: number, near: number, lo = CELLO_MIN, hi = 55): number {
  let best = -1;
  for (let m = lo; m <= hi; m++) if (mod(m, 12) === pc && playable(m) && (best < 0 || Math.abs(m - near) < Math.abs(best - near))) best = m;
  return best < 0 ? nearest(pc, near, CELLO_MIN, CELLO_MAX) : best;
}

const bassSpelled = (c: Chord) => c.bass ?? c.root;
/** Fundamental (ou baixo escrito) num registro grave confortável; fixa por trecho (vale também na volta do loop). */
const rootOf = (ctx: Ctx, seg: Segment) => ctx.roots.get(seg)!;
function planRoots(segs: Segment[]): Map<Segment, number> {
  const roots = new Map<Segment, number>();
  let prev = 43;
  for (const s of segs) {
    prev = nearest(pcOf(bassSpelled(s.chord)), Math.max(40, Math.min(prev, 47)), 36, 50);
    roots.set(s, prev);
  }
  return roots;
}

interface Ctx { prevMidi: number; prevSpelled?: Spelled; prevFinger?: Fingering; out: Note[]; roots: Map<Segment, number> }

function push(ctx: Ctx, seg: Segment, tick: number, dur: number, midi: number, spelled: Spelled, role: string, why: string, artic: Artic = 'normal', vel = 0.8) {
  const fingering = chooseFingering(midi, ctx.prevFinger);
  if (!fingering) return;
  ctx.out.push({ tick, dur, midi, spelled, artic, vel, role, why, fingering, chord: seg.symbol });
  if (artic !== 'ghost') { ctx.prevMidi = midi; ctx.prevSpelled = spelled; ctx.prevFinger = fingering; }
}

function rootNote(ctx: Ctx, seg: Segment, tick: number, dur: number, artic: Artic = 'normal', vel = 0.85, extra = '') {
  const c = seg.chord;
  const s = bassSpelled(c);
  const why = c.bass
    ? `A cifra ${seg.symbol} pede ${spelledName(s)} no baixo. ${analyzeBass(c).explanation}`
    : `${spelledName(s)} é a fundamental de ${seg.symbol}: ela dá nome ao acorde e deixa a harmonia clara. Funciona quase sempre porque os outros instrumentos constroem o acorde sobre ela.`;
  push(ctx, seg, tick, dur, rootOf(ctx, seg), s, c.bass ? analyzeBass(c).kind : 'fundamental', why + extra, artic, vel);
}

function toneNote(ctx: Ctx, seg: Segment, degree: Degree, tick: number, dur: number, why: string, artic: Artic = 'normal', vel = 0.75, up = true) {
  const s = chordTone(seg.chord, degree);
  const root = rootOf(ctx, seg);
  // Mantém condução próxima (evita saltos > 8ª ao transitar para raízes graves do compasso seguinte)
  const anchor = ctx.prevMidi < 0 ? root + 4 : ctx.prevMidi;
  const lo = up ? Math.max(CELLO_MIN, root - 5) : CELLO_MIN;
  const hi = up ? Math.min(root + 9, 53) : 53;
  const target = up ? Math.max(root, Math.min(anchor + 2, root + 7)) : anchor;
  let midi = nearest(pcOf(s), target, lo, hi);
  if (ctx.prevMidi >= 0 && Math.abs(midi - ctx.prevMidi) > 12) {
    const closer = nearest(pcOf(s), ctx.prevMidi, CELLO_MIN, 55);
    if (Math.abs(closer - ctx.prevMidi) < Math.abs(midi - ctx.prevMidi)) midi = closer;
  }
  push(ctx, seg, tick, dur, midi, s, DEGREE_NAME[degree], `${spelledName(s)} é a ${DEGREE_NAME[degree]} de ${seg.symbol}. ${why}`, artic, vel);
}

/** Nota que antecede `target` por um semitom ou um grau da escala. */
function approach(ctx: Ctx, seg: Segment, next: Segment, tick: number, dur: number, key: Key, rand: () => number, chromatic: boolean, below = false) {
  const goal = rootOf(ctx, next);
  const goalName = pitchName(goal, bassSpelled(next.chord));
  const fromAbove = below ? false : ctx.prevMidi > goal ? rand() < 0.75 : rand() < 0.25;
  if (chromatic) {
    let midi = goal + (fromAbove ? 1 : -1);
    if (!playable(midi) || (midi === ctx.prevMidi && !below && playable(goal + (fromAbove ? -1 : 1)))) midi = goal + (fromAbove ? -1 : 1);
    if (!playable(midi)) midi = goal + 1;
    const spelled = spellPc(midi, midi > goal);
    push(ctx, seg, tick, dur, midi, spelled, 'aproximação cromática', `${spelledName(spelled)} fica a um semitom de ${goalName} (próximo acorde, ${next.symbol}). Em tempo fraco, a tensão dura pouco e "puxa" para o tempo forte.`, 'normal', 0.72);
    return;
  }
  const scale = scaleOf(key);
  const candidates = [...scale, chordTone(next.chord, '5')]
    .map(s => ({ s, midi: nearest(pcOf(s), goal) }))
    .filter(x => x.midi !== goal && x.midi !== ctx.prevMidi && Math.abs(x.midi - goal) <= 2);
  const fifthBelow = { s: chordTone(next.chord, fifth(next.chord)), midi: nearest(pcOf(chordTone(next.chord, fifth(next.chord))), goal - 5) };
  const reachable = candidates.filter(x => ctx.prevMidi < 0 || Math.abs(x.midi - ctx.prevMidi) <= 7); // sem salto grande para aproximar
  const from = reachable.length ? reachable : candidates;
  const pick = from.length ? from[Math.floor(rand() * from.length)] : fifthBelow;
  push(ctx, seg, tick, dur, pick.midi, pick.s, 'aproximação diatônica', `${spelledName(pick.s)} prepara a chegada em ${goalName} (${next.symbol}) por movimento ${Math.abs(pick.midi - goal) <= 2 ? 'de grau conjunto' : 'de dominante (quinta do próximo acorde)'}.`, 'normal', 0.72);
}

function walking(ctx: Ctx, seg: Segment, next: Segment, o: GenOptions, rand: () => number, chromatic: boolean) {
  const beat = beatTicks(o.meter);
  const n = Math.max(1, Math.round((seg.end - seg.start) / beat));
  const changes = next.symbol !== seg.symbol;
  rootNote(ctx, seg, seg.start, Math.min(beat, seg.end - seg.start), 'normal', 0.85, n > 1 ? ' No primeiro tempo ela confirma a mudança de acorde.' : '');
  const c = seg.chord;
  const pool: { s: Spelled; role: string; degree?: Degree }[] = c.degrees.slice(1).map(d => ({ s: chordTone(c, d), role: DEGREE_NAME[d], degree: d }));
  for (const s of scaleOf(o.key)) {
    // fora: meio tom acima de 3/7 e alterações da terça ou da sétima do acorde (ex.: C natural sobre A7)
    const clash = c.degrees.some(d => {
      const diff = mod(pcOf(s) - pcOf(chordTone(c, d)), 12);
      if (d === '3' || d === '7') return diff === 1 || diff === 11;
      return (d === 'b3' && diff === 1) || (d === 'b7' && diff === 1);
    });
    if (!clash && !c.degrees.some(d => pcOf(chordTone(c, d)) === pcOf(s))) pool.push({ s, role: 'nota de passagem (escala)' });
  }
  let direction = ctx.prevMidi > 48 ? -1 : 1;
  const enclosure = chromatic && changes && n >= 4 && rand() < 0.5;
  for (let i = 1; i < n; i++) {
    const tick = seg.start + i * beat;
    // o último tempo sempre conduz à oitava real da próxima nota, mesmo que o acorde se repita
    if (i === n - 1 && n > 1) { approach(ctx, seg, next, tick, beat, o.key, rand, enclosure || chromatic || rand() < 0.35, enclosure); continue; }
    if (enclosure && i === n - 2) {
      const goal = rootOf(ctx, next);
      const above = goal + 2;
      const s = spellPc(above, true);
      if (playable(above)) { push(ctx, seg, tick, beat, above, s, 'enclosure (nota superior)', `Enclosure: ${spelledName(s)} cerca o alvo por cima; a próxima nota chega por baixo e o tempo 1 resolve no meio.`); continue; }
    }
    if (ctx.prevMidi >= 52) direction = -1;
    if (ctx.prevMidi <= 39) direction = 1;
    const strong = i % 2 === 0;
    const reach = i === n - 2 ? rootOf(ctx, next) : null; // o penúltimo tempo não se afasta demais do alvo
    if (reach !== null && Math.abs(ctx.prevMidi - reach) > 6) {
      direction = reach > ctx.prevMidi ? 1 : -1;
    }
    const all = pool
      .filter(p => !strong || p.degree)
      .map(p => ({ ...p, midi: nearest(pcOf(p.s), ctx.prevMidi + 3 * direction) }))
      .filter(p => p.midi !== ctx.prevMidi && (p.midi - ctx.prevMidi) * direction > 0 && Math.abs(p.midi - ctx.prevMidi) <= 7)
      .sort((a, b) => Math.abs(a.midi - ctx.prevMidi) - Math.abs(b.midi - ctx.prevMidi));
    const near = reach === null ? all : all.filter(p => Math.abs(p.midi - reach) <= 7);
    const opts = near.length ? near : all;
    if (!opts.length) {
      direction *= -1;
      toneNote(ctx, seg, fifth(c), tick, beat, 'Muda a direção da linha com uma nota estável.', 'normal', 0.75, false);
      continue;
    }
    const p = opts[Math.floor(rand() * Math.min(2, opts.length))];
    push(ctx, seg, tick, beat, p.midi, p.s, p.role, `${spelledName(p.s)} é ${p.degree ? `a ${p.role} de ${seg.symbol}` : `nota de passagem sobre ${seg.symbol}`}. A linha caminha ${direction > 0 ? 'subindo' : 'descendo'} rumo a ${next.symbol}.`, 'normal', strong ? 0.8 : 0.7);
  }
}

/** Padrão em semicolcheias: [posição, duração, papel] dentro de 2 tempos. */
type Cell = [number, number, 'R' | '5' | '8' | '7' | 'x'];
const GROOVE_CELLS: Cell[][] = [
  [[0, 3, 'R'], [6, 2, '5']],
  [[0, 2, 'R'], [3, 2, 'R'], [6, 2, '7']],
  [[0, 3, 'R'], [4, 1, '8'], [7, 1, '5']],
];
const GHOST_CELLS: Cell[][] = [
  [[0, 2, 'R'], [2, 1, 'x'], [3, 1, 'x'], [6, 1, '8'], [7, 1, 'x']],
  [[0, 2, 'R'], [3, 1, 'x'], [4, 2, '5'], [6, 1, 'x'], [7, 1, '7']],
];

const COMPOUND_CELLS: Cell[][] = [
  [[0, 4, 'R'], [6, 2, '5'], [10, 2, '7']],
  [[0, 2, 'R'], [4, 2, '5'], [6, 4, 'R']],
];

function groove(ctx: Ctx, seg: Segment, next: Segment, o: GenOptions, rand: () => number, cells: Cell[][]) {
  const s16 = PPQ / 4;
  const compound = beatTicks(o.meter) === PPQ * 1.5;
  const windowTicks = compound ? PPQ * 3 : 8 * s16; // em 6/8 a célula cobre dois pulsos pontuados
  const pool = compound ? COMPOUND_CELLS : cells;
  const cell = pool[Math.floor(rand() * pool.length)];
  const nextRoot = rootOf(ctx, next);
  for (let w = seg.start; w < seg.end; w += windowTicks) {
    for (const [pos, len, kind] of cell) {
      const tick = w + pos * s16;
      if (tick >= seg.end) continue;
      const dur = Math.min(len * s16, seg.end - tick);
      const where = positionLabel(tick, o.meter);
      if (kind === 'R') rootNote(ctx, seg, tick, dur, 'acento', 0.92, ' Acentue: ela é a âncora do groove junto com o bumbo.');
      else if (kind === 'x') push(ctx, seg, tick, s16, ctx.prevMidi < 0 ? rootOf(ctx, seg) : ctx.prevMidi, ctx.prevSpelled ?? bassSpelled(seg.chord), 'ghost note', `Ghost note (${where}): encoste a mão esquerda na corda sem apertar e faça pizzicato leve. É percussão, não altura; ela mantém a semicolcheia viva.`, 'ghost', 0.35);
      else if (kind === '8') {
        const base = rootOf(ctx, seg);
        const isLastWindow = w + windowTicks >= seg.end;
        const safeIntoNext = !isLastWindow || Math.abs((base + 12) - nextRoot) <= 12;
        // Só usa oitava acima quando fica confortável (<= E3 = 52) e não cria salto > 8ª para o próximo acorde
        if (playable(base + 12) && base + 12 <= 52 && safeIntoNext) {
          push(ctx, seg, tick, dur, base + 12, bassSpelled(seg.chord), 'oitava', `Oitava da fundamental (${where}): muda a cor e o registro sem mudar a harmonia.`, 'staccato', 0.78);
        } else {
          toneNote(ctx, seg, fifth(seg.chord), tick, dur, `Quinta no registro confortável (${where}): mantém a linha próxima sem salto excessivo.`, 'staccato', 0.76, false);
        }
      } else {
        const d = kind === '5' ? fifth(seg.chord) : seventhOrSixth(seg.chord) ?? fifth(seg.chord);
        toneNote(ctx, seg, d, tick, dur, `Cai fora do tempo (${where}): é a síncopa que dá balanço. Deixe o silêncio antes dela bem limpo.`, 'staccato', 0.72);
      }
    }
  }
}

function callAndResponse(ctx: Ctx, seg: Segment, next: Segment, barIndex: number, o: GenOptions, rand: () => number) {
  const beat = beatTicks(o.meter);
  const half = Math.max(PPQ / 4, Math.round(beat / 2));
  const len = seg.end - seg.start;
  const beats = Math.max(1, Math.round(len / beat));
  const c = seg.chord;
  const isCall = barRoleOf(barIndex) === 'chamada';
  const openDeg: Degree = seventhOrSixth(c) ?? fifth(c);
  const thirdDeg = third(c);
  const fifthDeg = fifth(c);

  if (isCall) {
    // CHAMADA (compasso ímpar): frase aberta/suspensiva, pousando na 3ª, 5ª ou 7ª com síncope/respiração
    const variant = Math.floor(rand() * 3);
    if (beats <= 1) {
      toneNote(ctx, seg, variant === 0 ? thirdDeg : fifthDeg, seg.start, len, 'Chamada curta e aberta: evita fechar na fundamental para pedir resposta.', 'acento', 0.86, true);
      return;
    }
    if (beats === 2) {
      rootNote(ctx, seg, seg.start, Math.min(half, len), 'staccato', 0.86, ' Chamada: ataque curto preparando a pergunta.');
      const upTick = seg.start + half;
      if (upTick < seg.end) {
        toneNote(ctx, seg, variant === 0 ? openDeg : thirdDeg, upTick, seg.end - upTick, 'Chamada aberta no contratempo: deixa a frase suspensa esperando resposta.', 'acento', 0.84, true);
      }
      return;
    }
    // 3 ou mais tempos: pergunta melódica sincopada terminando em grau suspensivo (3ª, 5ª ou 7ª) com espaço antes da resposta
    if (variant === 0) {
      // Pergunta ascendente com síncope: 1 → 3ª (contratempo) → 5ª/7ª aberta (com respiração no fim)
      rootNote(ctx, seg, seg.start, beat, 'acento', 0.88, ' Chamada: lança a pergunta a partir da fundamental.');
      toneNote(ctx, seg, thirdDeg, seg.start + beat + half, half, 'Síncope no contratempo: dá o gingado de chamada.', 'normal', 0.8, true);
      const endTick = seg.start + 2 * beat;
      const openDur = Math.min(beat + half, seg.end - endTick);
      toneNote(ctx, seg, openDeg, endTick, openDur, 'Nota aberta/suspensiva da chamada: termina fora da fundamental pedindo resposta no próximo compasso.', 'acento', 0.86, true);
    } else if (variant === 1) {
      // Chamada com duas frases curtas (motivo pergunta): 1 (curta) → 5ª (contratempo) → 3ª (aberta)
      rootNote(ctx, seg, seg.start, half, 'staccato', 0.88, ' Chamada: golpe curto no tempo 1.');
      toneNote(ctx, seg, fifthDeg, seg.start + beat, half, 'Chamada: salto expressivo para a quinta.', 'staccato', 0.82, true);
      const landTick = seg.start + beat + half;
      if (landTick < seg.end) {
        toneNote(ctx, seg, thirdDeg, landTick, Math.min(beat, seg.end - landTick), 'Chamada aberta sobre a terça: deixa o ouvido esperando o fechamento da resposta.', 'normal', 0.84, true);
      }
    } else {
      // Chamada blues/gospel: 1 → 3ª → 5ª → 7ª/6ª suspensiva
      rootNote(ctx, seg, seg.start, beat, 'normal', 0.86, ' Chamada: sobe pelo acorde construindo a pergunta.');
      toneNote(ctx, seg, thirdDeg, seg.start + beat, beat, 'Chamada: a terça dá a cor do diálogo.', 'normal', 0.82, true);
      const thirdBeat = seg.start + 2 * beat;
      if (thirdBeat < seg.end) {
        toneNote(ctx, seg, fifthDeg, thirdBeat, Math.min(half, seg.end - thirdBeat), 'Chamada: impulsiona até o ponto suspensivo.', 'staccato', 0.8, true);
      }
      const fourthBeat = seg.start + 2 * beat + half;
      if (fourthBeat < seg.end) {
        toneNote(ctx, seg, openDeg, fourthBeat, Math.min(beat, seg.end - fourthBeat), 'Ponto de interrogação musical: termina em grau suspensivo chamando a resposta.', 'acento', 0.86, true);
      }
    }
    return;
  }

  // RESPOSTA (compasso par): fecha o diálogo com peso na fundamental e condução suave para o próximo compasso
  const variant = Math.floor(rand() * 2);
  rootNote(ctx, seg, seg.start, Math.min(beat, len), 'acento', 0.92, ' Resposta firme no tempo 1: fecha a pergunta do compasso anterior.');
  if (beats === 1) return;
  if (beats === 2) {
    if (next.symbol !== seg.symbol) approach(ctx, seg, next, seg.start + beat, seg.end - (seg.start + beat), o.key, rand, variant === 1);
    else rootNote(ctx, seg, seg.start + beat, seg.end - (seg.start + beat), 'normal', 0.86, ' Resposta resolvida na fundamental.');
    return;
  }
  if (variant === 0) {
    // Resposta resolutiva descendente: fundamental → 5ª → 3ª → fundamental (ou aproximação suave no último tempo)
    toneNote(ctx, seg, fifthDeg, seg.start + beat, beat, 'Resposta: apoia na quinta mantendo o diálogo firme.', 'normal', 0.82, false);
    if (beats >= 4) {
      toneNote(ctx, seg, thirdDeg, seg.start + 2 * beat, beat, 'Resposta: conduz por grau para fechar a frase.', 'normal', 0.8, false);
      const lastTick = seg.start + 3 * beat;
      if (next.symbol !== seg.symbol) approach(ctx, seg, next, lastTick, seg.end - lastTick, o.key, rand, false);
      else rootNote(ctx, seg, lastTick, seg.end - lastTick, 'normal', 0.88, ' Resposta fechada na fundamental.');
    } else if (seg.start + 2 * beat < seg.end) {
      rootNote(ctx, seg, seg.start + 2 * beat, seg.end - (seg.start + 2 * beat), 'normal', 0.88, ' Resposta fechada na fundamental.');
    }
  } else {
    // Resposta assentada em duas notas + preparação cromática/diatônica suave
    const midTick = seg.start + beat;
    toneNote(ctx, seg, thirdDeg, midTick, half, 'Resposta: detalhe melódico curto antes de assentar.', 'staccato', 0.78, true);
    const settleTick = seg.start + 2 * beat;
    if (settleTick < seg.end) {
      rootNote(ctx, seg, settleTick, Math.min(beat, seg.end - settleTick), 'acento', 0.9, ' Resposta: pousa com segurança na fundamental.');
    }
    const lastTick = seg.start + 3 * beat;
    if (beats >= 4 && lastTick < seg.end) {
      approach(ctx, seg, next, lastTick, seg.end - lastTick, o.key, rand, true);
    }
  }
}

export function generateLine(segs: Segment[], o: GenOptions): Note[] {
  const ctx: Ctx = { prevMidi: -1, out: [], roots: planRoots(segs) };
  const beat = beatTicks(o.meter);
  const bar = barTicks(o.meter);
  segs.forEach((seg, index) => {
    const barIndex = Math.floor(seg.start / bar);
    const rand = rng((o.barSeeds?.[barIndex] ?? o.seed) * 7919 + seg.start + 13);
    const next = segs[(index + 1) % segs.length];
    const prevSeg = segs[index - 1];
    const len = seg.end - seg.start;
    const c = seg.chord;
    const beats = Math.max(1, Math.round(len / beat));

    switch (o.version) {
      case 'raiz': rootNote(ctx, seg, seg.start, len); break;
      case 'pulso':
        for (let t = seg.start; t < seg.end; t += beat) rootNote(ctx, seg, t, Math.min(beat, seg.end - t), 'normal', t === seg.start ? 0.9 : 0.7, t === seg.start ? '' : ' Repetir a nota deixa você concentrar no pulso.');
        break;
      case 'two': {
        const half = beats >= 2 ? Math.ceil(beats / 2) * beat : len;
        rootNote(ctx, seg, seg.start, Math.min(half, len));
        if (half < len) toneNote(ctx, seg, fifth(c), seg.start + half, len - half, 'A quinta é estável e não altera a identidade do acorde: ótima segunda nota.');
        break;
      }
      case 'arpejo': {
        const ds: Degree[] = ['1', third(c), fifth(c), seventhOrSixth(c) ?? fifth(c)];
        rootNote(ctx, seg, seg.start, Math.min(beat, len));
        for (let i = 1; i < beats; i++) {
          const d = ds[i % 4];
          if (d === '1') rootNote(ctx, seg, seg.start + i * beat, beat);
          else toneNote(ctx, seg, d, seg.start + i * beat, beat, d === third(c) ? 'A terça define se o acorde soa maior ou menor.' : d === fifth(c) ? 'A quinta sustenta sem acrescentar tensão.' : 'A sétima (ou sexta) acrescenta cor e conduz adiante.');
        }
        break;
      }
      case 'walking': walking(ctx, seg, next, o, rand, false); break;
      case 'cromatico': walking(ctx, seg, next, o, rand, true); break;
      case 'inversoes': {
        if (c.bass) { rootNote(ctx, seg, seg.start, len); break; } // a cifra já define o baixo
        if (index === 0 || index === segs.length - 1) { rootNote(ctx, seg, seg.start, len, 'normal', 0.85, ' Começo e fim em posição fundamental firmam o tom.'); break; }
        if (segs.some(x => x.chord.bass)) { rootNote(ctx, seg, seg.start, len, 'normal', 0.85, ' Aqui a progressão já escreve as inversões com barra; os demais acordes ficam na fundamental.'); break; }
        const opts = (['1', third(c), fifth(c)] as Degree[]).map(d => {
          const s = chordTone(c, d);
          const midi = nearest(pcOf(s), ctx.prevMidi, 36, 52);
          return { d, s, midi, cost: Math.abs(midi - ctx.prevMidi) + (d === '1' ? 0 : d === fifth(c) ? 2.5 : 0.8) + (midi === ctx.prevMidi ? 1.5 : 0) };
        }).sort((a, b) => a.cost - b.cost);
        const p = opts[0];
        const inv = p.d === '1' ? 'posição fundamental' : p.d === third(c) ? '1ª inversão' : '2ª inversão';
        push(ctx, seg, seg.start, len, p.midi, p.s, inv, `${spelledName(p.s)} é a ${DEGREE_NAME[p.d]} de ${seg.symbol} (${inv}). Foi escolhida por estar a ${Math.abs(p.midi - ctx.prevMidi)} semitom(ns) da nota anterior: o baixo anda pouco e soa como melodia.`);
        break;
      }
      case 'groove': groove(ctx, seg, next, o, rand, GROOVE_CELLS); break;
      case 'ghost': groove(ctx, seg, next, o, rand, GHOST_CELLS); break;
      case 'licks': {
        rootNote(ctx, seg, seg.start, Math.min(beat, len), 'acento');
        if (beats >= 4 && next.symbol !== seg.symbol) {
          toneNote(ctx, seg, fifth(c), seg.start + beat, beat / 2, 'Início da frase.', 'staccato');
          const base = seg.start + 2 * beat;
          toneNote(ctx, seg, c.quality === 'min' ? fifth(c) : third(c), base, beat / 2, 'Meio do lick: nota do acorde no tempo.');
          toneNote(ctx, seg, seventhOrSixth(c) ?? '1', base + beat / 2, beat / 2, 'Sobe mais um degrau da frase.');
          approach(ctx, seg, next, base + beat, beat / 2, o.key, rand, false);
          approach(ctx, seg, next, base + beat * 1.5, beat / 2, o.key, rand, true);
        } else if (beats >= 2) toneNote(ctx, seg, fifth(c), seg.start + beat * (beats - 1), beat, 'Resposta curta da frase.');
        break;
      }
      case 'improviso': {
        let t = seg.start;
        while (t < seg.end) {
          const dur = Math.min(rand() < 0.3 ? beat / 2 : beat, seg.end - t);
          const onBeat = (t - seg.start) % beat === 0;
          if (t === seg.start) rootNote(ctx, seg, t, dur);
          else if (rand() < 0.15) { /* pausa: espaço faz parte da frase */ }
          else if (t + dur >= seg.end && next.symbol !== seg.symbol) approach(ctx, seg, next, t, dur, o.key, rand, rand() < 0.5);
          else {
            const d = c.degrees[1 + Math.floor(rand() * Math.min(3, c.degrees.length - 1))];
            toneNote(ctx, seg, d, t, dur, onBeat ? 'Nota do acorde no tempo forte mantém a harmonia audível.' : 'No contratempo ela dá movimento.', 'normal', onBeat ? 0.8 : 0.65);
          }
          t += dur;
        }
        break;
      }
      case 'antecipacao': {
        const early = PPQ / 2;
        const nextEarly = index < segs.length - 1 && next.symbol !== seg.symbol && len > early;
        const startsEarly = !!prevSeg && prevSeg.symbol !== seg.symbol && prevSeg.end - prevSeg.start > early;
        if (!startsEarly) rootNote(ctx, seg, seg.start, Math.min(len - (nextEarly ? early : 0), beat * 2));
        else if (len > beat * 2) toneNote(ctx, seg, fifth(c), seg.start + beat * 2, Math.min(beat, len - beat * 2 - (nextEarly ? early : 0)) || early, 'Lembrete do pulso depois da antecipação.');
        if (nextEarly) rootNote(ctx, next, seg.end - early, early + Math.min(beat, next.end - next.start), 'acento', 0.92, ` Antecipação: a fundamental de ${next.symbol} entra no "e" antes da troca e é sustentada. Não toque de novo no tempo 1.`);
        break;
      }
      case 'espacos':
        rootNote(ctx, seg, seg.start, Math.min(PPQ / 2, len), 'staccato', 0.9, ' Depois dela, abafe: o silêncio deixa a bateria respirar.');
        if (beats >= 4) toneNote(ctx, seg, fifth(c), seg.start + beat * 2 + PPQ / 2, PPQ / 2, 'Uma única resposta no contratempo basta.', 'staccato');
        break;
      case 'chamada':
        callAndResponse(ctx, seg, next, barIndex, o, rand);
        break;
      case 'terca': toneNote(ctx, seg, third(c), seg.start, len, 'Compare com a fundamental: o acorde fica menos estável, com a cor maior/menor em evidência.', 'normal', 0.8, true); break;
      case 'quintas': toneNote(ctx, seg, fifth(c), seg.start, len, 'Compare com a fundamental: soa aberto e um pouco suspenso.', 'normal', 0.8, true); break;
      case 'setimas': toneNote(ctx, seg, seventhOrSixth(c) ?? fifth(c), seg.start, len, 'Exemplo só para comparação de cor: numa linha real a sétima costuma resolver descendo por grau.', 'normal', 0.8, true); break;
    }
  });
  const sorted = ctx.out.sort((a, b) => a.tick - b.tick);
  // monofônico: nenhuma nota invade a seguinte
  const unique = sorted.filter((n, i) => sorted[i + 1]?.tick !== n.tick);
  const hand = frameHand(unique.map(n => n.fingering), unique.map(n => Math.floor(n.tick / barTicks(o.meter))));
  return unique.map((n, i) => ({ ...n, fingering: hand[i], dur: Math.min(n.dur, (unique[i + 1]?.tick ?? Infinity) - n.tick) }));
}

export const noteName = (n: Pick<Note, 'midi' | 'spelled'>) => pitchName(n.midi, n.spelled);
export const BEATS_PER_BAR = beatsPerBar;
