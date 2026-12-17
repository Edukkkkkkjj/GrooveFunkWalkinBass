// Nível 3 · Fundamentos da harmonia. Notas e gabaritos saem de src/learn/harmony.ts.
import { Lesson, Question, Sound, StaffView, pick, shuffle } from './lessons';
import { ScaleKind, chordNotes, bassNote, column, field, scale, word } from './harmony';
import { signatureOf } from './GrandStaffData';
import { FN_NAME, leadingChords, pretty, territory } from '../core/wheel';

type Col = NonNullable<StaffView['columns']>[number];
const seq = (notes: string[], labels?: string[]): Col[] => notes.map((n, i) => ({ b: [n], label: labels?.[i] ?? word(n) }));
const sound = (label: string, columns: Col[], bpm = 96, indices?: number[]): Sound => ({ label, notes: [], columns, bpm, indices });
const stacked = (notes: string[]): Col[] => [{ b: notes }];
const arpeggio = (symbol: string) => sound('Uma nota de cada vez', chordNotes(symbol).map(n => ({ t: [n] })), 108, chordNotes(symbol).map(() => 0));
const together = (label: string, symbol: string) => sound(label, [column(symbol)], 40, [0]);
const triadViews = (symbol: string): StaffView => ({ columns: [column(symbol)] });
const inOrder = (r: () => number, right: string, pool: string[], n = 4) => shuffle(r, [right, ...shuffle(r, pool.filter(p => p !== right)).slice(0, n - 1)]);

const MAJOR_KEYS = ['C', 'G', 'D', 'A', 'F', 'Bb', 'Eb'];
const KEY_WORD: Record<string, string> = { C: 'Dó', D: 'Ré', E: 'Mi', F: 'Fá', G: 'Sol', A: 'Lá', B: 'Si', Bb: 'Si♭', Eb: 'Mi♭' };
const NATURALS = ['C2', 'D2', 'E2', 'F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3', 'A3', 'B3', 'C4'];
const ORDINAL = ['', '1ª', '2ª', '3ª', '4ª', '5ª', '6ª', '7ª', '8ª'];

const L1: Lesson = {
  id: '3.1', title: 'Intervalos', goal: 'medir a distância entre duas notas pelo nome e reconhecer terça maior e menor.',
  steps: [
    { kind: 'ideia', text: 'INTERVALO é a distância entre duas notas. O número conta os NOMES, incluindo a primeira e a última: Dó(1) Ré(2) Mi(3) é uma TERÇA.', staff: { columns: seq(['C3', 'D3', 'E3'], ['1', '2', '3']) }, sounds: [sound('Dó, Ré, Mi', seq(['C3', 'D3', 'E3']))] },
    { kind: 'veja', text: 'Na pauta: a terça vai de uma linha para a linha seguinte (ou de espaço para espaço). A quinta pula uma linha (ou um espaço) no meio.', staff: { columns: [{ b: ['C3', 'E3'], label: '3ª' }, { b: ['C3', 'G3'], label: '5ª' }, { b: ['C3', 'C4'], label: '8ª' }] }, sounds: [sound('3ª, 5ª e 8ª', [{ b: ['C3', 'E3'] }, { b: ['C3', 'G3'] }, { b: ['C3', 'C4'] }], 60)] },
    { kind: 'ouça', text: 'Mesmo número, tamanhos diferentes: TERÇA MAIOR tem 4 semitons (clara); TERÇA MENOR tem 3 (escura).', staff: { columns: [{ b: ['C3', 'E3'], label: '3ª maior' }, { b: ['C3', 'Eb3'], label: '3ª menor' }] }, sounds: [sound('3ª maior', [{ b: ['C3'] }, { b: ['E3'] }], 80, [0, 0]), sound('3ª menor', [{ b: ['C3'] }, { b: ['Eb3'] }], 80, [1, 1])] },
    { kind: 'no violoncelo', text: 'Do Dó na corda Sol (4º dedo), o Mi está na corda Ré, 1º dedo: a terça maior fica logo ao lado.', board: ['C3', 'E3'], sounds: [{ label: 'Dó e Mi', notes: ['C3', 'E3'] }] },
  ],
  summary: ['O número do intervalo conta os nomes, incluindo as pontas.', 'Terça maior = 4 semitons; menor = 3.', 'Oitava: mesmo nome, mais agudo.'],
  count: 7, pass: 6,
  quiz: r => {
    if (r() < 0.4) {
      const answer = pick(r, ['terça maior', 'terça menor']);
      const root = pick(r, ['C3', 'F2', 'G2']);
      const top = { C3: ['E3', 'Eb3'], F2: ['A2', 'Ab2'], G2: ['B2', 'Bb2'] }[root as 'C3'][answer === 'terça maior' ? 0 : 1];
      return { prompt: 'Ouça as duas notas. Que terça é esta?', options: ['terça maior', 'terça menor'], answer, sounds: [sound('▶ Ouvir', [{ b: [root] }, { b: [top] }, { b: [root, top] }], 72)], retry: `Era ${answer}. A maior soa aberta e clara; a menor, fechada e escura.` };
    }
    const n = pick(r, [2, 3, 4, 5, 6, 8]), i = Math.floor(r() * (NATURALS.length - n + 1));
    const pair = [NATURALS[i], NATURALS[i + n - 1]];
    return { prompt: 'Que intervalo há entre as duas notas?', staff: { columns: seq(pair, ['', '']) }, options: inOrder(r, ORDINAL[n], [2, 3, 4, 5, 6, 8].map(k => ORDINAL[k])), answer: ORDINAL[n], retry: `Conte os nomes de ${word(pair[0])} até ${word(pair[1])}, contando as duas pontas: dá ${ORDINAL[n]}.` };
  },
};

