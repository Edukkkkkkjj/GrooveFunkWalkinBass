// Escada de solfejo rítmico dentro do Nível 2 (aulas 2.8 a 2.12): contratempo, ligaduras e síncopes, semicolcheias,
// tercinas/swing e compassos compostos. Tudo com contagem escrita sob a pauta, metrônomo com o 1 forte, "ouvir antes" e andamento lento.
import { Lesson, Question, StaffView, pick } from './lessons';
import { attacks, barInfo, entryName, parseRhythm, solfege } from './rhythm';
import { play, which } from './level2';

type Time = [number, number];
/** Pauta com a fórmula de compasso certa, contagem e, em composto, grupos de três colcheias. */
export const tview = (rhythm: string, time?: Time, extra: StaffView = {}): StaffView => {
  const b = barInfo(time);
  return { rhythm, meter: b.beats, count: true, ...(time ? { time, compound: b.compound } : {}), ...extra };
};
export const tplay = (rhythm: string, time: Time | undefined, bpm: number, label = 'Ouvir com metrônomo') => ({ ...play(rhythm, barInfo(time).beats, bpm, label), ...(time ? { time } : {}) });
const bars = (rhythm: string) => Math.max(...parseRhythm(rhythm).map(i => i.bar)) + 1;
export const nTaps = (rhythm: string) => attacks(parseRhythm(rhythm)).length;
export const tap = (rhythm: string, bpm: number, time?: Time) => ({ bpm, beats: nTaps(rhythm), rhythm, ...(time ? { time } : {}) });
export const say = (rhythm: string, time?: Time) => `Solfejo: ${solfege(rhythm, time, barInfo(time).beats)}`;

/** Ouvir e escolher entre compassos escritos (com fórmula de compasso própria). */
export function whichT(r: () => number, pool: string[], time?: Time, bpm = 72): Question {
  const q = which(r, pool, barInfo(time).beats);
  const right = q.choices![ 'ABC'.indexOf(q.answer) ];
  return { ...q, ...(time ? { time } : {}), sounds: [tplay(right, time, bpm, '▶ Ouvir o ritmo')] };
}
/** Em que contagem entra a primeira nota depois da pausa? */
const entryQ = (r: () => number, pool: string[], time?: Time): Question => {
  const rhythm = pick(r, pool), items = parseRhythm(rhythm);
  const restIdx = items.findIndex(x => x.rest);
  const target = (restIdx >= 0 ? items.slice(restIdx + 1).find(x => !x.rest) : undefined) ?? attacks(items)[0];
  const answer = entryName(target.start, time);
  const options = [...new Set(['no “e” do 1', 'no “e” do 2', 'no “e” do 3', 'no “e” do 4'])];
  return { prompt: 'Em que ponto da contagem entra a nota logo após a pausa de colcheia?', options: options.includes(answer) ? options : [...options, answer], answer, staff: tview(rhythm, time, { count: false }), time, sounds: [tplay(rhythm, time, 72, '▶ Ouvir')], retry: `A pausa de colcheia ocupa a primeira metade do tempo; a nota logo após ela entra ${answer}. ${say(rhythm, time)}.` };
};

