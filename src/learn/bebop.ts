// Aulas de Bebop Instrumental no Violoncelo (anexadas ao Nível 8 · Vocabulário musical: 8.7, 8.8, 8.9).
// Todo exemplo usa src/core/bebop.ts e tem digitação validada por src/core/cello.ts.
import { Lesson, Question, pick, shuffle } from './lessons';
import { BEBOP_SCALES, BebopScaleKind, buildBebopContour, buildBebopIiVI, buildBebopScale, buildBebopTurnaround, buildEnclosure } from '../core/bebop';
import { seq, sound, view } from './kit';
import { word } from './harmony';

const scaleNames = (root: string, kind: BebopScaleKind, desc = false) =>
  buildBebopScale(root, kind, { descending: desc, includeOctave: true }).map(n => n.name);

const scaleLabels = (root: string, kind: BebopScaleKind, desc = false) =>
  buildBebopScale(root, kind, { descending: desc, includeOctave: true }).map(n => `${n.degree} (${word(n.name)})`);

const SCALE_KINDS: BebopScaleKind[] = ['dominante', 'maior', 'dorica', 'menor-melodica', 'menor-harmonica'];

const bebopScaleQuiz = (r: () => number): Question => {
  const kind = pick(r, SCALE_KINDS);
  const spec = BEBOP_SCALES[kind];
  if (r() < 0.5) {
    const others = shuffle(r, SCALE_KINDS.filter(k => k !== kind).map(k => BEBOP_SCALES[k].name)).slice(0, 3);
    return {
      prompt: `Qual escala bebop tem a fórmula ${spec.formula}?`,
      options: shuffle(r, [spec.name, ...others]),
      answer: spec.name,
      retry: `${spec.name}: ${spec.formula}. ${spec.why}`,
    };
  }
  const passing = spec.steps.find(s => s.isPassing)!;
  const distractors = shuffle(r, ['7', '#5', '3', 'b7', '4', '2'].filter(d => d !== passing.degree)).slice(0, 3);
  return {
    prompt: `Na escala ${spec.name}, qual é o grau de passagem adicionado para manter a simetria rítmica em 8 notas?`,
    options: shuffle(r, [passing.degree, ...distractors]),
    answer: passing.degree,
    retry: `Na ${spec.name} (${spec.formula}), o grau extra é ${passing.degree}. ${spec.why}`,
  };
};

const L8_7: Lesson = {
  id: '8.7',
  title: 'Escalas Bebop (8 notas no violoncelo)',
  goal: 'entender por que a escala bebop tem 8 notas e tocar as cinco escalas bebop mantendo as notas do acorde nas cabeças dos tempos.',
  steps: [
    {
      kind: 'ideia',
      text: 'Uma escala comum tem 7 notas: ao tocar colcheias em 4/4, as notas do acorde trocam de posição e caem no contratempo. A ESCALA BEBOP adiciona UMA nota cromática (total: 8 notas) para que fundamental, terça, quinta e sétima/sexta caiam SEMPRE nas cabeças dos tempos.',
      table: {
        head: ['Escala Bebop', 'Fórmula (8 notas)', 'Acorde / Uso'],
        rows: SCALE_KINDS.map(k => [
          BEBOP_SCALES[k].aka ? `${BEBOP_SCALES[k].name} (${BEBOP_SCALES[k].aka})` : BEBOP_SCALES[k].name,
          BEBOP_SCALES[k].formula,
          BEBOP_SCALES[k].chordQuality,
        ]),
        note: 'Em todas elas, as 8 notas fecham exatamente 1 compasso de colcheias em 4/4.',
      },
    },
    {
      kind: 'veja',
      text: 'BEBOP DOMINANTE (1–2–3–4–5–6–♭7–7) sobre Sol (G7): descendo do G3 ao G2, a 7ª maior (F♯) entra no contratempo entre G e F, mantendo Sol, Fá, Ré e Si nas cabeças dos tempos.',
      staff: view(seq(scaleNames('G', 'dominante', true), scaleLabels('G', 'dominante', true))),
      sounds: [sound('G Bebop Dominante (descendo)', seq(scaleNames('G', 'dominante', true)), 112)],
    },
    {
      kind: 'ouça',
      text: 'BEBOP MAIOR (Barry Harris Major 6th Diminished: 1–2–3–4–5–♯5–6–7) sobre Dó: o ♯5 (Sol♯) liga o Sol ao Lá para manter Dó, Mi, Sol e Lá nos tempos fortes. Ouça também a Bebop Dórica (Dm7).',
      staff: view(seq(scaleNames('C', 'maior', true), scaleLabels('C', 'maior', true))),
      sounds: [
        sound('C Bebop Maior (6th Diminished)', seq(scaleNames('C', 'maior', true)), 112),
        sound('D Bebop Dórica (1-2-b3-3-4-5-6-b7)', seq(scaleNames('D', 'dorica', false)), 112),
      ],
    },
    {
      kind: 'no violoncelo',
      text: 'Na escala Bebop Dominante em Ré (D2–D3), observe a extensão 1–2–4 na corda Dó (D2–E2–F♯2) e na corda Sol (A2–B2–C♯3). Mantenha o polegar acompanhando a abertura 1–2 sem forçar.',
      board: buildBebopScale('D', 'dominante', { includeOctave: true }).map(n => n.name),
      staff: view(seq(scaleNames('D', 'dominante', false), scaleLabels('D', 'dominante', false))),
      sounds: [sound('D Bebop Dominante (devagar)', seq(scaleNames('D', 'dominante', false)), 84)],
    },
    {
      kind: 'experimente',
      text: 'Na escala Bebop Dominante de G7 (G–A–B–C–D–E–F–F♯), a nota cromática de passagem fica meio tom abaixo do Sol (F♯). Clique no F♯2 no braço.',
      find: { where: 'braço', note: 'F#2', anyOctave: true },
    },
  ],
  summary: [
    '8 notas garantem que as notas do acorde caiam sempre nas cabeças dos tempos em colcheias.',
    'Dominante (♯7), Maior / Barry Harris 6th Dim (♯5), Dórica (♮3), Menor Melódica (♯5) e Menor Harmônica (♭7).',
    'No violoncelo, use a forma 1–2–4 nas extensões (ex.: F♯2 e C♯3 em Ré).',
  ],
  count: 6,
  pass: 5,
  quiz: bebopScaleQuiz,
};

