// Nível 4 · Arpejos, notas livres do acorde e construção de linhas. Tudo calculado das cifras.
import { Lesson, Question, Sound, StaffView, pick, shuffle } from './lessons';
import { ascend, bassNote, chordNotes, midi, word } from './harmony';
import { chordTones, parseChord } from '../core/music';

type Col = NonNullable<StaffView['columns']>[number];
/** Fundamental, terça, quinta (e sétima) na região do baixo. */
export function tones(symbol: string): string[] {
  const root = bassNote(symbol);
  return ascend(chordTones(parseChord(symbol)!).map(t => t.note), +root.slice(-1));
}
export const octaveUp = (n: string) => n.slice(0, -1) + (+n.slice(-1) + 1);

/** Uma linha: o acorde na clave de Sol no 1º tempo, o baixo nota a nota na clave de Fá. */
export const line = (bars: [string, string[]][]): Col[] =>
  bars.flatMap(([symbol, notes], bar) => notes.map((n, i) => {
    const four = notes.length === 4; // 4 notas = 4 semínimas no baixo sob uma semibreve no acorde
    return {
      t: i ? undefined : chordNotes(symbol), b: [n], label: i ? word(n) : `${symbol} · ${word(n)}`,
      ...(four ? { bf: 'q' as const, ...(i ? {} : { tf: 'w' as const }) } : {}), ...(bar && !i ? { bar: true } : {}),
    };
  }));
const sound = (label: string, columns: Col[], bpm = 64): Sound => ({ label, notes: [], columns, bpm });
const view = (columns: Col[]): StaffView => ({ columns });
const bass = (notes: string[]): Col[] => notes.map(n => ({ b: [n], label: word(n) }));

const CHORDS = ['C', 'D', 'F', 'G', 'A', 'Dm', 'Em', 'Am'];
const DEGREE = ['fundamental', 'terça', 'quinta'];
const degreeQuestion = (r: () => number, which: number[]): Question => {
  const symbol = pick(r, CHORDS), i = pick(r, which), notes = tones(symbol);
  return {
    prompt: `Qual é a ${DEGREE[i]} de ${symbol}?`, options: shuffle(r, [...new Set([...notes.map(word), word(tones(symbol[0] === 'C' ? 'G' : 'C')[1])])]), answer: word(notes[i]),
    retry: `${symbol}: ${notes.map(word).join(', ')} (fundamental, terça, quinta).`,
  };
};
const onBoard = (r: () => number, which: number[]): Question => {
  const symbol = pick(r, CHORDS), i = pick(r, which), notes = tones(symbol);
  return {
    prompt: `No braço, toque a ${DEGREE[i]} de ${symbol} (em qualquer oitava).`,
    answer: notes[i], find: { where: 'braço', note: notes[i], anyOctave: true }, retry: `Era ${word(notes[i])}: está aceso no braço. Parta da fundamental ${word(notes[0])}.`,
  };
};

type Shape = 'fundamental' | 'fundamental e quinta' | 'arpejo' | 'uma nota por tempo';
const shape = (kind: Shape, symbol: string): string[] => {
  const [a, b, c] = tones(symbol);
  return kind === 'fundamental' ? [a, a, a, a] : kind === 'fundamental e quinta' ? [a, a, c, c] : kind === 'arpejo' ? [a, b, c, b] : [a, b, c, octaveUp(a)];
};
const SHAPES: Shape[] = ['fundamental', 'fundamental e quinta', 'arpejo'];
const whichLine = (r: () => number): Question => {
  const kind = pick(r, SHAPES), symbol = pick(r, ['C', 'D', 'G', 'F']), second = symbol === 'G' ? 'C' : 'G';
  return {
    prompt: 'Ouça a linha de baixo. O que ela está tocando?', options: SHAPES, answer: kind,
    sounds: [sound('▶ Ouvir', line([[symbol, shape(kind, symbol)], [second, shape(kind, second)]]), 100)],
    retry: `Era “${kind}”. Ouça quantas alturas diferentes aparecem dentro de cada acorde: uma, duas ou três.`,
  };
};

