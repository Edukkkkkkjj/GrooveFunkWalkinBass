// Nível 5 · Groove e ritmo aplicado. Os ritmos são texto (rhythm.ts); acentos e notas fantasma saem dos mesmos dados que tocam.
import { Lesson, Question, Sound, pick, shuffle } from './lessons';
import { parseRhythm } from './rhythm';
import { play, view, which } from './level2';

const BAR2 = 'q q q q | q q q q';
/** Índices (figuras) que ficam FRACOS quando os tempos `strong` (0 a 3) são os acentuados, em dois compassos de semínimas. */
const softExcept = (strong: number[]) => Array.from({ length: 8 }, (_, i) => i).filter(i => !strong.includes(i % 4));
const accent = (label: string, strong: number[], bpm = 80): Sound => ({ ...play(BAR2, 4, bpm, label), soft: softExcept(strong) });
const ghost = (label: string, rhythm: string, soft: number[], bpm = 72): Sound => ({ ...play(rhythm, 4, bpm, label), soft });
const EIGHTHS = 'e e e e e e e e';

const beatName = (strong: number[]) => strong.map(i => i + 1).join(' e ');

const whichAccent = (r: () => number): Question => {
  const strong = pick(r, [[0, 2], [1, 3]]);
  return {
    prompt: 'Ouça: em quais tempos estão os acentos (as notas mais fortes)?', options: ['1 e 3', '2 e 4'], answer: beatName(strong),
    sounds: [accent('▶ Ouvir', strong)],
    retry: 'Conte 1 2 3 4 junto com o clique e perceba onde a nota "pesa": nos tempos ímpares ou nos pares.',
  };
};
const countGhosts = (r: () => number): Question => {
  const n = 1 + Math.floor(r() * 4), idx = shuffle(r, [1, 3, 5, 7]).slice(0, n).sort((a, b) => a - b);
  return {
    prompt: 'Ouça as oito colcheias. Quantas são notas fantasma (baixinhas e curtas)?', options: ['1', '2', '3', '4'], answer: String(n),
    staff: view(EIGHTHS, 4), sounds: [ghost('▶ Ouvir', EIGHTHS, idx)],
    retry: `Eram ${n}: as fantasmas são as que soam bem fracas e secas, sempre no “e”. Ouça de novo só prestando atenção no volume.`,
  };
};
const whichSpace = (r: () => number): Question => {
  const pool = ['q qr q qr', 'q qr q q', 'q qr er e q', 'q qr qr q', 'q q q q', 'h qr q', 'qr q qr q'];
  const rhythm = pick(r, pool), n = parseRhythm(rhythm).filter(i => i.rest).length;
  return { prompt: 'Quantas pausas tem este compasso?', staff: view(rhythm, 4), options: ['0', '1', '2', '3'], answer: String(n), sounds: [play(rhythm, 4, 72, '▶ Ouvir')], retry: `Eram ${n}: pausas são os símbolos de silêncio na pauta; conte cada uma, até as curtas.` };
};
const longOrShort = (r: () => number): Question => {
  const short = r() < 0.5;
  return {
    prompt: 'Ouça as quatro notas. Elas são longas (sustentadas) ou curtas (secas)?', options: ['longas', 'curtas'], answer: short ? 'curtas' : 'longas',
    sounds: [{ ...play('q q q q', 4, 76, '▶ Ouvir'), staccato: short }],
    retry: 'Preste atenção no que acontece ENTRE as notas: se o som vai sumindo antes da próxima, as notas são curtas.',
  };
};
const GROOVES = ['q qr q er e', 'q er e q qr', 'q q qr er e', 'q er e q er e', 'e e q qr q', 'q qr e e q'];

