// Catálogo de ritmos para ouvir (aba "Ritmos"). Cada ritmo é uma grade de passos por instrumento:
// "." vazio, "o" fantasma, "x" normal, "X" acento. `unit` = tempos (semínimas) por passo; `bpm` = semínimas por minuto.
export type Drum =
  | 'kick' | 'snare' | 'hat' | 'hat_open' | 'ride' | 'crash' | 'rim' | 'tom' | 'htom'
  | 'surdo' | 'surdo_mute' | 'tamborim' | 'caixa' | 'pandeiro' | 'shaker'
  | 'triangulo' | 'triangulo_mute' | 'agogo_hi' | 'agogo_lo' | 'conga' | 'conga_mute' | 'tumba' | 'cowbell';

export type RhythmFeel = 'quadrado' | 'redondo' | 'sincope-br';
export type RhythmGroup = 'Brasileiros' | 'Gospel & Culto' | 'Percussivos' | 'Internacionais';

export interface RhythmDef {
  id: string;
  name: string;
  group: RhythmGroup;
  bpm: number;
  beatsPerBar: number;
  unit: number;
  swing?: number;      // deslocamento da colcheia fraca (ex.: 0.667 = shuffle / tercina)
  swing16?: number;    // deslocamento da semicolcheia fraca (ex.: 0.58 = gospel contemporâneo)
  feel?: RhythmFeel;
  feelNote?: string;
  tracks: Partial<Record<Drum, string>>;
  pulse: string;       // onde está o pulso/acento característico
  real?: string;       // id de um loop de bateria real do acervo (catalog.json → drumLoops)
  lesson?: string;     // aula da trilha que trabalha este ritmo
}
const R = (d: RhythmDef) => d;

