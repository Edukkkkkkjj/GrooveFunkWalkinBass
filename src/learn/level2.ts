// Nível 2 · Ritmo e figuras. O gabarito sai de src/learn/rhythm.ts, não é escrito à mão.
import { Lesson, Question, Sound, StaffView, pick, shuffle } from './lessons';
import { BEATS, FIG_NAME, Fig, parseRhythm, totalBeats } from './rhythm';

export const play = (rhythm: string, meter = 4, bpm = 72, label = 'Ouvir com metrônomo'): Sound => ({ label, notes: [], rhythm, meter, bpm });
export const view = (rhythm: string, meter: number | undefined = 4, extra: StaffView = {}): StaffView => ({ rhythm, meter, count: true, ...extra });
const one = (fig: string, extra: StaffView = {}): StaffView => ({ rhythm: fig, names: false, ...extra });
const beatsText = (n: number) => ({ 0.25: 'um quarto de tempo', 0.5: 'meio tempo', 0.75: 'três quartos de tempo', 1: '1 tempo', 1.5: '1 tempo e meio', 2: '2 tempos', 3: '3 tempos', 4: '4 tempos', 6: '6 tempos' } as Record<number, string>)[n];

/** Ouvir e escolher, entre três compassos escritos, o que soou. */
export function which(r: () => number, pool: string[], meter = 4): Question {
  const choices = shuffle(r, pool).slice(0, 3);
  const right = Math.floor(r() * choices.length);
  const letters = 'ABC'.slice(0, choices.length).split('');
  return {
    prompt: 'Qual destes compassos você ouviu?', choices, options: letters, answer: letters[right], meter,
    sounds: [play(choices[right], meter, 72, '▶ Ouvir o ritmo')],
    retry: `Era o ${letters[right]}. Ouça de novo contando em voz alta e acompanhe com o dedo cada figura.`,
  };
}
const duration = (r: () => number, figs: string[]): Question => {
  const fig = pick(r, figs), n = parseRhythm(fig)[0].beats, ans = beatsText(n);
  const all = ['um quarto de tempo', 'meio tempo', '1 tempo', '1 tempo e meio', '2 tempos', '3 tempos', '4 tempos'];
  const picked = new Set([ans, ...shuffle(r, all.filter(o => o !== ans)).slice(0, 3)]);
  return {
    prompt: 'Quanto dura esta figura?', staff: one(fig), answer: ans,
    options: all.filter(o => picked.has(o)),
    retry: `Era ${ans}. Lembre a escada: semibreve 4, mínima 2, semínima 1, colcheia meio, semicolcheia um quarto.`,
  };
};
const figName = (r: () => number, figs: Fig[], rest = false): Question => {
  const fig = pick(r, figs), label = (f: Fig) => (rest ? `pausa de ${FIG_NAME[f]}` : FIG_NAME[f]);
  return {
    prompt: rest ? 'Que pausa é esta?' : 'Que figura é esta?', staff: one(rest ? `${fig}r` : fig), answer: label(fig),
    options: (['w', 'h', 'q', 'e', 's'] as Fig[]).filter(f => figs.includes(f)).map(label),
    retry: `Era ${label(fig)}, que vale ${beatsText(BEATS[fig])}.`,
  };
};

const L1: Lesson = {
  id: '2.1', title: 'Semibreve, mínima e semínima', goal: 'saber quantos tempos cada uma dessas três figuras dura.',
  steps: [
    { kind: 'ideia', text: 'A altura da nota diz QUAL som tocar. O desenho da nota (a figura) diz QUANTO TEMPO ele dura, medido em pulsos.', staff: one('q') },
    { kind: 'veja', text: 'SEMÍNIMA: bolinha cheia com haste. Dura 1 tempo. Quatro semínimas, um som em cada pulso.', staff: view('q q q q', 4, { names: true }), sounds: [play('q q q q')] },
    { kind: 'veja', text: 'MÍNIMA: bolinha vazada com haste. Dura 2 tempos: você toca no 1 e sustenta pelo 2.', staff: view('h h', 4, { names: true }), sounds: [play('h h')] },
    { kind: 'veja', text: 'SEMIBREVE: bolinha vazada, sem haste. Dura 4 tempos: uma arcada longa.', staff: view('w', 4, { names: true }), sounds: [play('w')] },
    { kind: 'no violoncelo', text: 'Na corda Ré solta, com o arco: semibreve usa o arco inteiro devagar; semínima usa um pedaço a cada pulso. A demonstração soa em piano, só para marcar a duração.', staff: view('w | q q q q', 4), sounds: [play('w | q q q q')] },
    { kind: 'experimente', text: 'Toque o ritmo: ouça os 4 cliques de preparo e marque só o INÍCIO de cada nota.', staff: view('q q h | h q q', 4), tap: { bpm: 66, beats: 6, rhythm: 'q q h | h q q' } },
  ],
  summary: ['Semibreve = 4 tempos, mínima = 2, semínima = 1.', 'Cada figura vale o dobro da seguinte.', 'Sustentar é contar até o fim da figura.'],
  count: 7, pass: 6,
  quiz: r => (r() < 0.35 ? which(r, ['q q q q', 'h h', 'w', 'h q q', 'q q h', 'q h q']) : r() < 0.5 ? figName(r, ['w', 'h', 'q']) : duration(r, ['w', 'h', 'q'])),
};

