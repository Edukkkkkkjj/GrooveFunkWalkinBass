import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Meter, barTicks } from '../src/core/music';
import { JAZZ_THEMES } from '../src/data/jazzClub';
import {
  StorageLike,
  assignSoloToBars,
  chordEventsToChart,
  cloneAsCustomTheme,
  createBlankCustomTheme,
  deleteCustomJazzTheme,
  loadCustomJazzThemes,
  loadFreePracticeMode,
  saveCustomJazzTheme,
  saveFreePracticeMode,
  themeToChordEvents,
  transposeJazzTheme,
  visibleMainTabs,
} from '../src/core/jazzCustomThemes';
import {
  ALL_TRADING_PARTICIPANTS,
  armJazzSpotlight,
  countSoloChannels,
  createSpotlightState,
  evaluateSoloMapAtBar,
  evaluateSpotlightAtBar,
  moveParticipantInOrder,
  setJazzBlockBars,
  setJazzTradingOrder,
} from '../src/core/spotlightEngine';
import { BAND_PRESETS } from '../src/core/arrangementEngine';
import { detectChordFromMidiNotes } from '../src/core/midiChordDetect';
import { MidiKeyboardInput } from '../src/audio/midiInput';

const M44: Meter = { num: 4, den: 4 };
const BAR = barTicks(M44);

function makeMemStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe('Ajuste Marco 1 — Limpeza do Clube de Jazz & Modo Treino Livre', () => {
  it('remove palco Gospel Pentecostal separado do Clube de Jazz mantendo Ritmos.tsx intacto', () => {
    const jazzUi = readFileSync(resolve(process.cwd(), 'src/ui/JazzClub.tsx'), 'utf8');
    expect(jazzUi).not.toContain('Palco Gospel / Pentecostal');
    expect(jazzUi).not.toContain('Gospel Spotlight');

    const ritmosUi = readFileSync(resolve(process.cwd(), 'src/ui/Ritmos.tsx'), 'utf8');
    expect(ritmosUi).toContain('Gospel');
  });

  it('modo Treino Livre oculta Aprender, Canto e Praticar deixando apenas Clube de Jazz e persiste no storage', () => {
    expect(visibleMainTabs(false)).toContain('Aprender');
    expect(visibleMainTabs(false)).toContain('Canto');
    expect(visibleMainTabs(false)).toContain('Praticar');
    expect(visibleMainTabs(true)).toEqual(['Clube de Jazz']);

    const storage = makeMemStorage();
    expect(loadFreePracticeMode(storage)).toBe(false);
    saveFreePracticeMode(true, storage);
    expect(loadFreePracticeMode(storage)).toBe(true);
    saveFreePracticeMode(false, storage);
    expect(loadFreePracticeMode(storage)).toBe(false);
  });
});

describe('Ajuste Marco 1 — Transposição dos Temas do Clube de Jazz', () => {
  it('transpõe todos os 4 temas originais sem mutar JAZZ_THEMES', () => {
    const snapshots = JAZZ_THEMES.map(t => ({ id: t.id, key: t.key, chart: t.chart }));

    // Blues em F -> Bb
    const bluesBb = transposeJazzTheme(JAZZ_THEMES[0], 'Bb');
    expect(bluesBb.key).toBe('Bb');
    expect(bluesBb.chart.startsWith('Bb7 | Eb7 | Bb7')).toBe(true);

    // Standard ii-V-I em C -> G
    const stdG = transposeJazzTheme(JAZZ_THEMES[1], 'G');
    expect(stdG.key).toBe('G');
    expect(stdG.chart.startsWith('Am7 | D7 | Gmaj7 | E7')).toBe(true);

    // Jazz Modal em Dm -> Gm (preserva modo menor e %)
    const modalGm = transposeJazzTheme(JAZZ_THEMES[2], 'G');
    expect(modalGm.key).toBe('Gm');
    expect(modalGm.chart.startsWith('Gm7 | % | % | %')).toBe(true);
    expect(modalGm.chart).toContain('Abm7');

    // Rhythm Changes em Bb -> C
    const rcC = transposeJazzTheme(JAZZ_THEMES[3], 'C');
    expect(rcC.key).toBe('C');
    expect(rcC.chart.startsWith('Cmaj7 A7 | Dm7 G7')).toBe(true);

    // Nenhum tema original foi mutado
    expect(JAZZ_THEMES.map(t => ({ id: t.id, key: t.key, chart: t.chart }))).toEqual(snapshots);
  });
});