const L2: Lesson = {
  id: '3.2', title: 'Escala maior', goal: 'montar a escala maior a partir de qualquer nota com a fórmula T T S T T T S.',
  steps: [
    { kind: 'ideia', text: 'ESCALA é uma escada de notas. A maior segue sempre esta fórmula de tons (T) e semitons (S): T T S T T T S.', staff: { columns: seq(scale('C', 'maior'), ['1', '2', '3', '4', '5', '6', '7', '8']) }, sounds: [sound('Escala de Dó maior', seq(scale('C', 'maior')), 100)] },
    { kind: 'veja', text: 'Em Dó maior os semitons caem sozinhos em Mi–Fá e Si–Dó: nenhuma alteração.', staff: { columns: seq(scale('C', 'maior'), ['Dó T', 'Ré T', 'Mi S', 'Fá T', 'Sol T', 'Lá T', 'Si S', 'Dó']) }, sounds: [sound('Ouvir', seq(scale('C', 'maior')), 100)] },
    { kind: 'veja', text: 'Começando em Sol, a fórmula EXIGE um Fá♯: sem ele o penúltimo passo (Mi–Fá) viraria semitom e o último, tom.', staff: { columns: seq(scale('G', 'maior')) }, sounds: [sound('Sol maior', seq(scale('G', 'maior')), 100)] },
    { kind: 'no violoncelo', text: 'Ré maior em 1ª posição (com extensão no Fá♯ e no Dó♯): duas cordas, a mesma forma.', board: scale('D', 'maior'), sounds: [{ label: 'Ré maior', notes: scale('D', 'maior'), bpm: 80 }] },
  ],
  summary: ['Escala maior: T T S T T T S.', 'A fórmula determina os sustenidos e bemóis.', 'Cada degrau tem um número: 1 é a tônica.'],
  count: 6, pass: 5,
  quiz: r => {
    const tonic = pick(r, ['C', 'G', 'D', 'F', 'A', 'Bb']), notes = scale(tonic, 'maior');
    const degree = pick(r, [2, 3, 4, 5, 6, 7]), answer = word(notes[degree - 1]);
    const pool = [...new Set(['C', 'G', 'D', 'F', 'A', 'Bb'].flatMap(k => scale(k, 'maior').map(word)))];
    return { prompt: `Qual é o ${degree}º grau de ${KEY_WORD[tonic]} maior?`, options: inOrder(r, answer, pool), answer, retry: `Suba a fórmula T T S T T T S a partir de ${KEY_WORD[tonic]}: ${notes.slice(0, degree).map(word).join(', ')}.`, explain: { columns: seq(notes) } };
  },
};