const L1: Lesson = {
  id: '4.1', title: 'Arpejo: as notas livres do acorde', goal: 'tocar as notas de um acorde uma de cada vez, a matéria-prima do baixo.',
  steps: [
    { kind: 'ideia', text: 'As notas do próprio acorde são as suas NOTAS LIVRES: sobre ele, qualquer uma soa bem. Tocadas uma a uma, formam o ARPEJO.', staff: view(line([['C', [...tones('C'), tones('C')[1]]]])), sounds: [sound('Arpejo de C sob o acorde', line([['C', [...tones('C'), tones('C')[1]]]]))] },
    { kind: 'veja', text: 'Mesmo desenho sobre G: fundamental Sol, terça Si, quinta Ré.', staff: view(line([['G', [...tones('G'), tones('G')[1]]]])), sounds: [sound('Arpejo de G', line([['G', [...tones('G'), tones('G')[1]]]]))] },
    { kind: 'no violoncelo', text: 'Arpejo de Dó: 4º dedo na corda Sol (Dó), 1º na corda Ré (Mi), 4º (Sol).', board: tones('C'), sounds: [{ label: 'Dó, Mi, Sol', notes: tones('C'), bpm: 70 }] },
    { kind: 'experimente', text: 'Clique no braço na TERÇA de G (acima do Sol solto).', find: { where: 'braço', note: tones('G')[1], anyOctave: true } },
  ],
  summary: ['Notas livres = notas do acorde.', 'Arpejo = acorde nota a nota.', 'A fundamental é a âncora.'],
  count: 7, pass: 6,
  quiz: r => (r() < 0.5 ? onBoard(r, [1, 2]) : degreeQuestion(r, [0, 1, 2])),
};

