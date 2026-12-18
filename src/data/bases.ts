// Bases originais (geradas pelo app) e conteúdo pedagógico.
import { Meter, progression } from '../core/music';
import type { Style } from '../core/backing';
import type { VersionId } from '../core/generator';
import { MASTERS } from './masters';

export interface Base {
  id: string; title: string; genre: 'Módulos' | 'Jazz' | 'Funk' | 'Soul/R&B';
  style: Style; key: string; bpm: number; slowBpm: number; meter: Meter; level: 1 | 2 | 3 | 4;
  chart: string; swing: number; teaches: string;
  master?: boolean; // estudo inspirado em um mestre (harmonia genérica e original)
}

const M44: Meter = { num: 4, den: 4 };
const b = (id: string, title: string, genre: Base['genre'], style: Style, key: string, bpm: number, level: Base['level'], chart: string, teaches: string, meter = M44): Base =>
  ({ id, title, genre, style, key, bpm, slowBpm: Math.round(bpm * 0.7), meter, level, chart, teaches, swing: style === 'swing' ? 0.64 : 0.5 });

export const MODULE_1 = b('mod1-re', 'Módulo 1 — Groove no violoncelo em Ré maior', 'Módulos', 'simples', 'D', 80, 1,
  'D | G | A7 | D | D | G | A7 | D', 'Fundamental, quinta, pulso, antecipação, espaço e primeiras ghost notes.');