const L3: Lesson = {
  id: '3.3', title: 'Armadura de clave', goal: 'reconhecer a tonalidade maior pelos sustenidos ou bemóis no começo da pauta.',
  steps: [
    { kind: 'ideia', text: 'Em vez de repetir o sinal em cada nota, escrevemos os sustenidos ou bemóis da escala UMA vez, ao lado da clave: a ARMADURA.', staff: { signature: 'G', columns: seq(scale('G', 'maior')) }, sounds: [sound('Sol maior', seq(scale('G', 'maior')), 100)] },
    { kind: 'veja', text: 'Ré maior tem dois sustenidos: Fá♯ e Dó♯. Todo Fá e todo Dó da música são sustenidos, em qualquer oitava.', staff: { signature: 'D', columns: seq(scale('D', 'maior')) }, sounds: [sound('Ré maior', seq(scale('D', 'maior')), 100)] },
    { kind: 'veja', text: 'Com bemóis: Fá maior tem o Si♭; Si♭ maior tem Si♭ e Mi♭.', staff: { signature: 'Bb', columns: seq(scale('Bb', 'maior')) }, sounds: [sound('Si♭ maior', seq(scale('Bb', 'maior')), 100)] },
    { kind: 'ideia', text: 'Atalho: com sustenidos, a tônica é meio tom acima do ÚLTIMO sustenido. Com bemóis, é o PENÚLTIMO bemol (Fá maior, com um só, decora-se).', staff: { signature: 'A', columns: seq(scale('A', 'maior')) }, sounds: [sound('Lá maior', seq(scale('A', 'maior')), 100)] },
  ],
  summary: ['A armadura vale para a música inteira.', 'Sem sinais: Dó maior (ou Lá menor).', 'Sol 1♯, Ré 2♯, Lá 3♯, Fá 1♭, Si♭ 2♭, Mi♭ 3♭.'],
  count: 6, pass: 5,
  quiz: r => {
    const key = pick(r, MAJOR_KEYS), count = signatureOf(key).length;
    const label = (k: string) => `${KEY_WORD[k]} maior`;
    return {
      prompt: 'Que tonalidade maior tem esta armadura?', staff: { signature: key, columns: [{}] }, answer: label(key), options: inOrder(r, label(key), MAJOR_KEYS.map(label)),
      retry: count === 0 ? 'Sem nenhum sinal: Dó maior.' : `São ${count} ${signatureOf(key)[0].alter > 0 ? 'sustenidos' : 'bemóis'}: ${label(key)}.`,
    };
  },
};

const KINDS: ScaleKind[] = ['maior', 'menor natural', 'menor harmônica'];
const L4: Lesson = {
  id: '3.4', title: 'Escalas menores', goal: 'ouvir a diferença entre maior, menor natural e menor harmônica.',
  steps: [
    { kind: 'ideia', text: 'A escala MENOR NATURAL usa T S T T S T T. Lá menor usa as mesmas notas de Dó maior, começando em Lá: são RELATIVAS.', staff: { columns: seq(scale('A', 'menor natural')) }, sounds: [sound('Lá menor natural', seq(scale('A', 'menor natural')), 100)] },
    { kind: 'veja', text: 'A MENOR HARMÔNICA sobe o 7º grau (Sol♯). Ele “puxa” de volta para a tônica.', staff: { columns: seq(scale('A', 'menor harmônica')) }, sounds: [sound('Lá menor harmônica', seq(scale('A', 'menor harmônica')), 100)] },
    { kind: 'ouça', text: 'Compare: maior soa aberta; menor natural, sombria; harmônica, com um passo largo perto do fim.', staff: { columns: seq(scale('A', 'menor harmônica')) }, sounds: KINDS.map(k => sound(`Lá ${k}`, seq(scale('A', k)), 108)) },
    { kind: 'no violoncelo', text: 'Lá menor começa no 1º dedo da corda Sol (o Lá) e sobe até o Lá solto.', board: scale('A', 'menor natural'), sounds: [{ label: 'Lá menor', notes: scale('A', 'menor natural'), bpm: 80 }] },
  ],
  summary: ['Relativa menor: começa no 6º grau da maior.', 'Menor natural: mesmas notas da relativa.', 'Menor harmônica: 7º grau elevado.'],
  count: 6, pass: 5,
  quiz: r => {
    if (r() < 0.6) {
      const kind = pick(r, KINDS), tonic = pick(r, ['A', 'D', 'E']);
      return { prompt: 'Ouça a escala. Qual é o tipo?', options: KINDS, answer: kind, sounds: [sound('▶ Ouvir', seq(scale(tonic, kind)), 108)], retry: `Era ${kind}. Repare na 3ª nota (maior ou menor) e no passo antes da última.` };
    }
    const major = pick(r, ['C', 'G', 'F', 'D', 'Bb']), rel = `${word(scale(major, 'maior')[5])} menor`;
    return { prompt: `Qual é a relativa menor de ${KEY_WORD[major]} maior?`, options: inOrder(r, rel, ['Lá menor', 'Mi menor', 'Ré menor', 'Si menor', 'Sol menor']), answer: rel, retry: `Vá ao 6º grau de ${KEY_WORD[major]} maior: ${rel}.` };
  },
};

