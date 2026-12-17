// Nível 8 · Vocabulário musical: motivos, ostinatos, frases de ligação, licks, riffs e clichês. Tudo calculado.
import { Lesson, Question, pick, shuffle } from './lessons';
import { chordNotes, midi, scale, word } from './harmony';
import { line, octaveUp, tones } from './level4';
import { Col, DEGREE_SEMIS, letter, seq, shift, sound, view } from './kit';
import { LICKS, Lick } from '../data/bases';
import { play } from './level2';

const ROOT_NOTE: Record<string, string> = { C: 'C3', D: 'D3', F: 'F2', G: 'G2', A: 'A2', E: 'E2', Am: 'A2', Dm: 'D3', Em: 'E2' };

// ---- motivos
type Motif = number[]; // índices em [fundamental, terça, quinta, oitava]
const MOTIFS: Record<string, Motif> = { 'raiz, quinta, oitava, quinta': [0, 2, 3, 2], 'sobe pelo acorde': [0, 1, 2, 3], 'raiz, raiz, quinta, terça': [0, 0, 2, 1] };
const noteOfIndex = (symbol: string, i: number) => { const [a, b, c] = tones(symbol); return [a, b, c, octaveUp(a)][i]; };
export const motifBar = (symbol: string, m: Motif) => m.map(i => noteOfIndex(symbol, i));
const motifLine = (symbols: string[], m: Motif | ((i: number) => Motif)) => line(symbols.map((s, i) => [s, motifBar(s, typeof m === 'function' ? m(i) : m)] as [string, string[]]));
const contour = (notes: string[]) => { const m = notes.map(midi); const up = m[m.length - 1] > m[0], down = m[m.length - 1] < m[0]; const peak = Math.max(...m) > Math.max(m[0], m[m.length - 1]); return peak ? 'sobe e volta' : up ? 'sobe' : down ? 'desce' : 'fica no mesmo lugar'; };

