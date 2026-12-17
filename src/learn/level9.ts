// Nível 9 · Estilos. Cada estilo tem uma "impressão digital" simples (ritmo, balanço, espaço); são feels típicos, não linhas de músicas.
import { Lesson, Question, Sound, pick, shuffle } from './lessons';
import { play, view as rview } from './level2';
import { tones } from './level4';
import { walk } from './level6';
import { seq, shift, sound, view } from './kit';
import { word } from './harmony';

interface Feel { name: string; rhythm: string; bpm: number; swing?: number; soft?: number[]; staccato?: boolean; note: string }
export const FEELS: Record<string, Feel> = {
  blues: { name: 'Blues (shuffle)', rhythm: 'e e e e e e e e | e e e e e e e e', bpm: 88, swing: 0.66, note: 'colcheias balançadas, em tercinas' },
  jazz: { name: 'Jazz (swing)', rhythm: 'q e e q q | q e e q q', bpm: 112, swing: 0.62, note: 'pulso de semínimas com a colcheia atrasada' },
  soul: { name: 'Soul e Motown', rhythm: 'q e e q e e | q e e q e e', bpm: 100, note: 'colcheias retas e cantáveis, com notas que ligam' },
  funk: { name: 'Funk', rhythm: 'e s s e s s e e q | e s s e s s e e q', bpm: 92, soft: [1, 2, 4, 5, 10, 11, 13, 14], note: 'o 1 forte, semicolcheias fantasma e notas curtas' },
  rnb: { name: 'R&B e neo-soul', rhythm: 'q er e h | q er e h', bpm: 70, note: 'andamento lento, notas longas e muito espaço' },
  bossa: { name: 'Bossa nova', rhythm: 'q. e q. e | q. e q. e', bpm: 112, note: 'nota pontuada e colcheia, alternando fundamental e quinta' },
  rock: { name: 'Rock e pop', rhythm: 'e e e e e e e e | e e e e e e e e', bpm: 120, note: 'colcheias retas e constantes na fundamental' },
  reggae: { name: 'Reggae', rhythm: 'qr q h | qr q h', bpm: 76, note: 'tempo 1 vazio e notas graves, longas e redondas' },
};
const feel = (key: string, label?: string): Sound => { const f = FEELS[key]; return { ...play(f.rhythm, 4, f.bpm, label ?? f.name), ...(f.swing ? { swing: f.swing } : {}), ...(f.soft ? { soft: f.soft } : {}), ...(f.staccato ? { staccato: true } : {}) }; };
const feelView = (key: string) => rview(FEELS[key].rhythm, 4);

/** Ouvir o feel e dizer a que estilo ele pertence, entre os do grupo estudado. */
const whichStyle = (pool: string[]) => (r: () => number): Question => {
  const key = pick(r, pool), names = pool.map(k => FEELS[k].name);
  return {
    prompt: 'Ouça o ritmo do baixo. A que estilo ele pertence?', options: shuffle(r, names), answer: FEELS[key].name, sounds: [feel(key, '▶ Ouvir')],
    retry: `Era ${FEELS[key].name}: ${FEELS[key].note}.`,
  };
};
const straightOrSwung = (r: () => number): Question => {
  const swung = r() < 0.5, rhythm = 'e e e e e e e e';
  return {
    prompt: 'As colcheias são RETAS (iguais) ou BALANÇADAS (swing/shuffle)?', options: ['retas', 'balançadas'], answer: swung ? 'balançadas' : 'retas',
    sounds: [{ ...play(rhythm, 4, 92, '▶ Ouvir'), ...(swung ? { swing: 0.66 } : {}) }], retry: 'Nas balançadas a colcheia “e” chega mais tarde, como a terceira nota de uma tercina; nas retas, ela fica no meio exato do tempo.',
  };
};

const style = (id: string, title: string, goal: string, key: string, steps: Lesson['steps'], summary: string[], quiz: Lesson['quiz']): Lesson => ({ id, title, goal, steps, summary, count: 6, pass: 5, quiz });
const C7 = tones('C7');