const TRIADS = ['C', 'F', 'G', 'D', 'A', 'Dm', 'Em', 'Am', 'Bb', 'E'];
const L5: Lesson = {
  id: '3.5', title: 'Tríades', goal: 'montar um acorde de três notas: fundamental, terça e quinta.',
  steps: [
    { kind: 'ideia', text: 'ACORDE são notas soando juntas. A TRÍADE empilha terças: fundamental (1), terça (3) e quinta (5).', staff: triadViews('C'), sounds: [arpeggio('C'), together('Juntas', 'C')] },
    { kind: 'veja', text: 'Em cima (clave de Sol), o acorde; embaixo (clave de Fá), a voz do baixo: a FUNDAMENTAL, que dá o nome.', staff: { columns: [column('C'), column('F'), column('G'), column('C')] }, sounds: [sound('Ouvir a sequência', [column('C'), column('F'), column('G'), column('C')], 60)] },
    { kind: 'veja', text: 'Sol maior: Sol, Si, Ré. Na pauta, três notas em linhas (ou espaços) seguidos.', staff: triadViews('G'), sounds: [arpeggio('G'), together('Juntas', 'G')] },
    { kind: 'no violoncelo', text: 'No cello, o acorde vira ARPEJO: uma nota de cada vez. Dó maior: Dó, Mi, Sol.', board: ['C3', 'E3', 'G3'], sounds: [{ label: 'Arpejo de Dó', notes: ['C3', 'E3', 'G3'], bpm: 80 }] },
  ],
  summary: ['Tríade = 1, 3 e 5.', 'O baixo costuma tocar a fundamental.', 'No cello, o acorde se toca em arpejo.'],
  count: 6, pass: 5,
  quiz: r => {
    const symbol = pick(r, TRIADS), notes = chordNotes(symbol).map(word);
    const which = pick(r, [0, 1, 2]), name = ['a fundamental', 'a terça', 'a quinta'][which];
    return { prompt: `No acorde ${symbol}, qual nota é ${name}?`, staff: triadViews(symbol), options: shuffle(r, notes), answer: notes[which], retry: `${symbol}: ${notes.join(', ')}. De baixo para cima na clave de Sol: fundamental, terça, quinta.` };
  },
};

const QUALITY = [['', 'maior'], ['m', 'menor'], ['dim', 'diminuto'], ['aug', 'aumentado']] as const;
const L6: Lesson = {
  id: '3.6', title: 'Maiores, menores e companhia', goal: 'ouvir e ler a diferença entre acordes maiores, menores e diminutos.',
  steps: [
    { kind: 'ideia', text: 'A TERÇA decide o caráter: maior (4 semitons) ou menor (3). A quinta costuma ser a mesma.', staff: { columns: [column('C'), column('Cm')] }, sounds: [sound('C maior, depois C menor', [column('C'), column('Cm')], 50)] },
    { kind: 'veja', text: 'Cm: Dó, Mi♭, Sol. Só a terça desceu meio tom.', staff: triadViews('Cm'), sounds: [arpeggio('Cm'), together('Juntas', 'Cm')] },
    { kind: 'ouça', text: 'Se a quinta também mexe: DIMINUTO (menor com quinta abaixada) e AUMENTADO (maior com quinta elevada).', staff: { columns: [column('C'), column('Cm'), column('Cdim'), column('Caug')] }, sounds: [sound('Os quatro', [column('C'), column('Cm'), column('Cdim'), column('Caug')], 50)] },
    { kind: 'no violoncelo', text: 'Alterne Mi e Mi♭ sobre o Dó e ouça o acorde mudar de cor.', board: ['C3', 'E3', 'Eb3', 'G3'], sounds: [{ label: 'Maior e menor', notes: ['C3', 'E3', 'G3', 'C3', 'Eb3', 'G3'], bpm: 90 }] },
  ],
  summary: ['Maior: 3ª maior + 5ª justa.', 'Menor: 3ª menor + 5ª justa.', 'Cifra: C maior, Cm menor, C° diminuto, C+ aumentado.'],
  count: 6, pass: 5,
  quiz: r => {
    const root = pick(r, ['C', 'D', 'F', 'G', 'A']);
    const [suffix, answer] = pick(r, r() < 0.7 ? QUALITY.slice(0, 3) : QUALITY);
    const symbol = root + suffix;
    return { prompt: 'Ouça o acorde. Ele é…', options: QUALITY.map(q => q[1]), answer, sounds: [sound('▶ Ouvir', [...chordNotes(symbol).map(n => ({ t: [n] })), { t: chordNotes(symbol), b: [bassNote(symbol)] }], 80)], retry: `Era ${answer} (${symbol}): ${chordNotes(symbol).map(word).join(', ')}.` };
  },
};

