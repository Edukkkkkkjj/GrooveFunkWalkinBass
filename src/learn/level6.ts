// Nível 6 · Walking bass. Cada linha é CALCULADA a partir das cifras (notas do acorde + aproximação), nunca digitada à mão.
import { Lesson, Question, Sound, StaffView, pick, shuffle } from './lessons';
import { midi, word } from './harmony';
import { line, tones } from './level4';
import { noteFromMidi } from './theory';
import { parseKey, romanToChord } from '../core/music';

type Col = NonNullable<StaffView['columns']>[number];
const sound = (label: string, columns: Col[], bpm = 72): Sound => ({ label, notes: [], columns, bpm });
const view = (columns: Col[]): StaffView => ({ columns });
const rootOf = (symbol: string) => tones(symbol)[0];
const shift = (n: string, semis: number) => noteFromMidi(midi(n) + semis);

export type Approach = 'abaixo' | 'acima' | 'cerco' | 'cromática';
/** Uma volta de walking: fundamental, duas notas do acorde e a chegada ao próximo acorde. */
export function walkBar(symbol: string, next: string, how: Approach = 'abaixo'): string[] {
  const [r, t, f] = tones(symbol), goal = rootOf(next);
  if (goal === r) return [r, t, f, t]; // o acorde continua: arpejo, sem aproximação

  const targetApproach = (offset: number) => shift(goal, offset);
  const lowIfPlayable = (n: string) => {
    const m = midi(n) - 12;
    return m >= 36 ? noteFromMidi(m) : n;
  };
  const rMidi = midi(r);
  const gMidi = midi(goal);

  if (how === 'abaixo') {
    const app = targetApproach(-1);
    const appMidi = midi(app);
    // Se a próxima fundamental está abaixo (ex.: C3 → F2), conduz pelo grave para evitar saltos > 1 oitava (G3 → E2 = 15 st)
    if (gMidi < rMidi && Math.abs(midi(f) - appMidi) > 8) {
      const tLow = lowIfPlayable(t);
      const fLow = lowIfPlayable(f);
      if (tLow !== app && fLow !== app) return [r, fLow, tLow, app];
      if (fLow !== app) return [r, tLow, fLow, app];
    }
    return [r, t, f, app];
  }
  if (how === 'acima') {
    const app = targetApproach(1);
    const appMidi = midi(app);
    if (gMidi < rMidi && Math.abs(midi(t) - appMidi) > 8) {
      const tLow = lowIfPlayable(t);
      const fLow = lowIfPlayable(f);
      if (tLow !== app) return [r, fLow, tLow, app];
      if (fLow !== app) return [r, tLow, fLow, app];
    }
    return [r, f, t, app];
  }
  if (how === 'cerco') {
    const a1 = targetApproach(1), a2 = targetApproach(-1);
    if (gMidi < rMidi && Math.abs(midi(t) - midi(a1)) > 8) {
      const fLow = lowIfPlayable(f);
      const tLow = lowIfPlayable(t);
      const mid = fLow !== a1 ? fLow : tLow;
      return [r, mid, a1, a2];
    }
    return [r, t, a1, a2];
  }
  const c1 = targetApproach(-2), c2 = targetApproach(-1);
  if (gMidi < rMidi && Math.abs(midi(f) - midi(c1)) > 8) {
    const fLow = lowIfPlayable(f);
    return [r, fLow, c1, c2];
  }
  return [r, f, c1, c2];
}
/** Linha completa sobre uma progressão (a última volta chega ao primeiro acorde). */
export const walk = (chords: string[], how: Approach | ((i: number) => Approach) = 'abaixo') =>
  line(chords.map((c, i) => [c, walkBar(c, chords[(i + 1) % chords.length], typeof how === 'function' ? how(i) : how)] as [string, string[]]));
/** Uma linha de acordes com o acorde seguinte conhecido (a última volta aponta para ele). */
const walkRow = (row: string[], after: string) => line(row.map((c, i) => [c, walkBar(c, row[i + 1] ?? after)] as [string, string[]]));
const roots = (chords: string[]) => line(chords.map(c => [c, [rootOf(c), rootOf(c), rootOf(c), rootOf(c)]] as [string, string[]]));
const arpeggios = (chords: string[]) => line(chords.map(c => { const [r, t, f] = tones(c); return [c, [r, t, f, t]] as [string, string[]]; }));

