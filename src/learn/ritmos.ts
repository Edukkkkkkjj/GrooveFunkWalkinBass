// Nível 9 · catálogo de ritmos para "entrar no groove" (aulas 9.9 a 9.13). Cada aula: célula de referência com solfejo,
// onde está o peso, ouvir, aplicar numa corda do violoncelo e tocar. As células são MODELOS DE ESTUDO simplificados.
import { Lesson, Question, shuffle } from './lessons';
import { solfege } from './rhythm';
import { nTaps, say, tap, tplay, tview, whichT } from './solfejo';

type Time = [number, number];
interface Cell { name: string; rhythm: string; weight: string }
const NOTE = 'Modelo de estudo simplificado: no grupo real há variações por região e por escola.';

/** Ouvir uma célula e dar o nome. */
const nameQ = (cells: Cell[], time: Time, bpm: number) => (r: () => number): Question => {
  const c = shuffle(r, cells)[0];
  return { prompt: 'Ouça a célula. Qual é ela?', options: shuffle(r, cells.map(x => x.name)), answer: c.name, staff: undefined, sounds: [tplay(c.rhythm, time, bpm, '▶ Ouvir')], retry: `Era ${c.name}: ${c.weight} (${say(c.rhythm, time)}).` };
};

function ritmo(id: string, title: string, goal: string, time: Time, bpm: number, cells: Cell[], idea: string, cello: string, summary: string[]): Lesson {
  const [a, b = a, c = b] = cells, join = (x: Cell, y: Cell) => `${x.rhythm} | ${y.rhythm}`;
  const mix = (r: () => number): Question => (r() < 0.5 ? nameQ(cells, time, bpm)(r) : whichT(r, cells.map(x => x.rhythm), time, bpm));
  return {
    id, title, goal,
    steps: [
      { kind: 'ideia', text: `${idea} ${NOTE}`, staff: tview(a.rhythm, time), sounds: [tplay(a.rhythm, time, bpm, a.name)] },
      { kind: 'veja', text: `${a.name}: ${a.weight}. ${say(a.rhythm, time)}. Ouça o solfejo antes e toque devagar.`, staff: tview(a.rhythm, time), tap: tap(a.rhythm, Math.round(bpm * 0.75), time) },
      { kind: 'ouça', text: `Compare as células: ${cells.map(x => `${x.name} (${solfege(x.rhythm, time, time[0] * 4 / time[1])})`).join('; ')}.`, staff: tview(b.rhythm, time), sounds: cells.map(x => tplay(x.rhythm, time, bpm, x.name)) },
      { kind: 'no violoncelo', text: cello, board: ['C2', 'G2'], staff: tview(c.rhythm, time) },
      { kind: 'experimente', text: `Toque ${a.name} e depois ${b.name}, sem correr nem atrasar. O relatório mostra se você tende a adiantar ou atrasar.`, staff: tview(join(a, b), time), tap: tap(join(a, b), Math.round(bpm * 0.7), time) },
    ],
    summary, count: 6, pass: 5, quiz: mix,
    tapExam: { bpm: Math.round(bpm * 0.7), beats: nTaps(join(a, b)), maxMs: 100, rhythm: join(a, b), time },
  };
}

const T24: Time = [2, 4], T44: Time = [4, 4], T68: Time = [6, 8], T128: Time = [12, 8];