const SEVENTHS = [['maj7', 'sétima maior (maj7)'], ['7', 'dominante (7)'], ['m7', 'menor com sétima (m7)'], ['m7b5', 'meio-diminuto (m7♭5)']] as const;
const L7: Lesson = {
  id: '3.7', title: 'Tétrades', goal: 'acrescentar a sétima e reconhecer os quatro acordes mais usados.',
  steps: [
    { kind: 'ideia', text: 'Empilhando mais uma terça surge a SÉTIMA: acorde de quatro notas.', staff: triadViews('Cmaj7'), sounds: [arpeggio('Cmaj7'), together('Juntas', 'Cmaj7')] },
    { kind: 'veja', text: 'G7, o DOMINANTE: Sol, Si, Ré, Fá. Ele cria tensão e pede para voltar ao C.', staff: { columns: [column('G7'), column('C')] }, sounds: [sound('G7 → C', [column('G7'), column('C')], 48)] },
    { kind: 'ouça', text: 'Quatro cores sobre o mesmo Dó: maj7, 7, m7 e m7♭5.', staff: { columns: [column('Cmaj7'), column('C7'), column('Cm7'), column('Cm7b5')] }, sounds: [sound('As quatro', [column('Cmaj7'), column('C7'), column('Cm7'), column('Cm7b5')], 48)] },
    { kind: 'no violoncelo', text: 'Arpejo de G7 em 1ª posição, das cordas Sol e Ré.', board: ['G2', 'B2', 'D3', 'F3'], sounds: [{ label: 'Arpejo de G7', notes: ['G2', 'B2', 'D3', 'F3'], bpm: 80 }] },
  ],
  summary: ['Tétrade = 1, 3, 5, 7.', '7 (dominante) = terça maior + sétima menor.', 'maj7, 7, m7, m7♭5.'],
  count: 6, pass: 5,
  quiz: r => {
    const root = pick(r, ['C', 'D', 'G', 'A', 'F']), [suffix, answer] = pick(r, SEVENTHS), symbol = root + suffix, notes = chordNotes(symbol).map(word);
    if (r() < 0.5) return { prompt: `Qual é a sétima de ${symbol}?`, staff: triadViews(symbol), options: shuffle(r, notes), answer: notes[3], retry: `${symbol}: ${notes.join(', ')}. A sétima é a nota do topo.` };
    return { prompt: 'Que tipo de tétrade é este?', staff: { columns: [column(symbol, '?')] }, options: SEVENTHS.map(s => s[1]), answer, sounds: [sound('▶ Ouvir', [column(symbol, '?')], 40)], retry: `Era ${answer}: ${notes.join(', ')}.` };
  },
};

