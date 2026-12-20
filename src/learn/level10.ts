// Nível 10 · Criação e improvisação. Regras verificáveis: o app confere as escolhas do aluno com os mesmos dados que toca.
import { Lesson, Question, pick, shuffle } from './lessons';
import { chordNotes, midi, scale, word } from './harmony';
import { line, tones } from './level4';
import { walkBar } from './level6';
import { play, view as rview, which } from './level2';
import { shift, sound, view } from './kit';
import { VERSIONS } from '../core/generator';
import { defaultVersion } from '../core/cifra';
import { parseRhythm } from './rhythm';

const pc = (n: string) => midi(n) % 12;
/** Regras da aula 10.1: fundamental no 1, notas do acorde nos tempos 2 e 3, e chegada a até 2 semitons do próximo acorde. */
export function lineFits(symbol: string, next: string, notes: string[]): boolean {
  const chord = new Set(tones(symbol).map(pc)), goal = midi(tones(next)[0]);
  return notes.length === 4 && pc(notes[0]) === pc(tones(symbol)[0]) && chord.has(pc(notes[1])) && chord.has(pc(notes[2])) && Math.abs(midi(notes[3]) - goal) <= 2 && midi(notes[3]) !== goal;
}
const PAIRS: [string, string][] = [['C', 'F'], ['F', 'G'], ['G', 'C'], ['Am', 'Dm'], ['D', 'G']];
const candidates = (symbol: string, next: string) => {
  const [r, t, f] = tones(symbol), goal = tones(next)[0];
  const good = walkBar(symbol, next, 'abaixo');
  return {
    good,
    badStart: [t, r, f, shift(goal, -1)],            // não começa na fundamental
    badOutside: [r, shift(r, 1), shift(r, 6), shift(goal, -1)], // notas 2 e 3 fora do acorde
    badEnd: [r, t, f, shift(goal, 5)],              // chegada longe do próximo acorde
    badAll: [t, shift(r, 1), f, shift(goal, 5)],    // quebra as três regras ao mesmo tempo
  };
};
const fitsQ = (r: () => number): Question => {
  const [symbol, next] = pick(r, PAIRS), c = candidates(symbol, next);
  const bads = shuffle(r, [c.badStart, c.badOutside, c.badEnd]).slice(0, 2), all = shuffle(r, [c.good, ...bads]);
  const answer = 'ABC'[all.indexOf(c.good)];
  return {
    prompt: `Sobre ${symbol}, indo para ${next}: qual destas linhas segue as regras (fundamental no 1, notas do acorde nos tempos 2 e 3, chegada perto de ${next})?`, options: ['A', 'B', 'C'], answer,
    sounds: all.map((n, i) => sound(`▶ ${'ABC'[i]}`, line([[symbol, n], [next, [tones(next)[0]]]]), 76)),
    retry: `Era a ${answer}: ela começa em ${word(tones(symbol)[0])}, usa só notas de ${symbol} no meio e chega a meio tom de ${word(tones(next)[0])}.`,
  };
};

const syncopation = (rhythm: string) => parseRhythm(rhythm).filter(b => !b.rest && b.start % 1 !== 0).length;
const RHYTHMS = ['q q q q', 'q e e q q', 'e q e q q', 'e e e e q q', 'q er e q q', 'e q e e e q'];
const syncQ = (r: () => number): Question => {
  for (let g = 0; g < 100; g++) {
    const trio = shuffle(r, RHYTHMS).slice(0, 3), counts = trio.map(syncopation), max = Math.max(...counts);
    if (counts.filter(c => c === max).length !== 1 || max === 0) continue;
    const i = counts.indexOf(max);
    return { prompt: 'Qual destes ritmos tem MAIS notas fora do pulso (no “e”)?', choices: trio, options: ['A', 'B', 'C'], answer: 'ABC'[i], meter: 4, retry: `Conte as notas que começam no “e”: ${trio.map((t, k) => `${'ABC'[k]}=${counts[k]}`).join(', ')}.` };
  }
  return which(r, RHYTHMS);
};

