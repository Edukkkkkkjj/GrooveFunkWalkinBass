// Catálogo de ritmos para ouvir (aba "Ritmos"). Cada ritmo é uma grade de passos por instrumento:
// "." vazio, "o" fantasma, "x" normal, "X" acento. `unit` = tempos (semínimas) por passo; `bpm` = semínimas por minuto.
export type Drum =
  | 'kick' | 'snare' | 'hat' | 'hat_open' | 'ride' | 'crash' | 'rim' | 'tom' | 'htom'
  | 'surdo' | 'surdo_mute' | 'tamborim' | 'caixa' | 'pandeiro' | 'shaker'
  | 'triangulo' | 'triangulo_mute' | 'agogo_hi' | 'agogo_lo' | 'conga' | 'conga_mute' | 'tumba' | 'cowbell';
export interface RhythmDef {
  id: string; name: string; group: 'Brasileiros' | 'Percussivos' | 'Internacionais';
  bpm: number; beatsPerBar: number; unit: number; swing?: number;
  tracks: Partial<Record<Drum, string>>;
  pulse: string;           // onde está o pulso/acento característico
  real?: string;           // id de um loop de bateria real do acervo (catalog.json → drumLoops)
  lesson?: string;         // aula da trilha que trabalha este ritmo
}
const R = (d: RhythmDef) => d;