export const BASES: Base[] = [
  MODULE_1,
  b('jz01', 'ii–V–I em Dó', 'Jazz', 'swing', 'C', 92, 2, 'Dm7 | G7 | Cmaj7 | % | Dm7 | G7 | Cmaj7 | A7', 'Walking: chegada na fundamental seguinte.'),
  b('jz02', 'ii–V–I em Sol', 'Jazz', 'swing', 'G', 100, 2, 'Am7 | D7 | Gmaj7 | % | Am7 | D7 | Gmaj7 | E7', 'Transpor o mesmo raciocínio.'),
  b('jz03', 'ii–V–I em Ré', 'Jazz', 'swing', 'D', 104, 2, 'Em7 | A7 | Dmaj7 | % | Em7 | A7 | Dmaj7 | B7', 'Cordas soltas como apoio.'),
  b('jz04', 'I–vi–ii–V lento', 'Jazz', 'swing', 'C', 84, 2, 'Cmaj7 Am7 | Dm7 G7 | Cmaj7 Am7 | Dm7 G7', 'Dois acordes por compasso.'),
  b('jz05', 'Turnaround em Fá', 'Jazz', 'swing', 'F', 110, 3, 'Fmaj7 D7 | Gm7 C7 | Am7 D7 | Gm7 C7', 'Mudança rápida e dominantes secundárias.'),
  b('jz06', 'Blues de 12 compassos em Sol', 'Jazz', 'swing', 'G', 96, 2, 'G7 | C7 | G7 | % | C7 | % | G7 | % | D7 | C7 | G7 | D7', 'Forma do blues.'),
  b('jz07', 'Jazz blues em Fá', 'Jazz', 'swing', 'F', 112, 3, 'F7 | Bb7 | F7 | Cm7 F7 | Bb7 | Bdim7 | F7 | D7 | Gm7 | C7 | F7 D7 | Gm7 C7', 'Diminuto de passagem.'),
  b('jz08', 'Blues menor em Dó', 'Jazz', 'swing', 'Cm', 90, 3, 'Cm7 | % | % | % | Fm7 | % | Cm7 | % | Ab7 | G7 | Cm7 | G7', 'Pedal e cromatismo.'),
  b('jz09', 'Valsa jazz em Sol', 'Jazz', 'swing', 'G', 120, 3, 'Gmaj7 | Em7 | Am7 | D7 | Gmaj7 | Em7 | Am7 | D7', 'Walking em 3/4.', { num: 3, den: 4 }),
  b('jz10', 'Bossa em Ré menor', 'Jazz', 'bossa', 'Dm', 110, 2, 'Dm7 | % | Em7(b5) | A7 | Dm7 | Gm7 | A7 | Dm7', 'Fundamental e quinta em estilo bossa.'),
  b('bb01', 'Bebop ii–V–I em Sol (escalas e enclosures)', 'Jazz', 'swing', 'G', 116, 3, 'Am7 | D7 | Gmaj7 | E7 | Am7 | D7 | Gmaj7 | %', 'Escalas bebop (Dórica, Dominante, Maior 6th Dim) e enclosures mirando a terça.'),
  b('bb02', 'Bebop Turnaround em Ré (extensão 1-2-4)', 'Jazz', 'swing', 'D', 120, 3, 'Dmaj7 Bm7 | Em7 A7 | Dmaj7 B7 | Em7 A7', 'Contorno arpejo↑/escala↓ e extensões 1-2-4 ergonômicas no violoncelo.'),
  b('fk01', 'Um acorde: Mi menor', 'Funk', 'funk', 'Em', 88, 1, 'Em7 | % | % | %', 'Pocket sobre um só acorde.'),
  b('fk02', 'Lá menor → Ré', 'Funk', 'funk', 'Am', 92, 2, 'Am7 | D7 | Am7 | D7', 'Ostinato dórico.'),
  b('fk03', 'Dominante em Sol', 'Funk', 'funk', 'G', 96, 2, 'G7 | % | C7 | G7', 'Oitavas e sétima menor.'),
  b('fk04', 'Ré menor repetitivo', 'Funk', 'funk', 'Dm', 84, 1, 'Dm7 | % | Gm7 | Dm7', 'Repetição e precisão.'),
  b('fk05', 'Síncopas em Dó', 'Funk', 'funk', 'C', 98, 3, 'C7 | F7 | C7 | G7', 'Semicolcheias sincopadas.'),
  b('fk06', 'Dois por compasso em Mi', 'Funk', 'funk', 'Em', 86, 3, 'Em7 A7 | Em7 A7 | Cmaj7 B7 | Em7', 'Mudanças dentro do compasso.'),
  b('fk07', 'Fá funk', 'Funk', 'funk', 'F', 94, 3, 'F9 | % | Bb9 | F9', 'Ghost notes.'),
  b('fk08', 'Si menor', 'Funk', 'funk', 'Bm', 90, 3, 'Bm7 | E7 | Bm7 | F#7', 'Extensões no cello.'),
  b('fk09', 'Lá dominante rápido', 'Funk', 'funk', 'A', 104, 4, 'A7 | % | D7 | A7', 'Resistência da mão direita.'),
  b('fk10', 'Sol menor deslocado', 'Funk', 'funk', 'Gm', 100, 4, 'Gm7 | C7 | Ebmaj7 | D7', 'Antecipações.'),
  b('so01', 'Soul clássico em Dó', 'Soul/R&B', 'soul', 'C', 76, 1, 'C | Am | F | G', 'Notas longas e apoio.'),
  b('so02', 'Balada em Sol', 'Soul/R&B', 'soul', 'G', 68, 1, 'G | D/F# | Em | C', 'Inversões e condução descendente.'),
  b('so03', 'Descendente: C G/B Am F/A', 'Soul/R&B', 'soul', 'C', 72, 2, 'C | G/B | Am | F/A | F | C/E | Dm7 | G7', 'Por que o baixo não está na fundamental.'),
  b('so04', 'Neo-soul em Ré', 'Soul/R&B', 'soul', 'D', 82, 3, 'Gmaj7 | F#m7 | Em7 | A7', 'Terças e sétimas melódicas.'),
  b('so05', 'R&B menor', 'Soul/R&B', 'soul', 'Am', 74, 2, 'Am7 | Fmaj7 | Dm7 | E7', 'Frases de ligação.'),
  b('so06', 'Gospel soul 6/8', 'Soul/R&B', 'soul', 'D', 60, 3, 'D | D/F# | G | A | Bm | G | A7 | D', 'Compasso composto e inversões.', { num: 6, den: 8 }),
  b('so07', 'Pedal em Ré', 'Soul/R&B', 'soul', 'D', 80, 2, 'D | G/D | A/D | D', 'Nota pedal não é inversão.'),
  b('so08', 'Pocket em Fá', 'Soul/R&B', 'soul', 'F', 88, 2, 'Fmaj7 | Em7 A7 | Dm7 | Gm7 C7', 'Dominante secundária.'),
  b('so09', 'Motown feel em Mib', 'Soul/R&B', 'soul', 'Eb', 108, 3, 'Eb | Cm7 | Fm7 | Bb7', 'Linha melódica em bemóis.'),
  b('so10', 'Vamp gospel', 'Soul/R&B', 'soul', 'G', 92, 3, 'G G/B | C C#dim7 | G/D E7 | Am7 D7', 'Turnaround com baixo cromático.'),
  ...MASTERS, // estudos "inspirados em mestres" (src/data/masters.ts)
];

