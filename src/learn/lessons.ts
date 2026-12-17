// Currículo como dados. As perguntas são sorteadas e o gabarito sai de src/learn/theory.ts.
import { Clef, NOMES, midiOf, nameOf, noteWord, onCello, pitch, pitchAtStep, placeName, staffStep } from './theory';

export interface StaffView {
  lines?: boolean; clef?: Clef | null; markLines?: boolean; markSpaces?: boolean; refLine?: boolean;
  notes?: string[]; labels?: boolean; cifra?: boolean;
  axis?: boolean; captions?: string[]; // referência de altura (sem pauta)
  naturals?: number[]; // índices com bequadro escrito
  intervals?: boolean; // arcos T / S entre notas vizinhas
  rhythm?: string; meter?: number; count?: boolean; names?: boolean; // pauta de ritmo (rhythm.ts)
  columns?: { t?: string[]; b?: string[]; label?: string; bar?: boolean; tf?: 'w' | 'h' | 'q'; bf?: 'w' | 'h' | 'q' }[]; signature?: string; // harmonia (GrandStaff)
}
export interface Sound { chords?: string[]; /* cifra de cada coluna, para a roda */ label: string; notes: string[]; together?: boolean; bpm?: number; indices?: number[]; rhythm?: string; meter?: number; columns?: { t?: string[]; b?: string[]; label?: string; bar?: boolean; tf?: 'w' | 'h' | 'q'; bf?: 'w' | 'h' | 'q' }[] }
export interface Target { where: 'braço' | 'pauta'; note: string; anyOctave?: boolean }
/** Quando o enunciado não fixa a oitava, qualquer uma vale. */
export const matches = (given: string, target: string, anyOctave?: boolean) =>
  anyOctave ? (midiOf(pitch(given)) - midiOf(pitch(target))) % 12 === 0 : midiOf(pitch(given)) === midiOf(pitch(target));
export interface Step {
  kind: 'ideia' | 'veja' | 'ouça' | 'no violoncelo' | 'experimente';
  text: string; staff?: StaffView; sounds?: Sound[]; board?: string[];
  find?: Target;
  pulse?: boolean;
  tap?: { bpm: number; beats: number; rhythm?: string };
  /** Roda harmônica no lugar da pauta. `selector` deixa o aluno escolher o tom e a progressão. */
  wheel?: { key: string; selector?: boolean; progression?: 'campo' | string };
  /** Quadro curto de comparação. */
  table?: { head: string[]; rows: string[][]; note?: string };
}
export interface Question {
  prompt: string; options?: string[]; answer: string; staff?: StaffView; sounds?: Sound[];
  find?: Target;
  choices?: string[]; meter?: number; // compassos escritos para escolher de ouvido
  retry: string; // explicação alternativa mostrada quando erra
  explain?: StaffView; // apoio visual mostrado junto da explicação
}
export interface Lesson {
  id: string; title: string; goal: string; steps: Step[]; summary: string[];
  quiz: (rand: () => number) => Question; count: number; pass: number;
  tapExam?: { bpm: number; beats: number; maxMs: number; rhythm?: string };
}

export function rng(seed: number) {
  let s = (Math.abs(Math.trunc(seed)) % 2147483646) + 1;
  return () => ((s = (s * 48271) % 2147483647), s / 2147483647);
}
export const pick = <T,>(r: () => number, l: readonly T[]) => l[Math.floor(r() * l.length)];
export const shuffle = <T,>(r: () => number, l: T[]) => l.map(v => [r(), v] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]);
const opts = (r: () => number, right: string, pool: string[], n = 4) => shuffle(r, [right, ...shuffle(r, pool.filter(x => x !== right)).slice(0, n - 1)]);

const OPEN = ['C2', 'G2', 'D3', 'A3'];
const STAFF_NOTES = Array.from({ length: 9 }, (_, s) => nameOf(pitchAtStep(s, 'fa'))); // G2..A3
const word = (n: string) => noteWord(pitch(n));
const place = (n: string, clef: Clef = 'fa') => placeName(staffStep(pitch(n), clef));