const L2: Lesson = {
  id: '4.2', title: 'Fundamental no tempo', goal: 'colocar a fundamental no tempo 1 de cada acorde, a base de qualquer linha.',
  steps: [
    { kind: 'ideia', text: 'A primeira tarefa do baixo: na troca de acorde, tocar a FUNDAMENTAL no tempo 1. Só isso já sustenta a música.', staff: view(line([['D', [tones('D')[0]]], ['G', [tones('G')[0]]], ['A', [tones('A')[0]]], ['D', [tones('D')[0]]]])), sounds: [sound('D – G – A – D', line([['D', [tones('D')[0]]], ['G', [tones('G')[0]]], ['A', [tones('A')[0]]], ['D', [tones('D')[0]]]]), 56)] },
    { kind: 'ouça', text: 'Agora repetindo a fundamental em todos os tempos: o pulso fica evidente.', staff: view(line([['D', shape('fundamental', 'D')], ['G', shape('fundamental', 'G')]])), sounds: [sound('Quatro por acorde', line([['D', shape('fundamental', 'D')], ['G', shape('fundamental', 'G')]]), 90)] },
    { kind: 'no violoncelo', text: 'Ré solto, Sol solto e Lá (1º dedo na corda Sol): as três fundamentais de Ré maior.', board: ['D3', 'G2', 'A2'], sounds: [{ label: 'D, G, A', notes: ['D3', 'G2', 'A2', 'D3'], bpm: 70 }] },
    { kind: 'experimente', text: 'O próximo acorde é A. Clique na fundamental dele.', find: { where: 'braço', note: tones('A')[0], anyOctave: true } },
  ],
  summary: ['Tempo 1: fundamental.', 'A mudança de acorde se confirma no baixo.', 'Simples e no tempo vale mais que rápido e solto.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.6 ? onBoard(r, [0]) : degreeQuestion(r, [0])),
};

const L3: Lesson = {
  id: '4.3', title: 'Fundamental e quinta', goal: 'alternar a fundamental e a quinta (o “two-feel”).',
  steps: [
    { kind: 'ideia', text: 'A QUINTA é a melhor companheira da fundamental: reforça o acorde sem mudar seu caráter. Serve para maior e menor.', staff: view(line([['C', shape('fundamental e quinta', 'C')], ['Am', shape('fundamental e quinta', 'Am')]])), sounds: [sound('C e Am', line([['C', shape('fundamental e quinta', 'C')], ['Am', shape('fundamental e quinta', 'Am')]]), 92)] },
    { kind: 'veja', text: 'No cello a quinta fica na corda vizinha mais aguda, no mesmo dedo: de Sol (corda Sol solta) para Ré (corda Ré solta).', board: [tones('G')[0], tones('G')[2]], staff: view(bass([tones('G')[0], tones('G')[2], tones('G')[0], tones('G')[2]])), sounds: [sound('Sol e Ré', bass([tones('G')[0], tones('G')[2], tones('G')[0], tones('G')[2]]), 80)] },
    { kind: 'experimente', text: 'Clique na quinta de C (acima do Dó da corda Sol).', find: { where: 'braço', note: tones('C')[2], anyOctave: true } },
  ],
  summary: ['Fundamental no 1, quinta no 3.', 'Mesmo dedo, corda vizinha mais aguda.', 'É a base do sertanejo, do country, da bossa e de muito mais.'],
  count: 7, pass: 6,
  quiz: r => (r() < 0.5 ? onBoard(r, [2]) : degreeQuestion(r, [2])),
};

const L4: Lesson = {
  id: '4.4', title: 'Fundamental, terça e quinta', goal: 'usar a terça para dizer se o acorde é maior ou menor.',
  steps: [
    { kind: 'ideia', text: 'A TERÇA conta ao ouvinte se o acorde é maior ou menor. Use-a com intenção.', staff: view(line([['C', shape('arpejo', 'C')], ['Am', shape('arpejo', 'Am')]])), sounds: [sound('C (maior) e Am (menor)', line([['C', shape('arpejo', 'C')], ['Am', shape('arpejo', 'Am')]]), 90)] },
    { kind: 'veja', text: 'D maior tem Fá♯; Dm tem Fá natural. Uma nota muda tudo.', staff: view(line([['D', shape('arpejo', 'D')], ['Dm', shape('arpejo', 'Dm')]])), sounds: [sound('D e Dm', line([['D', shape('arpejo', 'D')], ['Dm', shape('arpejo', 'Dm')]]), 90)] },
    { kind: 'no violoncelo', text: 'Arpejo de Am: Lá, Dó, Mi.', board: tones('Am'), sounds: [{ label: 'Lá, Dó, Mi', notes: tones('Am'), bpm: 70 }] },
    { kind: 'experimente', text: 'Clique na terça de Am.', find: { where: 'braço', note: tones('Am')[1], anyOctave: true } },
  ],
  summary: ['Terça maior: acorde claro; menor: escuro.', 'Arpejo 1-3-5-3 é um padrão versátil.'],
  count: 7, pass: 6,
  quiz: r => (r() < 0.4 ? whichLine(r) : r() < 0.5 ? onBoard(r, [1, 2]) : degreeQuestion(r, [1])),
};

const L5: Lesson = {
  id: '4.5', title: 'Uma nota por tempo', goal: 'preencher o compasso com quatro notas do acorde, incluindo a oitava.',
  steps: [
    { kind: 'ideia', text: 'Quatro tempos, quatro notas: 1, 3, 5 e a OITAVA (a fundamental mais aguda). Já parece um walking.', staff: view(line([['C', shape('uma nota por tempo', 'C')]])), sounds: [sound('1-3-5-8 em C', line([['C', shape('uma nota por tempo', 'C')]]), 90)] },
    { kind: 'veja', text: 'Sobre G e C em sequência, sem parar entre os compassos.', staff: view(line([['G', shape('uma nota por tempo', 'G')], ['C', shape('uma nota por tempo', 'C')]])), sounds: [sound('G e C', line([['G', shape('uma nota por tempo', 'G')], ['C', shape('uma nota por tempo', 'C')]]), 72)] },
    { kind: 'no violoncelo', text: 'G em 1ª posição: Sol solto, Si, Ré solto, Sol.', board: shape('uma nota por tempo', 'G'), sounds: [{ label: 'Sol, Si, Ré, Sol', notes: shape('uma nota por tempo', 'G'), bpm: 80 }] },
    { kind: 'experimente', text: 'Clique na oitava de G (o Sol mais agudo, na corda Ré).', find: { where: 'braço', note: octaveUp(tones('G')[0]) } },
  ],
  summary: ['Uma nota por tempo, sem buracos.', 'A oitava é a fundamental de novo, mais aguda.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.6 ? degreeQuestion(r, [1, 2]) : whichLine(r)),
};

const ii = line([['C', ['C3', 'E3', 'G3', 'E3']], ['Am', ['A2', 'C3', 'E3', 'C3']], ['F', ['F2', 'A2', 'C3', 'A2']], ['G', ['G2', 'B2', 'D3', 'B2']]]);
const L6: Lesson = {
  id: '4.6', title: 'Uma linha simples', goal: 'aplicar um mesmo padrão a uma progressão inteira.',
  steps: [
    { kind: 'ideia', text: 'Uma linha nasce de um PADRÃO repetido sobre cada acorde. Aqui: 1-3-5-3 em C – Am – F – G.', staff: view(ii), sounds: [sound('A linha completa', ii, 72)] },
    { kind: 'ouça', text: 'Compare o mesmo trecho só com fundamentais: a harmonia é igual, o movimento é outro.', staff: view(ii), sounds: [sound('Só fundamentais', line([['C', shape('fundamental', 'C')], ['Am', shape('fundamental', 'Am')], ['F', shape('fundamental', 'F')], ['G', shape('fundamental', 'G')]]), 72), sound('Padrão 1-3-5-3', ii, 72)] },
    { kind: 'experimente', text: 'Depois do G volta o C. Clique na fundamental que começa a volta.', find: { where: 'braço', note: 'C3', anyOctave: true } },
  ],
  summary: ['Padrão + progressão = linha.', 'Mantenha o padrão antes de variar.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.5 ? whichLine(r) : degreeQuestion(r, [0, 1, 2])),
};

const smooth = line([['C', ['C3', 'E3', 'G3', 'A3']], ['F', ['F3', 'E3', 'D3', 'B2']], ['C', ['C3', 'E3', 'G3', 'E3']]]);
const L7: Lesson = {
  id: '4.7', title: 'Movimento entre acordes', goal: 'ligar um acorde ao outro chegando por um passo vizinho.',
  steps: [
    { kind: 'ideia', text: 'O tempo 4 pode APONTAR para o próximo acorde: toque uma nota vizinha da fundamental que vem. É a APROXIMAÇÃO.', staff: view(line([['C', ['C3', 'E3', 'G3', 'E3']], ['F', ['F3']]])), sounds: [sound('Chegando em F', line([['C', ['C3', 'E3', 'G3', 'E3']], ['F', ['F3']]]), 88)] },
    { kind: 'veja', text: 'Indo para F, o Mi (meio tom abaixo) puxa com força. Voltando para C, o Si faz o mesmo.', staff: view(line([['C', ['C3', 'G2', 'C3', 'E3']], ['F', ['F3', 'C3', 'F3', 'B2']], ['C', ['C3']]])), sounds: [sound('Com aproximações', line([['C', ['C3', 'G2', 'C3', 'E3']], ['F', ['F3', 'C3', 'F3', 'B2']], ['C', ['C3']]]), 88)] },
    { kind: 'ouça', text: 'Uma linha com condução suave: na troca de acorde, só passos pequenos (um grau ou uma terça).', staff: view(smooth), sounds: [sound('Ouvir a linha', smooth, 92)] },
    { kind: 'experimente', text: 'O próximo acorde é G (Sol solto). Clique na nota meio tom ABAIXO dele.', find: { where: 'braço', note: 'F#2' } },
  ],
  summary: ['Aproximação: nota vizinha no tempo fraco.', 'Meio tom abaixo puxa forte.', 'A linha boa antecipa o acorde que vem.'],
  count: 6, pass: 5,
  quiz: r => {
    const target = pick(r, ['F', 'G', 'C', 'D', 'A']), goal = tones(target)[0];
    const below = r() < 0.5, semis = below ? -1 : 2;
    const answer = ['C2', 'C#2', 'D2', 'D#2', 'E2', 'F2', 'F#2', 'G2', 'G#2', 'A2', 'A#2', 'B2', 'C3', 'C#3', 'D3', 'D#3', 'E3', 'F3'].find(n => midi(n) === midi(goal) + semis)!;
    return {
      prompt: `O próximo acorde é ${target}. Clique na nota ${below ? 'meio tom ABAIXO' : 'um tom ACIMA'} da fundamental ${word(goal)}.`,
      answer, find: { where: 'braço', note: answer, anyOctave: true }, retry: `Era ${word(answer)}: ${below ? 'um semitom abaixo' : 'dois semitons acima'} de ${word(goal)}.`,
    };
  },
};

export const LEVEL4: Lesson[] = [L1, L2, L3, L4, L5, L6, L7];