const contourG = buildBebopContour('G', 'dominante');
const encC3 = buildEnclosure(48, 'diatonico-cromatico'); // D3 -> B2 -> C3
const encG2 = buildEnclosure(43, 'cromatico-duplo', true); // Ab2 -> F#2 -> G2

const L8_8: Lesson = {
  id: '8.8',
  title: 'Bebop: Contorno, Targeting e Enclosures (Rotações)',
  goal: 'subir em arpejo, descer pela escala bebop e cercar notas-alvo por cima e por baixo com enclosures.',
  steps: [
    {
      kind: 'ideia',
      text: 'O contorno clássico do Bebop é fácil de lembrar: SUBA PELO ARPEJO (1–3–5–♭7) e DESÇA PELA ESCALA BEBOP (8–7–♭7–6–5–4–3–2–1). Esse arco melódico dá o “sotaque” imediato do jazz.',
      staff: view(seq(contourG.map(n => n.name), contourG.map(n => n.degree))),
      sounds: [sound('Contorno Bebop em G7 (arpejo ↑ / escala ↓)', seq(contourG.map(n => n.name)), 112)],
    },
    {
      kind: 'veja',
      text: 'ENCLOSURE (ROTAÇÃO) e TARGETING: escolha uma nota-alvo (geralmente a terça ou a fundamental do próximo acorde) e cerque-a por cima e por baixo antes de pousar nela no tempo forte. Ex.: cercando C3 → Ré3 (acima), Si2 (abaixo), Dó3 (alvo!).',
      staff: view(seq(encC3.map(n => n.name), encC3.map(n => n.role ?? n.degree))),
      board: encC3.map(n => n.name),
      sounds: [
        sound('Enclosure clássico p/ C3 (D3 → B2 → C3)', seq(encC3.map(n => n.name)), 84),
        sound('Enclosure cromático p/ G2 (A♭2 → F♯2 → G2)', seq(encG2.map(n => n.name)), 84),
      ],
    },
    {
      kind: 'no violoncelo',
      text: 'No cerco de G2 (A♭2 → F♯2 → G2), você combina meia posição na corda Sol (A♭2, dedo 1) com extensão na corda Dó (F♯2, dedo 4) pousando na corda Sol solta (G2). Pratique a 50% do andamento.',
      board: encG2.map(n => n.name),
      staff: view(seq(encG2.map(n => n.name), encG2.map(n => n.degree))),
      sounds: [sound('Cerco cromático de G2', seq(encG2.map(n => n.name)), 72)],
    },
    {
      kind: 'experimente',
      text: 'No cerco clássico do C3 (tom acima → semitom abaixo → alvo), qual é a nota meio tom ABAIXO do alvo C3? Clique no Si2 (B2).',
      find: { where: 'braço', note: 'B2', anyOctave: true },
    },
  ],
  summary: [
    'Contorno clássico: subir em arpejo, descer pela escala bebop.',
    'Targeting: mirar a 3ª ou a fundamental do próximo acorde no tempo forte.',
    'Enclosure (rotação): cercar a nota-alvo por cima e por baixo (+2/−1 ou +1/−1 → alvo).',
  ],
  count: 6,
  pass: 5,
  quiz: r => {
    const targets: { midi: number; label: string }[] = [
      { midi: 48, label: 'Dó (C3)' },
      { midi: 43, label: 'Sol (G2)' },
      { midi: 50, label: 'Ré (D3)' },
      { midi: 45, label: 'Lá (A2)' },
    ];
    const t = pick(r, targets);
    const enc = buildEnclosure(t.midi, 'diatonico-cromatico');
    if (r() < 0.5) {
      const below = enc[1];
      return {
        prompt: `No enclosure cercando ${t.label}, clique na nota meio tom ABAIXO do alvo (qualquer oitava).`,
        answer: below.name,
        find: { where: 'braço', note: below.name, anyOctave: true },
        retry: `Meio tom abaixo de ${t.label} fica ${word(below.name)}. O cerco faz: acima (${word(enc[0].name)}) → abaixo (${word(below.name)}) → alvo (${word(enc[2].name)}).`,
      };
    }
    return {
      prompt: 'Qual é o contorno clássico do vocabulário Bebop?',
      options: [
        'Subir em arpejo e descer pela escala bebop',
        'Tocar apenas fundamentais repetidas',
        'Subir em semitons por duas oitavas sem parar',
      ],
      answer: 'Subir em arpejo e descer pela escala bebop',
      retry: 'A fórmula clássica do bebop sobe pelas notas do acorde (arpejo) e desce linearmente pela escala bebop de 8 notas.',
    };
  },
};