const L2: Lesson = {
  id: '2.2', title: 'Compasso e fórmula de compasso', goal: 'ler 2/4, 3/4 e 4/4 e perceber onde cada compasso começa.',
  steps: [
    { kind: 'ideia', text: 'Os pulsos se organizam em grupos iguais chamados COMPASSOS, separados por uma barra vertical.', staff: view('q q q q | q q q q') },
    { kind: 'veja', text: 'Os números no começo são a FÓRMULA DE COMPASSO. Em 4/4, o de cima diz quantos tempos há; o de baixo (4) diz que a semínima vale 1 tempo.', staff: view('q q q q | q q q q', 4), sounds: [play('q q q q | q q q q')] },
    { kind: 'ouça', text: '3/4 tem três tempos: conte 1, 2, 3. O primeiro é o TEMPO FORTE (clique mais agudo). É o compasso da valsa.', staff: view('q q q | q q q', 3), sounds: [play('q q q | q q q', 3, 84, '3/4'), play('q q | q q', 2, 84, '2/4'), play('q q q q | q q q q', 4, 84, '4/4')] },
    { kind: 'experimente', text: 'Toque em 3/4. Conte 1, 2, 3 e sinta a volta ao 1.', staff: view('q q q | h q', 3), tap: { bpm: 72, beats: 5, rhythm: 'q q q | h q' } },
  ],
  summary: ['Compasso é um grupo fixo de tempos.', 'O número de cima diz quantos; o de baixo, qual figura vale 1 tempo.', 'O tempo 1 é o mais forte: nele o baixo costuma confirmar o acorde.'],
  count: 6, pass: 5,
  quiz: r => {
    const meter = pick(r, [2, 3, 4]);
    if (r() < 0.45) {
      const figs = meter === 2 ? ['q q', 'h'] : meter === 3 ? ['q q q', 'h q', 'q h'] : ['q q q q', 'h h', 'w', 'h q q'];
      const rhythm = pick(r, figs);
      return { prompt: 'Qual é a fórmula deste compasso? (some as figuras)', staff: { rhythm }, options: ['2/4', '3/4', '4/4'], answer: `${totalBeats(parseRhythm(rhythm))}/4`, retry: 'Some os tempos das figuras: esse total é o número de cima.' };
    }
    return {
      prompt: 'Ouça os cliques: o mais agudo é o tempo 1. Quantos tempos tem cada compasso?', options: ['2', '3', '4'], answer: String(meter),
      sounds: [play(Array(3).fill(Array(meter).fill('q').join(' ')).join(' | '), meter, pick(r, [80, 92, 104]), '▶ Ouvir')],
      retry: `Eram ${meter}. Conte a partir de um clique agudo até o próximo.`,
    };
  },
};