const BASIC = ['C', 'F', 'G', 'C'];
const iiVI = (key: string) => ['ii7', 'V7', 'Imaj7', 'Imaj7'].map(d => romanToChord(d, parseKey(key))!);
// blues de 12 compassos (graus) e seus quatro compassos em cada linha do quadro
export const BLUES = ['I7', 'I7', 'I7', 'I7', 'IV7', 'IV7', 'I7', 'I7', 'V7', 'IV7', 'I7', 'V7'];
export const bluesChords = (key: string) => BLUES.map(d => romanToChord(d, parseKey(key))!);
const BLUES_ROWS = (chords: string[]) => [chords.slice(0, 4), chords.slice(4, 8), chords.slice(8, 12)];

const wholeRoot = (r: () => number): Question => {
  const symbol = pick(r, ['C', 'D', 'F', 'G', 'A', 'Dm', 'Em', 'Am']), answer = rootOf(symbol);
  return { prompt: `Walking sobre ${symbol}: qual nota vai no tempo 1? (qualquer oitava)`, answer, find: { where: 'braço', note: answer, anyOctave: true }, retry: `No tempo 1 vai a fundamental: ${word(answer)}.` };
};
const chordToneQ = (r: () => number): Question => {
  const symbol = pick(r, ['C', 'F', 'G', 'D', 'Am', 'Dm']), [root, third, fifth] = tones(symbol);
  const answer = word(third);
  return {
    prompt: `Sobre ${symbol}, uma boa nota para o tempo 2 é a terça. Qual é?`, options: shuffle(r, [...new Set([word(root), answer, word(fifth), word(shift(root, 1))])]), answer,
    retry: `${symbol}: fundamental ${word(root)}, terça ${answer}, quinta ${word(fifth)}.`,
  };
};
const approachQ = (r: () => number): Question => {
  const target = pick(r, ['F', 'G', 'C', 'D', 'A']), goal = rootOf(target), below = r() < 0.5;
  const answer = shift(goal, below ? -1 : 1);
  return {
    prompt: `O próximo acorde é ${target}. Clique na nota meio tom ${below ? 'ABAIXO' : 'ACIMA'} da fundamental ${word(goal)}.`,
    answer, find: { where: 'braço', note: answer, anyOctave: true }, retry: `Era ${word(answer)}: ${below ? 'um semitom abaixo' : 'um semitom acima'} de ${word(goal)}.`,
  };
};
const WHICH_APPROACH: Record<string, Approach> = { 'de baixo (meio tom abaixo)': 'abaixo', 'de cima (meio tom acima)': 'acima', 'cerco (acima e abaixo)': 'cerco', 'cromática (dois meios-tons seguidos)': 'cromática' };
const whichApproach = (r: () => number): Question => {
  const [label, how] = pick(r, Object.entries(WHICH_APPROACH)), pair = pick(r, [['C', 'F'], ['F', 'G'], ['G', 'C'], ['Am', 'D'], ['D', 'G']]);
  return {
    prompt: 'Ouça como a linha chega ao acorde seguinte (últimas notas do compasso). Que aproximação é esta?', options: Object.keys(WHICH_APPROACH), answer: label,
    sounds: [sound('▶ Ouvir', line([[pair[0], walkBar(pair[0], pair[1], how)], [pair[1], [rootOf(pair[1])]]]), 76)],
    retry: `Era ${label}. Compare a última nota do compasso com a fundamental do acorde seguinte: meio tom abaixo, meio tom acima, as duas, ou dois meios-tons em sequência.`,
  };
};
const walkingOrRoots = (r: () => number): Question => {
  const w = r() < 0.5, ch = pick(r, [['C', 'F'], ['G', 'C'], ['D', 'G'], ['Am', 'Dm']]);
  return {
    prompt: 'Ouça a linha. É walking (uma nota DIFERENTE a cada tempo) ou só fundamentais repetidas?', options: ['walking', 'só fundamentais'], answer: w ? 'walking' : 'só fundamentais',
    sounds: [sound('▶ Ouvir', w ? walk(ch) : roots(ch), 84)], retry: 'No walking cada tempo traz uma nota diferente; nas fundamentais repetidas a mesma nota volta quatro vezes por acorde.',
  };
};