const L1: Lesson = {
  id: '1.1', title: 'Som: grave e agudo', goal: 'perceber se uma nota é mais grave ou mais aguda que outra.',
  steps: [
    { kind: 'ideia', text: 'Música é som organizado no tempo. A primeira qualidade que vamos estudar é a ALTURA: um som pode ser grave ("grosso", como um trovão) ou agudo ("fino", como um apito).', staff: { lines: false, clef: null, axis: true, notes: ['C2', 'A3'] } },
    { kind: 'ouça', text: 'Ouça um som grave e depois um agudo, quantas vezes quiser. No desenho, o grave fica embaixo e o agudo em cima.', staff: { lines: false, clef: null, axis: true, notes: ['C2', 'A3'], captions: ['grave', 'agudo'] }, sounds: [{ label: 'Grave', notes: ['C2'] }, { label: 'Agudo', notes: ['A3'] }, { label: 'Um depois do outro', notes: ['C2', 'A3'] }] },
    { kind: 'no violoncelo', text: 'No violoncelo, a corda mais grossa (Dó) é a mais grave. A mais fina (Lá) é a mais aguda. Da mais grave para a mais aguda: Dó, Sol, Ré, Lá.', board: OPEN, sounds: [{ label: 'As quatro cordas soltas', notes: OPEN }] },
    { kind: 'experimente', text: 'No desenho do braço, clique na corda solta MAIS GRAVE (os círculos no alto são as cordas soltas).', find: { where: 'braço', note: 'C2' } },
  ],
  summary: ['Altura é o quanto um som é grave ou agudo.', 'No cello: Dó (mais grave), Sol, Ré, Lá (mais aguda).'],
  count: 6, pass: 5,
  quiz: r => {
    // metade das vezes com as próprias cordas soltas
    const [a, b] = shuffle(r, r() < 0.5 ? OPEN : ['C2', 'E2', 'G2', 'B2', 'D3', 'F3', 'A3', 'C4']);
    const answer = midiOf(pitch(b)) > midiOf(pitch(a)) ? 'mais aguda' : 'mais grave';
    return { prompt: 'Ouça duas notas. A SEGUNDA é mais grave ou mais aguda que a primeira?', options: ['mais grave', 'mais aguda'], answer, sounds: [{ label: '▶ Ouvir as duas', notes: [a, b] }], retry: `Cante a primeira e depois a segunda: a sua voz desce (grave) ou sobe (aguda)? Aqui a segunda era ${answer}; veja a altura das duas.`, explain: { lines: false, clef: null, axis: true, notes: [a, b], captions: ['1ª', '2ª'] } };
  },
};

const L2: Lesson = {
  id: '1.2', title: 'O pentagrama', goal: 'reconhecer as 5 linhas e os 4 espaços, contando de baixo para cima.',
  steps: [
    { kind: 'ideia', text: 'Para escrever a altura dos sons usamos CINCO LINHAS. O conjunto se chama pentagrama (ou pauta).', staff: { clef: null } },
    { kind: 'veja', text: 'As linhas são contadas de BAIXO para CIMA: a de baixo é a 1ª, a do alto é a 5ª.', staff: { clef: null, markLines: true } },
    { kind: 'veja', text: 'Entre as cinco linhas existem QUATRO ESPAÇOS, também contados de baixo para cima.', staff: { clef: null, markSpaces: true } },
    { kind: 'ouça', text: 'A bolinha (cabeça da nota) pode ficar numa linha ou num espaço. Quanto mais ALTA no desenho, mais AGUDO o som.', staff: { clef: null, notes: ['G2', 'B2', 'D3', 'F3', 'A3'] }, sounds: [{ label: 'Ouvir subindo', notes: ['G2', 'B2', 'D3', 'F3', 'A3'] }] },
  ],
  summary: ['5 linhas e 4 espaços.', 'Conta-se de baixo para cima.', 'Mais alto no desenho = mais agudo.'],
  count: 8, pass: 7,
  quiz: r => {
    const step = Math.floor(r() * 9);
    const answer = placeName(step);
    const pool = Array.from({ length: 9 }, (_, s) => placeName(s));
    return { prompt: 'Onde está a nota?', options: opts(r, answer, pool), answer, staff: { clef: null, notes: [nameOf(pitchAtStep(step, 'fa'))] }, retry: `Conte a partir da linha de BAIXO. Se um traço atravessa a bolinha, ela está numa linha; se ela fica entre dois traços, está num espaço. Esta era: ${answer}.`, explain: { clef: null, markLines: true, markSpaces: true, notes: [nameOf(pitchAtStep(step, 'fa'))] } };
  },
};