describe('Ajuste Marco 1 — Rodízio Personalizável (4 e 8 compassos) no Passa a Bola', () => {
  it('permite reordenar livremente todos os participantes (incluindo Piano, Guitarra e Baixo)', () => {
    expect(ALL_TRADING_PARTICIPANTS).toContain('keys');
    expect(ALL_TRADING_PARTICIPANTS).toContain('guitar');
    expect(ALL_TRADING_PARTICIPANTS).toContain('bass');

    const customOrder = ['student', 'keys', 'bass', 'trumpet', 'drums'] as const;
    const moved = moveParticipantInOrder(customOrder, 2, -1); // move 'bass' para antes de 'keys'
    expect(moved).toEqual(['student', 'bass', 'keys', 'trumpet', 'drums']);

    let state = setJazzTradingOrder(createSpotlightState('jazz'), moved);
    state = armJazzSpotlight(state, 0, BAR, 0);
    const baseRoles = BAND_PRESETS[3].roles;

    expect(evaluateSpotlightAtBar(1, state, baseRoles).jazzParticipant).toBe('student');
    expect(evaluateSpotlightAtBar(5, state, baseRoles).jazzParticipant).toBe('bass');
    expect(evaluateSpotlightAtBar(5, state, baseRoles).roles.bass).toBe('SOLO');
    expect(evaluateSpotlightAtBar(9, state, baseRoles).jazzParticipant).toBe('keys');
    expect(evaluateSpotlightAtBar(9, state, baseRoles).roles.keys).toBe('SOLO');
  });

  it('suporta turnos de 8 compassos com apoio sutil na segunda metade (comp. 5–8) mantendo SOLO <= 1', () => {
    let state = createSpotlightState('jazz');
    state = setJazzBlockBars(state, 8);
    state = setJazzTradingOrder(state, ['student', 'trumpet', 'drums']);
    state = armJazzSpotlight(state, 0, BAR, 0);
    const baseRoles = BAND_PRESETS[3].roles;

    // Bloco 1 (comp. 1..8): Aluno
    const alunoBar2 = evaluateSpotlightAtBar(2, state, baseRoles);
    expect(alunoBar2.jazzParticipant).toBe('student');
    expect(alunoBar2.blockBars).toBe(8);
    expect(alunoBar2.secondHalfSupport).toBe(false);

    const alunoBar6 = evaluateSpotlightAtBar(6, state, baseRoles); // barInBlock = 6 (>= 5)
    expect(alunoBar6.jazzParticipant).toBe('student');
    expect(alunoBar6.secondHalfSupport).toBe(true);
    expect(alunoBar6.roles.trombone).toBe('BACKGROUND');
    expect(countSoloChannels(alunoBar6.roles)).toBeLessThanOrEqual(1);

    // Bloco 3 (comp. 17..24): Só Bateria em 8 compassos
    const drumsBar1 = evaluateSpotlightAtBar(17, state, baseRoles); // barInBlock = 1
    expect(drumsBar1.jazzParticipant).toBe('drums');
    expect(drumsBar1.roles.drums).toBe('SOLO');
    expect(drumsBar1.muteHarmonyAndBass).toBe(true);
    expect(drumsBar1.roles.bass).toBe('MUTED');

    const drumsBar6 = evaluateSpotlightAtBar(22, state, baseRoles); // barInBlock = 6 (2ª metade)
    expect(drumsBar6.jazzParticipant).toBe('drums');
    expect(drumsBar6.secondHalfSupport).toBe(true);
    expect(drumsBar6.roles.drums).toBe('SOLO');
    expect(drumsBar6.roles.bass).toBe('BACKGROUND');
    expect(drumsBar6.roles.trombone).toBe('BACKGROUND');
    expect(countSoloChannels(drumsBar6.roles)).toBe(1);

    const drumsBar8 = evaluateSpotlightAtBar(24, state, baseRoles); // barInBlock = 8 (chamada de devolução)
    expect(drumsBar8.drumSoloReturnCueBar).toBe(true);
  });
});