const L1: Lesson = {
  id: '5.1', title: 'Tempo forte e fraco', goal: 'sentir onde o compasso pesa e onde ele “respira”.',
  steps: [
    { kind: 'ideia', text: 'Em 4/4 os tempos não pesam igual: o 1 é o mais forte, o 3 é forte, e o 2 e o 4 são fracos. Ouça os acentos nos tempos 1 e 3.', staff: view(BAR2, 4), sounds: [accent('Acentos no 1 e no 3', [0, 2])] },
    { kind: 'ouça', text: 'No funk, no soul e no rock, a caixa da bateria acentua o 2 e o 4: é o BACKBEAT. Compare com o exemplo anterior.', staff: view(BAR2, 4), sounds: [accent('Acentos no 2 e no 4 (backbeat)', [1, 3]), accent('Acentos no 1 e no 3', [0, 2])] },
    { kind: 'no violoncelo', text: 'O baixo geralmente “casa” com o bumbo: nota firme no 1 e, se couber, no 3. Deixe o 2 e o 4 para a caixa.', staff: view('q qr q qr | q qr q qr', 4), sounds: [play('q qr q qr | q qr q qr', 4, 76, 'Baixo no 1 e no 3')] },
    { kind: 'experimente', text: 'Toque o ritmo do baixo: nota no 1 e no 3, silêncio no 2 e no 4.', staff: view('q qr q qr | q qr q qr', 4), tap: { bpm: 66, beats: 4, rhythm: 'q qr q qr | q qr q qr' } },
  ],
  summary: ['Tempo 1: o mais forte. Tempo 3: forte.', 'Tempos 2 e 4: fracos; a caixa os acentua (backbeat).', 'O baixo apoia o 1 (e o 3).'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.5 ? whichAccent(r) : which(r, ['q qr q qr', 'qr q qr q', 'q q qr q', 'q qr q q', 'qr q q q'])),
  tapExam: { bpm: 66, beats: 4, maxMs: 90, rhythm: 'q qr q qr | q qr q qr' },
};

const L2: Lesson = {
  id: '5.2', title: 'Antecipação', goal: 'chegar ao acorde novo meio tempo antes do esperado.',
  steps: [
    { kind: 'ideia', text: 'ANTECIPAR é tocar a nota do próximo compasso um pouquinho antes: no “e” do tempo 4. Ela fica ligada e atravessa o tempo 1. Ouça as duas maneiras.', staff: view('q q q qr | h q q', 4), sounds: [play('q q q qr | h q q', 4, 76, 'A) no tempo 1'), play('q q q er e~ | h q q', 4, 76, 'B) antecipada')] },
    { kind: 'veja', text: 'Na pauta, a antecipação é a colcheia ligada (o arco curvo) à nota do compasso seguinte. Conte “1 2 3 4-e”: o “e” do 4 já é o acorde novo.', staff: view('q q q er e~ | h q q', 4), sounds: [play('q q q er e~ | h q q', 4, 76, 'Antecipada')] },
    { kind: 'ouça', text: 'Com a antecipação a música parece “andar para a frente”. É o empurrãozinho típico do funk, do soul e do samba.', staff: view('q er e q er e~ | q q h', 4), sounds: [play('q er e q er e~ | q q h', 4, 84, 'Groove com antecipação')] },
    { kind: 'experimente', text: 'Toque a antecipação sem perder o pulso: a quarta nota cai no “e” do 4.', staff: view('q q q er e~ | h q q', 4), tap: { bpm: 60, beats: 6, rhythm: 'q q q er e~ | h q q' } },
  ],
  summary: ['Antecipação: a nota nova chega no “e” do 4.', 'Escreve-se com ligadura para o compasso seguinte.', 'Dá impulso ao groove.'],
  count: 6, pass: 5,
  quiz: r => {
    if (r() < 0.5) return which(r, ['q q q er e~ | h q q', 'q q q qr | h q q', 'q er e q er e~ | q q h', 'q q q q | h q q', 'q er e q qr | h h']);
    const early = r() < 0.5;
    return {
      prompt: 'Ouça. A nota do compasso novo chega no tempo 1 ou antes (antecipada)?', options: ['no tempo 1', 'antecipada'], answer: early ? 'antecipada' : 'no tempo 1',
      sounds: [play(early ? 'q q q er e~ | h q q' : 'q q q qr | h q q', 4, 76, '▶ Ouvir')], retry: 'Conte 1 2 3 4: se já soa uma nota ANTES do 1 seguinte (no “e” do 4), é antecipada.',
    };
  },
  tapExam: { bpm: 60, beats: 6, maxMs: 90, rhythm: 'q q q er e~ | h q q' },
};