export const LEVEL9_RITMOS: Lesson[] = [
  ritmo('9.9', 'Samba: surdo, batuque e partido alto', 'entrar no samba com o baixo conversando com o surdo, sem embolar.', T24, 96, [
    { name: 'surdo de marcação', rhythm: 'qr q', weight: 'o peso fica no 2; o 1 é silêncio (ou abafado)' },
    { name: 'baixo do samba', rhythm: 'e. s q', weight: 'toca no 1, no “a” do 1 e no 2 junto com o surdo' },
    { name: 'partido alto (baixo)', rhythm: 'e. s qr', weight: 'toca no 1 e no “a” do 1, e deixa o 2 para o surdo' },
    { name: 'batuque (tamborim)', rhythm: 's sr s s sr s sr s', weight: 'células de semicolcheia com acento deslocado' },
    { name: 'chamada de repique', rhythm: 's s s s e e', weight: 'frase curta que avisa a entrada' },
  ], 'SAMBA é binário (2/4): o SURDO marca o 2 com som grave e aberto; as semicolcheias do batuque correm por cima. O baixo ancora o 1 e antecipa o 2 pelo “a”, mas no PARTIDO ALTO deixa o 2 livre para o surdo responder.',
  'Corda solta Dó (C2) no 1, Sol (G2) no 2: dedos soltos, notas curtas. No partido alto, abafe a corda no 2 e deixe o surdo falar.', ['Surdo marca o 2.', 'Baixo: 1, “a” do 1 e 2.', 'Partido alto: deixa o 2 para o surdo.']),
  ritmo('9.10', 'Samba-reggae e Olodum', 'sentir acentos deslocados (3+3+2) e o peso no contratempo.', T44, 100, [
    { name: 'célula 3+3+2', rhythm: 'q. q. q', weight: 'acentos nas colcheias 1, 4 e 7, longe dos tempos' },
    { name: 'célula 3+3+2 com fim picado', rhythm: 'q. q. e e', weight: 'os mesmos acentos, terminando em duas colcheias' },
    { name: 'peso no contratempo', rhythm: 'er e q. q.', weight: 'o compasso começa em silêncio e o peso cai depois do 1' },
  ], 'O SAMBA-REGGAE do Olodum usa surdos e repiques com acentos DESLOCADOS: o grupo 3+3+2 das oito colcheias (semínima pontuada, semínima pontuada, semínima) joga o peso longe dos tempos fortes.',
  'Em Dó (C2), toque o 3+3+2 apoiando mais a primeira de cada grupo. Conte as oito colcheias em voz alta: 1-2-3, 4-5-6, 7-8.', ['3+3+2: grupos de colcheias deslocados.', 'O acento foge do tempo forte.', 'Conte colcheias, não só tempos.']),
  ritmo('9.11', 'Ritmos tribais e ostinatos', 'manter um ciclo percussivo sem correr nem atrasar, com acentos deslocados.', T44, 90, [
    { name: 'ostinato em 4/4', rhythm: 'e er e e er e e e', weight: 'ciclo de colcheias 3+3+2 com pausas' },
    { name: 'ciclo 3+3+2 simples', rhythm: 'q. q. q', weight: 'três notas por compasso, sempre fora do pulso' },
    { name: 'ciclo deslocado', rhythm: 'q e er q e e', weight: 'acentos deslocados antes do 3 e do 4' },
  ], 'Um OSTINATO é uma célula repetida sem mudar. Nos tambores tribais ele cria transe: o que vale é a REPETIÇÃO exata, sem correr nem atrasar. Os acentos caem fora dos tempos fortes (para ostinato em 6/8, ouça também a aba Ritmos).',
  'Escolha uma corda solta e repita a célula por um minuto. Se acelerar, diminua o andamento; o relatório mostra a tendência.', ['Ostinato: repetir sem variar.', 'Acento fora do tempo forte.', 'Manter o pulso é mais importante que as notas.']),
  ritmo('9.12', 'Baião, xote, maracatu e ijexá', 'reconhecer quatro células brasileiras em 2/4 e o lugar do peso em cada uma.', T24, 100, [
    { name: 'baião (zabumba)', rhythm: 'e. s e e', weight: 'toca no 1, no “a” do 1, no 2 e no “e” do 2' },
    { name: 'xote', rhythm: 'q e e', weight: 'mais lento e quadrado: o 1, o 2 e no “e” do 2' },
    { name: 'maracatu', rhythm: 'e s s e e', weight: 'colcheia, duas semicolcheias e duas colcheias' },
    { name: 'ijexá (afoxé)', rhythm: 'e. s e. s', weight: 'balanço binário sincopado de origem afro-baiana em 2/4' },
  ], 'BAIÃO e XOTE vêm do Nordeste e partem da zabumba: grave no 1 e batida seca depois. O MARACATU (nação) tem alfaias fortes em colcheias e semicolcheias. O IJEXÁ (afoxé) também é binário (2/4), com balanço sincopado leve e contínuo.',
  'No baião, Dó (C2) no 1 e Sol (G2) no 2 com a nota curta; o xote pede o mesmo mais devagar; no ijexá, deixe o fraseado leve e contínuo.', ['Baião: 1, “a” do 1, 2.', 'Xote: o mesmo mais calmo.', 'Maracatu e ijexá: células binárias em 2/4 com acentos próprios.']),
  (() => {
    const base = ritmo('9.13', 'Gospel, R&B e Negro Spiritual', 'tocar o balanço de 6/8 e 12/8 e o apoio no 2 e 4 do groove vocal.', T68, 78, [
      { name: 'balada em 6/8', rhythm: 'q. q. | q. e e e', weight: 'dois tempos de três colcheias, com a última fraseada' },
      { name: 'balanço em 6/8', rhythm: 'q e q e | q. q.', weight: 'o 1 e o 2 com a colcheia que balança' },
      { name: 'condução em 6/8', rhythm: 'q. e e e | e e e e e e', weight: 'compasso binário composto com colcheias contínuas' },
    ], 'Gospel e Negro Spiritual usam compassos compostos em 6/8 (binário composto) e 12/8 (quaternário composto): três colcheias por tempo, como uma respiração (em 6/8, o pulso é a semínima pontuada ♩.). O R&B vocal apoia o 2 e o 4 (backbeat/palmas) em 4/4. O baixo segura o chão e deixa a voz falar.',
    'Dó (C2) no 1 e Sol (G2) no 2 (6/8 ou 12/8), notas longas com o arco. No groove em 4/4, sinta o backbeat nos tempos 2 e 4 com nota redonda e pulso firme.', ['6/8 e 12/8: três colcheias por tempo (compasso composto · pulso em ♩.).', 'R&B em 4/4: voz e palmas apoiam o 2 e o 4 (backbeat).', 'Baixo firme, notas longas e espaço para a voz.']);
    // Inclui células audíveis explícitas de 12/8 e 4/4 (backbeat 2 e 4) junto aos modelos em 6/8 no passo "ouça"
    base.steps[2] = {
      ...base.steps[2],
      text: `${base.steps[2].text} Ouça também o mesmo balanço expandido em 12/8 (quatro tempos ternários) e o apoio de palmas/backbeat nos tempos 2 e 4 em 4/4.`,
      sounds: [
        ...(base.steps[2].sounds ?? []),
        tplay('q. q. q. e e e', T128, 78, 'balada em 12/8 (quatro tempos)'),
        tplay('qr q qr q', T44, 84, 'R&B em 4/4 · apoio no 2 e 4'),
      ],
    };
    return base;
  })(),
  ritmo('9.14', 'Afrobeat e fusion', 'entrar num ostinato de afrobeat e reconhecer a figura de colcheia pontuada com semicolcheia.', T44, 100, [
    { name: 'ostinato de afrobeat', rhythm: 'e er e e e er e e', weight: 'colcheias com pausas deslocadas: o peso cai fora do tempo e a figura se repete sem variar' },
    { name: 'afrobeat com semicolcheias', rhythm: 'e s s e er e s s q', weight: 'o mesmo balanço com duas semicolcheias de enfeite em cada meio compasso' },
    { name: 'fusão (colcheia pontuada + semicolcheia)', rhythm: 'e. s e. s e. s e. s', weight: 'colcheia pontuada e semicolcheia repetidas: cada ataque cai no 1, no “a”, no 2…' },
  ], 'AFROBEAT é um ostinato de baixo e percussão que repete a mesma figura por muito tempo: o groove nasce da repetição, com acentos fora do tempo forte. A FUSION mistura essa base com funk e jazz usando colcheias pontuadas com semicolcheias e muito controle.',
  'Uma nota só (Dó, C2) e a figura inteira: repita 16 vezes sem mudar. Depois troque para a quinta (G2) no meio do compasso.', ['Afrobeat: ostinato repetido com acentos deslocados.', 'Fusão: colcheia pontuada + semicolcheia com controle.', 'A repetição exata é o que sustenta o groove.']),
  ritmo('9.15', 'Black Gospel, Worship e Corinho de Fogo', 'distinguir o pulso quadrado (worship reto), o redondo (gospel shuffle/12/8) e a síncope reta brasileira (corinho de fogo).', T44, 88, [
    { name: 'worship reto (quadrado)', rhythm: 'e e e e e e e e', weight: 'colcheias iguais (50/50), sem swing, click firme no 4/4' },
    { name: 'gospel shuffle (redondo)', rhythm: 't tr t t tr t t tr t t tr t', weight: 'subdivisão em tercina (longa-curta "tum-ta"), palmas no 2 e 4' },
    { name: 'corinho de fogo (síncope reta)', rhythm: 'e. s e e e. s e e', weight: 'síncope brasileira de matriz baião/forró: não é tercina, o gingado vem da síncope' },
  ], 'Entender o contraste entre QUADRADO (4/4 reto, como Worship e hino em marcha), REDONDO (subdivisão ternária de 12/8 e Gospel Shuffle) e BALANÇO BRASILEIRO (síncope reta do Corinho de Fogo / baião) muda completamente o seu groove. Explore também o exercício de Troca de Subdivisão e as ferramentas de culto (Vamp, Walk-ups, Step Up) na aba Ritmos!',
  'Toque a mesma nota (C2) nos três feels: primeiro colcheias retas (worship), depois em tercinas longa-curta (gospel shuffle) e depois na síncope de baião/corinho.', ['Quadrado: 4/4 reto (Worship / marcha).', 'Redondo: tercinas e 12/8 (Black Gospel).', 'Corinho de Fogo: 2/4 acelerado com síncope reta brasileira.']),
];
