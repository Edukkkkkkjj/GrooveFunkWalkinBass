import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PPQ, swingTick } from '../src/core/music';
import { BAND_CHANNELS, dynamicSwingRatio } from '../src/core/instrumentEngine';
import {
  DRUM_PIANO_ROWS,
  TRUMPET_MIN_SCOOP_MIDI,
  addPianoRollNote,
  clampPianoRollMidi,
  drumNameForMidi,
  generateDefaultPianoRollChannel,
  getEffectivePianoRollNotes,
  hasPianoRollOverride,
  movePianoRollNote,
  pianoRollRangeForChannel,
  removePianoRollNote,
  resizePianoRollNote,
  restoreThemePianoRollChannel,
  setThemePianoRollChannel,
  snapBeat,
  updatePianoRollNote,
  validateSlideTarget,
} from '../src/core/pianoRoll';
import {
  MAX_JAZZ_THEME_BARS,
  StorageLike,
  appendFourBarsWithHarmony,
  cloneAsCustomTheme,
  loadCustomJazzThemes,
  removeFourBars,
  saveCustomJazzTheme,
  transposeJazzTheme,
} from '../src/core/jazzCustomThemes';
import { JAZZ_THEMES } from '../src/data/jazzClub';
import {
  JazzClubEngine,
  buildPianoRollPlaybackEvents,
  shouldUsePianoRollForChannel,
} from '../src/audio/jazzEngine';

function makeMemStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe('Nível 4 · Piano Roll — Criação, Movimentação com Snap, Redimensionamento e Remoção', () => {
  it('cria, move respeitando snap (0.25, 0.5, 1, 2), redimensiona, edita velocity/articulação e remove notas', () => {
    const totalBeats = 48; // 12 compassos

    // Snap preciso nas 4 subdivisões pedidas
    expect(snapBeat(1.18, 0.25)).toBe(1.25);
    expect(snapBeat(1.38, 0.5)).toBe(1.5);
    expect(snapBeat(2.6, 1)).toBe(3);
    expect(snapBeat(3.4, 2)).toBe(4);

    // Criação
    const { notes: afterAdd, created } = addPianoRollNote(
      [],
      {
        channel: 'sax',
        midi: 62,
        startBeat: 1.32,
        durationBeats: 0.75,
        velocity: 98,
        articulation: 'vib_late',
      },
      totalBeats,
      0.5,
    );
    expect(afterAdd).toHaveLength(1);
    expect(created.startBeat).toBe(1.5);
    expect(created.midi).toBe(62);
    expect(created.velocity).toBe(98);
    expect(created.articulation).toBe('vib_late');

    // Movimentação com snap 0.25 (horizontal) e mudança de altura (vertical)
    const moved025 = movePianoRollNote(afterAdd, created.id, 2.31, 65, totalBeats, 0.25);
    expect(moved025[0].startBeat).toBe(2.25);
    expect(moved025[0].midi).toBe(65);

    // Movimentação com snap 2 (Mínima)
    const moved2 = movePianoRollNote(moved025, created.id, 3.6, 60, totalBeats, 2);
    expect(moved2[0].startBeat).toBe(4);
    expect(moved2[0].midi).toBe(60);

    // Redimensionamento com snap 1 (Semínima) e snap 0.25 (Semicolcheia)
    const resized1 = resizePianoRollNote(moved2, created.id, 1.8, totalBeats, 1);
    expect(resized1[0].durationBeats).toBe(2);
    const resized025 = resizePianoRollNote(resized1, created.id, 0.3, totalBeats, 0.25);
    expect(resized025[0].durationBeats).toBe(0.25);

    // Atualização de velocity (clamp 1..127), articulação e slideToMidi
    const updated = updatePianoRollNote(
      resized025,
      created.id,
      { velocity: 140, articulation: 'ghost', slideToMidi: 63 },
      totalBeats,
    );
    expect(updated[0].velocity).toBe(127);
    expect(updated[0].articulation).toBe('ghost');
    expect(updated[0].slideToMidi).toBe(63);

    // Remoção
    const removed = removePianoRollNote(updated, created.id);
    expect(removed).toHaveLength(0);
  });
});

