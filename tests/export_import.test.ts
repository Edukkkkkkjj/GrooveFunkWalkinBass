import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JAZZ_THEMES } from '../src/data/jazzClub';
import { createDefaultBandMixer } from '../src/core/instrumentEngine';
import {
  StorageLike,
  appendFourBarsWithHarmony,
  assignSoloWithAccomp,
  cloneAsCustomTheme,
  loadCustomJazzThemes,
  loadFreePracticeMode,
} from '../src/core/jazzCustomThemes';
import { addPianoRollNote, setThemePianoRollChannel } from '../src/core/pianoRoll';
import { loadHumanInstrument } from '../src/core/userProfile';
import {
  EXPORT_APP_ID,
  EXPORT_SCHEMA_VERSION,
  applyExportBundleToStorage,
  applyExportMixerToBandMixer,
  buildFullExportBundle,
  buildMixerProfileBundle,
  buildPianoRollChannelBundle,
  buildSpotlightExportBundle,
  buildThemeExportBundle,
  loadLatencyOffsetMs,
  loadSavedMixerState,
  loadSavedSpotlightConfig,
  mixerStateToExport,
  parseExportBundle,
  serializeExportBundle,
  suggestedExportFilename,
} from '../src/core/exportImport';

function makeMemStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { map.set(k, v); },
  };
}