const L1 = style('9.1', 'Blues', 'reconhecer o balanço do shuffle e o desenho clássico 1-3-5-6.', 'blues', [
  { kind: 'ideia', text: 'O BLUES é a raiz do jazz, do soul e do rock. O baixo toca em SHUFFLE: colcheias balançadas, como tercinas em que a do meio some. Escreve-se como colcheias; o balanço está na execução.', staff: feelView('blues'), sounds: [feel('blues')] },
  { kind: 'veja', text: 'O desenho mais conhecido sobre um acorde dominante é 1 – 3 – 5 – 6 – 5 – 3. Sobre C7: Dó, Mi, Sol, Lá, Sol, Mi.', staff: view(seq([C7[0], C7[1], C7[2], shift(C7[0], 9), C7[2], C7[1]])), sounds: [sound('1-3-5-6-5-3 sobre C7', seq([C7[0], C7[1], C7[2], shift(C7[0], 9), C7[2], C7[1]]), 130)] },
  { kind: 'ouça', text: 'Compare as mesmas colcheias retas e balançadas: é a diferença entre rock e blues.', staff: feelView('blues'), sounds: [feel('blues', 'Balançadas (blues)'), { ...play('e e e e e e e e | e e e e e e e e', 4, 88, 'Retas (rock)') }] },
  { kind: 'experimente', text: 'O 6 do desenho é a nota a 9 semitons da fundamental. Sobre C7, clique no Lá (qualquer oitava).', find: { where: 'braço', note: shift(C7[0], 9), anyOctave: true } },
], ['Blues: shuffle, colcheias balançadas.', 'Desenho 1-3-5-6-5-3 sobre o dominante.', 'Mesmo ritmo, reto ou balançado, muda o estilo.'], r => (r() < 0.6 ? straightOrSwung(r) : whichStyle(['blues', 'rock', 'jazz'])(r)));

const L2 = style('9.2', 'Jazz', 'sentir o pulso de semínimas (walking) com a colcheia balançada.', 'jazz', [
  { kind: 'ideia', text: 'No JAZZ o baixo caminha em semínimas (walking, Nível 6) enquanto o prato faz o desenho “1, 2, e do 2, 3, 4”. O balanço é mais leve que o do blues.', staff: feelView('jazz'), sounds: [feel('jazz', 'Desenho do prato')] },
  { kind: 'veja', text: 'A linha de baixo é o walking: quatro notas por compasso, sempre ligadas ao acorde seguinte.', staff: view(walk(['Dm7', 'G7', 'Cmaj7', 'Cmaj7'])), sounds: [sound('Walking em ii–V–I', walk(['Dm7', 'G7', 'Cmaj7', 'Cmaj7']), 108)] },
  { kind: 'ouça', text: 'Em andamentos rápidos (acima de 150) o balanço diminui: as colcheias ficam quase retas. Ouça um swing moderado.', staff: feelView('jazz'), sounds: [feel('jazz')] },
  { kind: 'experimente', text: 'No ii–V–I em Dó, o V7 é G7: clique na fundamental (Sol, qualquer oitava).', find: { where: 'braço', note: 'G2', anyOctave: true } },
], ['Jazz: walking em semínimas.', 'Balanço leve, que diminui quando o andamento sobe.', 'O baixo conduz de acorde em acorde.'], whichStyle(['jazz', 'blues', 'bossa']));

const L3 = style('9.3', 'Soul e Motown', 'tocar colcheias cantáveis com oitavas e notas de ligação.', 'soul', [
  { kind: 'ideia', text: 'No SOUL e no som da MOTOWN o baixo é uma segunda voz: colcheias retas, melódicas, com saltos de oitava e passos cromáticos. Cantável.', staff: feelView('soul'), sounds: [feel('soul')] },
  { kind: 'veja', text: 'Um recurso típico: fundamental, oitava, quinta, oitava. Sobre C: Dó, Dó agudo, Sol, Dó agudo.', staff: view(seq(['C3', 'C4', 'G3', 'C4'])), sounds: [sound('Raiz, oitava, quinta, oitava', seq(['C3', 'C4', 'G3', 'C4']), 100)] },
  { kind: 'ouça', text: 'Outro recurso: subir cromaticamente até a fundamental seguinte (aula 6.5). A linha “anda” em todos os tempos.', staff: view(walk(['C', 'F', 'G', 'C'], 'cromática')), sounds: [sound('Cromático até a fundamental seguinte', walk(['C', 'F', 'G', 'C'], 'cromática'), 100)] },
  { kind: 'experimente', text: 'A oitava de Dó (C3) está uma oitava acima do Dó grave. Clique no Dó agudo (C3 na corda Sol).', find: { where: 'braço', note: 'C3' } },
], ['Soul: colcheias retas, melódicas.', 'Oitavas e ligações cromáticas.', 'O baixo canta junto com a música.'], whichStyle(['soul', 'rock', 'rnb']));