const L3: Lesson = {
  id: '1.3', title: 'As claves de fá e de sol', goal: 'entender que a clave diz qual nota fica numa linha de referência.',
  steps: [
    { kind: 'ideia', text: 'Só com as linhas não sabemos QUAL nota é cada posição. A CLAVE, no começo da pauta, resolve isso: ela marca uma linha de referência.', staff: { clef: null } },
    { kind: 'veja', text: 'Esta é a CLAVE DE FÁ. A linha que passa entre os seus dois pontinhos é a 4ª. Toda nota nessa linha é um FÁ.', staff: { clef: 'fa', refLine: true, notes: ['F3'] }, sounds: [{ label: 'Ouvir o Fá', notes: ['F3'] }] },
    { kind: 'no violoncelo', text: 'O violoncelo lê principalmente em clave de fá. Este Fá é tocado na corda Ré.', staff: { clef: 'fa', notes: ['F3'] }, board: ['F3'] },
    { kind: 'veja', text: 'Para comparar: a CLAVE DE SOL marca a 2ª linha, onde fica um SOL. Ela é usada por instrumentos agudos, como o violino.', staff: { clef: 'sol', refLine: true, notes: ['G4'] }, sounds: [{ label: 'Ouvir o Sol', notes: ['G4'] }] },
    { kind: 'experimente', text: 'De volta à clave de fá: clique na pauta, na linha onde fica o Fá.', staff: { clef: 'fa' }, find: { where: 'pauta', note: 'F3' } },
  ],
  summary: ['A clave dá o nome às posições.', 'Clave de fá: 4ª linha = Fá.', 'Clave de sol: 2ª linha = Sol.'],
  count: 5, pass: 4,
  quiz: r => pick<() => Question>(r, [
    () => ({ prompt: 'Que clave é esta?', options: ['clave de fá', 'clave de sol'], answer: 'clave de fá', staff: { clef: 'fa' }, retry: 'A clave de fá parece uma vírgula grande seguida de dois pontinhos.' }),
    () => ({ prompt: 'Que clave é esta?', options: ['clave de fá', 'clave de sol'], answer: 'clave de sol', staff: { clef: 'sol' }, retry: 'A clave de sol é a espiral alta que atravessa a pauta inteira.' }),
    () => ({ prompt: 'Na clave de FÁ, em qual linha fica o Fá?', options: ['2ª linha', '3ª linha', '4ª linha', '5ª linha'], answer: '4ª linha', staff: { clef: 'fa' }, retry: 'Olhe os dois pontinhos da clave: eles ficam um de cada lado da linha do Fá, a 4ª.' }),
    () => ({ prompt: 'Na clave de SOL, em qual linha fica o Sol?', options: ['1ª linha', '2ª linha', '3ª linha', '4ª linha'], answer: '2ª linha', staff: { clef: 'sol' }, retry: 'A espiral da clave de sol se enrola na 2ª linha.' }),
    () => ({ prompt: 'Para que serve a clave?', options: ['dar nome às posições da pauta', 'indicar a velocidade', 'indicar o volume'], answer: 'dar nome às posições da pauta', retry: 'Sem a clave, a mesma bolinha poderia ser qualquer nota.' }),
  ])(),
};

