// Estudos "inspirados em mestres": progressões genéricas e originais, sem linhas ou harmonias de gravações.
import type { Base } from './bases';
import type { Style } from '../core/backing';
import type { Meter } from '../core/music';

const M44: Meter = { num: 4, den: 4 };
const m = (id: string, title: string, genre: Base['genre'], style: Style, key: string, bpm: number, level: Base['level'], chart: string, teaches: string): Base =>
  ({ id, title, genre, style, key, bpm, slowBpm: Math.round(bpm * 0.7), meter: M44, level, chart, teaches, master: true, swing: style === 'swing' ? 0.64 : 0.5 });

export const MASTERS: Base[] = [
  m('m-jz-blanton', 'Balada cromática em Fá', 'Jazz', 'swing', 'F', 66, 3,
    'Fmaj7 F#dim7 | Gm7 G#dim7 | Am7 D7 | Gm7 C7 | Am7 Abm7 | Gm7 Gb7 | Fmaj7 D7 | Gm7 C7',
    'Inspirada em Jimmy Blanton, da orquestra de Duke Ellington, referência do baixo como voz melódica. Graus: Imaj7 #i°7 | ii7 #ii°7 | iii7 VI7 | ii7 V7 | iii7 biii7 | ii7 bII7 | Imaj7 VI7 | ii7 V7. Cordas soltas que pertencem ao acorde: Fmaj7 (C, A); F#dim7 (A, C); Gm7 (G, D); G#dim7 (D); Am7 (C, G, A); D7 (C, D, A); C7 (C, G); Abm7 e Gb7 (nenhuma). No cello: cante cada semitom e afine os dedos próximos; sustente o pizzicato com vibrato discreto e experimente a mesma linha com arco.'),
  m('m-jz-pettiford', 'Blues de 12 compassos em Ré', 'Jazz', 'swing', 'D', 116, 3,
    'D7 | G7 | D7 | % | G7 | G#dim7 | D7 | B7 | Em7 | A7 | D7 B7 | Em7 A7',
    'Inspirada em Oscar Pettiford, contrabaixista do bebop que também tocava violoncelo. Graus: I7 | IV7 | I7 | I7 | IV7 | #iv°7 | I7 | VI7 | ii7 | V7 | I7 VI7 | ii7 V7. Cordas soltas que pertencem ao acorde: D7 (C, D, A); G7 (G, D); G#dim7 (D); B7 (A); Em7 (G, D); A7 (G, A). No cello: frases claras em pizzicato; no compasso 6, suba meio tom da fundamental do IV (G para G#) e sinta a tensão voltar ao I.'),
  m('m-jz-raybrown', 'Ciclo I–VI–ii–V em Sol', 'Jazz', 'swing', 'G', 132, 3,
    'Gmaj7 E7 | Am7 D7 | Bm7 E7 | Am7 D7 | Gmaj7 E7 | Am7 D7 | Am7 D7 | Gmaj7',
    'Inspirada em Ray Brown, do trio de Oscar Peterson, modelo de walking firme e som cheio. Ciclo aparentado ao rhythm changes. Graus: Imaj7 VI7 | ii7 V7 | iii7 VI7 | ii7 V7 | Imaj7 VI7 | ii7 V7 | ii7 V7 | Imaj7. Cordas soltas que pertencem ao acorde: Gmaj7 (G, D); E7 (D); Am7 (C, G, A); D7 (C, D, A); Bm7 (D, A). No cello: semínimas iguais e longas, dedo da mão direita atravessando a corda; use as soltas para mudar de posição sem perder o pulso.'),
  m('m-jz-chambers', 'Blues menor em Dó com ii–V', 'Jazz', 'swing', 'Cm', 108, 3,
    'Cm7 | Fm7 | Cm7 | Gm7(b5) C7 | Fm7 | % | Cm7 | % | Dm7(b5) | G7 | Cm7 | Dm7(b5) G7',
    'Inspirada em Paul Chambers, do quinteto de Miles Davis, conhecido pelo walking e pelos solos com arco. Graus: i7 | iv7 | i7 | vø7 I7 | iv7 | iv7 | i7 | i7 | iiø7 | V7 | i7 | iiø7 V7. Cordas soltas que pertencem ao acorde: Cm7 (C, G); Fm7 (C); Gm7(b5) (G); C7 (C, G); Dm7(b5) (C, D); G7 (G, D). No cello: o C2 solto é o chão do tom; abafe-o com a mão antes da próxima nota. Depois do pizzicato, toque o coro com arco, em détaché.'),
  m('m-jz-lafaro', 'Espaço e contraponto em Ré', 'Jazz', 'swing', 'D', 76, 4,
    'Em7 | A7sus4 A7 | Dmaj7 | Bm7 | Gmaj7#11 | F#m7 | Em7 | A7sus4',
    'Inspirada em Scott LaFaro, do trio de Bill Evans, em que o baixo dialoga com o piano. Graus: ii7 | V7sus4 V7 | Imaj7 | vi7 | IVmaj7#11 | iii7 | ii7 | V7sus4. Cordas soltas que pertencem ao acorde: Em7 (G, D); A7sus4 (D, G, A); A7 (G, A); Dmaj7 (D, A); Bm7 (D, A); Gmaj7#11 (G, D); F#m7 (A). No cello: deixe pausas e responda no registro da corda Lá ao que o teclado tocou; a solta D ou A soando permite subir a mão sem cortar a frase.'),
  m('m-jz-roncarter', 'Inversões descendentes em Lá menor', 'Jazz', 'swing', 'Am', 84, 3,
    'Am7 | Am7/G | Fmaj7 | Fmaj7/E | Dm7 | Dm7/C | E7/B | E7/G#',
    'Inspirada em Ron Carter, do quinteto de Miles Davis nos anos 1960, que começou no violoncelo. Graus: i7 | i7/7 | VImaj7 | VImaj7/7 | iv7 | iv7/7 | V7/5 | V7/3 (o número após a barra indica qual nota do acorde está no baixo). O baixo desce A–G–F–E–D–C–B e o G# puxa de volta ao A. O B depois do C não cabe abaixo do C2 (o cello não tem essa nota), então a linha-guia grave salta para o B2. Para descer sem salto, toque tudo uma oitava acima, a partir da corda Lá solta (A3 G3 F3 E3 D3 C3 B2 G#2). Cordas soltas que pertencem ao acorde: Am7 (C, G, A); Fmaj7 (C, A); Dm7 (C, D, A); E7 (D). No cello: ligue as notas por grau conjunto com o mínimo de movimento da mão e ouça como cada inversão muda o peso do acorde.'),
  m('m-fk-bootsy', 'O "um" em Ré dominante', 'Funk', 'funk', 'D', 96, 3,
    'D9 | % | % | C9 D9',
    'Inspirada em Bootsy Collins (James Brown, Parliament-Funkadelic), ligado à ideia de marcar forte o "um". Graus: I9 | I9 | I9 | bVII9 I9. Cordas soltas que pertencem ao acorde: D9 (C, D, A); C9 (C, G, D). No cello: ataque o tempo 1 com o dedo cheio e deixe o resto mais leve e curto; a oitava de D (corda Ré solta e D2 na corda Dó) e o slide até a nota dão a cor. Abafe as soltas para não embolar.'),
  m('m-fk-prestia', 'Semicolcheias em Dó menor', 'Funk', 'funk', 'Cm', 100, 4,
    'Cm7 | % | F9 | % | Abmaj7 | G7#9 | Cm7 | %',
    'Inspirada em Rocco Prestia, da Tower of Power, famoso pelas semicolcheias em dedilhado com notas abafadas. Graus: i7 | i7 | IV9 | IV9 | VImaj7 | V7#9 | i7 | i7. Cordas soltas que pertencem ao acorde: Cm7 (C, G); F9 (C, G, A); Abmaj7 (C, G); G7#9 (G, D). No cello: alterne indicador e médio sem parar; para a ghost note, só alivie a pressão da mão esquerda e mantenha o dedo encostado. Comece a 70% e pare se a mão tensionar.'),
  m('m-fk-edwards', 'Groove dançante em Fá', 'Funk', 'funk', 'F', 108, 3,
    'Gm7 | Am7 | Bbmaj7 | C9',
    'Inspirada em Bernard Edwards, do Chic, referência de linhas claras, repetitivas e dançantes. Graus: ii7 | iii7 | IVmaj7 | V9. Cordas soltas que pertencem ao acorde: Gm7 (G, D); Am7 (C, G, A); Bbmaj7 (D, A); C9 (C, G, D). No cello: defina onde cada nota termina (levante o dedo esquerdo sem soltar a corda) e repita o mesmo desenho subindo pelos acordes, sempre com o mesmo volume.'),
  m('m-so-jamerson', 'Caminhada soul em Dó', 'Soul/R&B', 'soul', 'C', 104, 3,
    'C | Em7 | F | F#dim7 | C/G | A7 | Dm7 | G7',
    'Inspirada em James Jamerson, dos Funk Brothers da Motown, conhecido pelas linhas sincopadas e melódicas com cromatismos. Graus: I | iii7 | IV | #iv°7 | I/5 | VI7 | ii7 | V7. Cordas soltas que pertencem ao acorde: C (C, G); Em7 (G, D); F (C, A); F#dim7 (C, A); C/G (C, G); A7 (G, A); Dm7 (C, D, A); G7 (G, D). No cello: ouça o baixo subir E–F–F#–G; use soltas curtas como trampolim para a nota seguinte e abafe-as logo.'),
  m('m-so-duckdunn', 'Pocket econômico em Lá', 'Soul/R&B', 'soul', 'A', 92, 2,
    'A | C#m7 | D | Bm7 E7',
    'Inspirada em Donald "Duck" Dunn, de Booker T. & the MG\'s e da Stax, mestre do groove econômico. Graus: I | iii7 | IV | ii7 V7. Cordas soltas que pertencem ao acorde: A (A); C#m7 (nenhuma); D (D, A); Bm7 (D, A); E7 (D). No cello: poucas notas, sempre no mesmo lugar do tempo; alinhe o ataque com o bumbo e o aro e, no C#m7 não há solta para apoiar, e o C# da corda Sol (C#3) pede a extensão do 4º dedo; se a extensão cansar, use a 2ª posição (mão fechada).'),
  m('m-so-pino', 'R&B com atraso em Si bemol', 'Soul/R&B', 'soul', 'Bb', 72, 3,
    'Ebmaj7 | Dm7 G7 | Cm9 | F7sus4 F7',
    'Inspirada em Pino Palladino, conhecido pelo baixo sem trastes e pelo toque atrás do tempo no neo-soul. Graus: IVmaj7 | iii7 VI7 | ii9 | V7sus4 V7. Cordas soltas que pertencem ao acorde: Ebmaj7 (G, D); Dm7 (C, D, A); G7 (G, D); Cm9 (C, G, D); F7sus4 (C); F7 (C, A). No cello: como não há trastes, deslize de leve até a nota e confira a chegada; atrase o ataque um pouco, sem arrastar o andamento.'),
];