const L4 = style('9.4', 'Funk', 'sentir o um forte e as notas fantasma entre as semicolcheias.', 'funk', [
  { kind: 'ideia', text: 'No FUNK o tempo 1 (“o um”) é o centro: forte e firme. Em volta dele, semicolcheias curtas e baixinhas (fantasmas, aula 5.3) criam o balanço.', staff: feelView('funk'), sounds: [feel('funk')] },
  { kind: 'veja', text: 'As notas curtas e suaves são as semicolcheias fantasma; as colcheias e a semínima do fim são as notas fortes. Ouça só o ritmo, sem fantasmas, para ver a diferença.', staff: feelView('funk'), sounds: [feel('funk', 'Com fantasmas'), { ...play(FEELS.funk.rhythm, 4, 92, 'Sem fantasmas (tudo forte)') }] },
  { kind: 'ouça', text: 'Funk pede notas CURTAS (aula 5.5) e muito espaço: abafe a corda logo depois do toque.', staff: feelView('funk'), sounds: [{ ...feel('funk', 'Funk, curto'), staccato: true }] },
  { kind: 'experimente', text: 'Toque o groove básico do funk (aula 5.6): o um forte, o três e a antecipação.', staff: rview('q qr q er e | q qr q er e', 4), tap: { bpm: 66, beats: 6, rhythm: 'q qr q er e | q qr q er e' } },
], ['Funk: o 1 forte e firme.', 'Fantasmas entre as notas fortes.', 'Notas curtas e muito espaço.'], whichStyle(['funk', 'rock', 'reggae']));

const L5 = style('9.5', 'R&B e neo-soul', 'tocar poucas notas longas e deixar o tempo respirar.', 'rnb', [
  { kind: 'ideia', text: 'No R&B e no NEO-SOUL o andamento é lento e o baixo ocupa pouco espaço: notas longas, quase sem preencher. O que importa é o peso e a cor de cada nota.', staff: feelView('rnb'), sounds: [feel('rnb')] },
  { kind: 'veja', text: 'Uma curta nota antes do tempo 3 e uma longa que atravessa o resto do compasso formam o desenho. As pausas fazem parte.', staff: feelView('rnb'), sounds: [feel('rnb', 'Ouvir de novo')] },
  { kind: 'ouça', text: 'Um traço do estilo é tocar levemente ATRÁS do tempo, sem arrastar o andamento. Nesta demonstração o ritmo está exato; a ideia é ouvi-lo no ritmo escrito e depois atrasar com a mão.', staff: feelView('rnb'), sounds: [feel('rnb', 'No tempo')] },
  { kind: 'experimente', text: 'Toque o desenho em 60 BPM, com as notas longas ressoando até a próxima.', staff: rview('q er e h | q er e h', 4), tap: { bpm: 60, beats: 6, rhythm: 'q er e h | q er e h' } },
], ['R&B/neo-soul: lento, notas longas, espaço.', 'Peso e cor importam mais que velocidade.', 'Tocar levemente atrás do tempo (ao tocar, não no papel).'], whichStyle(['rnb', 'soul', 'jazz']));