export function endsOpen(symbolLast: string, notes: string[]): boolean { return pc(notes[notes.length - 1]) !== pc(tones(symbolLast)[0]); }
const phraseQ = (r: () => number): Question => {
  const [a, b] = pick(r, PAIRS), closed = r() < 0.5, t = tones(b), last = closed ? t[0] : pick(r, [t[1], t[2]]);
  const notes = [tones(a)[0], tones(a)[1], tones(a)[2], t[0], t[1], t[2], t[1], last];
  const cols = [...line([[a, notes.slice(0, 4)], [b, notes.slice(4)]])];
  const answer = endsOpen(b, notes) ? 'aberta (termina em outra nota)' : 'fechada (termina na fundamental)';
  return {
    prompt: 'Ouça a frase de dois compassos. Ela termina FECHADA (na fundamental) ou ABERTA (em outra nota)?', options: ['fechada (termina na fundamental)', 'aberta (termina em outra nota)'], answer, sounds: [sound('▶ Ouvir', cols, 80)],
    retry: `A última nota é ${word(last)}; a fundamental de ${b} é ${word(t[0])}. Terminar nela dá sensação de ponto final; em outra nota, de pergunta.`,
  };
};

const KEYS = [['C', 'maior'], ['G', 'maior'], ['F', 'maior'], ['D', 'maior'], ['A', 'menor natural'], ['E', 'menor natural']] as const;
const outsideQ = (r: () => number): Question => {
  const [tonic, kind] = pick(r, KEYS), sc = scale(tonic, kind, 2).slice(0, 7), inside = shuffle(r, sc).slice(0, 3);
  const outPc = [...Array(12).keys()].filter(x => !sc.some(n => pc(n) === x)), out = outPc[Math.floor(r() * outPc.length)];
  const outName = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B'][out];
  const answer = word(outName + '2');
  return {
    prompt: `Improvisando em ${tonic} ${kind === 'maior' ? 'maior' : 'menor'}, qual destas notas está FORA da escala?`, options: shuffle(r, [answer, ...inside.map(word)]), answer,
    retry: `A escala de ${tonic} ${kind === 'maior' ? 'maior' : 'menor natural'} é ${sc.map(word).join(', ')}: ${answer} não está nela.`,
  };
};
const presetQ = (r: () => number): Question => {
  const st = pick(r, ['simples', 'swing', 'funk', 'soul', 'bossa'] as const), v = defaultVersion(st), answer = VERSIONS.find(x => x.id === v)!.name;
  return { prompt: `Ao abrir uma música em estilo ${st}, qual linha o app sugere (e você pode trocar quando quiser)?`, options: shuffle(r, [...new Set(['raiz', 'walking', 'groove', 'inversoes', 'two'].map(id => VERSIONS.find(x => x.id === id)!.name))]), answer, retry: `Para ${st} o app sugere “${answer}”: é o ponto de partida, não uma regra.` };
};

const VOLTA3_CF = ['C3', 'G2', 'E2', 'G2']; // fundamental, 5ª, 3ª e chegada diatônica (1 tom acima de F2) — 100% dentro da receita

const L1: Lesson = {
  id: '10.1', title: 'Suas próprias linhas', goal: 'escrever uma volta com as regras que você já conhece.',
  steps: [
    { kind: 'ideia', text: 'Criar é combinar o que você sabe. Receita de uma volta: FUNDAMENTAL no tempo 1, NOTAS DO ACORDE nos tempos 2 e 3, e uma nota que CHEGA ao próximo acorde (meio tom ou um tom de distância).', staff: view(line([['C', walkBar('C', 'F', 'abaixo')], ['F', [tones('F')[0]]]])), sounds: [sound('Uma volta de C para F', line([['C', walkBar('C', 'F', 'abaixo')], ['F', [tones('F')[0]]]]), 76)] },
    { kind: 'veja', text: 'Uma mesma harmonia aceita muitas linhas. Estas três seguem rigorosamente a receita sobre C → F (só notas do acorde nos tempos 2 e 3) e soam diferentes. (O cerco cromático da aula 6.5 é uma variação avançada que troca o tempo 3 por outra nota de aproximação.)', staff: view(line([['C', walkBar('C', 'F', 'abaixo')]])), sounds: [sound('Volta 1 (chegada por baixo)', line([['C', walkBar('C', 'F', 'abaixo')], ['F', [tones('F')[0]]]]), 76), sound('Volta 2 (chegada por cima)', line([['C', walkBar('C', 'F', 'acima')], ['F', [tones('F')[0]]]]), 76), sound('Volta 3 (chegada diatônica por 1 tom)', line([['C', VOLTA3_CF], ['F', [tones('F')[0]]]]), 76)] },
    { kind: 'ouça', text: 'Ouça uma linha que QUEBRA a receita (começa pela terça, tem uma nota fora do acorde e chega longe do F). Ela não é “errada” sempre, mas perde a clareza.', staff: view(line([['C', candidates('C', 'F').badAll]])), sounds: [sound('Quebra a receita', line([['C', candidates('C', 'F').badAll], ['F', [tones('F')[0]]]]), 76)] },
    { kind: 'experimente', text: 'Na volta de C para F, a chegada pode ser o Mi (meio tom abaixo do Fá). Clique nele (qualquer oitava).', find: { where: 'braço', note: shift(tones('F')[0], -1), anyOctave: true } },
  ],
  summary: ['Receita: fundamental, nota do acorde, nota do acorde, chegada.', 'A mesma harmonia aceita muitas linhas.', 'Quebrar regras é escolha, não descuido.'],
  count: 6, pass: 5,
  quiz: r => fitsQ(r),
};