export const chartOf = (base: Base) => progression(base.chart, base.meter);

export interface Phase {
  n: number; title: string; goal: string; versions: VersionId[]; todo: string[]; why: string;
  mute?: boolean; // tocar sem a linha-guia
}

export const PHASES: Phase[] = [
  { n: 1, title: 'Escuta e compreensão', goal: 'Entender a música antes de tocar.', versions: ['raiz'], todo: ['Ouça a forma inteira duas vezes com o instrumento guardado.', 'Conte "1 e 2 e 3 e 4 e" em voz alta.', 'Levante a mão quando o acorde mudar.'], why: 'Quem sabe o que vem depois toca relaxado.' },
  { n: 2, title: 'Fundamental', goal: 'Uma nota em cada troca de acorde.', versions: ['raiz'], todo: ['Toque só no tempo 1.', 'Sustente até a próxima troca.', 'Diga o nome do próximo acorde no tempo 4.'], why: 'A fundamental mostra onde a harmonia está.' },
  { n: 3, title: 'Uma nota por tempo', goal: 'Sentir a pulsação.', versions: ['pulso'], todo: ['Pizzicato regular, mesmo volume nos 4 tempos.', 'Depois acentue levemente o tempo 1.'], why: 'O baixo é o relógio da banda.' },
  { n: 4, title: 'Fundamental + quinta (two-feel)', goal: 'Movimento simples.', versions: ['two', 'quintas'], todo: ['Compare com a fase 3.', 'Ache a quinta de cada acorde no braço: mesma posição, corda vizinha.'], why: 'No cello, afinado em quintas, a quinta fica no mesmo dedo na corda de cima.' },
  { n: 5, title: 'Terças, quintas e sétimas', goal: 'Montar linhas com o acorde.', versions: ['arpejo', 'terca', 'setimas'], todo: ['Ouça "só terças" e "só sétimas".', 'Cante a terça antes de tocar.'], why: 'A terça define maior/menor; a sétima pede movimento.' },
  { n: 6, title: 'Condução e inversões', goal: 'Escolher o baixo olhando o próximo acorde.', versions: ['inversoes', 'raiz'], todo: ['Alterne A/B entre fundamentais e inversões.', 'Desenhe o contorno da linha: sobe, desce ou fica?'], why: 'Pouco movimento soa como melodia.' },
  { n: 7, title: 'Ritmo e groove', goal: 'Antecipações, síncopas e pausas.', versions: ['antecipacao', 'espacos', 'groove'], todo: ['Primeiro só antecipações.', 'Depois só espaços.', 'Só então o groove sincopado, a 70% do andamento.'], why: 'Uma dificuldade de cada vez.' },
  { n: 8, title: 'Articulação e ghost notes', goal: 'Mudar o caráter sem mudar as notas.', versions: ['ghost', 'groove'], todo: ['Treine a ghost note isolada: mão esquerda encostada, sem apertar.', 'Compare com e sem ghost notes.'], why: 'O silêncio e o ataque fazem o balanço.' },
  { n: 9, title: 'Licks e vocabulário', goal: 'Frases curtas reaproveitáveis.', versions: ['licks', 'walking'], todo: ['Isole o compasso do lick e repita em loop.', 'Toque o mesmo desenho sobre outro acorde.'], why: 'Vocabulário é desenho + função, não decoreba.' },
  { n: 10, title: 'Variação e criação', goal: 'Criar a sua linha.', versions: ['two'], todo: ['Crie a versão "Minha linha" clicando no braço do cello.', 'Varie só o compasso 1.', 'Depois mantenha o tempo 1 e mude o resto.'], why: 'Restrição facilita criar.' },
  { n: 11, title: 'Improvisação guiada', goal: 'Improvisar com regras que vão sumindo.', versions: ['improviso'], mute: true, todo: ['Só fundamentais.', 'Fundamental e quinta.', 'Três notas do acorde.', 'Acorde no tempo forte, aproximação no fraco.', 'Pergunta e resposta: ouça 2 compassos do exemplo e responda nos 2 seguintes.'], why: 'Improvisar é escolher dentro de um campo conhecido.' },
  { n: 12, title: 'Execução livre', goal: 'Tocar sem guia.', versions: ['walking'], mute: true, todo: ['Toque a forma inteira sem parar.', 'Grave-se no celular ou gravador e compare.'], why: 'O objetivo final é não precisar da tela.' },
];