const L6 = style('9.6', 'Bossa nova e samba', 'reconhecer o desenho da bossa: nota pontuada e colcheia.', 'bossa', [
  { kind: 'ideia', text: 'Na BOSSA NOVA o baixo alterna fundamental e quinta num desenho de semínima pontuada e colcheia: “longa-curta, longa-curta”. Suave, sem acentos fortes.', staff: feelView('bossa'), sounds: [feel('bossa')] },
  { kind: 'veja', text: 'Sobre C: a fundamental no tempo 1 (longa) e a quinta (Sol) na colcheia seguinte. O SAMBA parte da mesma ideia de pulso marcado em dois tempos, mais rápido e com mais notas (aprofundado na aula 9.9).', staff: view(seq(['C3', 'G2', 'C3', 'G2'])), sounds: [sound('Raiz e quinta', seq(['C3', 'G2', 'C3', 'G2']), 80)] },
  { kind: 'ouça', text: 'O ritmo escrito dá a sensação de “balanço leve” mesmo com colcheias retas: o segredo é a duração, não o swing.', staff: feelView('bossa'), sounds: [feel('bossa')] },
  { kind: 'experimente', text: 'Sobre C, a quinta é o Sol. Clique nele (qualquer oitava).', find: { where: 'braço', note: 'G2', anyOctave: true } },
], ['Bossa: semínima pontuada + colcheia.', 'Alterna fundamental e quinta.', 'Suave e constante; não é swing.'], whichStyle(['bossa', 'jazz', 'rock']));

const L7 = style('9.7', 'Rock, pop e disco', 'manter colcheias retas e constantes, e conhecer as oitavas do disco.', 'rock', [
  { kind: 'ideia', text: 'No ROCK e no POP o baixo costuma tocar colcheias RETAS e constantes, quase sempre na fundamental, como um motor que sustenta a banda.', staff: feelView('rock'), sounds: [feel('rock')] },
  { kind: 'veja', text: 'Na DISCO o motor é o mesmo, mas alternando a nota e a oitava: Dó, Dó agudo, Dó, Dó agudo… Ouça em andamento de dança.', staff: view(seq(['C3', 'C4', 'C3', 'C4', 'C3', 'C4', 'C3', 'C4'])), sounds: [sound('Oitavas de disco', seq(['C3', 'C4', 'C3', 'C4', 'C3', 'C4', 'C3', 'C4']), 230)] },
  { kind: 'ouça', text: 'Compare com o blues: mesmas colcheias, sem balanço. A diferença está só na execução.', staff: feelView('rock'), sounds: [feel('rock', 'Retas (rock)'), feel('blues', 'Balançadas (blues)')] },
  { kind: 'experimente', text: 'Disco: a oitava de Dó é o Dó agudo. Clique nele (C4 na corda Lá).', find: { where: 'braço', note: 'C4' } },
], ['Rock/pop: colcheias retas, constantes.', 'Disco: alterna nota e oitava.', 'Reto x balançado muda o estilo.'], r => (r() < 0.5 ? straightOrSwung(r) : whichStyle(['rock', 'blues', 'funk'])(r)));

const L8 = style('9.8', 'Reggae e quadro dos estilos', 'tocar o espaço no tempo 1 do reggae e comparar todos os estilos.', 'reggae', [
  { kind: 'ideia', text: 'No REGGAE o baixo é o protagonista, mas com ESPAÇO: o tempo 1 fica vazio e as notas graves, longas e redondas entram depois. O silêncio no 1 é a marca.', staff: feelView('reggae'), sounds: [feel('reggae')] },
  { kind: 'veja', text: 'Resumo dos oito estilos estudados: cada um tem uma impressão digital diferente.', table: { head: ['Estilo', 'Impressão digital'], rows: Object.values(FEELS).map(f => [f.name, f.note]) } },
  { kind: 'ouça', text: 'Ouça os oito, um depois do outro, e perceba como cada um muda só o balanço, o espaço e a duração das notas.', staff: feelView('reggae'), sounds: ['blues', 'jazz', 'soul', 'funk', 'rnb', 'bossa', 'rock', 'reggae'].map(k => feel(k)) },
  { kind: 'experimente', text: 'Toque o reggae: o 1 em silêncio, notas longas depois.', staff: rview('qr q h | qr q h', 4), tap: { bpm: 60, beats: 4, rhythm: 'qr q h | qr q h' } },
], ['Reggae: o 1 vazio, notas longas e graves.', 'Cada estilo tem sua impressão digital.', 'Nas aulas 9.9 a 9.14 você explora ritmos brasileiros, gospel e afrobeat.'], whichStyle(['reggae', 'rnb', 'funk', 'jazz']));

export const LEVEL9: Lesson[] = [L1, L2, L3, L4, L5, L6, L7, L8];
void word;