const L1: Lesson = {
  id: '6.1', title: 'O que é walking bass', goal: 'reconhecer a linha que “caminha”: uma nota por tempo, sem parar.',
  steps: [
    { kind: 'ideia', text: 'WALKING BASS é a linha de baixo do jazz (e do blues): quatro semínimas por compasso, uma nota em cada tempo, como passos constantes. O baixo “caminha” entre os acordes.', staff: view(walk(BASIC)), sounds: [sound('Walking em C – F – G – C', walk(BASIC), 84)] },
    { kind: 'ouça', text: 'Compare com a mesma harmonia só com fundamentais: o pulso é o mesmo, mas a linha ganha direção.', staff: view(roots(BASIC)), sounds: [sound('Só fundamentais', roots(BASIC), 84), sound('Walking', walk(BASIC), 84)] },
    { kind: 'veja', text: 'Uma volta tem sempre a mesma receita: FUNDAMENTAL no tempo 1, duas notas do acorde nos tempos 2 e 3, e uma nota que APONTA para o próximo acorde no tempo 4. Vamos estudar cada parte.', staff: view(walk(['C', 'F'])), sounds: [sound('Uma volta, devagar', walk(['C', 'F']), 66)] },
    { kind: 'experimente', text: 'Depois do F vem o G. Clique na fundamental do G, que abre a próxima volta.', find: { where: 'braço', note: rootOf('G'), anyOctave: true } },
  ],
  summary: ['Walking: uma nota por tempo, sem pausas.', 'Receita: fundamental, nota do acorde, nota do acorde, aproximação.', 'A linha dá direção à harmonia.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.6 ? walkingOrRoots(r) : wholeRoot(r)),
};

const L2: Lesson = {
  id: '6.2', title: 'Fundamental no tempo 1', goal: 'ancorar cada acorde na fundamental, no tempo 1.',
  steps: [
    { kind: 'ideia', text: 'O tempo 1 é a âncora: é onde o ouvinte confirma qual é o acorde. Se a linha se perder no meio do compasso, a fundamental do tempo 1 traz tudo de volta.', staff: view(walk(['C', 'Am', 'F', 'G'])), sounds: [sound('Walking: o 1 sempre na fundamental', walk(['C', 'Am', 'F', 'G']), 76)] },
    { kind: 'veja', text: 'Destaque os inícios dos compassos: C, A, F, G. São as fundamentais, uma por acorde.', staff: view(line([['C', [rootOf('C')]], ['Am', [rootOf('Am')]], ['F', [rootOf('F')]], ['G', [rootOf('G')]]])), sounds: [sound('Só os tempos 1', line([['C', [rootOf('C')]], ['Am', [rootOf('Am')]], ['F', [rootOf('F')]], ['G', [rootOf('G')]]]), 72)] },
    { kind: 'no violoncelo', text: 'No cello, procure a fundamental onde a corda solta ajuda: C na corda Dó, G na Sol, D na Ré, A na Lá. Elas dão firmeza ao tempo 1.', board: ['C2', 'G2', 'D3', 'A3'], sounds: [{ label: 'As quatro soltas', notes: ['C2', 'G2', 'D3', 'A3'], bpm: 76 }] },
    { kind: 'experimente', text: 'O acorde agora é Am. Clique na fundamental no tempo 1.', find: { where: 'braço', note: rootOf('Am'), anyOctave: true } },
  ],
  summary: ['Tempo 1 = fundamental do acorde.', 'Ela confirma a harmonia para a banda.', 'Cordas soltas dão firmeza.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.8 ? wholeRoot(r) : walkingOrRoots(r)),
};

const L3: Lesson = {
  id: '6.3', title: 'Notas do acorde nos tempos 2 e 3', goal: 'preencher o meio do compasso com notas do acorde.',
  steps: [
    { kind: 'ideia', text: 'Os tempos 2 e 3 podem usar as notas livres do acorde (aula 4.1): terça e quinta. Elas soam sempre bem porque pertencem ao acorde.', staff: view(walk(['C', 'F'])), sounds: [sound('Fundamental, terça, quinta', walk(['C', 'F']), 70)] },
    { kind: 'veja', text: 'Invertendo a ordem (quinta antes da terça) o contorno muda de “subindo” para “subindo e descendo”. Os dois funcionam.', staff: view(walk(['C', 'F'], 'acima')), sounds: [sound('Fundamental, quinta, terça', walk(['C', 'F'], 'acima'), 70)] },
    { kind: 'ouça', text: 'A TERÇA é a nota que mais diz sobre o acorde: em Am (terça Dó) a linha soa menor; em C (terça Mi), maior.', staff: view(walk(['C', 'Am'])), sounds: [sound('C e depois Am', walk(['C', 'Am', 'C', 'Am']), 76)] },
    { kind: 'experimente', text: 'Sobre G, clique na TERÇA (a nota do tempo 2 na primeira receita).', find: { where: 'braço', note: tones('G')[1], anyOctave: true } },
  ],
  summary: ['Tempos 2 e 3: terça e quinta do acorde.', 'A ordem muda o contorno.', 'A terça define maior ou menor.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.7 ? chordToneQ(r) : walkingOrRoots(r)),
};

const L4: Lesson = {
  id: '6.4', title: 'Aproximação no tempo 4', goal: 'terminar cada volta apontando para o próximo acorde.',
  steps: [
    { kind: 'ideia', text: 'O tempo 4 é o “empurrão” para o acorde seguinte: uma nota vizinha da próxima fundamental. A mais comum fica MEIO TOM ABAIXO.', staff: view(walk(['C', 'F', 'G', 'C'])), sounds: [sound('Aproximando por baixo', walk(['C', 'F', 'G', 'C']), 80)] },
    { kind: 'veja', text: 'A aproximação também pode vir de CIMA, meio tom acima da fundamental seguinte. Escute o mesmo caminho com o tempo 4 por cima.', staff: view(walk(['C', 'F', 'G', 'C'], 'acima')), sounds: [sound('Aproximando por cima', walk(['C', 'F', 'G', 'C'], 'acima'), 80)] },
    { kind: 'ouça', text: 'Sem aproximação, as voltas ficam “quadradas”. Compare: só notas do acorde x com aproximação.', staff: view(walk(['C', 'F', 'G', 'C'])), sounds: [sound('Com aproximação', walk(['C', 'F', 'G', 'C']), 80), sound('Só notas do acorde', arpeggios(['C', 'F', 'G', 'C']), 80)] },
    { kind: 'experimente', text: 'O próximo acorde é G. Clique na nota meio tom ABAIXO da fundamental dele.', find: { where: 'braço', note: shift(rootOf('G'), -1), anyOctave: true } },
  ],
  summary: ['Tempo 4: nota vizinha da próxima fundamental.', 'Meio tom abaixo (a mais usada) ou acima.', 'Ela cria a sensação de movimento.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.6 ? approachQ(r) : whichApproach(r)),
};

const L5: Lesson = {
  id: '6.5', title: 'Cromatismo e cerco', goal: 'usar passos de meio tom e o cerco para chegar ao alvo.',
  steps: [
    { kind: 'ideia', text: 'CROMATISMO é andar de meio tom em meio tom. Duas notas cromáticas seguidas antes do alvo criam uma rampa que “puxa” para o acorde.', staff: view(walk(['C', 'F', 'G', 'C'], 'cromática')), sounds: [sound('Rampa cromática até o F', walk(['C', 'F', 'G', 'C'], 'cromática'), 76)] },
    { kind: 'veja', text: 'O CERCO (enclosure) rodeia o alvo: uma nota meio tom ACIMA e depois meio tom ABAIXO, e só então o alvo no tempo 1.', staff: view(walk(['C', 'F', 'G', 'C'], 'cerco')), sounds: [sound('Cerco do F', walk(['C', 'F', 'G', 'C'], 'cerco'), 76)] },
    { kind: 'ouça', text: 'Você pode misturar: uma volta simples, uma cromática, outra com cerco. Variar impede a linha de ficar mecânica.', staff: view(walk(['C', 'F', 'G', 'C'], i => (['abaixo', 'cromática', 'cerco', 'abaixo'] as Approach[])[i])), sounds: [sound('Linha variada', walk(['C', 'F', 'G', 'C'], i => (['abaixo', 'cromática', 'cerco', 'abaixo'] as Approach[])[i]), 80)] },
    { kind: 'experimente', text: 'No cerco do G, a primeira nota fica meio tom ACIMA do G. Clique nela.', find: { where: 'braço', note: shift(rootOf('G'), 1), anyOctave: true } },
  ],
  summary: ['Cromatismo: meio tom por vez.', 'Cerco: acima, abaixo, alvo.', 'Misture as aproximações para a linha respirar.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.7 ? whichApproach(r) : approachQ(r)),
};

const L6: Lesson = {
  id: '6.6', title: 'ii–V–I', goal: 'caminhar sobre a cadência mais importante do jazz.',
  steps: [
    { kind: 'ideia', text: 'ii–V–I é a cadência do jazz: o segundo grau (Dm7), o quinto (G7) e a tônica (Cmaj7). Uma volta de walking por compasso conduz de um ao outro.', staff: view(walk(iiVI('C'))), sounds: [sound('ii–V–I em Dó, walking', walk(iiVI('C')), 84)] },
    { kind: 'veja', text: 'Cada fundamental é o ponto de apoio (D, G, C), e as aproximações apontam para elas. O V7 tem a sétima (F), que “pede” a resolução em Mi.', staff: view(walk(iiVI('C'), 'cerco')), sounds: [sound('Com cerco', walk(iiVI('C'), 'cerco'), 84)] },
    { kind: 'ouça', text: 'A mesma cadência em Fá: o desenho da linha se repete, só muda a altura. O caminho na roda das quintas (aula 3.8) é o mesmo.', staff: view(walk(iiVI('F'))), sounds: [sound('ii–V–I em Fá', walk(iiVI('F')), 84), sound('ii–V–I em Dó', walk(iiVI('C')), 84)] },
    { kind: 'experimente', text: 'Em Dó, o V7 é G7. Clique na fundamental do V7.', find: { where: 'braço', note: rootOf('G7'), anyOctave: true } },
  ],
  summary: ['ii–V–I: Dm7 – G7 – Cmaj7 em Dó.', 'Uma volta de walking por acorde.', 'Em qualquer tom o desenho é o mesmo.'],
  count: 6, pass: 5,
  quiz: r => {
    const key = pick(r, ['C', 'F', 'G', 'D', 'Bb']), [ii, v, i] = iiVI(key);
    const kind = pick(r, ['ii', 'V', 'I']), symbol = { ii, V: v, I: i }[kind as 'ii' | 'V' | 'I'];
    const answer = rootOf(symbol);
    return {
      prompt: `Em ${key} maior, ${kind === 'ii' ? 'o ii7' : kind === 'V' ? 'o V7' : 'a tônica'} é ${symbol}. Clique na fundamental dele (qualquer oitava).`,
      answer, find: { where: 'braço', note: answer, anyOctave: true }, retry: `${symbol} tem fundamental ${word(answer)}. ii–V–I em ${key}: ${ii} – ${v} – ${i}.`,
    };
  },
};

const L7: Lesson = {
  id: '6.7', title: 'Blues de 12 compassos', goal: 'conhecer a forma do blues e caminhar sobre ela.',
  steps: [
    { kind: 'ideia', text: 'O BLUES tem 12 compassos e usa só três acordes (os graus I, IV e V, todos com sétima). Em Dó: C7, F7 e G7. É a forma mais tocada do jazz e do rock.', table: { head: ['Compassos', '1 – 4', '5 – 8', '9 – 12'], rows: [['Acordes', 'I7 I7 I7 I7', 'IV7 IV7 I7 I7', 'V7 IV7 I7 V7'], ['Em Dó', 'C7 C7 C7 C7', 'F7 F7 C7 C7', 'G7 F7 C7 G7']] } },
    { kind: 'veja', text: 'Compassos 1 a 4: quatro compassos de C7. Como o acorde não muda, a linha usa só as notas dele (fundamental, terça, quinta) e aponta para o F7 só no último.', staff: view(walkRow(BLUES_ROWS(bluesChords('C'))[0], 'F7')), sounds: [sound('Compassos 1–4', walkRow(BLUES_ROWS(bluesChords('C'))[0], 'F7'), 88)] },
    { kind: 'veja', text: 'Compassos 5 a 8: dois de F7 (o IV) e a volta ao C7. É a parte “mais claro, mais escuro” do blues.', staff: view(walkRow(BLUES_ROWS(bluesChords('C'))[1], 'G7')), sounds: [sound('Compassos 5–8', walkRow(BLUES_ROWS(bluesChords('C'))[1], 'G7'), 88)] },
    { kind: 'ouça', text: 'Compassos 9 a 12: G7 (V), F7 (IV), C7 (I) e G7 de novo, que leva ao começo (o turnaround).', staff: view(walkRow(BLUES_ROWS(bluesChords('C'))[2], 'C7')), sounds: [sound('Compassos 9–12', walkRow(BLUES_ROWS(bluesChords('C'))[2], 'C7'), 88)] },
    { kind: 'experimente', text: 'No compasso 5 o acorde muda para F7 (o IV). Clique na fundamental dele.', find: { where: 'braço', note: rootOf('F7'), anyOctave: true } },
  ],
  summary: ['12 compassos, três acordes: I7, IV7, V7.', 'Compassos 1–4: I; 5–8: IV, IV, I, I; 9–12: V, IV, I, V.', 'O V7 do compasso 12 leva de volta ao começo.'],
  count: 6, pass: 5,
  quiz: r => {
    const key = pick(r, ['C', 'F', 'G', 'Bb', 'D']), chords = bluesChords(key), bar = 1 + Math.floor(r() * 12), answer = chords[bar - 1];
    return {
      prompt: `Num blues de 12 compassos em ${key}, qual é o acorde do compasso ${bar}?`, options: shuffle(r, [...new Set(chords)]), answer,
      retry: `Em ${key}: ${chords.slice(0, 4).join(' ')} | ${chords.slice(4, 8).join(' ')} | ${chords.slice(8).join(' ')}.`,
    };
  },
};

export const LEVEL6: Lesson[] = [L1, L2, L3, L4, L5, L6, L7];