export interface Lick { id: string; name: string; chord: string; level: number; degrees: [string, number][]; use: string; why: string; vary: string }
/** Graus sobre a fundamental + duração em semicolcheias ('-' = pausa). Material original e genérico. */
export const LICKS: Lick[] = [
  { id: 'l1', name: 'Subida 1-2-3-5', chord: 'C', level: 1, degrees: [['1', 4], ['2', 4], ['3', 4], ['5', 4]], use: 'Primeiro compasso de um acorde maior.', why: 'Sai da fundamental e chega à quinta por graus seguros.', vary: 'Desça na ordem inversa; troque a 2 por uma aproximação da terça.' },
  { id: 'l2', name: 'Menor com sétima', chord: 'Dm7', level: 2, degrees: [['1', 4], ['b3', 4], ['5', 4], ['b7', 4]], use: 'ii de um ii–V–I ou vamp menor.', why: 'Toca as quatro notas que definem o acorde.', vary: 'Inverta 5 e b7; antecipe a primeira nota.' },
  { id: 'l3', name: 'Oitava e sétima', chord: 'G7', level: 3, degrees: [['1', 3], ['-', 1], ['8', 2], ['b7', 2], ['5', 4], ['-', 4]], use: 'Funk e soul em acorde dominante.', why: 'A b7 descendo para a 5 dá a cor do dominante; a pausa cria o groove.', vary: 'Troque a pausa por ghost note.' },
  { id: 'l4', name: 'Aproximação dupla', chord: 'C', level: 3, degrees: [['1', 4], ['3', 4], ['5', 4], ['b6', 2], ['6', 2]], use: 'Ligação para o acorde uma quarta acima ou o vi.', why: 'Duas notas cromáticas/diatônicas empurram para o alvo.', vary: 'Mude o alvo e recalcule só as duas últimas notas.' },
  { id: 'l5', name: 'Ostinato 1-5-b7', chord: 'Am7', level: 2, degrees: [['1', 2], ['-', 2], ['1', 2], ['5', 2], ['-', 2], ['b7', 2], ['5', 4]], use: 'Repetir como riff em um só acorde.', why: 'Poucas notas, muito espaço: é um ostinato.', vary: 'Mantenha o ritmo e mude a última nota.' },
  { id: 'l6', name: 'Descida Bebop Dominante (8 notas)', chord: 'G7', level: 3, degrees: [['8', 2], ['7', 2], ['b7', 2], ['6', 2], ['5', 2], ['4', 2], ['3', 2], ['2', 2]], use: 'Sobre o V7 em ii–V–I para manter as notas do acorde nas cabeças dos tempos.', why: 'A 7ª maior cromática alinha 8, b7, 5 e 3 exatamente nos tempos fortes.', vary: 'Suba antes pelo arpejo 1-3-5-b7 e desça por esta escala.' },
  { id: 'l7', name: 'Bebop Maior (Barry Harris 6th Dim)', chord: 'C6', level: 3, degrees: [['8', 2], ['7', 2], ['6', 2], ['b6', 2], ['5', 2], ['4', 2], ['3', 2], ['2', 2]], use: 'Sobre o Imaj7 / I6 em cadências de jazz.', why: 'A nota cromática entre 6 e 5 mantém 1, 3, 5 e 6 nos tempos fortes.', vary: 'Termine cercando a fundamental com um enclosure (+2/-1).' },
];