describe('Nível 4 · Piano Roll — Trava de Tessitura MIDI e Validação Física de Slide', () => {
  it('impõe a trava de tessitura MIDI (concert pitch C4 = 60) em todos os 7 canais e bloqueia scoop < E4 no Trompete', () => {
    for (const ch of BAND_CHANNELS) {
      const range = pianoRollRangeForChannel(ch);
      expect(clampPianoRollMidi(ch, 10)).toBeGreaterThanOrEqual(range.min);
      expect(clampPianoRollMidi(ch, 120)).toBeLessThanOrEqual(range.max);
    }

    // Piano/Teclado nunca desce abaixo de MIDI 52 (anti-lama com baixo)
    expect(clampPianoRollMidi('keys', 40)).toBe(52);
    // Trombone 45..72, Baixo 28..55, Trompete 60..84
    expect(clampPianoRollMidi('trombone', 30)).toBe(45);
    expect(clampPianoRollMidi('trombone', 90)).toBe(72);
    expect(clampPianoRollMidi('bass', 70)).toBe(55);
    expect(clampPianoRollMidi('trumpet', 50)).toBe(60);

    // Bateria encaixa em peças válidas (GM)
    const drumMidi = clampPianoRollMidi('drums', 39);
    expect(DRUM_PIANO_ROWS.some(r => r.midi === drumMidi)).toBe(true);
    expect(drumNameForMidi(36)).toBe('kick');
    expect(drumNameForMidi(51)).toBe('ride');

    // Trompete bloqueia scoop abaixo de E4 (MIDI 64)
    const { created: lowScoop } = addPianoRollNote(
      [],
      { channel: 'trumpet', midi: TRUMPET_MIN_SCOOP_MIDI - 1, startBeat: 0, durationBeats: 1, velocity: 90, articulation: 'scoop' },
      16,
      0.5,
    );
    expect(lowScoop.articulation).toBe('normal');

    const { created: okScoop } = addPianoRollNote(
      [],
      { channel: 'trumpet', midi: TRUMPET_MIN_SCOOP_MIDI, startBeat: 0, durationBeats: 1, velocity: 90, articulation: 'scoop' },
      16,
      0.5,
    );
    expect(okScoop.articulation).toBe('scoop');
  });

  it('valida slideToMidi no Trombone usando isValidTromboneSlide e avisa visualmente quando cruza parcial', () => {
    // Slides válidos na vara do Trombone (D4->B3, F3->D3, C4->B3)
    const validSlide = validateSlideTarget('trombone', 62, 59);
    expect(validSlide.valid).toBe(true);
    expect(validSlide.warning).toBeNull();
    expect(validSlide.clampedTarget).toBe(59);

    const validDown = validateSlideTarget('trombone', 53, 50);
    expect(validDown.valid).toBe(true);
    expect(validDown.warning).toBeNull();

    // Slides inválidos (B3->G3 cruza parcial; C4->G3 = 5 semitons)
    const crossPartial = validateSlideTarget('trombone', 59, 55);
    expect(crossPartial.valid).toBe(false);
    expect(crossPartial.warning).toContain('parcial');

    const tooFar = validateSlideTarget('trombone', 60, 55);
    expect(tooFar.valid).toBe(false);
    expect(tooFar.warning).not.toBeNull();

    // Bateria não aceita slide
    const drumSlide = validateSlideTarget('drums', 38, 42);
    expect(drumSlide.valid).toBe(false);

    // Outros canais melódicos aceitam slide dentro da tessitura
    const saxSlide = validateSlideTarget('sax', 60, 64);
    expect(saxSlide.valid).toBe(true);
    expect(saxSlide.warning).toBeNull();
  });
});