describe('Ajuste Marco 1 — Temas Personalizados, Grade Editável e Mapa de Solos', () => {
  it('edita, clona, cria do zero e salva temas personalizados sem alterar os originais', () => {
    const storage = makeMemStorage();
    const originalChart = JAZZ_THEMES[0].chart;

    const events = themeToChordEvents(JAZZ_THEMES[0]);
    const editedEvents = events.map(e => (e.tick === 0 ? { ...e, symbol: 'Fmaj7' } : e));
    const nextChart = chordEventsToChart(editedEvents, JAZZ_THEMES[0].bars, M44);
    expect(nextChart.startsWith('Fmaj7 | Bb7')).toBe(true);

    const cloned = cloneAsCustomTheme(JAZZ_THEMES[0], 'Meu Blues Alterado', { chart: nextChart });
    expect(cloned.custom).toBe(true);
    expect(cloned.id).not.toBe(JAZZ_THEMES[0].id);
    expect(JAZZ_THEMES[0].chart).toBe(originalChart); // tema original intacto!

    saveCustomJazzTheme(cloned, storage);
    const blank = createBlankCustomTheme({ title: 'Balada em Eb', key: 'Eb', bpm: 84, bars: 16 });
    expect(blank.bars).toBe(16);
    expect(blank.chart.startsWith('Ebmaj7 | %')).toBe(true);
    saveCustomJazzTheme(blank, storage);

    expect(loadCustomJazzThemes(storage)).toHaveLength(2);
    deleteCustomJazzTheme(cloned.id, storage);
    expect(loadCustomJazzThemes(storage).map(t => t.id)).toEqual([blank.id]);
  });

  it('marca solos por compasso/bloco e executa automaticamente no SpotlightEngine com SOLO <= 1', () => {
    let soloMap = assignSoloToBars({}, 0, 3, 'student');
    soloMap = assignSoloToBars(soloMap, 4, 7, 'trumpet');
    soloMap = assignSoloToBars(soloMap, 8, 11, 'bass');

    const baseRoles = BAND_PRESETS[3].roles;
    const state = createSpotlightState('jazz'); // Passa a Bola manual desligado -> segue o Mapa de Solos

    const bar2 = evaluateSpotlightAtBar(2, state, baseRoles, { barInForm: 2, totalBars: 12, soloMap });
    expect(bar2.active).toBe(true);
    expect(bar2.source).toBe('solo-map');
    expect(bar2.jazzParticipant).toBe('student');
    expect(bar2.barInBlock).toBe(3);
    expect(bar2.blockBars).toBe(4);
    expect(countSoloChannels(bar2.roles)).toBe(0);

    const bar5 = evaluateSoloMapAtBar(5, 12, soloMap, baseRoles)!;
    expect(bar5.jazzParticipant).toBe('trumpet');
    expect(bar5.roles.trumpet).toBe('SOLO');
    expect(countSoloChannels(bar5.roles)).toBe(1);

    const bar9 = evaluateSoloMapAtBar(9, 12, soloMap, baseRoles)!;
    expect(bar9.jazzParticipant).toBe('bass');
    expect(bar9.roles.bass).toBe('SOLO');
    expect(countSoloChannels(bar9.roles)).toBe(1);

    // Intervenção ao vivo (Passa a Bola armado) tem precedência sobre o mapa manual
    const liveOverride = armJazzSpotlight(state, 0, BAR, 0);
    const bar4Override = evaluateSpotlightAtBar(4, liveOverride, baseRoles, { barInForm: 4, totalBars: 12, soloMap });
    expect(bar4Override.source).toBe('trading');
  });
});

describe('Ajuste Marco 1 — Entrada de Teclado MIDI (Detecção de Acordes & Fallback Silencioso)', () => {
  it('reconhece acordes a partir de notas MIDI simultâneas', () => {
    expect(detectChordFromMidiNotes([60, 64, 67, 70])).toBe('C7');
    expect(detectChordFromMidiNotes([62, 65, 69, 72])).toBe('Dm7');
    expect(detectChordFromMidiNotes([60, 64, 67, 71])).toBe('Cmaj7');
    expect(detectChordFromMidiNotes([53, 57, 60, 63])).toBe('F7');
    expect(detectChordFromMidiNotes([60])).toBeNull();
  });

  it('faz fallback silencioso quando Web MIDI não está disponível no ambiente', async () => {
    const midi = new MidiKeyboardInput();
    const res = await midi.connect({ onNoteOn: () => {} });
    expect(res.ok).toBe(false);
    expect(res.supported).toBe(false);
    expect(midi.isConnected).toBe(false);
  });
});