const iiviC = buildBebopIiVI('C');
const iiviG = buildBebopIiVI('G');
const turnF = buildBebopTurnaround('F');

const L8_9: Lesson = {
  id: '8.9',
  title: 'Bebop na Prática: ii–V–I e Turnarounds (C, G, D, F)',
  goal: 'aplicar escalas bebop, arpejos e enclosures em cadências ii–V–I e turnarounds ergonômicos no violoncelo.',
  steps: [
    {
      kind: 'ideia',
      text: 'Agora juntamos tudo numa cadência real: ii–V–I em Dó (Dm7 – G7 – Cmaj7). O 1º compasso sobe pelo arpejo de Dm7, o 2º desce pela escala Bebop Dominante de G7 e termina num enclosure mirando a terça maior (Mi) de Cmaj7!',
      staff: view(seq(iiviC.notes.slice(0, 8).map(n => n.name), iiviC.notes.slice(0, 8).map(n => `${n.chord}·${n.degree}`))),
      sounds: [sound('ii–V–I Bebop em Dó (100%)', seq(iiviC.notes.map(n => n.name)), 120)],
    },
    {
      kind: 'ouça',
      text: 'Ouça o mesmo raciocínio transposto para Sol maior (Am7 – D7 – Gmaj7) e devagar (50% e 75%) para internalizar cada digitação.',
      staff: view(seq(iiviG.notes.slice(0, 8).map(n => n.name), iiviG.notes.slice(0, 8).map(n => `${n.chord}·${n.degree}`))),
      sounds: [
        sound('ii–V–I em Sol (50% lento)', seq(iiviG.notes.map(n => n.name)), 64),
        sound('ii–V–I em Sol (75% médio)', seq(iiviG.notes.map(n => n.name)), 96),
        sound('ii–V–I em Sol (100%)', seq(iiviG.notes.map(n => n.name)), 128),
      ],
    },
    {
      kind: 'no violoncelo',
      text: 'Turnaround em Fá (Fmaj7 – Dm7 – Gm7 – C7): pratique o mesmo padrão também em C, G e D na aba "Fases e conceitos › Bebop", escolhendo 50%, 75% ou 100% do andamento.',
      board: turnF.notes.slice(0, 8).map(n => n.name),
      staff: view(seq(turnF.notes.slice(0, 8).map(n => n.name), turnF.notes.slice(0, 8).map(n => n.chord))),
      sounds: [sound('Turnaround Bebop em Fá', seq(turnF.notes.map(n => n.name)), 108)],
    },
    {
      kind: 'experimente',
      text: 'Na cadência ii–V–I em Dó (Dm7 – G7 – Cmaj7), qual nota é a TERÇA MAIOR alvo do acorde final Cmaj7? Clique no Mi.',
      find: { where: 'braço', note: 'E2', anyOctave: true },
    },
  ],
  summary: [
    'ii7: arpejo ascendente; V7: escala bebop dominante descendente; I: targeting na 3ª com enclosure.',
    'Tonalidades ergonômicas no violoncelo: C, G, D e F (cordas soltas e extensão 1–2–4).',
    'Pratique sempre em 50% → 75% → 100% antes de acelerar.',
  ],
  count: 6,
  pass: 5,
  quiz: r => {
    const key = pick(r, ['C', 'G', 'D', 'F'] as const);
    const phrase = buildBebopIiVI(key);
    const target3 = phrase.notes[12]; // 3ª maior de Imaj7
    return {
      prompt: `No ii–V–I Bebop em ${key} (${phrase.chords.join(' – ')}), qual nota é a terça maior alvo de ${phrase.chords[2]}? Clique no braço (qualquer oitava).`,
      answer: target3.name,
      find: { where: 'braço', note: target3.name, anyOctave: true },
      retry: `A terça maior de ${phrase.chords[2]} é ${word(target3.name)}. O enclosure anterior cerca exatamente essa nota.`,
    };
  },
};

export const LEVEL8_BEBOP: Lesson[] = [L8_7, L8_8, L8_9];