const DEGREES = ['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii°'];
const fieldCols = (key: string) => {
  const roots = scale(key, 'maior', 2);
  return field(key).map((c, i) => ({ t: chordNotes(c), b: [roots[i]], label: `${DEGREES[i]} ${pretty(c)}` }));
};
/** Som com a cifra de cada coluna, para a bolinha da roda saber onde pousar. */
const wheelSound = (label: string, chords: string[], bpm = 66): Sound => ({ label, notes: [], bpm, chords, columns: chords.map(c => column(c)) });
const lead = leadingChords('C');
const L8: Lesson = {
  id: '3.8', title: 'Campo harmônico', goal: 'saber quais acordes “moram” em uma tonalidade e o papel de I, IV e V.',
  steps: [
    { kind: 'ideia', text: 'Montando uma tríade em cada grau da escala, só com notas dela, surge o CAMPO HARMÔNICO: a família de acordes da tonalidade.', staff: { columns: fieldCols('C') }, sounds: [sound('Os sete acordes', fieldCols('C'), 64)] },
    { kind: 'veja', text: 'Troque de tom e a receita não muda. Em Sol maior (um sustenido na armadura) a ordem é a mesma de Dó: M · m · m · M · M · m · °.', staff: { signature: 'G', columns: fieldCols('G') }, sounds: [sound('Sol maior', fieldCols('G'), 64)] },
    { kind: 'veja', text: 'Na RODA DAS QUINTAS, de fora: acordes maiores; de dentro: os menores. Os sete do tom formam um bloco só, colorido por FUNÇÃO. Tônica (I, iii, vi): casa, repouso. Subdominante (ii, IV): sai de casa. Dominante (V, vii°): tensão que pede volta.', wheel: { key: 'C' }, sounds: [wheelSound('Os sete acordes', territory('C').map(f => f.symbol), 64)] },
    { kind: 'ouça', text: `O vii° é o mais instável: ${pretty(lead.triad)} empilha duas terças menores (Si–Ré–Fá). Com a sétima (Lá) vira viiø, meio-diminuto: mais macio, mas ainda pede para resolver no I.`, wheel: { key: 'C' }, sounds: [wheelSound('vii° → I', [lead.triad, 'C'], 56), wheelSound('viiø → I', [lead.seventh, 'C'], 56)] },
    { kind: 'ouça', text: 'Gire o tom e troque a progressão. I–IV–V, ii–V–I e I–vi–ii–V desenham o MESMO caminho na roda em qualquer tom. Ouça em dois tons e compare.', wheel: { key: 'C', selector: true, progression: 'ii–V–I' } },
    { kind: 'ouça', text: 'I é a casa, IV dá movimento, V cria tensão e volta para casa. Em Ré maior: D – G – A – D.', staff: { signature: 'D', columns: [column('D', 'I · casa'), column('G', 'IV · movimento'), column('A', 'V · tensão'), column('D', 'I · volta')] }, sounds: [sound('D G A D', [column('D'), column('G'), column('A'), column('D')], 56)] },
    { kind: 'veja', text: 'Mais acordes por compasso não significa menos liberdade: cada estilo a coloca num lugar.', table: { head: ['Estilo', 'Acordes por compasso', 'Onde fica a liberdade'], rows: [
      ['Funk (vamp)', '1 acorde por vários compassos', 'No ritmo: síncopes, notas fantasma, pausas'],
      ['Pop e rock', '1 a 2, tríades', 'Pouca: fundamentais e padrão repetido'],
      ['Blues', '1 por compasso (I, IV, V)', 'Na melodia e no balanço'],
      ['Jazz (walking)', '2 a 4, com ii–V–I', 'Na harmonia: aproximações e substituições'],
    ], note: 'Tendências gerais, não regras.' } },
    { kind: 'no violoncelo', text: 'As três fundamentais de Ré maior ficam à mão: o Ré e o Sol são cordas soltas; o Lá está no 1º dedo da corda Sol.', board: ['D3', 'G2', 'A2'], sounds: [{ label: 'D, G, A no baixo', notes: ['D3', 'G2', 'A2', 'D3'], bpm: 70 }] },
  ],
  summary: ['Campo harmônico maior: I ii iii IV V vi vii°.', 'Tônica (I iii vi), subdominante (ii IV), dominante (V vii°).', 'O desenho na roda é igual em todos os tons.', 'O baixista conduz essas fundamentais.'],
  count: 7, pass: 6,
  quiz: r => {
    const key = pick(r, ['C', 'G', 'D', 'F', 'A']), chords = field(key), i = pick(r, [0, 1, 3, 4, 5]);
    if (r() < 0.3) {
      const f = territory(key)[pick(r, [1, 3, 4, 5])];
      return { prompt: `Em ${KEY_WORD[key]} maior, o ${pretty(f.symbol)} (${f.roman}) tem função de…`, options: Object.values(FN_NAME), answer: FN_NAME[f.fn], retry: `${f.roman} é ${FN_NAME[f.fn]}: tônica = I iii vi, subdominante = ii IV, dominante = V vii°.`, explain: { signature: key, columns: fieldCols(key) } };
    }
    return { prompt: `Em ${KEY_WORD[key]} maior, qual é o acorde do grau ${DEGREES[i]}?`, options: inOrder(r, chords[i], chords), answer: chords[i], retry: `Campo de ${KEY_WORD[key]} maior: ${chords.join(', ')}.`, explain: { signature: key, columns: fieldCols(key) } };
  },
};

export const LEVEL3: Lesson[] = [L1, L2, L3, L4, L5, L6, L7, L8];