const SAME = ['igual em todos os acordes', 'mudou no último acorde'];
const motifQ = (r: () => number): Question => {
  const symbols = pick(r, [['C', 'F', 'G', 'C'], ['D', 'G', 'A', 'D'], ['Am', 'Dm', 'E', 'Am']]), [name, m] = pick(r, Object.entries(MOTIFS));
  const varied = r() < 0.5, other = pick(r, Object.values(MOTIFS).filter(x => x !== m));
  return {
    prompt: 'Ouça a linha. O motivo se repete…', options: SAME, answer: varied ? SAME[1] : SAME[0],
    sounds: [sound('▶ Ouvir', motifLine(symbols, i => (varied && i === 3 ? other : m)), 88)],
    retry: `O motivo era “${name}”. Compare os dois últimos compassos: se o desenho muda ali, o motivo foi variado.`,
  };
};
const contourQ = (r: () => number): Question => {
  const symbol = pick(r, ['C', 'F', 'G', 'D', 'Am']), [name, m] = pick(r, Object.entries(MOTIFS)), notes = motifBar(symbol, m), answer = contour(notes);
  return { prompt: `O motivo “${name}” sobre ${symbol}: como é o desenho (primeira à última nota)?`, options: ['sobe', 'desce', 'sobe e volta', 'fica no mesmo lugar'], answer, staff: view(motifLine([symbol], m)), retry: `${notes.map(word).join(' → ')}: ${answer}.` };
};
const L1: Lesson = {
  id: '8.1', title: 'Motivos', goal: 'criar uma ideia curta e repeti-la sobre os acordes.',
  steps: [
    { kind: 'ideia', text: 'Um MOTIVO é uma ideia curta (3 ou 4 notas) que vira assinatura da linha. Repetido a cada acorde, dá unidade: o ouvinte reconhece e a música “faz sentido”.', staff: view(motifLine(['C', 'F', 'G', 'C'], MOTIFS['raiz, quinta, oitava, quinta'])), sounds: [sound('Motivo “raiz, quinta, oitava, quinta”', motifLine(['C', 'F', 'G', 'C'], MOTIFS['raiz, quinta, oitava, quinta']), 88)] },
    { kind: 'veja', text: 'O motivo é descrito por posições do acorde (fundamental, terça, quinta), não por notas fixas. Por isso se adapta a qualquer acorde: sobre F as notas mudam, o desenho é o mesmo.', staff: view(motifLine(['C', 'Am'], MOTIFS['sobe pelo acorde'])), sounds: [sound('“Sobe pelo acorde” em C e Am', motifLine(['C', 'Am'], MOTIFS['sobe pelo acorde']), 88)] },
    { kind: 'ouça', text: 'VARIAR é manter o motivo e mudar um detalhe (aqui, o último compasso). Ouça a versão idêntica e a variada.', staff: view(motifLine(['C', 'F', 'G', 'C'], i => (i === 3 ? MOTIFS['raiz, raiz, quinta, terça'] : MOTIFS['raiz, quinta, oitava, quinta']))), sounds: [sound('Idêntico', motifLine(['C', 'F', 'G', 'C'], MOTIFS['raiz, quinta, oitava, quinta']), 88), sound('Variado no fim', motifLine(['C', 'F', 'G', 'C'], i => (i === 3 ? MOTIFS['raiz, raiz, quinta, terça'] : MOTIFS['raiz, quinta, oitava, quinta'])), 88)] },
    { kind: 'experimente', text: 'No motivo “raiz, quinta, oitava, quinta” sobre G, a oitava é o Sol agudo. Clique nele (G3).', find: { where: 'braço', note: octaveUp(tones('G')[0]) } },
  ],
  summary: ['Motivo: ideia curta e reconhecível.', 'Descreva-o por posições do acorde.', 'Repetir dá unidade; variar o fim dá vida.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.5 ? motifQ(r) : contourQ(r)),
};

// ---- ostinatos
const ostinato = (symbols: string[], notes: string[]) => line(symbols.map(s => [s, notes] as [string, string[]]));
const ostQ = (r: () => number): Question => {
  const symbols = pick(r, [['Am', 'F', 'G', 'Am'], ['Em', 'C', 'D', 'Em']]), root = pick(r, [tones(symbols[0])[0]]);
  const notes = [root, root, shift(root, 7), shift(root, 5)], ost = r() < 0.5;
  return {
    prompt: 'Ouça a linha sobre os acordes. É um OSTINATO (a mesma figura em todo compasso) ou o desenho acompanha cada acorde?', options: ['ostinato', 'acompanha os acordes'], answer: ost ? 'ostinato' : 'acompanha os acordes',
    sounds: [sound('▶ Ouvir', ost ? ostinato(symbols, notes) : motifLine(symbols, MOTIFS['sobe pelo acorde']), 84)],
    retry: 'No ostinato as MESMAS notas voltam em todo compasso, mesmo quando o acorde muda; se as notas mudam junto com o acorde, não é ostinato.',
  };
};
const L2: Lesson = {
  id: '8.2', title: 'Ostinatos', goal: 'reconhecer e tocar uma figura que repete sem se importar com a troca de acorde.',
  steps: [
    { kind: 'ideia', text: 'OSTINATO é uma figura que se repete sempre igual, enquanto a harmonia muda por cima. É o “motor” de muito funk, rock e música modal.', staff: view(ostinato(['Am', 'F', 'G', 'Am'], ['A2', 'A2', 'E3', 'D3'])), sounds: [sound('Ostinato em Lá', ostinato(['Am', 'F', 'G', 'Am'], ['A2', 'A2', 'E3', 'D3']), 84)] },
    { kind: 'veja', text: 'Repare: as notas do baixo são as MESMAS em todos os compassos (Lá, Lá, Mi, Ré). Sobre F e G elas formam tensões diferentes, e é essa diferença que prende o ouvinte.', staff: view(ostinato(['Am', 'F'], ['A2', 'A2', 'E3', 'D3'])), sounds: [sound('Mesma figura, outro acorde', ostinato(['Am', 'F'], ['A2', 'A2', 'E3', 'D3']), 84)] },
    { kind: 'ouça', text: 'Compare com a linha que acompanha cada acorde (aula 8.1): aquela muda de notas; o ostinato não muda.', staff: view(motifLine(['Am', 'F', 'G', 'Am'], MOTIFS['sobe pelo acorde'])), sounds: [sound('Acompanha os acordes', motifLine(['Am', 'F', 'G', 'Am'], MOTIFS['sobe pelo acorde']), 84), sound('Ostinato', ostinato(['Am', 'F', 'G', 'Am'], ['A2', 'A2', 'E3', 'D3']), 84)] },
    { kind: 'experimente', text: 'No ostinato Lá–Lá–Mi–Ré, clique na terceira nota (Mi, qualquer oitava).', find: { where: 'braço', note: 'E3', anyOctave: true } },
  ],
  summary: ['Ostinato: mesma figura, harmonia mudando.', 'A tensão vem do que muda por cima.', 'É diferente do motivo, que acompanha os acordes.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.7 ? ostQ(r) : motifQ(r)),
};

// ---- frases de ligação: dois últimos tempos em graus da escala até a fundamental seguinte
export function bridge(symbol: string, next: string, tonic: string): string[] {
  const [r0, t0] = tones(symbol), goal = tones(next)[0];
  const sc = [...scale(tonic, 'maior', 1), ...scale(tonic, 'maior', 2), ...scale(tonic, 'maior', 3)].filter((n, i, l) => l.indexOf(n) === i);
  const idx = sc.findIndex(n => midi(n) === midi(goal));
  const below = idx >= 2 && midi(sc[idx - 1]) < midi(goal);
  const run = below ? [sc[idx - 2], sc[idx - 1]] : [sc[idx + 2], sc[idx + 1]];
  return [r0, t0, ...run];
}
const bridgeCols = (chords: string[], tonic: string) => line(chords.map((c, i) => [c, bridge(c, chords[(i + 1) % chords.length], tonic)] as [string, string[]]));
const bridgeQ = (r: () => number): Question => {
  const [symbol, next, tonic] = pick(r, [['C', 'F', 'C'], ['F', 'G', 'C'], ['G', 'C', 'C'], ['D', 'G', 'G'], ['A', 'D', 'D']]);
  const run = bridge(symbol, next, tonic).slice(2), answer = run.map(n => word(n)).join(', ');
  const wrong = [shift(run[0], 1), shift(run[1], 1)].map(word).join(', ');
  const wrong2 = [run[1], run[0]].map(word).join(', ');
  return { prompt: `Em ${tonic} maior, a linha vai de ${symbol} para ${next}. Quais são as duas últimas notas da frase de ligação (da escala, em ordem)?`, options: shuffle(r, [...new Set([answer, wrong, wrong2])]), answer, retry: `A frase anda por graus da escala até a fundamental de ${next}: ${answer}, e depois ${word(tones(next)[0])}.` };
};
const L3: Lesson = {
  id: '8.3', title: 'Frases de ligação e fills', goal: 'preencher o fim do compasso com uma curta frase da escala que leva ao próximo acorde.',
  steps: [
    { kind: 'ideia', text: 'A FRASE DE LIGAÇÃO (ou FILL) ocupa os últimos tempos do compasso e “empurra” para o acorde seguinte. Aqui ela é feita só de notas da escala, em graus conjuntos.', staff: view(bridgeCols(['C', 'F', 'G', 'C'], 'C')), sounds: [sound('Ligação pela escala', bridgeCols(['C', 'F', 'G', 'C'], 'C'), 80)] },
    { kind: 'veja', text: 'Compare com a aproximação do Nível 6, que usava meio tom. A ligação pela escala é mais “limpa” e se encaixa melhor em músicas diatônicas, sem cromatismo.', staff: view(bridgeCols(['C', 'F'], 'C')), sounds: [sound('Ligação de C para F', bridgeCols(['C', 'F'], 'C'), 76)] },
    { kind: 'ouça', text: 'Um fill bom é CURTO e vem de vez em quando, no fim de uma frase de 4 ou 8 compassos. Em todos os compassos, vira ruído. Ouça uma volta sem fill e uma com.', staff: view(bridgeCols(['C', 'F', 'G', 'C'], 'C')), sounds: [sound('Sem fill', line(['C', 'F', 'G', 'C'].map(c => [c, [tones(c)[0], tones(c)[1], tones(c)[2], tones(c)[1]]] as [string, string[]])), 80), sound('Com ligação', bridgeCols(['C', 'F', 'G', 'C'], 'C'), 80)] },
    { kind: 'experimente', text: 'Indo de G para C (em Dó maior), a ligação passa pelo Lá e termina no Si. Clique no Si.', find: { where: 'braço', note: 'B2', anyOctave: true } },
  ],
  summary: ['Ligação: últimos tempos do compasso.', 'Graus da escala até a próxima fundamental.', 'Use com economia, no fim de frases.'],
  count: 6, pass: 5,
  quiz: r => bridgeQ(r),
};

// ---- licks (material de src/data/bases.ts)
export const lickNotes = (lick: Lick, root: string): string[] => lick.degrees.filter(([d]) => d !== '-').map(([d]) => shift(root, DEGREE_SEMIS[d]));
const lickCols = (lick: Lick, root: string): Col[] => lickNotes(lick, root).map((n, i) => ({ b: [n], label: i ? word(n) : `${lick.name.split(' ')[0]} · ${word(n)}` }));
const lickById = (id: string) => LICKS.find(l => l.id === id)!;
const ROOTS = ['C3', 'F2', 'G2', 'D3', 'A2'];
const lickQ = (r: () => number): Question => {
  const lick = pick(r, [lickById('l1'), lickById('l2'), lickById('l3'), lickById('l4')]), root = pick(r, ROOTS), degrees = lick.degrees.filter(([d]) => d !== '-').map(([d]) => d);
  const deg = pick(r, degrees.filter(d => d !== '1' && d !== '8')), answer = shift(root, DEGREE_SEMIS[deg]);
  return {
    prompt: `No lick “${lick.name}” sobre ${letter(root)}, clique na nota do grau ${deg} (qualquer oitava).`, answer, find: { where: 'braço', note: answer, anyOctave: true },
    retry: `O grau ${deg} fica a ${DEGREE_SEMIS[deg]} semitons acima da fundamental ${word(root)}: ${word(answer)}.`,
  };
};
const L4: Lesson = {
  id: '8.4', title: 'Licks', goal: 'aprender uma frase pronta e transpô-la para qualquer fundamental.',
  steps: [
    { kind: 'ideia', text: 'Um LICK é uma frase curta e pronta, que você guarda no vocabulário e usa onde couber. Ele é escrito em GRAUS (1, 3, 5…), não em notas, para servir em qualquer tom.', staff: view(lickCols(lickById('l1'), 'C3')), sounds: [sound('Subida 1-2-3-5 sobre C', lickCols(lickById('l1'), 'C3'), 96)] },
    { kind: 'veja', text: 'Mesmo lick, outra fundamental: sobre G, os graus 1-2-3-5 viram Sol, Lá, Si, Ré. É só somar os mesmos semitons à nova raiz.', staff: view(lickCols(lickById('l1'), 'G2')), sounds: [sound('Subida 1-2-3-5 sobre G', lickCols(lickById('l1'), 'G2'), 96)] },
    { kind: 'ouça', text: 'Para um acorde menor com sétima, o lick “Menor com sétima” toca 1, b3, 5 e b7: as quatro notas que definem o acorde.', staff: view(lickCols(lickById('l2'), 'D3')), sounds: [sound('1–b3–5–b7 sobre Dm7', lickCols(lickById('l2'), 'D3'), 96)] },
    { kind: 'experimente', text: 'Sobre G, o grau 3 do lick 1-2-3-5 é a terça. Clique nela (Si, qualquer oitava).', find: { where: 'braço', note: 'B2', anyOctave: true } },
  ],
  summary: ['Lick: frase curta e pronta.', 'Escrito em graus, serve em qualquer tom.', 'Soma os mesmos semitons à fundamental nova.'],
  count: 6, pass: 5,
  quiz: r => lickQ(r),
};

// ---- riffs: o lick de ostinato (l5) com o ritmo escrito
export const FIG16: Record<number, string> = { 1: 's', 2: 'e', 3: 'e.', 4: 'q', 6: 'q.', 8: 'h' };
export const lickRhythm = (lick: Lick) => lick.degrees.map(([d, n]) => FIG16[n] + (d === '-' ? 'r' : '')).join(' ');
const L5: Lesson = {
  id: '8.5', title: 'Riffs', goal: 'unir melodia e ritmo numa figura que se reconhece pelo desenho.',
  steps: [
    { kind: 'ideia', text: 'RIFF é um motivo com RITMO próprio: o desenho das notas mais a posição das pausas formam uma “impressão digital”. Este é o riff de Lá menor, 1 – 5 – b7.', staff: { rhythm: lickRhythm(lickById('l5')), meter: 4, count: true }, sounds: [play(lickRhythm(lickById('l5')), 4, 84, 'Só o ritmo do riff')] },
    { kind: 'veja', text: 'As notas, em graus: 1, pausa, 1, 5, pausa, b7, 5. Sobre Lá: Lá, Lá, Mi, Sol, Mi. O espaço entre elas faz o riff “respirar”.', staff: view(lickCols(lickById('l5'), 'A2')), sounds: [sound('Notas do riff sobre Lá', lickCols(lickById('l5'), 'A2'), 96)] },
    { kind: 'ouça', text: 'Repetido, o riff vira groove. Ouça o ritmo duas vezes seguidas, como numa base de funk.', staff: { rhythm: `${lickRhythm(lickById('l5'))} | ${lickRhythm(lickById('l5'))}`, meter: 4, count: true }, sounds: [play(`${lickRhythm(lickById('l5'))} | ${lickRhythm(lickById('l5'))}`, 4, 84, 'Riff repetido')] },
    { kind: 'experimente', text: 'Toque o ritmo do riff sem perder o pulso.', staff: { rhythm: lickRhythm(lickById('l5')), meter: 4, count: true }, tap: { bpm: 66, beats: lickRhythm(lickById('l5')).split(' ').filter(t => !t.endsWith('r')).length, rhythm: lickRhythm(lickById('l5')) } },
  ],
  summary: ['Riff = notas + ritmo, repetidos.', 'As pausas fazem parte do desenho.', 'Grave o ritmo antes das notas.'],
  count: 6, pass: 5,
  quiz: r => {
    const lick = pick(r, LICKS.filter(l => l.degrees.some(([d]) => d === '-'))), rhythm = lickRhythm(lick), n = lick.degrees.filter(([d]) => d !== '-').length, rests = lick.degrees.length - n;
    return r() < 0.5
      ? { prompt: 'Quantas NOTAS (sem contar pausas) tem este riff?', options: [...new Set([n - 1, n, n + 1, n + 2].filter(x => x >= 1).map(String))], answer: String(n), staff: { rhythm, meter: 4, count: true }, sounds: [play(rhythm, 4, 84, '▶ Ouvir')], retry: `Eram ${n} notas e ${rests} pausa(s): conte apenas as notas (ignore os símbolos de pausa).` }
      : { prompt: 'Quantas PAUSAS tem este riff?', options: ['0', '1', '2', '3'], answer: String(rests), staff: { rhythm, meter: 4, count: true }, sounds: [play(rhythm, 4, 84, '▶ Ouvir')], retry: `Eram ${rests}: conte os símbolos de silêncio na pauta.` };
  },
  tapExam: { bpm: 66, beats: lickRhythm(lickById('l5')).split(' ').filter(t => !t.endsWith('r')).length, maxMs: 90, rhythm: lickRhythm(lickById('l5')) },
};

// ---- clichês e variação
export function cliche(startPc: string): { notes: string[]; symbols: string[] } {
  if (startPc === 'E') return { notes: ['E2', 'D#2', 'D2', 'C#2'], symbols: ['Em', 'Em(maj7)', 'Em7', 'Em6'] };
  const a = startPc === 'A' ? 'A2' : 'D3';
  const notes = [a, shift(a, -1), shift(a, -2), shift(a, -3)];
  return { notes, symbols: [`${letter(a)}m`, `${letter(a)}m(maj7)`, `${letter(a)}m7`, `${letter(a)}m6`] };
}
const clicheCols = (start: string): Col[] => { const c = cliche(start); return c.notes.map((n, i) => ({ t: chordNotes(c.symbols[i]), b: [n], label: `${c.symbols[i]} · ${word(n)}` })); };
const varied = (symbol: string, at: number) => { const t = tones(symbol), bar = [t[0], t[1], t[2], t[1]]; return { bar, other: bar.map((n, k) => (k === at ? shift(n, 12) : n)) }; };
const changed = (r: () => number): Question => {
  const symbol = pick(r, ['C', 'F', 'G', 'D', 'Am']), at = 1 + Math.floor(r() * 3), { bar, other } = varied(symbol, at);
  return {
    prompt: 'Ouça o compasso e a variação dele. Em qual tempo a nota mudou?', options: ['tempo 2', 'tempo 3', 'tempo 4'], answer: `tempo ${at + 1}`,
    sounds: [sound('▶ Original e variação', [...line([[symbol, bar]]), ...line([[symbol, other]])], 80)], retry: `A variação sobe UMA nota uma oitava: foi no tempo ${at + 1}. Compare as notas uma a uma.`,
  };
};
const clicheQ = (r: () => number): Question => {
  const start = pick(r, ['A', 'D', 'E']), c = cliche(start), k = 1 + Math.floor(r() * 3), prev = c.notes[k - 1], answer = word(c.notes[k]);
  return { prompt: `No clichê, o baixo desce meio tom por acorde: ${c.notes.slice(0, k).map(word).join(', ')}… Qual é a próxima nota?`, options: shuffle(r, [...new Set([answer, word(shift(prev, 1)), word(shift(prev, -2)), word(shift(prev, 2))])]), answer, retry: `Cada passo desce um semitom: depois de ${word(prev)} vem ${answer}.` };
};
const L6: Lesson = {
  id: '8.6', title: 'Clichês e variação', goal: 'reconhecer uma fórmula conhecida e variá-la sem perder a identidade.',
  steps: [
    { kind: 'ideia', text: 'CLICHÊ é uma fórmula tão usada que todo mundo reconhece. O mais famoso do baixo: sobre um acorde menor, a nota grave desce meio tom por vez (Lá, Sol♯, Sol, Fá♯).', staff: view(clicheCols('A')), sounds: [sound('Clichê descendente em Lá menor', clicheCols('A'), 56)] },
    { kind: 'veja', text: 'Os acordes acima mudam de nome (Am, Am(maj7), Am7, Am6), mas é a LINHA do baixo que o ouvido segue. O cromatismo dá a sensação de descida contínua.', staff: view(clicheCols('D')), sounds: [sound('Mesmo clichê em Ré menor', clicheCols('D'), 56)] },
    { kind: 'ouça', text: 'VARIAÇÃO: mantenha o esqueleto e troque um detalhe. Aqui, a segunda volta eleva uma nota em uma oitava. A fórmula continua reconhecível.', staff: view(line([['F', varied('F', 2).other]])), sounds: [sound('Original', line([['F', varied('F', 2).bar]]), 80), sound('Variação (3º tempo uma oitava acima)', line([['F', varied('F', 2).other]]), 80)] },
    { kind: 'experimente', text: 'No clichê em Lá, depois de Lá e Sol♯ vem o Sol. Clique nele (qualquer oitava).', find: { where: 'braço', note: 'G2', anyOctave: true } },
  ],
  summary: ['Clichê: fórmula que todos reconhecem.', 'Descida cromática sobre acorde menor.', 'Varie um detalhe; mantenha o esqueleto.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.6 ? clicheQ(r) : changed(r)),
};

export const LEVEL8: Lesson[] = [L1, L2, L3, L4, L5, L6];