const L4: Lesson = {
  id: '1.4', title: 'Nomes das notas e cordas soltas', goal: 'ler as quatro cordas soltas do cello na clave de fá.',
  steps: [
    { kind: 'ideia', text: 'São sete nomes que se repetem: Dó, Ré, Mi, Fá, Sol, Lá, Si, e depois Dó outra vez. Nas cifras usam-se letras: C, D, E, F, G, A, B.', staff: { clef: 'fa', notes: ['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3'], labels: true }, sounds: [{ label: 'Ouvir os sete nomes', notes: ['C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4'] }] },
    { kind: 'veja', text: 'Comece pelas cordas soltas. A corda Lá é a nota da 5ª linha.', staff: { clef: 'fa', cifra: true, notes: ['A3'], labels: true }, board: ['A3'], sounds: [{ label: 'Lá', notes: ['A3'] }] },
    { kind: 'veja', text: 'A corda Ré é a nota da 3ª linha, a do meio.', staff: { clef: 'fa', cifra: true, notes: ['D3', 'A3'], labels: true }, board: ['D3'], sounds: [{ label: 'Ré', notes: ['D3'] }] },
    { kind: 'veja', text: 'A corda Sol é a nota da 1ª linha, a de baixo.', staff: { clef: 'fa', cifra: true, notes: ['G2', 'D3', 'A3'], labels: true }, board: ['G2'], sounds: [{ label: 'Sol', notes: ['G2'] }] },
    { kind: 'no violoncelo', text: 'A corda Dó é tão grave que não cabe nas cinco linhas: ela ganha dois tracinhos extras abaixo (aula 1.6). Toque as quatro em pizzicato, dizendo o nome de cada uma.', staff: { clef: 'fa', notes: OPEN, labels: true, cifra: true }, board: OPEN, sounds: [{ label: 'As quatro cordas soltas', notes: OPEN, bpm: 60 }] },
    { kind: 'experimente', text: 'Clique no braço na nota que está escrita na pauta.', staff: { clef: 'fa', notes: ['D3'] }, find: { where: 'braço', note: 'D3' } },
  ],
  summary: ['Dó Ré Mi Fá Sol Lá Si = C D E F G A B.', 'Sol: 1ª linha. Ré: 3ª linha. Lá: 5ª linha. Dó grave: abaixo da pauta.'],
  count: 8, pass: 7,
  quiz: r => {
    const n = pick(r, OPEN);
    if (r() < 0.4) return { prompt: 'Clique no braço na corda solta que está escrita.', answer: n, staff: { clef: 'fa', notes: [n] }, find: { where: 'braço', note: n }, retry: `Esta nota está na ${place(n)}: é ${word(n)}, ${onCello(pitch(n))}.` };
    const answer = word(n);
    return { prompt: 'Que nota é esta?', options: opts(r, answer, OPEN.map(word)), answer, staff: { clef: 'fa', notes: [n] }, sounds: [{ label: '▶ Ouvir', notes: [n] }], retry: `Ligue lugar e corda: ${OPEN.map(o => `${word(o)} = ${place(o)}`).join('; ')}.` };
  },
};

const L5: Lesson = {
  id: '1.5', title: 'Todas as notas da pauta', goal: 'ler qualquer nota dentro das cinco linhas (clave de fá) e achá-la no cello.',
  steps: [
    { kind: 'ideia', text: 'Subindo um degrau (de linha para espaço, de espaço para linha), o nome avança uma nota: Sol, Lá, Si, Dó…', staff: { clef: 'fa', notes: STAFF_NOTES.slice(0, 4), labels: true }, sounds: [{ label: 'Ouvir', notes: STAFF_NOTES.slice(0, 4) }] },
    { kind: 'veja', text: 'Nas LINHAS, de baixo para cima: Sol, Si, Ré, Fá, Lá.', staff: { clef: 'fa', notes: ['G2', 'B2', 'D3', 'F3', 'A3'], labels: true }, sounds: [{ label: 'Ouvir as linhas', notes: ['G2', 'B2', 'D3', 'F3', 'A3'] }] },
    { kind: 'veja', text: 'Nos ESPAÇOS, de baixo para cima: Lá, Dó, Mi, Sol.', staff: { clef: 'fa', notes: ['A2', 'C3', 'E3', 'G3'], labels: true }, sounds: [{ label: 'Ouvir os espaços', notes: ['A2', 'C3', 'E3', 'G3'] }] },
    { kind: 'no violoncelo', text: 'Todas cabem na primeira posição, nas cordas Sol, Ré e Lá. Toque subindo, devagar.', staff: { clef: 'fa', notes: STAFF_NOTES, labels: true }, board: STAFF_NOTES, sounds: [{ label: 'Subir do Sol ao Lá', notes: STAFF_NOTES, bpm: 70 }] },
    { kind: 'experimente', text: 'Clique na pauta no Dó que fica DENTRO da pauta, no 2º espaço.', staff: { clef: 'fa' }, find: { where: 'pauta', note: 'C3' } },
  ],
  summary: ['Linhas: Sol, Si, Ré, Fá, Lá.', 'Espaços: Lá, Dó, Mi, Sol.'],
  count: 10, pass: 8,
  quiz: r => {
    const n = pick(r, STAFF_NOTES), k = r();
    if (k < 0.3) return { prompt: 'Clique no braço na nota escrita.', answer: n, staff: { clef: 'fa', notes: [n] }, find: { where: 'braço', note: n }, retry: `É ${word(n)} (${place(n)}): ${onCello(pitch(n))}.` };
    if (k < 0.45) return { prompt: `Clique na pauta: o ${word(n)} que fica na posição "${place(n)}".`, answer: n, staff: { clef: 'fa' }, find: { where: 'pauta', note: n }, retry: 'Parta de uma referência que você já sabe (Sol na 1ª linha, Ré na 3ª, Lá na 5ª) e conte um degrau por vez.' };
    const answer = word(n);
    return { prompt: 'Que nota é esta?', options: opts(r, answer, NOMES), answer, staff: { clef: 'fa', notes: [n] }, sounds: [{ label: '▶ Ouvir', notes: [n] }], retry: `Conte a partir da referência mais próxima (Sol na 1ª linha, Ré na 3ª, Fá na 4ª, Lá na 5ª). Esta é ${answer}.` };
  },
};