const L3: Lesson = {
  id: '5.3', title: 'Ghost notes', goal: 'ouvir e entender as notas fantasma que dão textura ao groove.',
  steps: [
    { kind: 'ideia', text: 'Uma NOTA FANTASMA (ghost note) é uma nota tão fraca e seca que quase só se sente o ritmo, sem altura clara. Ela preenche o espaço entre as notas fortes.', staff: view(EIGHTHS, 4), sounds: [ghost('Só colcheias iguais', EIGHTHS, []), ghost('Fantasmas nos “e”', EIGHTHS, [1, 3, 5, 7])] },
    { kind: 'veja', text: 'Escreve-se como uma nota qualquer, mas toca-se baixinho. Aqui as notas fortes caem em 1, 2, 3 e 4 e as fantasmas nos “e” (1 e 2 e 3 e 4 e).', staff: view(EIGHTHS, 4), sounds: [ghost('Fantasmas nos “e”', EIGHTHS, [1, 3, 5, 7])] },
    { kind: 'no violoncelo', text: 'No pizzicato, a fantasma sai quando você ALIVIA a pressão da mão esquerda e belisca de leve: a corda dá um “tuc” em vez de uma nota. Mantenha o dedo encostado, sem apertar.', staff: view('s s s s s s s s s s s s s s s s', 4), sounds: [ghost('Semicolcheias com fantasmas', 's s s s s s s s s s s s s s s s', [1, 2, 3, 5, 7, 9, 11, 13, 14, 15], 60)] },
    { kind: 'experimente', text: 'Ouça de novo o exemplo das colcheias e conte os “e”: as fantasmas sempre estão ali, nunca nos números.', staff: view(EIGHTHS, 4), sounds: [ghost('Fantasmas nos “e”', EIGHTHS, [1, 3, 5, 7], 66)] },
  ],
  summary: ['Fantasma: nota fraca e seca, quase sem altura.', 'Preenche a subdivisão entre as notas fortes.', 'Mão esquerda aliviada, dedo encostado.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.7 ? countGhosts(r) : longOrShort(r)),
};

const L4: Lesson = {
  id: '5.4', title: 'Espaço', goal: 'usar o silêncio como parte do groove.',
  steps: [
    { kind: 'ideia', text: 'O que você NÃO toca também faz o groove. As pausas dão espaço para a bateria e para o resto da banda respirarem.', staff: view('q qr q q', 4), sounds: [play('q qr q q', 4, 80, 'Com uma pausa')] },
    { kind: 'ouça', text: 'Compare: o compasso cheio de notas e o compasso com espaços. O segundo soa mais firme e mais “dançante”.', staff: view('e e e e e e e e', 4), sounds: [play('e e e e e e e e', 4, 80, 'Cheio'), play('q qr er e q', 4, 80, 'Com espaço')] },
    { kind: 'veja', text: 'Pausas se leem como notas: a pausa de semínima vale 1 tempo de silêncio; a de colcheia, meio tempo.', staff: view('q qr er e q', 4), sounds: [play('q qr er e q', 4, 80, 'Ouvir')] },
    { kind: 'experimente', text: 'Toque só as notas e deixe os silêncios soarem.', staff: view('q qr er e q | q qr q q', 4), tap: { bpm: 66, beats: 6, rhythm: 'q qr er e q | q qr q q' } },
  ],
  summary: ['Silêncio também é groove.', 'Menos notas, mais firmeza.', 'Pausas são lidas e contadas como notas.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.6 ? whichSpace(r) : which(r, ['q qr q qr', 'q qr q q', 'q qr er e q', 'qr q qr q', 'q q q q'])),
};

const L5: Lesson = {
  id: '5.5', title: 'Articulação', goal: 'escolher entre notas longas e curtas.',
  steps: [
    { kind: 'ideia', text: 'ARTICULAÇÃO é a forma de começar e terminar cada nota. Notas LONGAS ligam uma na outra; notas CURTAS (staccato) são secas e deixam silêncio entre elas.', staff: view('q q q q', 4), sounds: [play('q q q q', 4, 76, 'Longas'), { ...play('q q q q', 4, 76, 'Curtas'), staccato: true }] },
    { kind: 'ouça', text: 'Mesmo ritmo, outro caráter: longas combinam com balada e soul; curtas com funk e disco.', staff: view('q q q q | q q q q', 4), sounds: [{ ...play('q q q q | q q q q', 4, 84, 'Curtas, ritmo de funk'), staccato: true }] },
    { kind: 'no violoncelo', text: 'Para deixar a nota CURTA no pizzicato, abafe a corda logo depois do toque (a mão direita ou o dedo esquerdo tocam a corda). Para a LONGA, deixe soar até a próxima.', sounds: [{ ...play('q qr qr qr', 4, 60, 'Curta (seca)'), staccato: true }, play('h qr qr', 4, 60, 'Longa (sustentada)')] },
    { kind: 'experimente', text: 'Ouça o contraste entre notas curtas (staccato) e longas antes de ir para o exercício.', staff: view('q q q q', 4), sounds: [{ ...play('q q q q', 4, 76, 'Curtas (staccato)'), staccato: true }, play('q q q q', 4, 76, 'Longas (sustentadas)')] },
  ],
  summary: ['Longa: liga uma nota à outra.', 'Curta (staccato): seca, com silêncio entre as notas.', 'Abafar a corda é parte da técnica.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.7 ? longOrShort(r) : which(r, GROOVES)),
};

const L6: Lesson = {
  id: '5.6', title: 'Construção de grooves', goal: 'montar um groove somando o que você aprendeu: forte no 1, espaço, antecipação e fantasma.',
  steps: [
    { kind: 'ideia', text: 'Um groove é uma camada sobre a outra. Comece só com o essencial: a nota forte no tempo 1.', staff: view('q qr qr qr', 4), sounds: [play('q qr qr qr | q qr qr qr', 4, 80, 'Camada 1: o 1')] },
    { kind: 'veja', text: 'Camada 2: some uma nota no tempo 3 (a segunda nota forte).', staff: view('q qr q qr', 4), sounds: [play('q qr q qr | q qr q qr', 4, 80, 'Camadas 1+2')] },
    { kind: 'veja', text: 'Camada 3: adicione uma colcheia no “e” do 4 empurrando para o tempo 1 seguinte.', staff: view('q qr q er e', 4), sounds: [play('q qr q er e | q qr q er e', 4, 80, 'Camadas 1+2+3')] },
    { kind: 'ouça', text: 'Camada 4: uma fantasma no “e” do 2 enche o espaço sem tirar a força do groove. Ouça o groove completo.', staff: view('q er e q er e', 4), sounds: [{ ...play('q er e q er e | q er e q er e', 4, 80, 'Groove completo'), soft: [2, 8] }] },
    { kind: 'experimente', text: 'Toque o groove das camadas 1 a 3, dois compassos seguidos.', staff: view('q qr q er e | q qr q er e', 4), tap: { bpm: 66, beats: 6, rhythm: 'q qr q er e | q qr q er e' } },
  ],
  summary: ['Groove = camadas: forte no 1, depois o 3, depois antecipação, depois fantasmas.', 'Comece simples e some uma coisa por vez.', 'O espaço continua sendo parte dele.'],
  count: 6, pass: 5,
  quiz: r => (r() < 0.7 ? which(r, GROOVES) : countGhosts(r)),
  tapExam: { bpm: 66, beats: 6, maxMs: 90, rhythm: 'q qr q er e | q qr q er e' },
};

export const LEVEL5: Lesson[] = [L1, L2, L3, L4, L5, L6];