describe('Nível 4 · Piano Roll — Pré-preenchimento Automático, Restauração, Persistência e Prioridade no Áudio', () => {
  it('pré-preenche automaticamente notas musicais para todos os 7 canais (nunca abre vazio) e restaura o padrão do canal', () => {
    const blues = JAZZ_THEMES[0];

    for (const ch of BAND_CHANNELS) {
      const def = generateDefaultPianoRollChannel(blues, ch, 1);
      expect(def.length, `pré-preenchimento ${ch}`).toBeGreaterThanOrEqual(8);
      const range = pianoRollRangeForChannel(ch);
      for (const n of def) {
        expect(n.channel).toBe(ch);
        expect(n.midi, `${ch} tessitura`).toBeGreaterThanOrEqual(range.min);
        expect(n.midi, `${ch} tessitura`).toBeLessThanOrEqual(range.max);
        expect(n.startBeat).toBeGreaterThanOrEqual(0);
        expect(n.startBeat).toBeLessThan(blues.bars * 4);
        expect(n.durationBeats).toBeGreaterThanOrEqual(0.25);
        expect(n.velocity).toBeGreaterThanOrEqual(1);
        expect(n.velocity).toBeLessThanOrEqual(127);
      }
    }

    // Editar canal + restaurar padrão
    expect(hasPianoRollOverride(blues, 'trumpet')).toBe(false);
    const { notes: customNotes } = addPianoRollNote(
      [],
      { channel: 'trumpet', midi: 72, startBeat: 0.5, durationBeats: 1, velocity: 104, articulation: 'scoop' },
      blues.bars * 4,
      0.5,
    );
    const edited = setThemePianoRollChannel(blues, 'trumpet', customNotes);
    expect(hasPianoRollOverride(edited, 'trumpet')).toBe(true);
    expect(getEffectivePianoRollNotes(edited, 'trumpet')).toHaveLength(1);
    // Tema original permanece 100% imutável
    expect(blues.pianoRollNotes).toBeUndefined();

    const restored = restoreThemePianoRollChannel(edited, 'trumpet');
    expect(hasPianoRollOverride(restored, 'trumpet')).toBe(false);
    expect(getEffectivePianoRollNotes(restored, 'trumpet').length).toBeGreaterThanOrEqual(8);
  });

  it('salva pianoRollNotes em temas personalizados no localStorage sem mutar os 4 originais e preserva em transposição/corte', () => {
    const storage = makeMemStorage();
    const original = JAZZ_THEMES[1]; // Standard ii-V-I em C (16 comp.)
    const snapshotOriginal = JSON.stringify(original);

    const { notes: boneNotes } = addPianoRollNote(
      [],
      { channel: 'trombone', midi: 62, startBeat: 0.5, durationBeats: 1.5, velocity: 96, articulation: 'legato', slideToMidi: 59 },
      original.bars * 4,
      0.5,
    );
    const { notes: bassNotes } = addPianoRollNote(
      [],
      { channel: 'bass', midi: 38, startBeat: 56, durationBeats: 1, velocity: 102, articulation: 'accent' },
      original.bars * 4,
      0.5,
    );

    let custom = cloneAsCustomTheme(original, 'Standard com Piano Roll');
    custom = setThemePianoRollChannel(custom, 'trombone', boneNotes);
    custom = setThemePianoRollChannel(custom, 'bass', bassNotes);

    saveCustomJazzTheme(custom, storage);
    const loaded = loadCustomJazzThemes(storage)[0];

    expect(loaded.pianoRollNotes?.trombone).toHaveLength(1);
    expect(loaded.pianoRollNotes?.trombone?.[0].slideToMidi).toBe(59);
    expect(loaded.pianoRollNotes?.bass).toHaveLength(1);

    // Transposição transpõe notas melódicas mantendo tessitura
    const inD = transposeJazzTheme(loaded, 'D');
    expect(inD.pianoRollNotes?.trombone?.[0].midi).toBe(64); // +2 semitons
    expect(inD.pianoRollNotes?.trombone?.[0].slideToMidi).toBe(61); // +2 semitons

    // Remoção de 4 compassos apara notas além do novo limite (12 comp. = 48 beats)
    const trimmed = removeFourBars(loaded);
    expect(trimmed.bars).toBe(12);
    expect(trimmed.pianoRollNotes?.bass).toHaveLength(0); // nota no beat 56 removida
    expect(trimmed.pianoRollNotes?.trombone).toHaveLength(1); // nota no beat 0.5 preservada

    // Tema original intacto!
    expect(JSON.stringify(original)).toBe(snapshotOriginal);
  });

  it('dá prioridade ao Piano Roll no playback apenas nos canais editados, mantendo swing dinâmico e os demais canais na banda', () => {
    const blues = JAZZ_THEMES[0];
    const { notes: editedTbn } = addPianoRollNote(
      [],
      { channel: 'trombone', midi: 62, startBeat: 0.5, durationBeats: 1, velocity: 100, articulation: 'legato', slideToMidi: 59 },
      blues.bars * 4,
      0.5,
    );
    const withOverride = setThemePianoRollChannel(blues, 'trombone', editedTbn);

    // Apenas trombone tem override; os outros 6 canais seguem tocando pela banda normal
    expect(shouldUsePianoRollForChannel(withOverride, 'trombone')).toBe(true);
    for (const other of BAND_CHANNELS.filter(c => c !== 'trombone')) {
      expect(shouldUsePianoRollForChannel(withOverride, other)).toBe(false);
    }

    const playbackEvs = buildPianoRollPlaybackEvents(withOverride);
    expect(playbackEvs).toHaveLength(1);
    expect(playbackEvs[0].channel).toBe('trombone');
    expect(playbackEvs[0].tick).toBe(PPQ / 2); // beat 0.5 -> contratempo
    expect(playbackEvs[0].slideToMidi).toBe(59);

    // Confirma que swingTick aplica o swing dinâmico do BPM à subdivisão 0.5
    const swing = dynamicSwingRatio(120);
    expect(swingTick(playbackEvs[0].tick, swing, blues.meter)).toBeGreaterThan(PPQ / 2);

    // Confirma que a aba Nível 4 no JazzClub.tsx usa JazzPianoRoll (não mais o placeholder)
    const clubCode = readFileSync(resolve(process.cwd(), 'src/ui/JazzClub.tsx'), 'utf8');
    expect(clubCode).toContain('<JazzPianoRoll');
    expect(clubCode).not.toContain('piano-roll-placeholder');
  });

  it('garante sincronia 1:1 no Nível 4 entre o Piano Roll (incluindo comping sincopado do piano e trompete) e o agendador do jazzEngine', () => {
    const blues = JAZZ_THEMES[0]; // Blues em F (12 comp.)
    const eng = new JazzClubEngine();
    eng.setControlLevel(4);
    // Garante trompete, trombone, sax, piano e bateria ativos (não mutados)
    eng.setBandChannel('trumpet', { mute: false, role: 'BACKGROUND' });
    eng.setBandChannel('trombone', { mute: false, role: 'BACKGROUND' });
    eng.setBandChannel('sax', { mute: false, role: 'BACKGROUND' });
    eng.setBandChannel('keys', { mute: false, role: 'COMP' });
    eng.setBandChannel('drums', { mute: false, role: 'COMP' });

    // Verifica 1:1 tanto no chorus 0 quanto no chorus 1 (Trompete nunca silenciado em chorus ímpar!)
    for (const chorusIdx of [0, 1]) {
      const scheduled = eng.inspectActivePlanEvents(blues, chorusIdx);

      // Piano: o comping sincopado desenhado no Piano Roll bate 1:1 (tick, dur, midi) com o agendado!
      const drawnKeys = getEffectivePianoRollNotes(blues, 'keys');
      const playedKeys = scheduled.filter(e => e.channel === 'keys');
      expect(playedKeys.length).toBe(drawnKeys.length);
      expect(playedKeys.every(e => e.fromPianoRoll)).toBe(true);
      // Confirma que o comping do piano é genuinamente sincopado (durações variadas + ataques em contratempos, não acordes retos)
      expect(new Set(drawnKeys.map(n => n.durationBeats)).size).toBeGreaterThanOrEqual(2);
      expect(drawnKeys.some(n => (n.startBeat % 1) === 0.5)).toBe(true);
      expect(playedKeys.map(e => `${e.tick}:${e.midi}:${e.dur}`)).toEqual(
        drawnKeys.map(n => `${Math.round(n.startBeat * PPQ)}:${n.midi}:${Math.max(Math.round(PPQ * 0.2), Math.round(n.durationBeats * PPQ))}`),
      );

      // Trompete: todas as notas desenhadas no Piano Roll são agendadas na íntegra (zero silenciamento!)
      const drawnTpt = getEffectivePianoRollNotes(blues, 'trumpet');
      const playedTpt = scheduled.filter(e => e.channel === 'trumpet');
      expect(playedTpt.length).toBe(drawnTpt.length);
      expect(playedTpt.length).toBeGreaterThanOrEqual(12);
      expect(playedTpt.map(e => `${e.tick}:${e.midi}`)).toEqual(
        drawnTpt.map(n => `${Math.round(n.startBeat * PPQ)}:${n.midi}`),
      );
    }
  });

  it('reflete imediatamente notas adicionadas/editadas no Piano Roll sem ser ignorada pelo gerador nem silenciada pelo SpotlightEngine', () => {
    const blues = JAZZ_THEMES[0];
    const eng = new JazzClubEngine();
    eng.setControlLevel(4);
    eng.setBandChannel('trumpet', { mute: false, role: 'BACKGROUND' });
    eng.setBandChannel('keys', { mute: false, role: 'COMP' });

    // 1) Adiciona uma nota exclusiva no Trompete (C6 = MIDI 84 no beat 1.25)
    const baseTpt = getEffectivePianoRollNotes(blues, 'trumpet');
    const { notes: withCustomNote } = addPianoRollNote(
      baseTpt,
      { channel: 'trumpet', midi: 84, startBeat: 1.25, durationBeats: 0.5, velocity: 118, articulation: 'accent' },
      blues.bars * 4,
      0.25,
    );
    const updatedTheme = setThemePianoRollChannel(blues, 'trumpet', withCustomNote);
    eng.updateThemeLive(updatedTheme);

    const scheduledAfterAdd = eng.inspectActivePlanEvents(updatedTheme, 0).filter(e => e.channel === 'trumpet');
    expect(scheduledAfterAdd.some(e => e.midi === 84 && e.tick === Math.round(1.25 * PPQ) && e.fromPianoRoll)).toBe(true);
    expect(scheduledAfterAdd.length).toBe(baseTpt.length + 1);

    // 2) Mesmo no Nível 1 (fora do Nível 4), um canal editado mantém prioridade absoluta no playback
    eng.setControlLevel(1);
    const scheduledInL1 = eng.inspectActivePlanEvents(updatedTheme, 0).filter(e => e.channel === 'trumpet');
    expect(scheduledInL1.some(e => e.midi === 84 && e.tick === Math.round(1.25 * PPQ) && e.fromPianoRoll)).toBe(true);

    // 3) Confirma que `onBoundary` no jazzEngine.ts lê a referência viva `this.theme` (sem closure estático)
    const engineCode = readFileSync(resolve(process.cwd(), 'src/audio/jazzEngine.ts'), 'utf8');
    expect(engineCode).toContain('const liveTheme = this.theme ?? theme;');
  });

  it('suporta temas dinâmicos até 64 compassos (MAX_JAZZ_THEME_BARS) no Piano Roll e no agendador sem truncamento', () => {
    let longTheme = JAZZ_THEMES[1]; // 16 comp.
    while (longTheme.bars < MAX_JAZZ_THEME_BARS) {
      longTheme = appendFourBarsWithHarmony(longTheme);
    }
    expect(longTheme.bars).toBe(64);

    // Todos os 7 canais geram notas cobrindo até os últimos compassos (comp. 61..64 -> beats 240..256)
    for (const ch of BAND_CHANNELS) {
      const notes = getEffectivePianoRollNotes(longTheme, ch);
      expect(notes.some(n => n.startBeat >= 60 * 4 && n.startBeat < 64 * 4), `${ch} alcança comp. 61..64`).toBe(true);
    }

    // Inserir nota no compasso 64 (beat 253.5) e confirmar agendamento exato no tick correspondente
    const { notes: editedBass } = addPianoRollNote(
      getEffectivePianoRollNotes(longTheme, 'bass'),
      { channel: 'bass', midi: 43, startBeat: 253.5, durationBeats: 1, velocity: 110, articulation: 'accent' },
      longTheme.bars * 4,
      0.5,
    );
    const withBar64 = setThemePianoRollChannel(longTheme, 'bass', editedBass);

    const eng = new JazzClubEngine();
    eng.setControlLevel(4);
    eng.setBandChannel('bass', { mute: false, role: 'COMP' });
    const bassScheduled = eng.inspectActivePlanEvents(withBar64, 0).filter(e => e.channel === 'bass');
    expect(bassScheduled.some(e => e.midi === 43 && e.tick === Math.round(253.5 * PPQ))).toBe(true);

    // UI do Piano Roll expõe controles +4 / -4 compassos até MAX_JAZZ_THEME_BARS
    const prUiCode = readFileSync(resolve(process.cwd(), 'src/ui/JazzPianoRoll.tsx'), 'utf8');
    expect(prUiCode).toContain('appendFourBarsWithHarmony');
    expect(prUiCode).toContain('MAX_JAZZ_THEME_BARS');
  });
});
