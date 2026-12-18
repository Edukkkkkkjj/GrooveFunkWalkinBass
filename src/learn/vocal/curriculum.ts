// Trilha Curricular de Canto de Quarteto (Baixo Vocal) — Níveis V1 a V6.
// Foco: afinação no grave, memória do Lá natural (A2 110 Hz), registros M0–M2,
// solfejo rítmico vocal, extensão grave segura (C2 até A1/G1), Barbershop 7-Limit JI,
// Jubilee, Hard Gospel e Jazz Vocal de Quarteto.
import { HarmonicRole, VocalTechnique, enforceBassRange } from '../../core/vocal';

export interface VocalNoteItem {
  midi: number;
  extremeMidi?: number; // usado apenas quando "Liberar extensão gravíssima (A1/G1)" está ligado
  beats: number;
  role: HarmonicRole;
  syllable: string;
  chord?: string;
  technique?: VocalTechnique;
}

export interface VocalQuizItem {
  prompt: string;
  options: string[];
  answer: string;
  explanation: string;
}

export interface VocalLesson {
  id: string;
  level: 'V1' | 'V2' | 'V3' | 'V4' | 'V5' | 'V6';
  title: string;
  goal: string;
  concepts: string[];
  /** Exercício cantado em Clave de Fá (altura científica + BR, função, sílaba, registro). */
  exercise: {
    title: string;
    bpm: number;
    time?: [number, number];
    rhythmText?: string; // quando presente, exibe também a pauta rítmica com solfejo
    swing?: number;
    notes: VocalNoteItem[];
    tip: string;
  };
  /** Comparação interativa A/B 12-TET vs 7-Limit JI (destaque do Nível V5). */
  jiCompare?: {
    chordLabel: string;
    rootMidi: number;
    voices: { voice: 'tenor1' | 'tenor2' | 'baritone' | 'bass'; midi: number; role: string; centsLabel: string }[];
  };
  /** Link direto para um arranjo no Quarteto Minus-One. */
  arrangementId?: string;
  quiz: VocalQuizItem[];
}

export interface VocalLevelGroup {
  level: 'V1' | 'V2' | 'V3' | 'V4' | 'V5' | 'V6';
  title: string;
  subtitle: string;
  lessons: VocalLesson[];
}