export const RHYTHMS: RhythmDef[] = [
  // ---------- BRASILEIROS ----------
  R({ id: 'samba', name: 'Samba', group: 'Brasileiros', bpm: 96, beatsPerBar: 2, unit: 0.25, feel: 'sincope-br', lesson: '9.9',
    tracks: { surdo_mute: 'x.......', surdo: '....X...', tamborim: 'x.xx.x.x', pandeiro: 'xoxoxoxX', shaker: 'xoxoxoxo' },
    pulse: 'O surdo abafa no tempo 1 e abre forte no 2; tamborim acentua os contratempos com pandeiro e ganzá correndo em semicolcheias.' }),
  R({ id: 'samba-reggae', name: 'Samba-reggae (Olodum)', group: 'Brasileiros', bpm: 100, beatsPerBar: 4, unit: 0.25, feel: 'sincope-br', lesson: '9.10',
    tracks: { surdo: 'X.....X.....X...', surdo_mute: '....x.......x...', caixa: 'o..xo..xo..xo.x.', agogo_hi: 'x..x..x...x.x...' },
    pulse: 'Surdos acentuam em 3+3+2 colcheias (1, “e” do 2 e 4), longe dos tempos fortes, com caixa de guerra e agogô por cima.' }),
  R({ id: 'baiao', name: 'Baião', group: 'Brasileiros', bpm: 100, beatsPerBar: 2, unit: 0.25, feel: 'sincope-br', lesson: '9.12',
    tracks: { surdo: 'X..x..x.', tamborim: '....X...', triangulo_mute: 'xoxo.oxo', triangulo: '..X...X.' },
    pulse: 'Zabumba no 1, no “a” do 1 e no “e” do 2; bacalhau no 2 e triângulo abrindo nos contratempos.' }),
  R({ id: 'xote', name: 'Xote', group: 'Brasileiros', bpm: 84, beatsPerBar: 2, unit: 0.25, feel: 'sincope-br', lesson: '9.12',
    tracks: { surdo: 'X...x.x.', tamborim: '....x...', triangulo_mute: 'x.o.x.o.', triangulo: '..X...X.' },
    pulse: 'Mais calmo e quadrado que o baião: zabumba no 1, no 2 e no “e” do 2, com triângulo leve nos contratempos.' }),
  R({ id: 'maracatu', name: 'Maracatu', group: 'Brasileiros', bpm: 96, beatsPerBar: 2, unit: 0.25, feel: 'sincope-br', lesson: '9.12',
    tracks: { surdo: 'X..xX...', caixa: 'xoxXxoxX', cowbell: 'X..x..x.', shaker: 'x.x.x.x.' },
    pulse: 'Alfaias pesadas em 2/4 com caixa de guerra rufada, gonguê sincopado e chocalho.' }),
  R({ id: 'ijexa', name: 'Ijexá (afoxé)', group: 'Brasileiros', bpm: 92, beatsPerBar: 2, unit: 0.25, feel: 'sincope-br', lesson: '9.12',
    tracks: { tumba: 'X...x...', conga: '..x..x.x', conga_mute: '.o..o...', agogo_hi: 'X..x....', agogo_lo: '....x.x.', shaker: 'xoxoxoxo' },
    pulse: 'Binário (2/4) afro-baiano: atabaques, agogô em duas alturas e xequerê criam balanço sincopado leve e contínuo.' }),
  R({ id: 'bossa', name: 'Bossa nova', group: 'Brasileiros', bpm: 151, beatsPerBar: 4, unit: 0.25, feel: 'sincope-br', real: 'drums-bossanova', lesson: '9.6',
    tracks: {}, pulse: 'Condução suave e contínua; o baixo alterna fundamental e quinta em semínima pontuada e colcheia.' }),

  // ---------- BLACK GOSPEL, WORSHIP & PENTECOSTAL BRASILEIRO ----------
  R({ id: 'spiritual-dr-watts', name: 'Spirituals & Dr. Watts (Lining Out)', group: 'Gospel & Culto', bpm: 68, beatsPerBar: 6, unit: 0.5, feel: 'redondo',
    feelNote: 'pulso circular (ring shout) e fraseado livre expressivo', lesson: '9.15',
    tracks: { surdo: 'X.....x.....', pandeiro: '...X.....X..', rim: '...o.....o..', shaker: 'x.ox.ox.ox.o' },
    pulse: 'Raiz histórica: chamada e resposta (lining out), pulso circular de pés e palmas no 2 e 4, fraseado solto e expressivo em subdivisão ternária.' }),
  R({ id: 'gospel-shuffle', name: 'Gospel Tradicional (Dorsey) & Gospel Shuffle', group: 'Gospel & Culto', bpm: 84, beatsPerBar: 4, unit: 0.5, swing: 0.667, feel: 'redondo',
    feelNote: '4/4 em tercina (~70–100 BPM), pegada longa-curta ("tum-ta")', lesson: '9.15',
    tracks: { kick: 'X..oX..o', snare: '..X...X.', ride: 'XxxXxxXx', pandeiro: '..X...X.' },
    pulse: '4/4 em tercina (~70–100 BPM): palmas/pandeiro e caixa cravados no 2 e no 4, com balanço longo-curto (“tum-ta”) que transforma marcha em groove.' }),
  R({ id: 'gospel-128', name: 'Balada Gospel 12/8 (“6 por 8” de igreja)', group: 'Gospel & Culto', bpm: 66, beatsPerBar: 6, unit: 0.5, feel: 'redondo',
    feelNote: '60–76 BPM · 4 tempos divididos em 3 (1-e-a, 2-e-a)', lesson: '9.13',
    tracks: { kick: 'X.....X....o', snare: '...X.....X..', ride: 'XoxXoxXoxXox', pandeiro: '...x.....x..' },
    pulse: '4 tempos divididos em 3 colcheias (1-e-a, 2-e-a, 3-e-a, 4-e-a), caixa e pandeiro no 2 e 4 (colcheias 4 e 10) e espaço para walk-ups de baixo.' }),
  R({ id: 'gospel-shout', name: 'Shout / Praise Break', group: 'Gospel & Culto', bpm: 148, beatsPerBar: 4, unit: 0.25, feel: 'redondo',
    feelNote: '140–150+ BPM · energia crescente, baixos cromáticos e step up', lesson: '9.15',
    tracks: { kick: 'X..oX..oX..oX.o.', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', hat_open: '..............x.', pandeiro: '..X...X...X...X.' },
    pulse: '140–150+ BPM de clímax no culto: palmas/pandeiro nos contratempos, bumbo propulsor, linhas de baixo cromáticas, stabs e modulação de meio tom (step up).' }),
  R({ id: 'gospel-contemporaneo', name: 'Gospel Contemporâneo (Pocket)', group: 'Gospel & Culto', bpm: 96, beatsPerBar: 4, unit: 0.25, swing16: 0.58, feel: 'redondo',
    feelNote: '~85–110 BPM · 4/4 com semicolcheias swingadas', lesson: '9.15',
    tracks: { kick: 'X..o..x...X..o..', snare: '....X..o....X..o', hat: 'xoxoxoxoxoxoxoxo', hat_open: '..............x.', rim: '..o.......o.....' },
    pulse: '4/4 (~85–110 BPM) com semicolcheias levemente swingadas, fantasmas sutis na caixa e pocket justo travando bumbo e baixo.' }),
  R({ id: 'gospel-urban', name: 'Urban / Hip-Hop Gospel (Half-Time)', group: 'Gospel & Culto', bpm: 86, beatsPerBar: 4, unit: 0.25, feel: 'redondo',
    feelNote: '4/4 half-time · cortes secos e groove sincopado', lesson: '9.15',
    tracks: { kick: 'X.....x..x....o.', snare: '........X.......', hat: 'x.x.xox.x.x.xox.', rim: '....o.......o...' },
    pulse: '4/4 em half-time (caixa seca e pesada no tempo 3), bumbo sincopado, cortes secos e espaço amplo para o grave respirar.' }),
  R({ id: 'worship-reto', name: 'Worship (“Parede Preta” — Reto)', group: 'Gospel & Culto', bpm: 74, beatsPerBar: 4, unit: 0.25, feel: 'quadrado',
    feelNote: '4/4 reto ("quadrado") · referência de contraste auditivo', lesson: '9.15',
    tracks: { kick: 'X...x...X...x...', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', tom: 'X.......x.......' },
    pulse: '4/4 reto (“quadrado”), colcheias exatas sem swing e click firme: referência auditiva para contrastar com o balanço “redondo” do black gospel.' }),
  R({ id: 'corinho-de-fogo', name: 'Corinho de Fogo (AD / Brasil)', group: 'Gospel & Culto', bpm: 132, beatsPerBar: 2, unit: 0.25, feel: 'sincope-br',
    feelNote: '2/4 acelerado · matriz baião/forró + pandeiro + síncope reta brasileira', lesson: '9.15',
    tracks: { surdo: 'X..x..x.', tamborim: '....X...', pandeiro: 'XoxXXoxX', triangulo_mute: 'xoxo.oxo', triangulo: '..X...X.' },
    pulse: '2/4 acelerado de matriz baião/forró com pandeiro presente e síncope brasileira (não é tercina!): equivalente funcional do vamp/shout pentecostal no Brasil.' }),

  // ---------- PERCUSSIVOS ----------
  R({ id: 'tribal-44', name: 'Tribal em 4/4', group: 'Percussivos', bpm: 90, beatsPerBar: 4, unit: 0.25, feel: 'sincope-br', lesson: '9.11',
    tracks: { surdo: 'X.......X.......', tumba: '....x.......x.x.', conga: 'x..x..x...x.x...', conga_mute: '.o..o..o.o...o.o', shaker: 'x.o.x.o.x.o.x.o.' },
    pulse: 'Ostinato cíclico de tambores graves e congas: os acentos caem fora do tempo forte e a figura não muda.' }),
  R({ id: 'tribal-68', name: 'Tribal em 6/8', group: 'Percussivos', bpm: 78, beatsPerBar: 3, unit: 0.5, feel: 'redondo', lesson: '9.11',
    tracks: { surdo: 'X..x..', tumba: '.x..x.', conga: 'x.xx.x', agogo_hi: 'X.x.x.', shaker: 'xoxxox' },
    pulse: 'O tambor grave marca os dois pulsos compostos; congas, tumba e sino batem entre eles.' }),
  R({ id: 'afrobeat', name: 'Afrobeat', group: 'Percussivos', bpm: 100, beatsPerBar: 4, unit: 0.25, feel: 'sincope-br', lesson: '9.14',
    tracks: { kick: 'X...x.x.x...x.x.', snare: '........X..o..o.', hat: 'xoxoxoxoxoxoxoxo', hat_open: '..............x.', conga: '..x...x...x..x..', cowbell: 'X..x..x...x.x...', shaker: 'xoxoxoxoxoxoxoxo' },
    pulse: 'Ostinato que se repete por minutos, com bumbo sincopado, caixa forte no 3, congas e clave metálica.' }),

  // ---------- INTERNACIONAIS ----------
  R({ id: 'funk', name: 'Funk', group: 'Internacionais', bpm: 130, beatsPerBar: 4, unit: 0.25, feel: 'quadrado', real: 'drums-keeprunning', lesson: '9.4',
    tracks: {}, pulse: 'O 1 forte (“o um”), semicolcheias curtas e notas fantasma em volta.' }),
  R({ id: 'soul', name: 'Soul / Motown', group: 'Internacionais', bpm: 100, beatsPerBar: 4, unit: 0.25, feel: 'quadrado', lesson: '9.3',
    tracks: { kick: 'X.....o.o.X.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', pandeiro: '....X.......X...' },
    pulse: 'Caixa e pandeiro firmes no 2 e no 4; colcheias retas e cantáveis.' }),
  R({ id: 'reggae', name: 'Reggae (one-drop)', group: 'Internacionais', bpm: 88, beatsPerBar: 4, unit: 0.25, feel: 'redondo', real: 'drums-reggae', lesson: '9.8',
    tracks: {}, pulse: 'Bumbo e caixa/aro juntos em peso no mesmo tempo, deixando amplo espaço entre os apoios.' }),
  R({ id: 'jazz', name: 'Jazz / Swing', group: 'Internacionais', bpm: 106, beatsPerBar: 4, unit: 0.25, feel: 'redondo', real: 'drums-jazztaketwo', lesson: '9.2',
    tracks: {}, pulse: 'Prato em tercinas (colcheia suingada) e o baixo caminhando em semínimas.' }),
  R({ id: 'bigband', name: 'Big band', group: 'Internacionais', bpm: 156, beatsPerBar: 4, unit: 0.25, feel: 'redondo', real: 'drums-bigband', lesson: '9.2',
    tracks: {}, pulse: 'Pulso de swing rápido, marcado em quatro.' }),
  R({ id: 'rnb', name: 'R&B / gospel em 4/4', group: 'Internacionais', bpm: 72, beatsPerBar: 4, unit: 0.25, feel: 'redondo', lesson: '9.5',
    tracks: { kick: 'X.........X..o..', snare: '....X.......X...', rim: '....o.......o...', hat: 'x.o.x.o.x.o.x.o.' },
    pulse: 'Apoio firme no 2 e no 4, como palmas; o bumbo respira e deixa espaço para o baixo.' }),
  R({ id: 'rock', name: 'Rock / pop', group: 'Internacionais', bpm: 120, beatsPerBar: 4, unit: 0.25, feel: 'quadrado', lesson: '9.7',
    tracks: { kick: 'X.......X.x.....', snare: '....X.......X...', hat: 'X.x.X.x.X.x.X.x.' },
    pulse: 'Bumbo no 1 e no 3, caixa firme no 2 e no 4, colcheias retas no chimbal.' }),
  R({ id: 'disco', name: 'Disco', group: 'Internacionais', bpm: 120, beatsPerBar: 4, unit: 0.25, feel: 'quadrado', real: 'drums-house', lesson: '9.7',
    tracks: {}, pulse: 'Bumbo em todos os tempos (“quatro no chão”), caixa no 2 e 4 e chimbal nos contratempos.' }),
];

export const isCompound = (r: RhythmDef) => r.unit === 0.5 && (r.beatsPerBar === 3 || r.beatsPerBar === 6);
export const stepsOf = (r: RhythmDef) => Math.round(r.beatsPerBar / r.unit);
export const stepSeconds = (r: RhythmDef, bpm: number) => (isCompound(r) ? 60 / (bpm * 3) : (r.unit * 60) / bpm);
export const VELOCITY: Record<string, number> = { X: 1, x: 0.7, o: 0.3 };