const LEDGER = ['C2', 'D2', 'E2', 'F2', 'B3', 'C4'];
const L6: Lesson = {
  id: '1.6', title: 'Linhas suplementares', goal: 'ler as notas graves do cello, abaixo da pauta, e o Dó central, acima.',
  steps: [
    { kind: 'ideia', text: 'Quando a nota não cabe nas cinco linhas, desenhamos pequenas linhas extras: as LINHAS SUPLEMENTARES. Os degraus continuam do mesmo jeito.', staff: { clef: 'fa', notes: ['G2', 'F2', 'E2'], labels: true }, sounds: [{ label: 'Descendo', notes: ['G2', 'F2', 'E2'] }] },
    { kind: 'veja', text: 'Continuando a descer: Ré e Dó. O Dó grave (a sua corda solta mais grossa) fica na 2ª linha suplementar abaixo.', staff: { clef: 'fa', notes: ['E2', 'D2', 'C2'], labels: true }, board: ['C2', 'D2', 'E2'], sounds: [{ label: 'Mi, Ré, Dó', notes: ['E2', 'D2', 'C2'] }] },
    { kind: 'veja', text: 'Para cima também: o Si no espaço logo acima da pauta e o Dó central na 1ª linha suplementar acima. Ele se chama C4 (muitos métodos brasileiros o chamam de Dó3).', staff: { clef: 'fa', notes: ['A3', 'B3', 'C4'], labels: true }, sounds: [{ label: 'Lá, Si, Dó', notes: ['A3', 'B3', 'C4'] }] },
    { kind: 'no violoncelo', text: 'Lá em cima, na corda Lá: 1º dedo (Si) e 2º dedo (Dó central).', staff: { clef: 'fa', notes: ['A3', 'B3', 'C4'], labels: true }, board: ['B3', 'C4'], sounds: [{ label: 'Lá, Si, Dó na corda Lá', notes: ['A3', 'B3', 'C4'], bpm: 60 }] },
    { kind: 'no violoncelo', text: 'Na corda Dó: solta (Dó), 1º dedo (Ré), 3º dedo (Mi) e 4º dedo (Fá).', staff: { clef: 'fa', notes: ['C2', 'D2', 'E2', 'F2'], labels: true }, board: ['C2', 'D2', 'E2', 'F2'], sounds: [{ label: 'Subir na corda Dó', notes: ['C2', 'D2', 'E2', 'F2'], bpm: 60 }] },
  ],
  summary: ['As linhas suplementares continuam a mesma escada.', 'Dó grave (C2): 2ª linha suplementar abaixo.', 'Dó central (C4): 1ª linha suplementar acima.'],
  count: 8, pass: 7,
  quiz: r => {
    const n = pick(r, LEDGER);
    if (r() < 0.35) return { prompt: 'Clique no braço na nota escrita.', answer: n, staff: { clef: 'fa', notes: [n] }, find: { where: 'braço', note: n }, retry: `É ${word(n)}: ${onCello(pitch(n))}.` };
    const answer = word(n);
    return { prompt: 'Que nota é esta?', options: opts(r, answer, NOMES), answer, staff: { clef: 'fa', notes: [n] }, sounds: [{ label: '▶ Ouvir', notes: [n] }], retry: `Parta do Sol (1ª linha) para descer, ou do Lá (5ª linha) para subir, um degrau por vez. Esta é ${answer}, na posição "${place(n)}".` };
  },
};

