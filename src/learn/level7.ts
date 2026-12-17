// Nível 7 · Harmonia aplicada ao baixo. Inversões, notas de passagem, condução suave, baixos alternativos, tensões.
import { Lesson, Question, pick, shuffle } from './lessons';
import { chordNotes, midi, scale, word } from './harmony';
import { tones } from './level4';
import { Col, bassOf, letter, seq, shift, slashColumn, sound, spell, toBassRegister, view } from './kit';
import { chordTone, parseChord, spelledName } from '../core/music';

const TRIADS = ['C', 'F', 'G', 'D', 'Am', 'Dm', 'Em'];
const bassNames = (symbol: string) => tones(symbol).map(n => letter(n));

const bassOfSlash = (r: () => number): Question => {
  const symbol = pick(r, TRIADS), inv = pick(r, [1, 2]), note = tones(symbol)[inv], slash = `${symbol}/${letter(note)}`;
  const answer = word(toBassRegister(note));
  return {
    prompt: `A cifra é ${slash}. Qual nota o baixo toca?`, options: shuffle(r, [...new Set([...tones(symbol).map(n => word(toBassRegister(n))), word(toBassRegister(shift(tones(symbol)[0], 1)))])]), answer,
    retry: `A nota depois da barra é a do baixo: ${slash} → ${answer}. A fundamental do acorde continua sendo ${word(toBassRegister(tones(symbol)[0]))}.`,
  };
};
const inversionName = (r: () => number): Question => {
  const symbol = pick(r, TRIADS), inv = pick(r, [0, 1, 2]), names = ['fundamental', '1ª inversão (terça no baixo)', '2ª inversão (quinta no baixo)'];
  const text = inv ? `${symbol}/${bassNames(symbol)[inv]}` : symbol;
  return { prompt: `Que posição é ${text}?`, options: names, answer: names[inv], retry: `${text}: o baixo toca a ${['fundamental', 'terça', 'quinta'][inv]} do acorde.` };
};