export interface Exercise { id: string; title: string; group: 'Mão esquerda' | 'Mão direita (pizzicato)' | 'Arco' | 'Afinação'; bpm: number; pattern: number[]; step: number; why: string; care?: string }
/** Padrões em MIDI (C2=36); step = duração em ticks. Exercícios originais. */
export const EXERCISES: Exercise[] = [
  { id: 'e1', group: 'Mão esquerda', title: '1-2-3-4 na primeira posição (corda Ré)', bpm: 60, step: 480, pattern: [52, 53, 54, 55], why: 'Independência dos dedos. Deixe os dedos anteriores apoiados.' },
  { id: 'e2', group: 'Mão esquerda', title: '4-3-2-1 nas quatro cordas', bpm: 56, step: 480, pattern: [41, 40, 39, 38, 48, 47, 46, 45, 55, 54, 53, 52, 62, 61, 60, 59], why: 'Precisão na descida e troca de corda.' },
  { id: 'e3', group: 'Mão esquerda', title: 'Escala de Ré maior, uma oitava', bpm: 60, step: 480, pattern: [38, 40, 42, 43, 45, 47, 49, 50, 50, 49, 47, 45, 43, 42, 40, 38], why: 'Mapa do Módulo 1. Atenção às extensões (F#2 e C#3).' },
  { id: 'e4', group: 'Mão esquerda', title: 'Arpejos D – G – A', bpm: 60, step: 480, pattern: [38, 42, 45, 50, 43, 47, 50, 55, 45, 49, 52, 57], why: 'Fundamental, terça e quinta de cada acorde do módulo.' },
  { id: 'e5', group: 'Mão direita (pizzicato)', title: 'Regularidade em cordas soltas', bpm: 70, step: 480, pattern: [50, 50, 50, 50], why: 'Mesmo timbre e volume em todos os ataques.' },
  { id: 'e6', group: 'Mão direita (pizzicato)', title: 'Alternância de cordas', bpm: 66, step: 240, pattern: [43, 50, 43, 50, 36, 43, 36, 43], why: 'O movimento vem do dedo e antebraço, sem agarrar o braço do instrumento.' },
  { id: 'e7', group: 'Mão direita (pizzicato)', title: 'Semicolcheias: indicador e médio', bpm: 50, step: 120, pattern: [50, 50, 50, 50, 43, 43, 43, 43], why: 'Alternar dedos permite velocidade no funk. No cello o polegar apoia na borda do espelho.' },
  { id: 'e8', group: 'Arco', title: 'Détaché em semínimas', bpm: 60, step: 480, pattern: [38, 45, 50, 45], why: 'Distribuição igual de arco e peso.' },
  { id: 'e9', group: 'Arco', title: 'Legato de duas em duas', bpm: 56, step: 480, pattern: [50, 52, 54, 55, 57, 55, 54, 52], why: 'Ligue cada par num arco; troque sem acento.' },
  { id: 'e10', group: 'Afinação', title: 'Notas longas contra o drone de Ré', bpm: 50, step: 1920, pattern: [50, 54, 57, 50, 52, 55], why: 'Ouça os batimentos sumirem. Ligue o drone e ajuste o dedo.' },
];
export const SAFETY = 'Dor, formigamento ou tensão persistente: pare. Postura e movimentos devem ser revisados com um(a) professor(a) de violoncelo.';
