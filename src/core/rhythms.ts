// Catálogo de ritmos para ouvir (aba "Ritmos"). Cada ritmo é uma grade de passos por instrumento:
// "." vazio, "o" fantasma, "x" normal, "X" acento. `unit` = tempos (semínimas) por passo; `bpm` = semínimas por minuto.
export type Drum = 'kick' | 'snare' | 'hat' | 'ride' | 'rim' | 'tom';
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
    tracks: { kick: 'o...X...', rim: 'x.xx.x.x', hat: 'xoxoxoxo' }, pulse: 'O surdo (grave) marca o 2; o tamborim faz x.xx.x.x e as semicolcheias correm por cima.' }),
  R({ id: 'samba-reggae', name: 'Samba-reggae (Olodum)', group: 'Brasileiros', bpm: 100, beatsPerBar: 4, unit: 0.25, lesson: '9.10',
    tracks: { kick: 'X.....X.....X...', snare: '....o.......o...', rim: 'x.x.x.x.x.x.x.x.' }, pulse: 'Surdos acentuam em 3+3+2 colcheias (1, 4 e 7), longe dos tempos fortes.' }),
  R({ id: 'baiao', name: 'Baião', group: 'Brasileiros', bpm: 100, beatsPerBar: 2, unit: 0.25, lesson: '9.12',
    tracks: { kick: 'X..xx.x.', rim: '....x...', hat: 'o.o.o.o.' }, pulse: 'Zabumba no 1, no “a” do 1, no 2 e no “e” do 2.' }),
  R({ id: 'xote', name: 'Xote', group: 'Brasileiros', bpm: 84, beatsPerBar: 2, unit: 0.25, lesson: '9.12',
    tracks: { kick: 'X...x.x.', rim: '....x...', hat: 'x.x.x.x.' }, pulse: 'Mais calmo e quadrado que o baião: o 1, o 2 e o “e” do 2.' }),
  R({ id: 'maracatu', name: 'Maracatu', group: 'Brasileiros', bpm: 96, beatsPerBar: 2, unit: 0.25, lesson: '9.12',
    tracks: { tom: 'x.xxx.x.', kick: 'X...X...' }, pulse: 'Alfaias em colcheias e semicolcheias, com o bumbo marcando os dois tempos.' }),
  R({ id: 'ijexa', name: 'Ijexá (afoxé)', group: 'Brasileiros', bpm: 84, beatsPerBar: 3, unit: 0.5, lesson: '9.13',
    tracks: { kick: 'X.....', tom: 'x..xxx', hat: 'oooooo' }, pulse: 'Ternário em 6/8: dois tempos de três colcheias, com a figura q. e e e.' }),
  R({ id: 'bossa', name: 'Bossa nova', group: 'Brasileiros', bpm: 151, beatsPerBar: 4, unit: 0.25, real: 'drums-bossanova', lesson: '9.6',
    tracks: {}, pulse: 'Condução suave e contínua; o baixo alterna fundamental e quinta em semínima pontuada e colcheia.' }),
  R({ id: 'tribal-44', name: 'Tribal em 4/4', group: 'Percussivos', bpm: 90, beatsPerBar: 4, unit: 0.25, lesson: '9.11',
    tracks: { tom: 'x...x.x...x.x.x.', kick: 'X.......X.......' }, pulse: 'Ostinato cíclico de tambores: os acentos caem fora do tempo forte e a figura não muda.' }),
  R({ id: 'tribal-68', name: 'Tribal em 6/8', group: 'Percussivos', bpm: 78, beatsPerBar: 3, unit: 0.5, lesson: '9.11',
    tracks: { tom: 'xxx.xx', kick: 'X..X..' }, pulse: 'O bumbo marca os dois tempos; os tambores batem entre eles.' }),
  R({ id: 'afrobeat', name: 'Afrobeat', group: 'Percussivos', bpm: 100, beatsPerBar: 4, unit: 0.25, lesson: '9.14',
    tracks: { kick: 'X...x.x.x...x.x.', snare: '........X.......', hat: 'oxoxoxoxoxoxoxox' }, pulse: 'Ostinato que se repete por minutos, com acentos deslocados e o 3 forte.' }),
  R({ id: 'funk', name: 'Funk', group: 'Internacionais', bpm: 130, beatsPerBar: 4, unit: 0.25, real: 'drums-keeprunning', lesson: '9.4',
    tracks: {}, pulse: 'O 1 forte (“o um”), semicolcheias curtas e notas fantasma em volta.' }),
  R({ id: 'soul', name: 'Soul / Motown', group: 'Internacionais', bpm: 100, beatsPerBar: 4, unit: 0.25, lesson: '9.3',
    tracks: { kick: 'X.....o.o.X.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, pulse: 'Caixa firme no 2 e no 4; colcheias retas e cantáveis.' }),
  R({ id: 'reggae', name: 'Reggae (one-drop)', group: 'Internacionais', bpm: 76, beatsPerBar: 4, unit: 0.25, lesson: '9.8',
    tracks: { kick: '........X.......', rim: '........X.......', hat: '..x...x...x...x.' }, pulse: 'One-drop: bumbo e aro só no tempo 3; o 1 fica vazio.' }),
  R({ id: 'jazz', name: 'Jazz / Swing', group: 'Internacionais', bpm: 106, beatsPerBar: 4, unit: 0.25, real: 'drums-jazztaketwo', lesson: '9.2',
    tracks: {}, pulse: 'Prato em tercinas (colcheia suingada) e o baixo caminhando em semínimas.' }),
  R({ id: 'bigband', name: 'Big band', group: 'Internacionais', bpm: 156, beatsPerBar: 4, unit: 0.25, real: 'drums-bigband', lesson: '9.2',
    tracks: {}, pulse: 'Pulso de swing rápido, marcado em quatro.' }),
  R({ id: 'gospel-128', name: 'Gospel / Negro Spiritual (12/8)', group: 'Internacionais', bpm: 60, beatsPerBar: 6, unit: 0.5, lesson: '9.13',
    tracks: { kick: 'X.....X.....', snare: '...X.....X..', hat: 'xoxxoxxoxxox' }, pulse: 'Quatro tempos de três colcheias; apoio no 2 e no 4 (a caixa).' }),
  R({ id: 'rnb', name: 'R&B / gospel em 4/4', group: 'Internacionais', bpm: 72, beatsPerBar: 4, unit: 0.25, lesson: '9.5',
    tracks: { kick: 'X.........X.....', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, pulse: 'Apoio no 2 e no 4, como palmas; o baixo deixa espaço.' }),
  R({ id: 'rock', name: 'Rock / pop', group: 'Internacionais', bpm: 120, beatsPerBar: 4, unit: 0.25, lesson: '9.7',
    tracks: { kick: 'X.......X.......', snare: '....X.......X...', hat: 'x.x.x.x.x.x.x.x.' }, pulse: 'Bumbo no 1 e no 3, caixa no 2 e no 4, colcheias retas.' }),
  R({ id: 'disco', name: 'Disco', group: 'Internacionais', bpm: 118, beatsPerBar: 4, unit: 0.25, lesson: '9.7',
    tracks: { kick: 'X...X...X...X...', snare: '....X.......X...', hat: '..x...x...x...x.' }, pulse: 'Bumbo em todos os tempos (“quatro no chão”) e chimbal aberto nos contratempos.' }),
];

export const stepsOf = (r: RhythmDef) => Math.round(r.beatsPerBar / r.unit);
export const stepSeconds = (r: RhythmDef, bpm: number) => (r.unit * 60) / bpm;
export const VELOCITY: Record<string, number> = { X: 1, x: 0.7, o: 0.3 };