const L3: Lesson = {
  id: '2.3', title: 'Pausas', goal: 'ler o silêncio e contá-lo com a mesma precisão que o som.',
  steps: [
    { kind: 'ideia', text: 'Silêncio também é música. Cada figura tem uma PAUSA de mesma duração.', staff: view('q qr q qr', 4) },
    { kind: 'veja', text: 'Pausa de semínima (o “raiozinho”) vale 1 tempo. A contagem em cinza continua, mesmo sem som.', staff: view('q qr q qr', 4), sounds: [play('q qr q qr')] },
    { kind: 'veja', text: 'Pausa de mínima fica SENTADA sobre a 3ª linha (2 tempos). Pausa de semibreve fica PENDURADA na 4ª linha (compasso inteiro).', staff: view('h hr | wr', 4), sounds: [play('h hr | wr')] },
    { kind: 'no violoncelo', text: 'No cello, pausa é parar o som de propósito: encoste o arco na corda ou pouse um dedo sobre a corda solta que ainda vibra.', staff: view('q qr q qr', 4), sounds: [play('q qr q qr')] },
    { kind: 'experimente', text: 'Toque só onde há nota. Nas pausas, conte em silêncio.', staff: view('q qr q q | hr q q', 4), tap: { bpm: 66, beats: 5, rhythm: 'q qr q q | hr q q' } },
  ],
  summary: ['Cada figura tem sua pausa.', 'Mínima senta na linha; semibreve pendura.', 'No cello, silenciar é uma ação: abafe a corda.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.5 ? which(r, ['q qr q qr', 'qr q qr q', 'q q qr q', 'h hr', 'hr h', 'q qr h']) : figName(r, ['w', 'h', 'q'], true)),
};

const L4: Lesson = {
  id: '2.4', title: 'Colcheias', goal: 'dividir o pulso em duas partes iguais, contando “1 e 2 e”.',
  steps: [
    { kind: 'ideia', text: 'Dividindo 1 tempo em duas partes iguais temos duas COLCHEIAS. Sozinha ela leva um colchete; juntas, uma barra.', staff: view('e e e e e e e e', 4) },
    { kind: 'ouça', text: 'Conte em voz alta: “1 e 2 e 3 e 4 e”. O clique cai nos números; o “e” fica no meio, entre dois cliques.', staff: view('e e e e e e e e', 4), sounds: [play('e e e e e e e e', 4, 66)] },
    { kind: 'veja', text: 'Misturando: semínima no 1, duas colcheias no 2.', staff: view('q e e q e e', 4, { names: true }), sounds: [play('q e e q e e', 4, 72)] },
    { kind: 'experimente', text: 'Toque contando “1 e 2 e”. Não apresse o “e”.', staff: view('q e e q q | e e e e h', 4), tap: { bpm: 60, beats: 10, rhythm: 'q e e q q | e e e e h' } },
  ],
  summary: ['Colcheia = meio tempo.', 'Conte “1 e 2 e 3 e 4 e”.', 'Números no clique, “e” entre os cliques.'],
  count: 7, pass: 6,
  quiz: r => (r() < 0.55 ? which(r, ['q e e q q', 'e e q e e q', 'q q e e q', 'e e e e h', 'h e e q', 'q e e h']) : r() < 0.5 ? figName(r, ['h', 'q', 'e']) : duration(r, ['e', 'q', 'h'])),
  tapExam: { bpm: 66, beats: 10, maxMs: 90, rhythm: 'e e q e e q | q e e h' },
};

const L5: Lesson = {
  id: '2.5', title: 'Semicolcheias', goal: 'dividir o pulso em quatro, contando “1 i e a”.',
  steps: [
    { kind: 'ideia', text: 'Dividindo 1 tempo em quatro partes iguais temos SEMICOLCHEIAS: barra dupla. É a engrenagem do funk.', staff: view('s s s s q s s s s q', 4) },
    { kind: 'ouça', text: 'Conte “1 i e a, 2 i e a”. Comece bem devagar: a regularidade vale mais que a velocidade.', staff: view('s s s s q s s s s q', 4), sounds: [play('s s s s q s s s s q', 4, 60)] },
    { kind: 'veja', text: 'As combinações mais comuns: uma colcheia e duas semicolcheias (“1 . e a”) e o contrário (“1 i e .”).', staff: view('e s s s s e q q', 4), sounds: [play('e s s s s e q q', 4, 60)] },
    { kind: 'experimente', text: 'Toque devagar, contando as quatro sílabas mesmo quando não há nota em todas.', staff: view('q s s s s q q | e s s q h', 4), tap: { bpm: 56, beats: 12, rhythm: 'q s s s s q q | e s s q h' } },
  ],
  summary: ['Semicolcheia = um quarto de tempo.', 'Conte “1 i e a”.', 'Barra dupla = semicolcheias.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.55 ? which(r, ['s s s s q h', 'q s s s s h', 'e s s q h', 's s e q h', 'q e s s h', 'e e s s s s h']) : r() < 0.5 ? figName(r, ['q', 'e', 's']) : duration(r, ['s', 'e', 'q'])),
};

const L6: Lesson = {
  id: '2.6', title: 'Ponto e ligadura', goal: 'calcular a duração de notas com ponto e ligadas.',
  steps: [
    { kind: 'ideia', text: 'O PONTO ao lado da figura soma metade do valor dela. Mínima (2) com ponto = 2 + 1 = 3 tempos.', staff: view('h. q', 4, { names: true }), sounds: [play('h. q')] },
    { kind: 'veja', text: 'Semínima pontuada = 1 tempo e meio. A próxima colcheia cai no “e”: conte “1 (2) e”.', staff: view('q. e q. e', 4), sounds: [play('q. e q. e')] },
    { kind: 'veja', text: 'A LIGADURA une duas notas iguais num som só: toca uma vez e sustenta a soma, inclusive atravessando a barra.', staff: view('q q h~ | h q q', 4), sounds: [play('q q h~ | h q q')] },
    { kind: 'experimente', text: 'Na ligadura NÃO toque a segunda nota.', staff: view('q. e h | q q~ q q', 4), tap: { bpm: 60, beats: 6, rhythm: 'q. e h | q q~ q q' } },
  ],
  summary: ['Ponto = mais metade do valor.', 'Ligadura soma as durações: um ataque só.', 'Semínima pontuada + colcheia é uma célula muito comum no baixo.'],
  count: 6, pass: 5,
  quiz: r => {
    if (r() < 0.45) return which(r, ['h. q', 'q. e h', 'h q. e', 'q h. ', 'q. e q. e', 'q q~ q q']);
    if (r() < 0.5) {
      const pair = pick(r, ['q~ q', 'h~ q', 'q~ e', 'h~ h']);
      const n = totalBeats(parseRhythm(pair));
      return { prompt: 'Estas notas estão ligadas. Quanto dura o som?', staff: { rhythm: pair }, options: ['1 tempo e meio', '2 tempos', '3 tempos', '4 tempos'], answer: beatsText(n), retry: `Some os dois valores: ${beatsText(n)}.` };
    }
    return duration(r, ['h.', 'q.', 'h', 'q']);
  },
};

const L7: Lesson = {
  id: '2.7', title: 'Contratempo e síncope', goal: 'tocar fora do clique sem perder o pulso.',
  steps: [
    { kind: 'ideia', text: 'CONTRATEMPO é atacar no “e”, com silêncio no número. O pé marca o pulso; a mão responde entre um passo e outro.', staff: view('er e er e er e er e', 4), sounds: [play('er e er e er e er e', 4, 66)] },
    { kind: 'veja', text: 'SÍNCOPE é atacar num lugar fraco e sustentar por cima do lugar forte: colcheia, semínima, colcheia.', staff: view('e q e q q', 4, { names: true }), sounds: [play('e q e q q', 4, 72)] },
    { kind: 'ouça', text: 'Antecipação: a nota do compasso seguinte chega um pouco antes, no “e” do 4, ligada. É assim que um groove empurra a música.', staff: view('q q q e e~ | h. q', 4), sounds: [play('q q q e e~ | h. q', 4, 84)] },
    { kind: 'no violoncelo', text: 'O contratempo fica claro se você abafar a corda no número e atacar no “e”, com arco ou pizzicato.', staff: view('er e er e q q', 4), sounds: [play('er e er e q q', 4, 72)] },
    { kind: 'experimente', text: 'Síncope: conte “1 e 2 e” sem parar, mesmo quando a nota atravessa o número.', staff: view('e q e h | er e er e h', 4), tap: { bpm: 60, beats: 7, rhythm: 'e q e h | er e er e h' } },
  ],
  summary: ['Contratempo: ataque no “e”.', 'Síncope: começa no fraco e sustenta pelo forte.', 'Antecipação: o próximo compasso chega antes.'],
  count: 6, pass: 5,
  quiz: r => which(r, ['e q e h', 'er e er e h', 'q q e q e', 'e q e q q', 'q e q e q', 'er e q er e q']),
  tapExam: { bpm: 66, beats: 8, maxMs: 90, rhythm: 'e q e q q | er e er e h' },
};

export const LEVEL2: Lesson[] = [L1, L2, L3, L4, L5, L6, L7];