const ENTRIES = ['er q q q er', 'q er q q er', 'q q er q er', 'q q q er e'];
const S1: Lesson = {
  id: '2.8', title: 'Solfejo: entradas no contratempo', goal: 'começar a nota no “e”, depois de uma pausa de colcheia, sem perder a contagem.',
  steps: [
    { kind: 'ideia', text: `Contratempo é entrar no “e”. A forma mais comum: PAUSA DE COLCHEIA + NOTA DE UM TEMPO. A nota começa no “e” do 1 e dura até o “e” do 2, que é onde cai a próxima entrada. ${say(ENTRIES[0])}.`, staff: tview(ENTRIES[0]), sounds: [tplay(ENTRIES[0], undefined, 60, 'Ouvir com metrônomo')] },
    { kind: 'veja', text: 'A pausa entre parênteses é falada em silêncio. O número fica mudo; só o “e” soa. Lento primeiro, com o clique forte no 1.', staff: tview(ENTRIES[0]), tap: tap(ENTRIES[0], 54) },
    { kind: 'veja', text: `A mesma entrada em outros tempos: no 2 (${solfege(ENTRIES[1])}), no 3 (${solfege(ENTRIES[2])}) e no 4 (${solfege(ENTRIES[3])}).`, staff: tview(ENTRIES[2]), sounds: ENTRIES.map((e, i) => tplay(e, undefined, 60, `Entrada no “e” do ${i + 1}`)) },
    { kind: 'ouça', text: 'Ouça cada deslocamento e conte o “e” que vem depois da pausa: a nota sempre cai numa sílaba “e”.', staff: tview(ENTRIES[1]), sounds: ENTRIES.map((e, i) => tplay(e, undefined, 60, `Pausa no ${i + 1}`)) },
    { kind: 'no violoncelo', text: 'Com o arco ou em pizzicato, deixe a corda parada na pausa e ataque apenas no “e”. Use uma corda solta (Ré) para ficar só no ritmo.', board: ['D3'], staff: tview(ENTRIES[0]) },
    { kind: 'experimente', text: 'Toque duas voltas seguidas. Se quiser, ouça o solfejo antes e diminua o andamento.', staff: tview(`${ENTRIES[0]} | ${ENTRIES[2]}`), tap: tap(`${ENTRIES[0]} | ${ENTRIES[2]}`, 56) },
  ],
  summary: ['Pausa de colcheia + nota de 1 tempo: a nota começa no “e”.', 'O número da pausa é contado em silêncio.', 'A próxima entrada cai no próximo “e”.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.5 ? entryQ(r, ENTRIES) : whichT(r, ENTRIES)),
  tapExam: { bpm: 60, beats: nTaps(`${ENTRIES[0]} | ${ENTRIES[1]}`), maxMs: 95, rhythm: `${ENTRIES[0]} | ${ENTRIES[1]}` },
};

const TIED = 'q q e e~ e e', ANT3 = 'q e e~ h', ANT1 = 'q q q e e~ | h q q', SQUARE = 'q q q q';
const S2: Lesson = {
  id: '2.9', title: 'Solfejo: ligaduras e síncopes', goal: 'sentir por que duas colcheias ligadas não soam como uma semínima “quadrada”.',
  steps: [
    { kind: 'ideia', text: `Duas colcheias LIGADAS viram uma só nota de um tempo, mas que começa no “e” e atravessa o tempo seguinte. ${say(TIED)}.`, staff: tview(TIED), sounds: [tplay(TIED, undefined, 60, 'Com a ligadura'), tplay(SQUARE, undefined, 60, 'Semínimas quadradas')] },
    { kind: 'veja', text: 'A ligadura é o arco que une as duas notas. A segunda não é tocada de novo: só se conta. O apoio do groove vai para o “e”, onde a nota começa.', staff: tview(TIED), tap: tap(TIED, 54) },
    { kind: 'ouça', text: `ANTECIPAÇÃO: o acorde do tempo 3 entra meio tempo antes, no “e” do 2. ${say(ANT3)}.`, staff: tview(ANT3), sounds: [tplay(ANT3, undefined, 60, 'Antecipa o 3'), tplay('q q h', undefined, 60, 'Sem antecipar')] },
    { kind: 'ouça', text: `O mesmo no fim do compasso: o acorde do 1 do compasso seguinte chega no “e” do 4. ${say(ANT1)}.`, staff: tview(ANT1), sounds: [tplay(ANT1, undefined, 60, 'Antecipa o 1')] },
    { kind: 'no violoncelo', text: 'Ataque a nota no “e” e deixe soar por cima do tempo seguinte, sem tocar de novo. Corda solta (Ré) basta para treinar.', board: ['D3'], staff: tview(TIED) },
    { kind: 'experimente', text: 'Toque as duas antecipações em sequência, devagar.', staff: tview(`${ANT3} | ${ANT1}`), tap: tap(`${ANT3} | ${ANT1}`, 54) },
  ],
  summary: ['Colcheias ligadas: nota que começa no “e” e atravessa o tempo.', 'Antecipação: o acorde chega meio tempo antes.', 'A segunda nota ligada só se conta, não se toca.'],
  count: 6, pass: 5,
  quiz: r => {
    if (r() < 0.5) return whichT(r, [TIED, SQUARE, ANT3, 'q q h', 'q e e h']);
    const pool = [ANT3, TIED, 'e e~ q q q', 'q q q q'], rhythm = pick(r, pool), n = parseRhythm(rhythm).filter(b => b.tie).length;
    return { prompt: 'Quantas notas ligadas (arco) tem este compasso?', options: ['0', '1', '2'], answer: String(n), staff: tview(rhythm), sounds: [tplay(rhythm, undefined, 60, '▶ Ouvir')], retry: `Conte os arcos entre as notas: são ${n}.` };
  },
  tapExam: { bpm: 56, beats: nTaps(`${ANT3} | ${ANT1}`), maxMs: 95, rhythm: `${ANT3} | ${ANT1}` },
};

const CELLS = ['q s s s s e e q', 'e s s e s s q q', 's e s q q q', 'sr s e q q q'];
const S3: Lesson = {
  id: '2.10', title: 'Solfejo: semicolcheias e células sincopadas', goal: 'dividir o tempo em quatro (“1 i e a”) e ler células sincopadas e pausas curtas.',
  steps: [
    { kind: 'ideia', text: `Na SEMICOLCHEIA cada tempo ganha quatro sílabas: “1 i e a” (o “e” continua no meio do tempo, como na colcheia). Quatro semicolcheias cabem num tempo. ${say('s s s s q q q')}.`, staff: tview('s s s s q q q'), sounds: [tplay('s s s s q q q', undefined, 54, 'Quatro por tempo')] },
    { kind: 'veja', text: `Células comuns: ${CELLS.map(c => `${solfege(c)}`).join(' · ')}. Veja onde cada nota cai na contagem.`, staff: tview(CELLS[1]), sounds: CELLS.map((c, i) => tplay(c, undefined, 54, `Célula ${i + 1}`)) },
    { kind: 'veja', text: 'SÍNCOPE DE SEMICOLCHEIA: semicolcheia, colcheia, semicolcheia. A nota do meio começa no “i” (segunda semicolcheia) e atravessa o “e”. Já a pausa de semicolcheia tira o primeiro ataque: o tempo começa em silêncio.', staff: tview(CELLS[2]), tap: tap(CELLS[2], 52) },
    { kind: 'ouça', text: 'Compare a célula com a pausa curta: o “1” está mudo, e a primeira nota cai no “i”.', staff: tview(CELLS[3]), sounds: [tplay(CELLS[2], undefined, 54, 'Sem pausa'), tplay(CELLS[3], undefined, 54, 'Com pausa curta')] },
    { kind: 'no violoncelo', text: 'Semicolcheias pedem mão direita curta e solta: pizzicato leve ou arco bem pouco. Corda solta (Ré), bem devagar.', board: ['D3'], staff: tview(CELLS[0]) },
    { kind: 'experimente', text: 'Toque as duas primeiras células, devagar. Falar em voz alta ajuda.', staff: tview(`${CELLS[0]} | ${CELLS[1]}`), tap: tap(`${CELLS[0]} | ${CELLS[1]}`, 50) },
  ],
  summary: ['Semicolcheia: quatro por tempo (1 i e a).', 'Síncope de semicolcheia: começa fora do pulso.', 'Pausa curta: o tempo começa em silêncio.'],
  count: 6, pass: 5,
  quiz: r => {
    if (r() < 0.5) return whichT(r, CELLS, undefined, 56);
    const rhythm = pick(r, CELLS), at = attacks(parseRhythm(rhythm)), second = at[1], ans = solfege(rhythm).split(' ').filter(x => !x.startsWith('(') && x !== '–')[1];
    return { prompt: 'Em que sílaba da contagem cai a SEGUNDA nota?', options: ['1', 'i', 'e', 'a', '2'], answer: ans, staff: tview(rhythm, undefined, { count: false }), sounds: [tplay(rhythm, undefined, 54, '▶ Ouvir')], retry: `A segunda nota está em ${second.start} tempo(s) depois do início: ${say(rhythm)}.` };
  },
  tapExam: { bpm: 50, beats: nTaps(`${CELLS[1]} | ${CELLS[2]}`), maxMs: 100, rhythm: `${CELLS[1]} | ${CELLS[2]}` },
};

const TRI = 't t t q q q', SWUNG = 't~ t t t~ t t q q', STRAIGHT = 'e e e e q q';
const S4: Lesson = {
  id: '2.11', title: 'Solfejo: tercinas e swing', goal: 'contar três por tempo (“1 la li”) e distinguir colcheia reta de colcheia suingada.',
  steps: [
    { kind: 'ideia', text: `TERCINA: três notas iguais no espaço de um tempo (o “3” sobre o grupo). Conta-se “1 la li”. ${say(TRI)}.`, staff: tview(TRI), sounds: [tplay(TRI, undefined, 54, 'Tercinas'), tplay(STRAIGHT, undefined, 54, 'Colcheias (duas por tempo)')] },
    { kind: 'veja', text: 'Colcheia RETA divide o tempo ao meio. Colcheia SUINGADA (swing) é a primeira e a terceira de uma tercina: a segunda nota chega mais tarde, a dois terços do tempo.', staff: tview(SWUNG), tap: tap(SWUNG, 52) },
    { kind: 'ouça', text: 'Ouça as colcheias retas e as suingadas. O que muda não é a escrita, é o ponto onde cai o “e”.', staff: tview('e e e e e e e e'), sounds: [tplay('e e e e e e e e', undefined, 92, 'Retas'), { ...tplay('e e e e e e e e', undefined, 92, 'Suingadas (2/3)'), swing: 0.667 }, { ...tplay('e e e e e e e e', undefined, 92, 'Shuffle exagerado'), swing: 0.75 }] },
    { kind: 'no violoncelo', text: 'No jazz e no blues o baixo conduz em tercinas e “atrasa” o “e”. Deixe o ritmo escrito reto e toque suingado; só o ouvido diz quando está certo.', board: ['D3'], staff: tview(STRAIGHT) },
    { kind: 'experimente', text: 'Toque as tercinas, devagar, com um toque por nota.', staff: tview(TRI), tap: tap(TRI, 50) },
  ],
  summary: ['Tercina: três notas por tempo (1 la li).', 'Colcheia reta: o “e” cai no meio do tempo.', 'Suingada: o “e” cai a dois terços do tempo.'],
  count: 6, pass: 5,
  quiz: r => {
    if (r() < 0.5) return whichT(r, [TRI, STRAIGHT, 'q q q q', 't t t t t t q q', 'e e q q q']);
    const swung = r() < 0.5, rhythm = 'e e e e e e e e';
    return { prompt: 'As colcheias são RETAS ou SUINGADAS?', options: ['retas', 'suingadas'], answer: swung ? 'suingadas' : 'retas', sounds: [{ ...tplay(rhythm, undefined, 92, '▶ Ouvir'), ...(swung ? { swing: 0.667 } : {}) }], retry: 'Nas suingadas a segunda colcheia chega mais tarde, como a terceira nota de uma tercina; nas retas o intervalo entre as notas é igual.' };
  },
  tapExam: { bpm: 52, beats: nTaps(`${TRI} | ${SWUNG}`), maxMs: 100, rhythm: `${TRI} | ${SWUNG}` },
};

const T68: Time = [6, 8], T128: Time = [12, 8];
const C6 = ['q. q.', 'e e e e e e', 'q e q e', 'q. e e e'], C12 = ['q. q. q. q.', 'q. e e e q. q.'];
const S5: Lesson = {
  id: '2.12', title: 'Solfejo: compassos compostos (6/8 e 12/8)', goal: 'contar em grupos de três colcheias e sentir dois (6/8) ou quatro (12/8) tempos “ternários”.',
  steps: [
    { kind: 'ideia', text: `Em 6/8 o compasso tem SEIS colcheias, agrupadas de três em três: dois tempos, cada um com “1 la li”. O metrônomo marca só os dois tempos em semínima pontuada (♩. = 52 BPM, o 1 forte). ${say(C6[1], T68)}.`, staff: tview(C6[1], T68), sounds: [tplay(C6[1], T68, 78, 'Seis colcheias (♩. = 52 BPM)')] },
    { kind: 'veja', text: `A semínima pontuada vale um tempo inteiro (três colcheias): ${solfege(C6[0], T68)}. Em 12/8 são quatro tempos de três colcheias: ${solfege(C12[0], T128)}.`, staff: tview(C6[0], T68), sounds: [tplay(C6[0], T68, 78, 'Dois tempos (6/8)'), tplay(C12[0], T128, 78, 'Quatro tempos (12/8)')] },
    { kind: 'veja', text: `Misturando figuras: ${solfege(C6[2], T68)} e ${solfege(C6[3], T68)}. A colcheia isolada pode cair em “la” ou “li”: é onde o balanço do 6/8 respira.`, staff: tview(C6[2], T68), sounds: C6.map((c, i) => tplay(c, T68, 78, `Compasso ${i + 1}`)), tap: tap(C6[2], 78, T68) },
    { kind: 'ouça', text: '12/8 é o 6/8 duplicado. Balada de gospel e spiritual usam esse balanço lento.', staff: tview(C12[1], T128), sounds: C12.map((c, i) => tplay(c, T128, 75, `12/8 · ${i + 1}`)) },
    { kind: 'no violoncelo', text: 'Deixe o balanço: três colcheias macias por tempo, a primeira um pouco mais forte. Corda solta (Ré), arco leve.', board: ['D3'], staff: tview(C6[1], T68) },
    { kind: 'experimente', text: 'Toque dois compassos de 6/8 (solfejo: 1 la li 2 la li).', staff: tview(`${C6[0]} | ${C6[2]}`, T68), tap: tap(`${C6[0]} | ${C6[2]}`, 78, T68) },
  ],
  summary: ['6/8: dois tempos de três colcheias (1 la li 2 la li).', '12/8: quatro tempos de três colcheias.', 'Semínima pontuada (♩.) = um tempo inteiro no compasso composto.'],
  count: 6, pass: 5,
  quiz: r => {
    const pick612 = r() < 0.5;
    if (r() < 0.5) return whichT(r, pick612 ? C6 : [...C12, 'q. q. e e e q.'], pick612 ? T68 : T128, 81);
    const t = pick612 ? T68 : T128, rhythm = pick612 ? pick(r, C6) : pick(r, C12), n = barInfo(t).clicks;
    return { prompt: `Quantos TEMPOS (grupos de três colcheias) tem um compasso de ${t[0]}/${t[1]}?`, options: ['2', '3', '4', '6'], answer: String(n), staff: tview(rhythm, t), time: t, sounds: [tplay(rhythm, t, 78, '▶ Ouvir')], retry: `${t[0]} colcheias em grupos de três dão ${n} tempos.` };
  },
  tapExam: { bpm: 78, beats: nTaps(`${C6[0]} | ${C6[2]}`), maxMs: 100, rhythm: `${C6[0]} | ${C6[2]}`, time: T68 },
};
export const LEVEL2_SOLFEJO: Lesson[] = [S1, S2, S3, S4, S5];