const L2: Lesson = {
  id: '10.2', title: 'Variar ritmos', goal: 'dar outra cara à mesma linha trocando só o ritmo.',
  steps: [
    { kind: 'ideia', text: 'As mesmas notas podem soar totalmente diferentes com outro RITMO. Mexer no ritmo é a forma mais rápida de criar variação.', staff: rview('q q q q', 4), sounds: [play('q q q q', 4, 80, 'Semínimas'), play('q e e q q', 4, 80, 'Com colcheias'), play('q er e q q', 4, 80, 'Com pausa')] },
    { kind: 'veja', text: 'Quanto mais notas caem no “e” (fora do pulso), mais SINCOPADO o ritmo. Aqui há duas notas fora do pulso.', staff: rview('e q e q q', 4), sounds: [play('e q e q q', 4, 80, 'Sincopado')] },
    { kind: 'ouça', text: 'Ouça três ritmos diferentes para as mesmas notas.', staff: rview('e e e e q q', 4), sounds: [play('q q q q', 4, 80, 'A'), play('e q e q q', 4, 80, 'B'), play('e e e e q q', 4, 80, 'C')] },
    { kind: 'experimente', text: 'Toque o ritmo sincopado sem perder o pulso.', staff: rview('e q e q q', 4), tap: { bpm: 66, beats: 5, rhythm: 'e q e q q' } },
  ],
  summary: ['Mesmas notas, ritmo novo, outro caráter.', 'Notas fora do pulso criam síncope.', 'Pausas também variam o ritmo.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.6 ? syncQ(r) : which(r, RHYTHMS)),
};

const ANTICIPATED_CF = [
  { t: chordNotes('C'), b: ['C3'], label: 'C · Dó', tf: 'w' as const, bf: 'q' as const, at: 0, dur: 1 },
  { b: ['E2'], label: 'Mi', bf: 'q' as const, at: 1, dur: 1 },
  { b: ['G2'], label: 'Sol', bf: 'q' as const, at: 2, dur: 1 },
  { t: chordNotes('F'), b: ['F2'], label: 'F (no “e” do 4 → ligado ao 1)', bar: true, tf: 'h' as const, bf: 'h' as const, at: 3.5, dur: 1.5 },
];

const L3: Lesson = {
  id: '10.3', title: 'Antecipações na prática', goal: 'usar a antecipação para empurrar uma linha criada por você.',
  steps: [
    { kind: 'ideia', text: 'Você já conhece a antecipação (aula 5.2). Na criação, ela é uma ferramenta: antecipe SÓ os acordes que quiser destacar, geralmente os de chegada.', staff: rview('q q q er e~ | h q q', 4), sounds: [play('q q q er e~ | h q q', 4, 76, 'Com antecipação'), play('q q q qr | h q q', 4, 76, 'Sem')] },
    { kind: 'veja', text: 'Na escolha das notas, a antecipação usa a fundamental do acorde novo (Fá) entrando meio tempo antes — no “e” do tempo 4 — e ficando ligada pelo tempo 1 do compasso seguinte, sem atacar de novo.', staff: view(ANTICIPATED_CF), sounds: [sound('Chegada antecipada de Fá (no “e” do 4)', ANTICIPATED_CF, 76)] },
    { kind: 'ouça', text: 'Use com moderação: se toda volta antecipa, ninguém sente o empurrão. Ouça uma volta com e outra sem.', staff: rview('q q q er e~ | h q q', 4), sounds: [play('q q q er e~ | h q q', 4, 84, 'Antecipa'), play('q q q q | h q q', 4, 84, 'Não antecipa')] },
    { kind: 'experimente', text: 'Toque a volta com antecipação.', staff: rview('q q q er e~ | h q q', 4), tap: { bpm: 60, beats: 6, rhythm: 'q q q er e~ | h q q' } },
  ],
  summary: ['Antecipe os acordes de chegada.', 'Use com moderação.', 'Todo o resto continua igual.'],
  count: 6, pass: 5,
  quiz: r => {
    if (r() < 0.5) return which(r, ['q q q er e~ | h q q', 'q q q qr | h q q', 'q er e q er e~ | q q h', 'q q q q | h q q']);
    const bar = pick(r, ['q q q er e~ | h q q', 'q q q er e~ | q q q er e~ | h q q', 'q q q q | h q q']), n = parseRhythm(bar).filter(b => b.tie).length;
    return { prompt: 'Quantas notas ANTECIPADAS (ligadas ao compasso seguinte) tem este trecho?', options: ['0', '1', '2', '3'], answer: String(n), staff: rview(bar, 4), sounds: [play(bar, 4, 76, '▶ Ouvir')], retry: `Eram ${n}: conte as colcheias com ligadura (o arco curvo) que passam para o compasso seguinte.` };
  },
  tapExam: { bpm: 60, beats: 6, maxMs: 90, rhythm: 'q q q er e~ | h q q' },
};

const L4: Lesson = {
  id: '10.4', title: 'Frases: pergunta e resposta', goal: 'montar frases de dois compassos que fazem uma pergunta e a respondem.',
  steps: [
    { kind: 'ideia', text: 'Uma FRASE tem começo, meio e fim. Como ponto de partida didático (exercício simplificado), terminar numa nota que NÃO é a fundamental deixa a frase ABERTA, como uma pergunta; terminar na fundamental a FECHA, como uma resposta. Na música real, a harmonia e a cadência também moldam essa sensação.', staff: view(line([['C', [tones('C')[0], tones('C')[1], tones('C')[2], tones('F')[0]]], ['F', [tones('F')[0], tones('F')[1], tones('F')[2], tones('F')[1]]]])), sounds: [sound('Aberta (termina na terça)', line([['C', [tones('C')[0], tones('C')[1], tones('C')[2], tones('F')[0]]], ['F', [tones('F')[0], tones('F')[1], tones('F')[2], tones('F')[1]]]]), 80)] },
    { kind: 'veja', text: 'A mesma frase com a última nota trocada pela fundamental: agora é uma resposta.', staff: view(line([['C', [tones('C')[0], tones('C')[1], tones('C')[2], tones('F')[0]]], ['F', [tones('F')[0], tones('F')[1], tones('F')[2], tones('F')[0]]]])), sounds: [sound('Fechada (termina na fundamental)', line([['C', [tones('C')[0], tones('C')[1], tones('C')[2], tones('F')[0]]], ['F', [tones('F')[0], tones('F')[1], tones('F')[2], tones('F')[0]]]]), 80)] },
    { kind: 'ouça', text: 'Num trecho de oito compassos, o primeiro grupo de quatro costuma ABRIR e o segundo FECHAR: pergunta e resposta.', staff: view(line([['C', [tones('C')[0], tones('C')[1], tones('C')[2], tones('F')[0]]]])), sounds: [sound('Pergunta', line([['C', [tones('C')[0], tones('C')[1], tones('C')[2], tones('G')[0]]], ['G', [tones('G')[0], tones('G')[1], tones('G')[2], tones('G')[1]]]]), 80), sound('Resposta', line([['G', [tones('G')[0], tones('G')[1], tones('G')[2], tones('C')[0]]], ['C', [tones('C')[0]]]]), 80)] },
    { kind: 'experimente', text: 'Para FECHAR uma frase em C, a última nota é a fundamental. Clique nela (Dó, qualquer oitava).', find: { where: 'braço', note: 'C3', anyOctave: true } },
  ],
  summary: ['Frase aberta: termina fora da fundamental.', 'Frase fechada: termina na fundamental.', 'Pergunta e resposta dão forma ao solo.'],
  count: 6, pass: 5,
  quiz: r => phraseQ(r),
};

const L5: Lesson = {
  id: '10.5', title: 'Improvisação guiada', goal: 'improvisar com as notas do acorde e da escala, sabendo evitar as de fora.',
  steps: [
    { kind: 'ideia', text: 'Improvisar com segurança é ter um “mapa”: as NOTAS DO ACORDE são o porto seguro; as da ESCALA são os passeios; as de fora só como passagem rápida (cromatismo).', staff: view(line([['C', [tones('C')[0], tones('C')[1], 'D3', tones('C')[2]]]])), sounds: [sound('Acorde + escala', line([['C', [tones('C')[0], tones('C')[1], 'D3', tones('C')[2]]]]), 80)] },
    { kind: 'veja', text: 'Em Dó maior a escala é Dó, Ré, Mi, Fá, Sol, Lá, Si. Nenhuma tecla preta: tudo o que sai disso soa “de fora”.', staff: view(scale('C', 'maior', 2).slice(0, 7).map(n => ({ b: [n], label: word(n) }))), sounds: [sound('Escala de Dó maior', scale('C', 'maior', 2).slice(0, 7).map(n => ({ b: [n], label: word(n) })), 110)] },
    { kind: 'ouça', text: 'Compare uma frase só com notas da escala e outra com uma nota de fora. A de fora cria tensão: use de passagem, sem parar nela.', staff: view(line([['C', ['C3', 'D3', 'E3', 'G3']]])), sounds: [sound('Dentro', line([['C', ['C3', 'D3', 'E3', 'G3']]]), 90), sound('Com uma de fora', line([['C', ['C3', 'D3', 'F#3', 'G3']]]), 90)] },
    { kind: 'experimente', text: 'Improvise sobre C usando só Dó, Ré, Mi ou Sol: clique no Ré (a nota de escala que liga Dó a Mi).', find: { where: 'braço', note: 'D3', anyOctave: true } },
  ],
  summary: ['Notas do acorde: porto seguro.', 'Escala: passeio.', 'Notas de fora: só de passagem.'],
  count: 6, pass: 5,
  quiz: r => outsideQ(r),
};

const L6: Lesson = {
  id: '10.6', title: 'Identidade musical', goal: 'escolher conscientemente linha, ritmo e espaço para soar como você.',
  steps: [
    { kind: 'ideia', text: 'Identidade é o conjunto de escolhas que você repete: quanto espaço deixa, onde antecipa, se prefere notas longas ou curtas, que estilo busca. Nenhum preset é lei: o app sugere um ponto de partida e você troca à vontade.', table: { head: ['Escolha', 'Pergunte-se'], rows: [['Espaço', 'Preciso tocar em todo tempo?'], ['Ritmo', 'Onde o “empurrão” entra?'], ['Notas', 'Fundamental sempre, ou terça e sétima para colorir?'], ['Articulação', 'Curta e seca ou longa e ligada?'], ['Estilo', 'O que a música está pedindo?']] } },
    { kind: 'veja', text: 'O app sugere uma linha inicial para cada estilo (etiqueta “Estilo recomendado”). É o caminho mais seguro, não o único.', table: { head: ['Estilo', 'Linha sugerida'], rows: (['simples', 'swing', 'funk', 'soul', 'bossa'] as const).map(s => [s, VERSIONS.find(v => v.id === defaultVersion(s))!.name]) } },
    { kind: 'ouça', text: 'Mesma harmonia, três identidades: uma simples e firme, uma que caminha e uma com salto de quinta e oitava (groove).', staff: view(line([['C', [tones('C')[0], tones('C')[0], tones('C')[0], tones('C')[0]]]])), sounds: [sound('Firme', line(['C', 'F', 'G', 'C'].map(c => [c, [tones(c)[0], tones(c)[0], tones(c)[0], tones(c)[0]]] as [string, string[]])), 88), sound('Caminha', line(['C', 'F', 'G', 'C'].map((c, i, l) => [c, walkBar(c, l[(i + 1) % 4], 'abaixo')] as [string, string[]])), 88), sound('Com groove (raiz, 5ª e 8ª)', line(['C', 'F', 'G', 'C'].map(c => [c, [tones(c)[0], tones(c)[2], shift(tones(c)[0], 12), tones(c)[2]]] as [string, string[]])), 88)] },
    { kind: 'experimente', text: 'Para fechar: toque o groove em camadas da aula 5.6 e depois, no Estúdio, abra “Minha linha” e escreva a sua.', staff: rview('q qr q er e | q qr q er e', 4), tap: { bpm: 66, beats: 6, rhythm: 'q qr q er e | q qr q er e' } },
  ],
  summary: ['Identidade = escolhas repetidas.', 'O app sugere, você decide.', 'Próximo passo: “Minha linha” no Estúdio.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.7 ? presetQ(r) : fitsQ(r)),
};

export const LEVEL10: Lesson[] = [L1, L2, L3, L4, L5, L6];