export const VOCAL_LEVELS: VocalLevelGroup[] = [
  {
    level: 'V1',
    title: 'Fundamentos da Voz, Apoio e Âncora de Lá',
    subtitle: 'Postura, appoggio, SOVT, memorização de A2 (110 Hz · Lá1 BR) e intervalos a partir do Lá.',
    lessons: [
      {
        id: 'V1.1',
        level: 'V1',
        title: 'Postura, Appoggio e SOVT no centro da voz',
        goal: 'estabelecer fluxo de ar contínuo e emissão livre em torno de A2 (110 Hz) sem tensão laríngea.',
        concepts: [
          'Appoggio / Farinelli: inspire cerca de 75% com costelas elásticas e ombros relaxados, sem prender a garganta.',
          'SOVT (canudo, vibração de lábios, humming /m/): a pressão retrógrada protege as pregas vocais e centraliza a ressonância.',
          'A âncora A2 (110 Hz · Lá1 BR) fica no centro confortável de M1 do baixo: decore a sensação física dela no peito e na máscara.',
        ],
        exercise: {
          title: 'Escala de 5 notas em SOVT a partir da âncora A2',
          bpm: 78,
          notes: [
            { midi: 45, beats: 1, role: 'T', syllable: 'hm', chord: 'A' },
            { midi: 47, beats: 1, role: 'passagem', syllable: 'hm', chord: 'A' },
            { midi: 49, beats: 1, role: '3ª', syllable: 'hm', chord: 'A' },
            { midi: 50, beats: 1, role: 'passagem', syllable: 'hm', chord: 'A' },
            { midi: 52, beats: 1, role: '5ª', syllable: 'hm', chord: 'A' },
            { midi: 50, beats: 1, role: 'passagem', syllable: 'hm', chord: 'A' },
            { midi: 49, beats: 1, role: '3ª', syllable: 'hm', chord: 'A' },
            { midi: 47, beats: 1, role: 'passagem', syllable: 'hm', chord: 'A' },
            { midi: 45, beats: 2, role: 'T', syllable: 'hm', chord: 'A' },
          ],
          tip: 'Mantenha o volume de fala; sinta a vibração leve nos lábios antes de abrir para vogais.',
        },
        quiz: [
          {
            prompt: 'Qual é a frequência e o rótulo brasileiro da âncora padrão do baixo vocal (A2)?',
            options: ['110 Hz · Lá1 BR', '220 Hz · Lá2 BR', '440 Hz · Lá3 BR', '55 Hz · Lá0 BR'],
            answer: '110 Hz · Lá1 BR',
            explanation: 'A2 = 110,00 Hz (Lá1 na notação brasileira) é o centro confortável de M1 do baixo, uma oitava abaixo da corda Lá do violoncelo (A3 = 220 Hz).',
          },
          {
            prompt: 'Por que os exercícios de SOVT (canudo, humming, vibração de lábios) protegem a voz?',
            options: [
              'Criam pressão retrógrada que equilibra a vibração das pregas vocais com menor esforço',
              'Aumentam o volume máximo para cantar mais alto',
              'Travam a glote para segurar mais ar nos pulmões',
            ],
            answer: 'Criam pressão retrógrada que equilibra a vibração das pregas vocais com menor esforço',
            explanation: 'A semioclusão do trato vocal gera pressão de retorno (back-pressure) que reduz o impacto mecânico nas pregas vocais.',
          },
        ],
      },
      {
        id: 'V1.2',
        level: 'V1',
        title: 'Memória do Lá Natural (QAP) e Intervalos Básicos',
        goal: 'cantar a 5ª abaixo (D2), a 4ª abaixo (E2), a 3ª maior acima (C♯3) e a 5ª acima (E3) partindo do Lá A2.',
        concepts: [
          'Ouvido quase-absoluto (QAP): ao ouvir A2 (110 Hz) antes de cada exercício, seu cérebro memoriza uma nota fixa e calcula todas as outras por ouvido relativo.',
          'Antes de atacar a primeira nota de qualquer música, mentalize o A2 e meça o intervalo até a nota inicial.',
        ],
        exercise: {
          title: 'Âncora A2 → intervalos essenciais de baixo (A2–E2–A2–D2–A2–E3–A2)',
          bpm: 66,
          notes: [
            { midi: 45, beats: 2, role: 'T', syllable: 'dum', chord: 'A' },
            { midi: 40, beats: 2, role: '5ª', syllable: 'dum', chord: 'A/E' },
            { midi: 45, beats: 2, role: 'T', syllable: 'dum', chord: 'A' },
            { midi: 38, beats: 2, role: 'T', syllable: 'dum', chord: 'D' },
            { midi: 45, beats: 2, role: '5ª', syllable: 'dum', chord: 'D/A' },
            { midi: 52, beats: 2, role: '5ª', syllable: 'bop', chord: 'A' },
            { midi: 45, beats: 2, role: 'T', syllable: 'hm', chord: 'A' },
          ],
          tip: 'Ouça o A2 antes, cante-o internamente e só então salte para E2 (4ª abaixo) e D2 (5ª abaixo).',
        },
        quiz: [
          {
            prompt: 'Partindo de A2 (110 Hz), qual é a distância até E2 (uma nota muito comum em baixos)?',
            options: ['4ª justa abaixo (−5 semitons)', '5ª justa abaixo (−7 semitons)', '3ª maior abaixo (−4 semitons)'],
            answer: '4ª justa abaixo (−5 semitons)',
            explanation: 'A2 = MIDI 45 e E2 = MIDI 40: são 5 semitons abaixo (4ª justa descendente).',
          },
        ],
      },
    ],
  },
  {
    level: 'V2',
    title: 'Registros Vocais e Passaggio do Baixo (M0–M2)',
    subtitle: 'Voz de Peito (M1), Voz Mista (M1–M2), Voz de Cabeça/Falsete (M2), passaggio (G3–A3 / C4–D4) e messa di voce.',
    lessons: [
      {
        id: 'V2.1',
        level: 'V2',
        title: 'Mapa dos Registros: M0, M1, Mix e M2',
        goal: 'distinguir a sensação física de M1 (peito), Mix (passaggio) e M2 (cabeça/falsete) sem empurrar.',
        concepts: [
          'M1 (Peito): C2 até cerca de F♯3 — corpo cheio e estável, sustentação principal do baixo.',
          'Mix / Passaggio: 1º passaggio em G3–A3 e 2º passaggio em C4–D4 — requer modificação de vogal (/a/ → /o/ → /u/) e redução do peso vocal.',
          'M2 (Cabeça / Falsete): acima de D4 — leve, flexível e excelente como "reset" para descansar o M1.',
        ],
        exercise: {
          title: 'Arpejo atravessando M1 → Mix (G3–A3) → retorno suave',
          bpm: 72,
          notes: [
            { midi: 43, beats: 1, role: 'T', syllable: 'dum', chord: 'G' },
            { midi: 47, beats: 1, role: '3ª', syllable: 'da-ba', chord: 'G' },
            { midi: 50, beats: 1, role: '5ª', syllable: 'dum', chord: 'G' },
            { midi: 55, beats: 1.5, role: 'T', syllable: 'oo', chord: 'G' }, // G3 = entrada do 1º passaggio
            { midi: 57, beats: 1.5, role: 'passagem', syllable: 'oo', chord: 'G' }, // A3 = 1º passaggio
            { midi: 55, beats: 1, role: 'T', syllable: 'oh', chord: 'G' },
            { midi: 50, beats: 1, role: '5ª', syllable: 'dum', chord: 'G' },
            { midi: 43, beats: 2, role: 'T', syllable: 'hm', chord: 'G' },
          ],
          tip: 'Ao chegar em G3 e A3, arredonde para /u/ ("oo") e deixe o volume cair um pouco em vez de empurrar o peito.',
        },
        quiz: [
          {
            prompt: 'Onde normalmente ocorrem o 1º e o 2º passaggio na voz de baixo?',
            options: ['G3–A3 e C4–D4', 'C2–D2 e E2–F2', 'A4–B4 e C5–D5'],
            answer: 'G3–A3 e C4–D4',
            explanation: 'No baixo, o primeiro ponto de transição (1º passaggio) costuma surgir entre G3–A3 e o segundo em C4–D4.',
          },
        ],
      },
      {
        id: 'V2.2',
        level: 'V2',
        title: 'Modificação de Vogais e Messa di Voce',
        goal: 'controlar dinâmica crescendo–diminuendo (messa di voce) mantendo a mesma afinação estável.',
        concepts: [
          'Messa di voce: comece piano (suave), cresça até mezzo-forte e volte a piano sem deixar a afinação cair no fim.',
          'Vogais fechadas/arredondadas (/u/, /o/) ajudam a atravessar o passaggio (G3–A3 e C4–D4) com laringe baixa e confortável.',
          'Um toque rápido em M2 (falsete leve em E4) antes de voltar ao M1 alivia rigidez muscular.',
        ],
        exercise: {
          title: 'Notas longas de messa di voce + toque leve em M2',
          bpm: 64,
          notes: [
            { midi: 45, beats: 3, role: 'T', syllable: 'oh', chord: 'A' },
            { midi: 52, beats: 3, role: '5ª', syllable: 'oo', chord: 'A' },
            { midi: 57, beats: 3, role: 'T', syllable: 'oo', chord: 'A' },
            { midi: 64, beats: 2, role: '5ª', syllable: 'oo', chord: 'A', technique: 'falsete' },
            { midi: 57, beats: 2, role: 'T', syllable: 'oh', chord: 'A' },
            { midi: 45, beats: 3, role: 'T', syllable: 'hm', chord: 'A' },
          ],
          tip: 'Na nota E4 (M2 · Falsete), não busque potência: cante quase como uma flauta leve para soltar a musculatura.',
        },
        quiz: [
          {
            prompt: 'O que ajuda a atravessar o passaggio (G3–A3 / C4–D4) sem gritar nem quebrar a voz?',
            options: [
              'Arredondar a vogal (/u/, /o/) e aliviar o peso de voz de peito',
              'Empurrar mais ar e levantar o queixo',
              'Abrir ao máximo a vogal /a/ no volume máximo',
            ],
            answer: 'Arredondar a vogal (/u/, /o/) e aliviar o peso de voz de peito',
            explanation: 'A modificação de vogais reduz a sobrecarga acústica e permite transição contínua de M1 para Mix/M2.',
          },
        ],
      },
    ],
  },
  {
    level: 'V3',
    title: 'Ritmo, Solfejo Vocal e Contratempo',
    subtitle: 'Sílabas percussivas (dum, bop, pah), pulso 2 e 4, 4/4 com pausa de colcheia inicial, síncopes ligadas, tercinas de swing e 6/8–12/8.',
    lessons: [
      {
        id: 'V3.1',
        level: 'V3',
        title: 'Pulso 2 e 4 e Sílabas Percussivas (dum, bop, pah)',
        goal: 'usar consoantes vocais como bateria interna apoiando o contratempo (tempos 2 e 4).',
        concepts: [
          'Em quarteto vocal, o baixo é também a seção rítmica: "dum" sustenta o grave, "bop" fecha curto e "pah" acentua o 2 e o 4.',
          'Pratique sempre em 50% → 75% → 100% mantendo a sílaba clara e o pulso cravado.',
        ],
        exercise: {
          title: 'Groove vocal em 4/4 com apoio percussivo no 2 e no 4',
          bpm: 92,
          time: [4, 4],
          rhythmText: 'q q q q | q e e q q',
          notes: [
            { midi: 45, beats: 1, role: 'T', syllable: 'dum', chord: 'Am7' },
            { midi: 52, beats: 1, role: '5ª', syllable: 'pah', chord: 'Am7' },
            { midi: 48, beats: 1, role: '3ª', syllable: 'dum', chord: 'Am7' },
            { midi: 43, beats: 1, role: '7ª', syllable: 'bop', chord: 'Am7' },
            { midi: 45, beats: 1, role: 'T', syllable: 'dum', chord: 'Am7' },
            { midi: 43, beats: 0.5, role: '7ª', syllable: 'da', chord: 'Am7' },
            { midi: 45, beats: 0.5, role: 'T', syllable: 'ba', chord: 'Am7' },
            { midi: 52, beats: 1, role: '5ª', syllable: 'pah', chord: 'Am7' },
            { midi: 45, beats: 1, role: 'T', syllable: 'bop', chord: 'Am7' },
          ],
          tip: 'Estale os dedos no 2 e no 4 (onde caem "pah" e "bop").',
        },
        quiz: [
          {
            prompt: 'No canto de quarteto (Jubilee, Gospel, Jazz), onde cai o apoio clássico de palmas/estalo?',
            options: ['Nos tempos 2 e 4 (backbeat)', 'Apenas no tempo 1', 'Em todos os tempos com a mesma força'],
            answer: 'Nos tempos 2 e 4 (backbeat)',
            explanation: 'O apoio no 2 e no 4 cria o balanço do quarteto e deixa o tempo 1 livre para o "dum" grave do baixo.',
          },
        ],
      },
      {
        id: 'V3.2',
        level: 'V3',
        title: 'Contratempo (pausa de colcheia + nota de 1 tempo) e Síncopes Ligadas',
        goal: 'entrar com precisão no "e" do 1 em 4/4 e sustentar duas colcheias ligadas (síncope) sem correr.',
        concepts: [
          'Compasso 4/4 começando com pausa de colcheia + nota de 1 tempo (er q e q q): respire no 1, ataque firme no "e" do 1 e sustente atravessando o tempo 2!',
          'Duas colcheias ligadas (e e~ e e q q): a primeira colcheia fraca segura até a cabeça do próximo tempo, criando o balanço sincopado.',
        ],
        exercise: {
          title: 'Entrada no "e" do 1 (er q e q q) + síncope ligada (e e~ e e q q)',
          bpm: 80,
          time: [4, 4],
          rhythmText: 'er q e q q | e e~ e e q q',
          notes: [
            // Compasso 1: pausa de 0.5 representada pelo deslocamento; aqui escrevemos a frase completa de ataques
            { midi: 45, beats: 1, role: 'T', syllable: 'bop', chord: 'A7' }, // entra no "e" do 1 (dura até o "e" do 2)
            { midi: 43, beats: 0.5, role: '7ª', syllable: 'da', chord: 'A7' },
            { midi: 40, beats: 1, role: '5ª', syllable: 'dum', chord: 'A7' },
            { midi: 45, beats: 1, role: 'T', syllable: 'pah', chord: 'A7' },
            // Compasso 2: duas colcheias ligadas (síncope)
            { midi: 38, beats: 0.5, role: 'T', syllable: 'da', chord: 'D7' },
            { midi: 42, beats: 1, role: '3ª', syllable: 'ba–', chord: 'D7' }, // duas colcheias ligadas = 1 tempo
            { midi: 45, beats: 0.5, role: '5ª', syllable: 'bop', chord: 'D7' },
            { midi: 42, beats: 1, role: '3ª', syllable: 'dum', chord: 'D7' },
            { midi: 38, beats: 1, role: 'T', syllable: 'pah', chord: 'D7' },
          ],
          tip: 'Use 50% de andamento primeiro! Marque o 1 silencioso batendo o pé, entre no "e" e segure a nota inteira de 1 tempo.',
        },
        quiz: [
          {
            prompt: 'Em 4/4 começando com pausa de colcheia + semínima (nota de 1 tempo), onde a nota começa e onde termina?',
            options: [
              'Começa no "e" do tempo 1 e atravessa o tempo 2 até o "e" do 2',
              'Começa no tempo 1 e termina no tempo 2',
              'Começa no tempo 2 e termina no tempo 3',
            ],
            answer: 'Começa no "e" do tempo 1 e atravessa o tempo 2 até o "e" do 2',
            explanation: 'Pausa de colcheia ocupa meio tempo (1); a nota de 1 tempo seguinte entra no "e" do 1 e dura até o "e" do 2.',
          },
        ],
      },
      {
        id: 'V3.3',
        level: 'V3',
        title: 'Antecipações, Tercinas de Swing e 6/8 – 12/8',
        goal: 'sentir a subdivisão ternária (1-la-li) no swing vocal e nas baladas gospel em 6/8 e 12/8.',
        concepts: [
          'Antecipação: o baixo canta a fundamental do acorde seguinte na última colcheia antes do tempo 1.',
          'Tercinas de swing e 12/8: o tempo se divide em três partes ("1-la-li 2-la-li"), base do jazz vocal e da balada gospel.',
        ],
        exercise: {
          title: 'Balanço ternário em 6/8 (pulso composto: 1 la li · 2 la li)',
          bpm: 64,
          time: [6, 8],
          rhythmText: 'q e q e | q. e e e',
          notes: [
            { midi: 36, beats: 1, role: 'T', syllable: 'dum', chord: 'C' },
            { midi: 40, beats: 0.5, role: '3ª', syllable: 'ba', chord: 'C' },
            { midi: 43, beats: 1, role: '5ª', syllable: 'dum', chord: 'C' },
            { midi: 45, beats: 0.5, role: 'passagem', syllable: 'ba', chord: 'C' },
            { midi: 41, beats: 1.5, role: 'T', syllable: 'dum', chord: 'F' },
            { midi: 41, beats: 0.5, role: 'T', syllable: 'da', chord: 'F' },
            { midi: 43, beats: 0.5, role: 'T', syllable: 'ba', chord: 'G' },
            { midi: 36, beats: 0.5, role: 'T', syllable: 'bop', chord: 'C' },
          ],
          tip: 'Pense em dois grandes pulsos por compasso (1 e 2), cada um contendo três colcheias leves.',
        },
        quiz: [
          {
            prompt: 'Em 12/8 (muito usado em baladas gospel), quantos pulsos principais há por compasso e quantas colcheias cabem em cada um?',
            options: ['4 pulsos de 3 colcheias cada', '3 pulsos de 4 colcheias cada', '12 pulsos rápidos iguais'],
            answer: '4 pulsos de 3 colcheias cada',
            explanation: '12/8 é quaternário composto: 4 tempos principais, cada um subdividido em 3 colcheias (1-la-li, 2-la-li, 3-la-li, 4-la-li).',
          },
        ],
      },
    ],
  },
  {
    level: 'V4',
    title: 'Extensão Grave Segura (C2 até A1 / G1)',
    subtitle: 'Estabilização de E2–C2 em M1; introdução segura a Vocal Fry (M0), Chest-Fry Mix e Sub-harmônicos (F0/2) com reset em falsete/SOVT.',
    lessons: [
      {
        id: 'V4.1',
        level: 'V4',
        title: 'Estabilização de E2–C2 em Voz de Peito (M1)',
        goal: 'descer com ressonância firme até C2 (65,4 Hz) mantendo pescoço, língua e mandíbula totalmente soltos.',
        concepts: [
          'O grave saudável vem de relaxamento e ressonância — nunca de abaixar o queixo contra o peito ou pressionar a base da língua.',
          'Em E2–D2–C2, diminua ligeiramente o fluxo de ar e mantenha o som "à frente" (sensação de /o/ escuro e espaçoso, nunca entubado na garganta).',
        ],
        exercise: {
          title: 'Descida controlada G2 → C2 em M1 estável',
          bpm: 66,
          notes: [
            { midi: 43, beats: 1, role: '5ª', syllable: 'oh', chord: 'C' },
            { midi: 41, beats: 1, role: 'passagem', syllable: 'oh', chord: 'C' },
            { midi: 40, beats: 1, role: '3ª', syllable: 'oh', chord: 'C' },
            { midi: 38, beats: 1, role: 'passagem', syllable: 'oh', chord: 'C' },
            { midi: 36, beats: 2, role: 'T', syllable: 'oh', chord: 'C' },
            { midi: 38, beats: 1, role: 'passagem', syllable: 'hm', chord: 'C' },
            { midi: 40, beats: 1, role: '3ª', syllable: 'hm', chord: 'C' },
            { midi: 43, beats: 2, role: '5ª', syllable: 'hm', chord: 'C' },
          ],
          tip: 'Se sentir a garganta apertar em D2 ou C2, pare, faça um humming suave em A2 e volte com menos volume.',
        },
        quiz: [
          {
            prompt: 'O que NUNCA se deve fazer ao tentar cantar notas graves (E2–C2 ou abaixo)?',
            options: [
              'Pressionar a base da língua, apertar a garganta ou forçar volume',
              'Usar fluxo de ar controlado e postura neutra',
              'Fazer pausas curtas com SOVT ou falsete leve',
            ],
            answer: 'Pressionar a base da língua, apertar a garganta ou forçar volume',
            explanation: 'Empurrar a língua para trás e apertar a laringe abafa o timbre, desafina e causa fadiga vocal rápida.',
          },
        ],
      },
      {
        id: 'V4.2',
        level: 'V4',
        title: 'Vocal Fry (M0), Chest-Fry Mix e Sub-harmônicos (F0/2)',
        goal: 'explorar com segurança B1, A1 (55 Hz) e G1 (49 Hz) quando a extensão gravíssima estiver liberada, sempre com reset em falsete/SOVT.',
        concepts: [
          'Vocal Fry (M0): vibração frouxa com fluxo mínimo de ar — jamais force volume.',
          'Chest-Fry Mix: ponte gradual que mantém um núcleo tonal de M1 com relaxamento de M0 ao passar por C2–B1–A1.',
          'Sub-harmônico (F0/2): comece na oitava superior (A2 = 110 Hz ou C3 = 130,8 Hz) em M1 leve, reduza a pressão de ar até a oitava abaixo (A1 = 55 Hz ou C2 = 65,4 Hz) acoplar.',
          'Regra obrigatória: após cada série gravíssima, faça reset em falsete leve (M2) ou glissando em canudo/SOVT. Sem a chave "Liberar extensão gravíssima" ligada, o app protege sua voz mantendo tudo em ≥ C2.',
        ],
        exercise: {
          title: 'Sub-harmônico F0/2 partindo de A2 (110 Hz) → A1 (55 Hz) + reset em falsete',
          bpm: 58,
          notes: [
            { midi: 45, beats: 2, role: 'T', syllable: 'oh', chord: 'A', technique: 'normal' }, // A2 (110 Hz)
            { midi: 45, extremeMidi: 33, beats: 3, role: 'T', syllable: 'oh (F0/2)', chord: 'A', technique: 'subharmonic' }, // A1 (55 Hz) se liberado; A2 se bloqueado
            { midi: 43, extremeMidi: 31, beats: 3, role: 'T', syllable: 'oo (fry)', chord: 'G', technique: 'chest-fry' }, // G1 (49 Hz) se liberado; G2 se bloqueado
            { midi: 64, beats: 2, role: '5ª', syllable: 'oo (reset)', chord: 'A', technique: 'falsete' }, // reset em M2
            { midi: 45, beats: 2, role: 'T', syllable: 'hm', chord: 'A', technique: 'normal' },
          ],
          tip: 'Ative a chave "Liberar extensão gravíssima (A1 / G1)" no topo apenas quando a voz estiver aquecida e totalmente relaxada.',
        },
        quiz: [
          {
            prompt: 'Como se inicia com segurança um sub-harmônico (F0/2) para atingir A1 (55 Hz)?',
            options: [
              'Começa-se na oitava superior (A2 · 110 Hz) em M1 leve e relaxa-se a pressão de ar até acoplar a oitava abaixo, finalizando com reset em falsete/SOVT',
              'Grita-se o mais forte possível empurrando o queixo no peito',
              'Sussurra-se até a voz falhar',
            ],
            answer: 'Começa-se na oitava superior (A2 · 110 Hz) em M1 leve e relaxa-se a pressão de ar até acoplar a oitava abaixo, finalizando com reset em falsete/SOVT',
            explanation: 'O sub-harmônico F0/2 divide a frequência fundamental ao meio (110 Hz → 55 Hz) por acoplamento aerodinâmico leve, nunca por força muscular.',
          },
        ],
      },
    ],
  },
  {
    level: 'V5',
    title: 'Barbershop Quartet e Afinação Justa (Lock & Ring)',
    subtitle: 'Baixo como âncora (0 cents), acorde sétima de barbershop (4:5:6:7), círculo das quintas, swipes e tags.',
    lessons: [
      {
        id: 'V5.1',
        level: 'V5',
        title: 'O Acorde 4:5:6:7 e a Comparação 12-TET vs. Afinação Justa',
        goal: 'ouvir e ajustar os desvios de 7-Limit JI (0, +1,96, −13,69 e −31,17 cents) para fazer o acorde "travar e soar" (lock & ring).',
        concepts: [
          'No quarteto a cappella não há piano fixando 12-TET: as vozes podem afinar em razões acústicas puras (4:5:6:7).',
          'O Baixo é a âncora em 0,00 cents (fundamental). A 5ª justa sobe +1,96 cents (3:2), a 3ª maior baixa −13,69 cents (5:4) e a 7ª harmônica baixa −31,17 cents (7:4).',
          'Quando as 4 vozes travam em 4:5:6:7, os batimentos desaparecem e surge o efeito "ring" (sobretons audíveis acima do quarteto).',
        ],
        exercise: {
          title: 'Âncora do Baixo em C2–F2–G2–C2 sustentando acordes 4:5:6:7',
          bpm: 64,
          notes: [
            { midi: 36, beats: 2, role: 'T', syllable: 'ah', chord: 'C7' },
            { midi: 41, beats: 2, role: 'T', syllable: 'ah', chord: 'F7' },
            { midi: 43, beats: 2, role: 'T', syllable: 'oo', chord: 'G7' },
            { midi: 36, beats: 2, role: 'T', syllable: 'hm', chord: 'C' },
          ],
          tip: 'Use os botões A/B abaixo para comparar 12-TET (piano) e 7-Limit JI (Barbershop) no acorde C7!',
        },
        jiCompare: {
          chordLabel: 'C7 (Barbershop 4:5:6:7)',
          rootMidi: 36,
          voices: [
            { voice: 'bass', midi: 36, role: 'Fundamental (4) · C2', centsLabel: '0,00 cents' },
            { voice: 'baritone', midi: 43, role: 'Quinta Justa (6) · G2', centsLabel: '+1,96 cents' },
            { voice: 'tenor2', midi: 46, role: 'Sétima Harmônica (7) · B♭2', centsLabel: '−31,17 cents' },
            { voice: 'tenor1', midi: 52, role: 'Terça Maior (5) · E3', centsLabel: '−13,69 cents' },
          ],
        },
        arrangementId: 'barbershop-tag',
        quiz: [
          {
            prompt: 'No acorde sétima de barbershop (4:5:6:7), qual voz sofre o maior ajuste para baixo em relação ao piano (12-TET)?',
            options: [
              'A 7ª harmônica (−31,17 cents)',
              'A fundamental (0,00 cents)',
              'A 5ª justa (+1,96 cents)',
            ],
            answer: 'A 7ª harmônica (−31,17 cents)',
            explanation: 'A razão 7:4 fica 31,17 cents mais baixa que a 7ª menor temperada do piano; a 3ª maior (5:4) baixa 13,69 cents e a 5ª justa (3:2) sobe 1,96 cents.',
          },
        ],
      },
      {
        id: 'V5.2',
        level: 'V5',
        title: 'Círculo das Quintas, Swipes e Tags',
        goal: 'conduzir o baixo em saltos de 4ª e 5ª (D7 → G7 → C7 → F) e sustentar tags finais no Quarteto Minus-One.',
        concepts: [
          'Círculo das quintas: sequência de dominantes onde cada fundamental cai uma 5ª justa (ou sobe uma 4ª justa).',
          'Swipe: mudança de voicing dentro do mesmo acorde (ou em passagem curta) sem quebrar o fluxo harmônico.',
          'Tag: o encerramento memorável do arranjo onde o baixo ancora o acorde final até o "ring" estabilizar.',
        ],
        exercise: {
          title: 'Círculo das quintas vocal: D2 → G2 → C2 → F2 → G2 → C2',
          bpm: 72,
          notes: [
            { midi: 38, beats: 2, role: 'T', syllable: 'ah', chord: 'D7' },
            { midi: 43, extremeMidi: 31, beats: 2, role: 'T', syllable: 'ah', chord: 'G7' },
            { midi: 36, beats: 2, role: 'T', syllable: 'oo', chord: 'C7' },
            { midi: 41, beats: 2, role: 'T', syllable: 'ah', chord: 'F' },
            { midi: 43, beats: 2, role: 'T', syllable: 'oo', chord: 'G7' },
            { midi: 36, beats: 2, role: 'T', syllable: 'hm', chord: 'C' },
          ],
          tip: 'Abra o arranjo "Barbershop Tag" no Quarteto Minus-One e mute o canal Baixo para segurar as outras 3 vozes.',
        },
        arrangementId: 'barbershop-tag',
        quiz: [
          {
            prompt: 'O que é uma "tag" no canto de quarteto Barbershop?',
            options: [
              'O trecho final climático onde as vozes expandem a harmonia e travam o acorde de resolução',
              'O aquecimento vocal inicial de 5 minutos',
              'Uma pausa longa de quatro compassos',
            ],
            answer: 'O trecho final climático onde as vozes expandem a harmonia e travam o acorde de resolução',
            explanation: 'A tag é a assinatura final do Barbershop, projetada para maximizar o efeito lock & ring.',
          },
        ],
      },
    ],
  },
  {
    level: 'V6',
    title: 'Jubilee, Hard Gospel e Jazz Vocal de Quarteto',
    subtitle: 'Golden Gate Quartet / Orlandus Wilson, The Jubalaires, Soul Stirrers / Dixie Hummingbirds e walking bass cantado em swing.',
    lessons: [
      {
        id: 'V6.1',
        level: 'V6',
        title: 'Jubilee (Golden Gate / Orlandus Wilson) e The Jubalaires',
        goal: 'cantar ostinatos vocais sincopados e linhas motoras com dicção percussiva ("jump, glide, bounce and swing").',
        concepts: [
          'Golden Gate Quartet & Orlandus Wilson: harmonia fechada, efeitos percussivos (trem, pulso constante) e o baixo vocal como motor rítmico.',
          'The Jubalaires: ostinatos altamente rítmicos, articulação precisa e contratempos afiados (proto-rap/swing vocal).',
        ],
        exercise: {
          title: 'Motor Jubilee em C – F – F♯dim7 – C/G – G7',
          bpm: 108,
          swing: 0.64,
          notes: [
            { midi: 36, beats: 1, role: 'T', syllable: 'dum', chord: 'C' },
            { midi: 40, beats: 0.5, role: '3ª', syllable: 'da', chord: 'C' },
            { midi: 43, beats: 0.5, role: '5ª', syllable: 'ba', chord: 'C' },
            { midi: 45, beats: 1, role: 'passagem', syllable: 'bop', chord: 'C' },
            { midi: 43, beats: 1, role: '5ª', syllable: 'pah', chord: 'C' },
            { midi: 41, beats: 1, role: 'T', syllable: 'dum', chord: 'F' },
            { midi: 42, beats: 1, role: 'passagem', syllable: 'bop', chord: 'F#dim7' },
            { midi: 43, beats: 1, role: '5ª', syllable: 'dum', chord: 'C/G' },
            { midi: 38, beats: 1, role: '5ª', syllable: 'pah', chord: 'G7' },
          ],
          tip: 'Mantenha o "bounce" solto: ataque leve e articulado, sem pesar nas colcheias.',
        },
        arrangementId: 'jubilee-train',
        quiz: [
          {
            prompt: 'Qual é o papel característico do baixo vocal no estilo Jubilee (Golden Gate Quartet / Orlandus Wilson)?',
            options: [
              'Atuar como motor rítmico e percussivo em swing ("jump, glide, bounce and swing"), sustentando harmonia fechada',
              'Cantar sempre uma oitava acima do Tenor 1',
              'Ficar em silêncio durante todo o refrão',
            ],
            answer: 'Atuar como motor rítmico e percussivo em swing ("jump, glide, bounce and swing"), sustentando harmonia fechada',
            explanation: 'Orlandus Wilson consolidou o baixo vocal motor e percussivo que impulsiona todo o quarteto Jubilee.',
          },
        ],
      },
      {
        id: 'V6.2',
        level: 'V6',
        title: 'Hard Gospel (Soul Stirrers / Dixie Hummingbirds) — Vamp Vocal',
        goal: 'ancorar um vamp repetitivo enquanto o backing mantém o riff curto e abre espaço para improvisação do solista.',
        concepts: [
          'Hard Gospel (Soul Stirrers, Dixie Hummingbirds): intensidade expressiva e groove firme; as vozes de apoio repetem um riff curto ("vamp vocal").',
          'O baixo vocal ancora a cadência (G – G/B – C – C♯dim7 – G/D – E7 – Am7 – D7) dando segurança absoluta para o lead improvisar.',
        ],
        exercise: {
          title: 'Linha de baixo Hard Gospel com walk-up cromático',
          bpm: 88,
          swing: 0.65,
          notes: [
            { midi: 43, beats: 1, role: 'T', syllable: 'hm', chord: 'G' },
            { midi: 47, beats: 1, role: '3ª', syllable: 'dum', chord: 'G/B' },
            { midi: 48, beats: 1, role: 'T', syllable: 'hm', chord: 'C' },
            { midi: 49, beats: 1, role: 'passagem', syllable: 'bop', chord: 'C#dim7' },
            { midi: 50, beats: 1, role: '5ª', syllable: 'hm', chord: 'G/D' },
            { midi: 40, beats: 1, role: 'T', syllable: 'dum', chord: 'E7' },
            { midi: 45, extremeMidi: 33, beats: 1, role: 'T', syllable: 'hm', chord: 'Am7' },
            { midi: 38, beats: 1, role: 'T', syllable: 'pah', chord: 'D7' },
          ],
          tip: 'Pratique no Quarteto Minus-One (arranjo Hard Gospel Vamp) mutando o Baixo para segurar o vamp das outras 3 vozes.',
        },
        arrangementId: 'hard-gospel-vamp',
        quiz: [
          {
            prompt: 'Como funciona o "vamp vocal" no Hard Gospel de quarteto (Soul Stirrers / Dixie Hummingbirds)?',
            options: [
              'O backing repete um riff vocal curto em loop enquanto o baixo forte ancora a harmonia para o solista improvisar',
              'Todas as vozes param de cantar para o piano fazer um solo',
              'A música muda de tom a cada tempo',
            ],
            answer: 'O backing repete um riff vocal curto em loop enquanto o baixo forte ancora a harmonia para o solista improvisar',
            explanation: 'O vamp vocal cria tensão rítmica crescente sustentada pela âncora firme do baixo.',
          },
        ],
      },
      {
        id: 'V6.3',
        level: 'V6',
        title: 'Jazz Vocal de Quarteto — Walking Bass em ii–V–I e Blues',
        goal: 'cantar walking bass em swing com aproximações cromáticas sobre ii–V–I e forma de blues de 12 compassos.',
        concepts: [
          'Walking bass cantado: quatro semínimas ligadas por compasso (fundamental → acorde → acorde → aproximação cromática).',
          'No blues de 12 compassos (I7 – IV7 – V7), mantenha a afinação das terças e sétimas estável enquanto "caminha" com swing.',
        ],
        exercise: {
          title: 'Walking vocal sobre ii–V–I–VI7 (Dm7 – G7 – Cmaj7 – A7)',
          bpm: 100,
          swing: 0.63,
          notes: [
            { midi: 38, beats: 1, role: 'T', syllable: 'dum', chord: 'Dm7' },
            { midi: 41, beats: 1, role: '3ª', syllable: 'dum', chord: 'Dm7' },
            { midi: 45, beats: 1, role: '5ª', syllable: 'dum', chord: 'Dm7' },
            { midi: 44, beats: 1, role: 'passagem', syllable: 'bop', chord: 'Dm7' },
            { midi: 43, beats: 1, role: 'T', syllable: 'dum', chord: 'G7' },
            { midi: 41, beats: 1, role: '7ª', syllable: 'dum', chord: 'G7' },
            { midi: 40, beats: 1, role: 'passagem', syllable: 'da-ba', chord: 'G7' },
            { midi: 38, beats: 1, role: '5ª', syllable: 'bop', chord: 'G7' },
            { midi: 36, beats: 2, role: 'T', syllable: 'dum', chord: 'Cmaj7' },
            { midi: 45, extremeMidi: 33, beats: 1, role: 'T', syllable: 'dum', chord: 'A7' },
            { midi: 39, beats: 1, role: 'passagem', syllable: 'pah', chord: 'A7' },
          ],
          tip: 'Experimente no Quarteto Minus-One em 75% e depois 100%, silenciando o canal Baixo.',
        },
        arrangementId: 'jazz-quartet-walking',
        quiz: [
          {
            prompt: 'No walking bass vocal em ii–V–I (Dm7 → G7 → Cmaj7), qual é a função da nota A♭2 no tempo 4 de Dm7?',
            options: [
              'Aproximação cromática meio tom acima que puxa para a fundamental G2 de G7',
              'Fundamental do acorde seguinte',
              'Nota pedal que nunca muda',
            ],
            answer: 'Aproximação cromática meio tom acima que puxa para a fundamental G2 de G7',
            explanation: 'A♭2 fica 1 semitom acima de G2 e cria movimento irresistível para o tempo 1 de G7.',
          },
        ],
      },
    ],
  },
];

export const ALL_VOCAL_LESSONS: VocalLesson[] = VOCAL_LEVELS.flatMap(g => g.lessons);

export function resolveExerciseMidi(note: VocalNoteItem, allowExtremeLow: boolean): number {
  const raw = allowExtremeLow && note.extremeMidi !== undefined ? note.extremeMidi : note.midi;
  return enforceBassRange(raw, allowExtremeLow);
}