const PAIRS: [string, string][] = [['D3', 'Eb3'], ['Eb3', 'F3'], ['Bb2', 'C3'], ['Bb2', 'B2'], ['C3', 'D3'], ['D3', 'E3'], ['E3', 'F3'], ['F3', 'G3'], ['G3', 'A3'], ['A3', 'B3'], ['B2', 'C3'], ['F#2', 'G2'], ['C#3', 'D3'], ['A2', 'Bb2']];
const distance = ([a, b]: [string, string]) => (Math.abs(midiOf(pitch(b)) - midiOf(pitch(a))) === 1 ? 'semitom' : 'tom');
const L7: Lesson = {
  id: '1.7', title: 'Tom, semitom e acidentes', goal: 'distinguir tom de semitom e entender sustenido, bemol e bequadro.',
  steps: [
    { kind: 'ideia', text: 'A menor distância que usamos é o SEMITOM. Dois semitons formam um TOM. No cello, um semitom acima é o dedo colado, na mesma corda.', board: ['E3', 'F3'], sounds: [{ label: 'Semitom: Mi → Fá', notes: ['E3', 'F3'] }, { label: 'Tom: Ré → Mi', notes: ['D3', 'E3'] }] },
    { kind: 'veja', text: 'Entre dois nomes vizinhos há um tom, EXCETO Mi–Fá e Si–Dó, que são semitons.', staff: { clef: 'fa', notes: ['B2', 'C3', 'D3', 'E3', 'F3'], labels: true, intervals: true }, sounds: [{ label: 'Si, Dó, Ré, Mi, Fá', notes: ['B2', 'C3', 'D3', 'E3', 'F3'] }] },
    { kind: 'veja', text: 'SUSTENIDO (♯) sobe um semitom; BEMOL (♭) desce um semitom; BEQUADRO (♮) cancela o sinal. Na pauta, o sinal vem antes da nota.', staff: { clef: 'fa', notes: ['F2', 'F#2', 'B2', 'Bb2'], labels: true }, sounds: [{ label: 'Fá → Fá♯', notes: ['F2', 'F#2'] }, { label: 'Si → Si♭', notes: ['B2', 'Bb2'] }] },
    { kind: 'veja', text: 'O BEQUADRO (♮) devolve a nota ao natural: depois de um Fá♯, o Fá♮ volta a ser o Fá comum.', staff: { clef: 'fa', notes: ['F#2', 'F2'], labels: true, naturals: [1] }, sounds: [{ label: 'Fá♯ → Fá♮', notes: ['F#2', 'F2'] }] },
    { kind: 'no violoncelo', text: 'O Fá♯ grave fica na corda Dó com o 4º dedo em extensão: a mão abre entre os dedos 1 e 2, sem forçar. Se doer, pare.', board: ['F#2', 'F2'], staff: { clef: 'fa', notes: ['F#2'], labels: true } },
    { kind: 'experimente', text: 'Na corda Sol (a segunda, da esquerda para a direita), clique na nota um semitom ACIMA do Sol solto.', find: { where: 'braço', note: 'G#2' } },
  ],
  summary: ['Tom = 2 semitons.', 'Mi–Fá e Si–Dó são semitons.', '♯ sobe, ♭ desce, ♮ cancela.'],
  count: 8, pass: 7,
  quiz: r => {
    if (r() < 0.35) {
      const [sign, answer] = pick(r, [['sustenido (♯)', 'sobe um semitom'], ['bemol (♭)', 'desce um semitom'], ['bequadro (♮)', 'cancela o sinal anterior']]);
      return { prompt: `O que faz o ${sign}?`, options: ['sobe um semitom', 'desce um semitom', 'cancela o sinal anterior', 'sobe um tom'], answer, retry: 'O sustenido sobe meio tom, o bemol desce meio tom e o bequadro cancela o sinal.' };
    }
    const p = pick(r, PAIRS);
    const answer = distance(p);
    return { prompt: `De ${word(p[0])} para ${word(p[1])} há…`, options: ['tom', 'semitom'], answer, sounds: [{ label: '▶ Ouvir', notes: p }], staff: { clef: 'fa', notes: p, labels: true, naturals: p[0] === `${p[1][0]}b${p[1].slice(1)}` ? [1] : undefined }, retry: `Pense no braço: ${word(p[0])} e ${word(p[1])} ficam coladas (semitom) ou com um espaço no meio (tom)? Aqui: ${answer}.` };
  },
};