describe('Exportação e Importação (.json) — Envelope Versionado e Todos os 5 Escopos', () => {
  it('exporta e reimporta um backup completo (scope: full) com temas até 64 comp., mapa de solos, Piano Roll, Passa a Bola, Mixer e Perfil', () => {
    const storage = makeMemStorage();
    const factorySnapshot = JSON.stringify(JAZZ_THEMES);

    // Monta tema customizado de 20 compassos com soloMap, soloAccompMap e pianoRollNotes
    let custom = cloneAsCustomTheme(JAZZ_THEMES[1], 'Standard Compartilhado');
    custom = appendFourBarsWithHarmony(custom); // 20 comp.
    custom = assignSoloWithAccomp(custom, 0, 3, 'trombone', ['drums', 'bass']);
    const { notes: tbnNotes } = addPianoRollNote(
      [],
      { channel: 'trombone', midi: 62, startBeat: 0.5, durationBeats: 1.5, velocity: 96, articulation: 'legato', slideToMidi: 59 },
      custom.bars * 4,
      0.5,
    );
    custom = setThemePianoRollChannel(custom, 'trombone', tbnNotes);

    const mixer = createDefaultBandMixer(false);
    const exportedMixer = mixerStateToExport(mixer, { volume: 0.35, mute: false });
    const bundle = buildFullExportBundle({
      customThemes: [custom],
      spotlightConfig: {
        order: ['student', 'trombone', 'sax', 'drums'],
        barsPerTurn: 8,
        accompMode: 'stop-time',
      },
      mixerState: exportedMixer,
      preferences: {
        instrumentProfile: 'trombone',
        freePracticeMode: true,
        latencyOffsetMs: 28,
      },
      now: new Date('2026-12-20T15:00:00.000Z'),
    });

    expect(bundle.app).toBe(EXPORT_APP_ID);
    expect(bundle.schemaVersion).toBe(EXPORT_SCHEMA_VERSION);
    expect(bundle.scope).toBe('full');
    expect(suggestedExportFilename(bundle)).toBe('groovelab-backup-completo-2026-12-20.json');

    const json = serializeExportBundle(bundle);
    const parsed = parseExportBundle(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;

    const applied = applyExportBundleToStorage(parsed.bundle, { storage, consentStatus: 'granted' });
    expect(applied.importedThemes).toHaveLength(1);
    expect(applied.allCustomThemes).toHaveLength(1);

    const storedThemes = loadCustomJazzThemes(storage);
    expect(storedThemes[0].title).toBe('Standard Compartilhado');
    expect(storedThemes[0].bars).toBe(20);
    expect(storedThemes[0].soloMap?.[0]).toBe('trombone');
    expect(storedThemes[0].soloAccompMap?.[0]).toEqual(['drums', 'bass']);
    expect(storedThemes[0].pianoRollNotes?.trombone?.[0].slideToMidi).toBe(59);

    expect(loadSavedSpotlightConfig(storage)).toEqual({
      order: ['student', 'trombone', 'sax', 'drums'],
      barsPerTurn: 8,
      accompMode: 'stop-time',
    });
    expect(loadSavedMixerState(storage)?.ambience).toEqual({ volume: 0.35, muted: false });
    expect(loadHumanInstrument(storage)).toBe('trombone');
    expect(loadFreePracticeMode(storage)).toBe(true);
    expect(loadLatencyOffsetMs(storage)).toBe(28);

    // Temas originais de fábrica 100% intocados
    expect(JSON.stringify(JAZZ_THEMES)).toBe(factorySnapshot);
  });

  it('exporta e importa escopos individuais (theme, piano_roll, spotlight, mixer_profile) e protege IDs de temas de fábrica', () => {
    const storage = makeMemStorage();

    // 1) theme: exportar um tema original de fábrica gera cópia customizada sem sobrescrever o original
    const themeBundle = buildThemeExportBundle(JAZZ_THEMES[0]);
    expect(themeBundle.scope).toBe('theme');
    expect(themeBundle.payload.customThemes?.[0].id).not.toBe(JAZZ_THEMES[0].id);
    expect(themeBundle.payload.customThemes?.[0].custom).toBe(true);

    // Mesmo se um JSON adulterado tentar importar usando um ID de fábrica ('jazz-blues-f'), o validador cria novo ID!
    const forgedThemeJson = JSON.stringify({
      app: 'groove-lab',
      schemaVersion: 1,
      exportedAt: '2026-12-20T15:00:00.000Z',
      scope: 'theme',
      payload: {
        customThemes: [{ ...JAZZ_THEMES[0], title: 'Meu Blues Editado' }],
      },
    });
    const parsedForged = parseExportBundle(forgedThemeJson);
    expect(parsedForged.ok).toBe(true);
    if (parsedForged.ok) {
      expect(parsedForged.bundle.payload.customThemes?.[0].id).not.toBe('jazz-blues-f');
      expect(parsedForged.warnings.length).toBeGreaterThan(0);
    }

    // 2) piano_roll: sanitiza tessitura MIDI e bloqueio físico de scoop < E4 no Trompete
    const prBundle = buildPianoRollChannelBundle('custom-1', 'trumpet', [
      { id: 'n1', channel: 'trumpet', midi: 50, startBeat: 0.5, durationBeats: 1, velocity: 150, articulation: 'scoop' },
    ]);
    const parsedPr = parseExportBundle(serializeExportBundle(prBundle));
    expect(parsedPr.ok).toBe(true);
    if (parsedPr.ok) {
      const note = parsedPr.bundle.payload.pianoRollChannel!.notes[0];
      expect(note.midi).toBe(60); // clamped para tessitura mínima do Trompete
      expect(note.velocity).toBe(127); // clamped para 1..127
      expect(note.articulation).toBe('normal'); // scoop < E4 (64) normalizado!
    }

    // 3) spotlight
    const spotBundle = buildSpotlightExportBundle({
      order: ['student', 'trumpet', 'bass'],
      barsPerTurn: 4,
      accompMode: 'break',
    });
    const parsedSpot = parseExportBundle(serializeExportBundle(spotBundle));
    expect(parsedSpot.ok).toBe(true);
    if (parsedSpot.ok) {
      const res = applyExportBundleToStorage(parsedSpot.bundle, { storage });
      expect(res.spotlightConfig?.accompMode).toBe('break');
      expect(loadSavedSpotlightConfig(storage)?.order).toEqual(['student', 'trumpet', 'bass']);
    }

    // 4) mixer_profile com clamp de latência (-150..+150) e aplicação ao BandMixerState
    const mpBundle = buildMixerProfileBundle(
      { trumpet: { volume: 0.9, muted: true, pan: -0.4 }, ambience: { volume: 0.2, muted: false } },
      { instrumentProfile: 'sax', freePracticeMode: false, latencyOffsetMs: 420 },
    );
    const parsedMp = parseExportBundle(serializeExportBundle(mpBundle));
    expect(parsedMp.ok).toBe(true);
    if (parsedMp.ok) {
      expect(parsedMp.bundle.payload.preferences?.latencyOffsetMs).toBe(150);
      const { mixer, ambience } = applyExportMixerToBandMixer(
        createDefaultBandMixer(true),
        parsedMp.bundle.payload.mixerState!,
      );
      expect(mixer.trumpet.mute).toBe(true);
      expect(mixer.trumpet.volume).toBeCloseTo(0.9, 2);
      expect(mixer.trumpet.pan).toBeCloseTo(-0.4, 2);
      expect(ambience).toEqual({ volume: 0.2, mute: false });
    }
  });

  it('rejeita JSON malformado, app incompatível, schemaVersion não suportada e payloads inválidos com erro claro', () => {
    expect(parseExportBundle('{not valid json').ok).toBe(false);
    expect(parseExportBundle(JSON.stringify({ app: 'outro-app', schemaVersion: 1, scope: 'full', payload: {} })).ok).toBe(false);
    expect(parseExportBundle(JSON.stringify({ app: 'groove-lab', schemaVersion: 99, scope: 'full', payload: {} })).ok).toBe(false);
    expect(parseExportBundle(JSON.stringify({ app: 'groove-lab', schemaVersion: 1, scope: 'invalido', payload: {} })).ok).toBe(false);
    expect(parseExportBundle(JSON.stringify({ app: 'groove-lab', schemaVersion: 1, scope: 'theme', payload: { customThemes: [] } })).ok).toBe(false);
    expect(parseExportBundle(JSON.stringify({ app: 'groove-lab', schemaVersion: 1, scope: 'piano_roll', payload: {} })).ok).toBe(false);
    expect(parseExportBundle(JSON.stringify({ app: 'groove-lab', schemaVersion: 1, scope: 'spotlight', payload: {} })).ok).toBe(false);
    expect(parseExportBundle(JSON.stringify({ app: 'groove-lab', schemaVersion: 1, scope: 'mixer_profile', payload: {} })).ok).toBe(false);
  });

  it('integra botões de Exportar/Importar (.json) no Clube de Jazz, Piano Roll e Configurações', () => {
    const clubCode = readFileSync(resolve(process.cwd(), 'src/ui/JazzClub.tsx'), 'utf8');
    expect(clubCode).toContain('Exportar fila (.json)');
    expect(clubCode).toContain('Exportar tema (.json)');
    expect(clubCode).toContain('Exportar Mixer (.json)');
    expect(clubCode).toContain('handleImportJsonFile');

    const prCode = readFileSync(resolve(process.cwd(), 'src/ui/JazzPianoRoll.tsx'), 'utf8');
    expect(prCode).toContain('Exportar canal (.json)');

    const pagesCode = readFileSync(resolve(process.cwd(), 'src/ui/pages.tsx'), 'utf8');
    expect(pagesCode).toContain('Exportar Tudo (.json)');
    expect(pagesCode).toContain('Exportar Perfil &amp; Mixer (.json)');
  });
});