const L1: Lesson = {
  id: '7.1', title: 'Inversões', goal: 'ler a cifra com barra e saber que nota vai para o baixo.',
  steps: [
    { kind: 'ideia', text: 'INVERTER um acorde é colocar no baixo uma nota que não é a fundamental. O acorde é o mesmo; só muda a nota mais grave. Ouça C, C/E e C/G.', staff: view(['C', 'C/E', 'C/G'].map(slashColumn)), sounds: [sound('C, C/E, C/G', ['C', 'C/E', 'C/G'].map(slashColumn), 52)] },
    { kind: 'veja', text: 'Na cifra, a nota DEPOIS DA BARRA é a do baixo. Quanto mais a nota do baixo é “estranha” ao acorde, mais ele parece suspenso.', table: { head: ['Cifra', 'Fundamental', 'Baixo', 'Posição'], rows: [['C', 'Dó', 'Dó', 'fundamental'], ['C/E', 'Dó', 'Mi', '1ª inversão'], ['C/G', 'Dó', 'Sol', '2ª inversão']] } },
    { kind: 'no violoncelo', text: 'No cello, C/E leva o Mi da corda Ré (Mi3 é a 1ª posição) ou o Mi2 na corda Dó; C/G pede o Sol solto. Escolha a oitava que deixa a mão confortável.', board: ['E2', 'G2'], sounds: [{ label: 'Mi e Sol, os baixos de C/E e C/G', notes: ['E2', 'G2'], bpm: 60 }] },
    { kind: 'experimente', text: 'Em C/E, clique na nota do baixo (qualquer oitava).', find: { where: 'braço', note: 'E2', anyOctave: true } },
  ],
  summary: ['Cifra com barra: depois dela vem a nota do baixo.', '1ª inversão: terça no baixo; 2ª: quinta.', 'O acorde é o mesmo; muda a cor e a direção da linha.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.6 ? bassOfSlash(r) : inversionName(r)),
};

// notas de passagem: a nota da escala que fica entre duas notas do acorde
const PASS = [
  { symbol: 'C', tonic: 'C', kind: 'maior' as const, from: 0, to: 1 }, { symbol: 'F', tonic: 'F', kind: 'maior' as const, from: 0, to: 1 },
  { symbol: 'G', tonic: 'G', kind: 'maior' as const, from: 0, to: 1 }, { symbol: 'D', tonic: 'D', kind: 'maior' as const, from: 0, to: 1 },
  { symbol: 'Am', tonic: 'A', kind: 'menor natural' as const, from: 1, to: 2 }, { symbol: 'Em', tonic: 'E', kind: 'menor natural' as const, from: 0, to: 1 },
];
export const passingBetween = (p: (typeof PASS)[number]) => {
  const a = tones(p.symbol)[p.from], b = tones(p.symbol)[p.to];
  const between = [...scale(p.tonic, p.kind, +a.slice(-1) - 1), ...scale(p.tonic, p.kind, +a.slice(-1))].filter(n => midi(n) > midi(a) && midi(n) < midi(b));
  return { a, b, between: [...new Set(between)] };
};
const passingQ = (r: () => number): Question => {
  const p = pick(r, PASS), { a, b, between } = passingBetween(p);
  const answer = word(between[0]);
  return {
    prompt: `Sobre ${p.symbol}, a linha vai de ${word(a)} a ${word(b)}. Qual nota da escala de ${p.tonic} ${p.kind === 'maior' ? 'maior' : 'menor'} liga as duas (nota de passagem)?`,
    options: shuffle(r, [...new Set([answer, word(shift(between[0], 1)), word(shift(a, -2)), word(shift(b, 2))])]), answer, retry: `Entre ${word(a)} e ${word(b)} na escala fica ${answer}: um passo de cada vez.`,
  };
};
const L2: Lesson = {
  id: '7.2', title: 'Notas de passagem', goal: 'ligar duas notas do acorde com a nota da escala que fica no meio.',
  steps: [
    { kind: 'ideia', text: 'Entre duas notas do acorde, muitas vezes há uma nota da ESCALA no meio. Tocada no tempo fraco, ela só PASSA: não define o acorde, apenas liga.', staff: view(seq(['C3', 'D3', 'E3', 'D3'])), sounds: [sound('Dó, Ré (passagem), Mi', seq(['C3', 'D3', 'E3', 'D3']), 72)] },
    { kind: 'veja', text: 'Em F: Fá e Lá são do acorde; o Sol, no meio, é a passagem.', staff: view(seq(['F2', 'G2', 'A2', 'G2'])), sounds: [sound('Fá, Sol, Lá, Sol', seq(['F2', 'G2', 'A2', 'G2']), 72)] },
    { kind: 'ouça', text: 'Regra prática: a nota de passagem cai no tempo FRACO (2 ou 4); as do acorde ficam nos tempos fortes (1 e 3). Compare uma linha só com notas do acorde e outra com passagem.', staff: view(seq(['C3', 'E3', 'G3', 'E3'])), sounds: [sound('Só notas do acorde', seq(['C3', 'E3', 'G3', 'E3']), 72), sound('Com passagem', seq(['C3', 'D3', 'E3', 'G3']), 72)] },
    { kind: 'experimente', text: 'Sobre G, a linha vai de Sol a Si. Clique na nota de passagem (a nota da escala que fica no meio).', find: { where: 'braço', note: passingBetween(PASS[2]).between[0], anyOctave: true } },
  ],
  summary: ['Nota de passagem: da escala, entre duas notas do acorde.', 'Cai no tempo fraco.', 'Dá movimento sem trocar a harmonia.'],
  count: 6, pass: 5,
  quiz: r => passingQ(r),
};

/** Entre as notas do acorde (qualquer oitava na região do baixo), a mais próxima da nota atual. */
export function nearestChordTone(from: string, symbol: string) {
  const c = parseChord(symbol)!;
  const cands = chordTonesOf(symbol).map(n => ({ n, d: Math.abs(midi(n) - midi(from)) })).sort((x, y) => x.d - y.d);
  void c;
  return { best: cands[0], second: cands[1] };
}
const chordTonesOf = (symbol: string) => {
  const base = tones(symbol).map(n => toBassRegister(n));
  const out: string[] = [];
  base.forEach(n => { for (const k of [-12, 0, 12]) { const m = midi(n) + k; if (m >= 36 && m <= 52) out.push(shift(n, k)); } });
  return [...new Set(out)];
};
export function smoothLine(symbols: string[], start: string): string[] {
  const out = [start];
  symbols.slice(1).forEach(s => out.push(nearestChordTone(out[out.length - 1], s).best.n));
  return out;
}
const smoothCols = (symbols: string[], start: string): Col[] => {
  const notes = smoothLine(symbols, start);
  return symbols.map((s, i) => {
    const root = tones(s)[0];
    const lab = letter(notes[i]) === letter(root) ? s : `${s}/${letter(notes[i])}`;
    return { t: chordNotes(s), b: [notes[i]], label: lab };
  });
};
const smoothQ = (r: () => number): Question => {
  for (let guard = 0; guard < 50; guard++) {
    const from = pick(r, ['C3', 'E3', 'G2', 'A2', 'D3']), symbol = pick(r, ['C', 'F', 'G', 'D', 'Am', 'Dm', 'Em']);
    const { best, second } = nearestChordTone(from, symbol);
    if (best.d === second.d || best.d === 0) continue;
    const opts = tones(symbol).map(n => word(toBassRegister(n)));
    const answer = word(best.n);
    if (!opts.includes(answer)) continue;
    return { prompt: `O baixo está em ${word(from)}. O próximo acorde é ${symbol}. Qual nota DELE fica mais perto, para a condução mais suave?`, options: [...new Set(opts)], answer, retry: `Conte os semitons: ${answer} está a ${best.d} da nota atual; as outras notas de ${symbol} ficam mais longe.` };
  }
  return { prompt: 'Qual nota fica mais perto de Dó 3 em C?', options: ['Dó'], answer: 'Dó', retry: '' };
};
const L3: Lesson = {
  id: '7.3', title: 'Condução suave', goal: 'escolher, a cada acorde, a nota do baixo mais próxima da anterior.',
  steps: [
    { kind: 'ideia', text: 'CONDUÇÃO SUAVE é fazer o baixo andar o mínimo: em vez de saltar para cada fundamental, escolha a nota do próximo acorde que fica mais perto da atual. Acordes com barra aparecem de graça.', staff: view(smoothCols(['C', 'Am', 'F', 'G'], 'C3')), sounds: [sound('Condução suave', smoothCols(['C', 'Am', 'F', 'G'], 'C3'), 60)] },
    { kind: 'ouça', text: 'Compare com as fundamentais (saltos de quarta e quinta). A harmonia é a mesma; a suave canta mais.', staff: view(['C', 'Am', 'F', 'G'].map(slashColumn)), sounds: [sound('Só fundamentais', ['C', 'Am', 'F', 'G'].map(slashColumn), 60), sound('Condução suave', smoothCols(['C', 'Am', 'F', 'G'], 'C3'), 60)] },
    { kind: 'no violoncelo', text: 'Na mão esquerda, a condução suave costuma deixar a mão quase parada: o mesmo dedo desliza ou um dedo vizinho assume.', sounds: [{ label: 'Mi, Fá, Fá♯, Sol', notes: ['E3', 'F3', 'F#3', 'G3'], bpm: 60 }] },
    { kind: 'experimente', text: 'O baixo está em Dó 3 e o próximo acorde é F. Clique na nota de F mais perto (qualquer oitava).', find: { where: 'braço', note: nearestChordTone('C3', 'F').best.n, anyOctave: true } },
  ],
  summary: ['Condução suave: o baixo anda o mínimo.', 'Escolha a nota do acorde mais próxima da atual.', 'Isso gera inversões naturalmente.'],
  count: 6, pass: 5,
  quiz: r => smoothQ(r),
};

const DESC = [['C', 'G/B', 'Am', 'G'], ['F', 'C/E', 'Dm', 'C'], ['G', 'D/F#', 'Em', 'D']];
const L4: Lesson = {
  id: '7.4', title: 'Baixos alternativos', goal: 'usar linhas descendentes e pedais com acordes com barra.',
  steps: [
    { kind: 'ideia', text: 'Quando a nota do baixo desce por grau conjunto (Dó, Si, Lá, Sol), os acordes por cima são só “companhia”. Aqui: C – G/B – Am – G.', staff: view(DESC[0].map(slashColumn)), sounds: [sound('Baixo descendo', DESC[0].map(slashColumn), 60)] },
    { kind: 'veja', text: 'Cada acorde com barra existe para que o baixo dê o passo seguinte: G/B coloca o Si no baixo, entre Dó e Lá.', staff: view(DESC[1].map(slashColumn)), sounds: [sound('Mesma ideia em F', DESC[1].map(slashColumn), 60)] },
    { kind: 'ouça', text: 'O PEDAL é o contrário: o baixo FICA na mesma nota enquanto os acordes mudam por cima. A tensão cresce até voltar ao repouso.', staff: view(['D', 'G/D', 'A/D', 'D'].map(slashColumn)), sounds: [sound('Pedal em Ré', ['D', 'G/D', 'A/D', 'D'].map(slashColumn), 60)] },
    { kind: 'experimente', text: 'Na linha C – G/B – Am – G, o baixo toca Dó, Si, Lá… Clique na quarta nota (Sol, qualquer oitava).', find: { where: 'braço', note: 'G2', anyOctave: true } },
  ],
  summary: ['Linha descendente: o baixo anda por graus conjuntos.', 'Acordes com barra servem à linha do baixo.', 'Pedal: baixo parado, acordes mudando por cima.'],
  count: 6, pass: 5,
  quiz: r => {
    if (r() < 0.5) return bassOfSlash(r);
    const prog = pick(r, DESC), notes = prog.map(s => letter(bassOf(s))), answer = word(bassOf(prog[3]));
    return {
      prompt: `O baixo desce por grau conjunto: ${notes.slice(0, 3).join(', ')}… Qual nota completa a linha?`, options: shuffle(r, [...new Set([answer, word(bassOf(prog[0])), word(shift(bassOf(prog[3]), 1)), word(shift(bassOf(prog[3]), -2))])]), answer,
      retry: `A linha desce um grau de cada vez: ${notes.join(', ')}.`,
    };
  },
};

const L5: Lesson = {
  id: '7.5', title: 'Fundamental e baixo tocado', goal: 'separar o nome do acorde da nota que realmente soa no baixo.',
  steps: [
    { kind: 'ideia', text: 'Dois papéis diferentes: a FUNDAMENTAL dá o nome ao acorde (a letra antes da barra); o BAIXO TOCADO é a nota que o baixista realmente toca (depois da barra, ou a fundamental se não houver barra).', table: { head: ['Cifra', 'Fundamental (nome)', 'Baixo tocado'], rows: [['Cmaj7', 'Dó', 'Dó'], ['Cmaj7/E', 'Dó', 'Mi'], ['Dm7/C', 'Ré', 'Dó'], ['G7/B', 'Sol', 'Si']] } },
    { kind: 'ouça', text: 'Compare Cmaj7 com Cmaj7/E: o nome do acorde não mudou, mas a cor mudou porque a nota mais grave é outra.', staff: view(['Cmaj7', 'Cmaj7/E'].map(slashColumn)), sounds: [sound('Cmaj7 e Cmaj7/E', ['Cmaj7', 'Cmaj7/E'].map(slashColumn), 48)] },
    { kind: 'veja', text: 'Um Am7/C tem exatamente as mesmas quatro notas de um C6 (Dó, Mi, Sol, Lá): a mesma pilha de notas pode ter dois nomes, conforme quem está no baixo. O baixista escolhe a cor.', staff: view(['Am7/C', 'C6'].map(slashColumn)), sounds: [sound('Am7/C e C6', ['Am7/C', 'C6'].map(slashColumn), 48)] },
    { kind: 'experimente', text: 'Em G7/B, o baixo toca Si. Clique nele (qualquer oitava).', find: { where: 'braço', note: 'B2', anyOctave: true } },
  ],
  summary: ['Fundamental = nome do acorde.', 'Baixo tocado = nota depois da barra.', 'O baixo muda a cor do mesmo acorde.'],
  count: 6, pass: 5,
  quiz: r => {
    const symbol = pick(r, ['Cmaj7/E', 'Dm7/C', 'G7/B', 'F/A', 'Am7/G', 'C/G', 'D/F#', 'Bb/D']), s = spell(symbol), askRoot = r() < 0.5;
    const answer = askRoot ? s.root : s.bass;
    return {
      prompt: `Em ${symbol}, ${askRoot ? 'qual é a FUNDAMENTAL (o nome do acorde)?' : 'qual nota o BAIXO toca?'}`, options: shuffle(r, [s.root, s.bass, ...['C', 'G', 'F', 'D'].filter(d => d !== s.root && d !== s.bass).slice(0, 2)]), answer,
      retry: `${symbol}: fundamental ${s.root}, baixo ${s.bass}. A letra antes da barra nomeia o acorde; depois da barra está o baixo.`,
    };
  },
};

const TENSIONS = ['Cmaj9', 'G9', 'Dm9', 'F9', 'Am9', 'D9'];
const ninth = (symbol: string) => spelledName(chordTone(parseChord(symbol)!, '9'));
const L6: Lesson = {
  id: '7.6', title: 'Tensões: nona, décima primeira e décima terceira', goal: 'reconhecer as notas que enfeitam o acorde acima da sétima.',
  steps: [
    { kind: 'ideia', text: 'TENSÕES são notas além da sétima: a NONA (um tom acima da fundamental, uma oitava acima), a 11ª e a 13ª. Elas colorem o acorde; quem costuma tocá-las é o piano ou a guitarra.', staff: view(['Cmaj7', 'Cmaj9'].map(slashColumn)), sounds: [sound('Cmaj7 e depois Cmaj9', ['Cmaj7', 'Cmaj9'].map(slashColumn), 48)] },
    { kind: 'veja', text: 'A nona de C é Ré; a de G é Lá; a de D é Mi. É a nota um TOM acima da fundamental (a 2ª, uma oitava acima).', table: { head: ['Acorde', 'Fundamental', 'Nona'], rows: [['Cmaj9', 'Dó', ninth('Cmaj9')], ['G9', 'Sol', ninth('G9')], ['D9', 'Ré', ninth('D9')]].map(r => [r[0], r[1], r[2]]) } },
    { kind: 'ouça', text: 'O baixo quase sempre toca a fundamental e deixa a tensão para quem está acima. Se o baixo tocar a nona, o som fica “borrado” e o acorde perde o chão.', staff: view(['G9'].map(slashColumn)), sounds: [sound('G9: baixo na fundamental', ['G9'].map(slashColumn), 48)] },
    { kind: 'experimente', text: 'A nona de G9 é Lá. Clique na nota Lá (qualquer oitava).', find: { where: 'braço', note: 'A2', anyOctave: true } },
  ],
  summary: ['Tensões: 9ª, 11ª e 13ª, acima da sétima.', 'Nona = um tom acima da fundamental.', 'O baixo segura a fundamental.'],
  count: 6, pass: 5,
  quiz: r => {
    const symbol = pick(r, TENSIONS), answer = ninth(symbol), root = spelledName(parseChord(symbol)!.root);
    return { prompt: `Qual é a NONA de ${symbol}?`, options: shuffle(r, [...new Set([answer, root, spelledName(chordTone(parseChord(symbol)!, '5')), spelledName(chordTone(parseChord(symbol)!, '3'))])]), answer, retry: `A nona fica um tom (2 semitons) acima da fundamental ${root}: ${answer}.` };
  },
};

export const LEVEL7: Lesson[] = [L1, L2, L3, L4, L5, L6];