const L8: Lesson = {
  id: '1.8', title: 'Pulsação', goal: 'sentir e marcar um pulso constante.',
  steps: [
    { kind: 'ideia', text: 'Pulsação é a batida regular por baixo da música, aquela em que você bate o pé. BPM é o número de batidas por minuto: 60 BPM é uma por segundo; 120 BPM é o dobro, uma a cada meio segundo.', staff: { lines: false, clef: null, notes: ['D3', 'D3', 'D3', 'D3'] } },
    { kind: 'ouça', pulse: true, text: 'Ouça a mesma nota a 60 e a 90 BPM. O som não muda: muda só a velocidade do pulso.', sounds: [{ label: '60 BPM', notes: ['D3', 'D3', 'D3', 'D3'], bpm: 60 }, { label: '90 BPM', notes: ['D3', 'D3', 'D3', 'D3'], bpm: 90 }] },
    { kind: 'no violoncelo', text: 'O baixo costuma marcar o pulso. Toque a corda Ré solta junto: uma nota por batida, todas com a mesma força.', board: ['D3'], sounds: [{ label: 'Tocar junto (8 pulsos a 70)', notes: Array(8).fill('D3'), bpm: 70 }] },
    { kind: 'experimente', text: 'Aperte a barra de espaço (ou o botão) junto com cada clique. Os 4 primeiros cliques são só para ouvir.', tap: { bpm: 70, beats: 8 } },
  ],
  summary: ['Pulso é a batida regular.', 'BPM = batidas por minuto.', 'Constância vale mais que velocidade.'],
  count: 4, pass: 3, tapExam: { bpm: 70, beats: 16, maxMs: 90 },
  quiz: r => {
    if (r() < 0.5) {
      const bpm = pick(r, [60, 120]);
      const answer = bpm === 60 ? '1 segundo' : 'meio segundo';
      return { prompt: `A ${bpm} BPM, quanto tempo há entre duas batidas?`, options: ['meio segundo', '1 segundo', '2 segundos'], answer, retry: 'São 60 segundos divididos pelo BPM: 60 ÷ 60 = 1 s; 60 ÷ 120 = 0,5 s.' };
    }
    const fast = r() < 0.5;
    return { prompt: 'Ouça os dois trechos. O SEGUNDO é mais rápido ou mais lento?', options: ['mais rápido', 'mais lento'], answer: fast ? 'mais rápido' : 'mais lento', sounds: [{ label: '▶ Primeiro', notes: Array(4).fill('D3'), bpm: 80 }, { label: '▶ Segundo', notes: Array(4).fill('D3'), bpm: fast ? 112 : 56 }], retry: 'Bata o pé junto com cada trecho e compare a velocidade do seu pé.' };
  },
};

export const LEVEL1: Lesson[] = [L1, L2, L3, L4, L5, L6, L7, L8];