export const RHYTHMS: RhythmDef[] = [
  R({ id: 'samba', name: 'Samba', group: 'Brasileiros', bpm: 96, beatsPerBar: 2, unit: 0.25, lesson: '9.9',
    tracks: { surdo_mute: 'x.......', surdo: '....X...', tamborim: 'x.xx.x.x', pandeiro: 'xoxoxoxX', shaker: 'xoxoxoxo' },
    pulse: 'O surdo abafa no tempo 1 e abre forte no 2; tamborim acentua os contratempos com pandeiro e ganzá correndo em semicolcheias.' }),
  R({ id: 'samba-reggae', name: 'Samba-reggae (Olodum)', group: 'Brasileiros', bpm: 100, beatsPerBar: 4, unit: 0.25, lesson: '9.10',
    tracks: { surdo: 'X.....X.....X...', surdo_mute: '....x.......x...', caixa: 'o..xo..xo..xo.x.', agogo_hi: 'x..x..x...x.x...' },
    pulse: 'Surdos acentuam em 3+3+2 colcheias (1, “e” do 2 e 4), longe dos tempos fortes, com caixa de guerra e agogô por cima.' }),
  R({ id: 'baiao', name: 'Baião', group: 'Brasileiros', bpm: 100, beatsPerBar: 2, unit: 0.25, lesson: '9.12',
    tracks: { surdo: 'X..x..x.', tamborim: '....X...', triangulo_mute: 'xoxo.oxo', triangulo: '..X...X.' },
    pulse: 'Zabumba no 1, no “a” do 1 e no “e” do 2; bacalhau no 2 e triângulo abrindo nos contratempos.' }),
  R({ id: 'xote', name: 'Xote', group: 'Brasileiros', bpm: 84, beatsPerBar: 2, unit: 0.25, lesson: '9.12',
    tracks: { surdo: 'X...x.x.', tamborim: '....x...', triangulo_mute: 'x.o.x.o.', triangulo: '..X...X.' },
    pulse: 'Mais calmo e quadrado que o baião: zabumba no 1, no 2 e no “e” do 2, com triângulo leve nos contratempos.' }),
  R({ id: 'maracatu', name: 'Maracatu', group: 'Brasileiros', bpm: 96, beatsPerBar: 2, unit: 0.25, lesson: '9.12',
    tracks: { surdo: 'X..xX...', caixa: 'xoxXxoxX', cowbell: 'X..x..x.', shaker: 'x.x.x.x.' },
    pulse: 'Alfaias pesadas em 2/4 com caixa de guerra rufada, gonguê sincopado e chocalho.' }),
  R({ id: 'ijexa', name: 'Ijexá (afoxé)', group: 'Brasileiros', bpm: 92, beatsPerBar: 2, unit: 0.25, lesson: '9.12',
    tracks: { tumba: 'X...x...', conga: '..x..x.x', conga_mute: '.o..o...', agogo_hi: 'X..x....', agogo_lo: '....x.x.', shaker: 'xoxoxoxo' },
    pulse: 'Binário (2/4) afro-baiano: atabaques, agogô em duas alturas e xequerê criam balanço sincopado leve e contínuo.' }),
  R({ id: 'bossa', name: 'Bossa nova', group: 'Brasileiros', bpm: 151, beatsPerBar: 4, unit: 0.25, real: 'drums-bossanova', lesson: '9.6',
    tracks: {}, pulse: 'Condução suave e contínua; o baixo alterna fundamental e quinta em semínima pontuada e colcheia.' }),
  R({ id: 'tribal-44', name: 'Tribal em 4/4', group: 'Percussivos', bpm: 90, beatsPerBar: 4, unit: 0.25, lesson: '9.11',
    tracks: { surdo: 'X.......X.......', tumba: '....x.......x.x.', conga: 'x..x..x...x.x...', conga_mute: '.o..o..o.o...o.o', shaker: 'x.o.x.o.x.o.x.o.' },
    pulse: 'Ostinato cíclico de tambores graves e congas: os acentos caem fora do tempo forte e a figura não muda.' }),
  R({ id: 'tribal-68', name: 'Tribal em 6/8', group: 'Percussivos', bpm: 78, beatsPerBar: 3, unit: 0.5, lesson: '9.11',
    tracks: { surdo: 'X..x..', tumba: '.x..x.', conga: 'x.xx.x', agogo_hi: 'X.x.x.', shaker: 'xoxxox' },
    pulse: 'O tambor grave marca os dois pulsos compostos; congas, tumba e sino batem entre eles.' }),
  R({ id: 'afrobeat', name: 'Afrobeat', group: 'Percussivos', bpm: 100, beatsPerBar: 4, unit: 0.25, lesson: '9.14',
    tracks: { kick: 'X...x.x.x...x.x.', snare: '........X..o..o.', hat: 'xoxoxoxoxoxoxoxo', hat_open: '..............x.', conga: '..x...x...x..x..', cowbell: 'X..x..x...x.x...', shaker: 'xoxoxoxoxoxoxoxo' },
    pulse: 'Ostinato que se repete por minutos, com bumbo sincopado, caixa forte no 3, congas e clave metálica.' }),
  R({ id: 'funk', name: 'Funk', group: 'Internacionais', bpm: 130, beatsPerBar: 4, unit: 0.25, real: 'drums-keeprunning', lesson: '9.4',
    tracks: {}, pulse: 'O 1 forte (“o um”), semicolcheias curtas e notas fantasma em volta.' }),
  R({ id: 'soul', name: 'Soul / Motown', group: 'Internacionais', bpm: 100, beatsPerBar: 4, unit: 0.25, lesson: '9.3',
    tracks: { kick: 'X.....o.o.X.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.', pandeiro: '....X.......X...' },
    pulse: 'Caixa e pandeiro firmes no 2 e no 4; colcheias retas e cantáveis.' }),
  R({ id: 'reggae', name: 'Reggae (one-drop)', group: 'Internacionais', bpm: 88, beatsPerBar: 4, unit: 0.25, real: 'drums-reggae', lesson: '9.8',
    tracks: {}, pulse: 'Bumbo e caixa/aro juntos em peso no mesmo tempo, deixando amplo espaço entre os apoios.' }),
  R({ id: 'jazz', name: 'Jazz / Swing', group: 'Internacionais', bpm: 106, beatsPerBar: 4, unit: 0.25, real: 'drums-jazztaketwo', lesson: '9.2',
    tracks: {}, pulse: 'Prato em tercinas (colcheia suingada) e o baixo caminhando em semínimas.' }),
  R({ id: 'bigband', name: 'Big band', group: 'Internacionais', bpm: 156, beatsPerBar: 4, unit: 0.25, real: 'drums-bigband', lesson: '9.2',
    tracks: {}, pulse: 'Pulso de swing rápido, marcado em quatro.' }),
  R({ id: 'gospel-128', name: 'Gospel / Negro Spiritual (12/8)', group: 'Internacionais', bpm: 60, beatsPerBar: 6, unit: 0.5, lesson: '9.13',
    tracks: { kick: 'X.....X....o', snare: '...X.....X..', ride: 'XoxXoxXoxXox', pandeiro: '...x.....x..' },
    pulse: 'Quatro tempos de três colcheias; prato conduz o 12/8 e caixa + pandeiro apoiam o 2 e o 4.' }),
  R({ id: 'rnb', name: 'R&B / gospel em 4/4', group: 'Internacionais', bpm: 72, beatsPerBar: 4, unit: 0.25, lesson: '9.5',
    tracks: { kick: 'X.........X..o..', snare: '....X.......X...', rim: '....o.......o...', hat: 'x.o.x.o.x.o.x.o.' },
    pulse: 'Apoio firme no 2 e no 4, como palmas; o bumbo respira e deixa espaço para o baixo.' }),
  R({ id: 'rock', name: 'Rock / pop', group: 'Internacionais', bpm: 120, beatsPerBar: 4, unit: 0.25, lesson: '9.7',
    tracks: { kick: 'X.......X.x.....', snare: '....X.......X...', hat: 'X.x.X.x.X.x.X.x.' },
    pulse: 'Bumbo no 1 e no 3, caixa firme no 2 e no 4, colcheias retas no chimbal.' }),
  R({ id: 'disco', name: 'Disco', group: 'Internacionais', bpm: 120, beatsPerBar: 4, unit: 0.25, real: 'drums-house', lesson: '9.7',
    tracks: {}, pulse: 'Bumbo em todos os tempos (“quatro no chão”), caixa no 2 e 4 e chimbal nos contratempos.' }),
];

export const isCompound = (r: RhythmDef) => r.unit === 0.5 && (r.beatsPerBar === 3 || r.beatsPerBar === 6);
export const stepsOf = (r: RhythmDef) => Math.round(r.beatsPerBar / r.unit);
export const stepSeconds = (r: RhythmDef, bpm: number) => (isCompound(r) ? 60 / (bpm * 3) : (r.unit * 60) / bpm);
export const VELOCITY: Record<string, number> = { X: 1, x: 0.7, o: 0.3 };