/** Níveis seguintes: planejados em docs/CURRICULO.md, ainda sem aulas. */
export const PLANNED: { level: number; title: string; units: string[] }[] = [
  { level: 5, title: 'Groove e ritmo aplicado', units: ['Tempo forte e fraco', 'Antecipação', 'Ghost notes', 'Espaço', 'Articulação', 'Construção de grooves'] },
  { level: 6, title: 'Walking bass', units: ['Conceito', 'Fundamentais', 'Notas do acorde', 'Aproximações', 'Cromatismo', 'Condução', 'II–V–I', 'Blues de 12 compassos'] },
  { level: 7, title: 'Harmonia aplicada ao baixo', units: ['Inversões', 'Notas de passagem', 'Condução suave', 'Baixos alternativos', 'Fundamental e baixo tocado', 'Tensões'] },
  { level: 8, title: 'Vocabulário musical', units: ['Motivos', 'Ostinatos', 'Frases de ligação', 'Licks', 'Riffs', 'Fills', 'Clichês', 'Variação'] },
  { level: 9, title: 'Estilos', units: ['Blues', 'Jazz', 'Soul e Motown', 'Funk', 'R&B e neo-soul', 'Gospel', 'Disco, rock e pop', 'Reggae', 'Bossa, samba e MPB', 'Afrobeat e fusion'] },
  { level: 10, title: 'Criação e improvisação', units: ['Linhas próprias', 'Variar ritmos', 'Antecipações', 'Frases', 'Improvisação guiada', 'Identidade musical'] },
];

const key = (q: Question) => [q.prompt, q.answer, q.staff?.clef, q.staff?.notes?.join(), q.staff?.rhythm, q.choices?.join(), q.staff?.signature, JSON.stringify(q.staff?.columns), q.sounds?.map(s => s.notes.join() + s.bpm + s.rhythm + JSON.stringify(s.columns)).join()].join('|');

export function examQuestions(lesson: Lesson, seed: number): Question[] {
  const r = rng(seed);
  const out: Question[] = [];
  for (let guard = 0; out.length < lesson.count && guard < 400; guard++) {
    const q = lesson.quiz(r);
    if (guard < 300 && out.some(o => key(o) === key(q))) continue; // sem perguntas idênticas
    // em escolhas de duas opções, a mesma resposta aparece no máximo 2/3 das vezes
    if (guard < 300 && q.options?.length === 2 && out.filter(o => o.answer === q.answer).length >= Math.floor((lesson.count * 2) / 3)) continue;
    out.push(q);
  }
  return out;
}

/** Teste de nivelamento: pula o Nível 1 para quem já lê. */
export function placement(seed: number): Question[] {
  return [1, 2, 4, 4, 4, 5, 5, 6, 6, 3].map((l, i) => LEVEL1[l].quiz(rng(seed * 31 + i * 977 + 1)));
}
export const PLACEMENT_PASS = 9;


/** Erro dos toques (ms) em relação aos pulsos; toque sem pulso próximo não conta. */
export function tapScore(taps: number[], beats: number[]) {
  const used = new Set<number>(), errs: number[] = [];
  // janela pela menor distância entre ataques (ritmos têm figuras desiguais)
  const half = beats.length > 1 ? Math.min(...beats.slice(1).map((b, i) => b - beats[i])) / 2 : 0.4;
  for (const b of beats) {
    let best = -1;
    taps.forEach((t, i) => { if (!used.has(i) && Math.abs(t - b) < half && (best < 0 || Math.abs(t - b) < Math.abs(taps[best] - b))) best = i; });
    if (best >= 0) { used.add(best); errs.push((taps[best] - b) * 1000); }
  }
  const n = errs.length || 1;
  return { hits: errs.length, extra: taps.length - used.size, meanMs: Math.round(errs.reduce((a, e) => a + Math.abs(e), 0) / n), biasMs: Math.round(errs.reduce((a, e) => a + e, 0) / n) };
}

export interface BoardRules { maxOffset: number; naturalsOnly: boolean; hideNames: boolean }
/** O braço cresce com o aluno: 1.1 só cordas soltas; até 1.6 naturais em 1ª posição. */
export const rulesFor = (lessonId: string): BoardRules => ({
  maxOffset: lessonId === '1.1' ? 0 : lessonId >= '1.7' ? 6 : 5,
  naturalsOnly: lessonId < '1.7',
  hideNames: lessonId < '1.4',
});
