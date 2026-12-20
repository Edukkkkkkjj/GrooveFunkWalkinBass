import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canPersistUiPreference, saveConsentStatus, loadConsentStatus } from '../src/core/userProfile';
import {
  applyExportBundleToStorage,
  buildPianoRollChannelBundle,
} from '../src/core/exportImport';
import { JAZZ_THEMES, JazzTheme } from '../src/data/jazzClub';
import { formatThemeBannerTitle, loadCustomJazzThemes, StorageLike } from '../src/core/jazzCustomThemes';
import {
  effectiveDrumMidiVelocity,
  generateDefaultPianoRollChannel,
  PianoRollNote,
} from '../src/core/pianoRoll';
import { JazzClubEngine } from '../src/audio/jazzEngine';

function makeMemoryStorage(): StorageLike & { store: Record<string, string> } {
  const store: Record<string, string> = {};
  return {
    store,
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      store[k] = v;
    },
  };
}

describe('Auditoria Parte 1 — 10 Achados (Consentimento, Piano Roll Nível 4 e UX Mobile)', () => {
  it('Achado 1 e 2: consentimento denied não permite persistir preferências de UI (tema) e salvar 1 take no JazzRecorder não altera consentimento global', () => {
    const storage = makeMemoryStorage();
    expect(canPersistUiPreference('undecided')).toBe(false);
    expect(canPersistUiPreference('denied')).toBe(false);
    expect(canPersistUiPreference('granted')).toBe(true);

    saveConsentStatus('denied', storage);
    expect(loadConsentStatus(storage)).toBe('denied');

    const recorderSrc = readFileSync(resolve(__dirname, '../src/ui/JazzRecorder.tsx'), 'utf-8');
    // O salvamento manual de 1 take quando denied não deve chamar onRequestConsent()
    const saveBlockStart = recorderSrc.indexOf('async function handleSaveOrRename');
    const saveBlockEnd = recorderSrc.indexOf('async function handleDeleteTake');
    expect(saveBlockStart).toBeGreaterThan(-1);
    const saveBlock = recorderSrc.slice(saveBlockStart, saveBlockEnd);
    expect(saveBlock).not.toContain('onRequestConsent(');

    const appSrc = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf-8');
    expect(appSrc).toContain('canPersistUiPreference(consent)');
  });

  it('Achado 3: importar canal piano_roll via Configurações aplica e persiste as notas no tema correspondente sem mutar fábrica', () => {
    const storage = makeMemoryStorage();
    const factoryBefore = JSON.stringify(JAZZ_THEMES[0]);
    const customNotes: PianoRollNote[] = [
      { id: 't1', channel: 'trumpet', midi: 72, startBeat: 0, durationBeats: 1, velocity: 108, articulation: 'accent' },
      { id: 't2', channel: 'trumpet', midi: 74, startBeat: 2, durationBeats: 1.5, velocity: 96, articulation: 'vib_late' },
    ];
    const bundle = buildPianoRollChannelBundle(JAZZ_THEMES[0].id, 'trumpet', customNotes);

    const summary = applyExportBundleToStorage(bundle, { storage, consentStatus: 'granted' });
    expect(summary.appliedPianoRollTheme).toBeDefined();
    expect(summary.appliedPianoRollTheme!.pianoRollNotes?.trumpet).toHaveLength(2);
    expect(summary.appliedPianoRollTheme!.pianoRollNotes?.trumpet?.[0].midi).toBe(72);

    const persisted = loadCustomJazzThemes(storage);
    expect(persisted).toHaveLength(1);
    expect(persisted[0].pianoRollNotes?.trumpet).toHaveLength(2);
    // Tema de fábrica permanece 100% intacto
    expect(JSON.stringify(JAZZ_THEMES[0])).toBe(factoryBefore);
  });

  it('Achado 4: LH_BASS_FALLBACK (< MIDI 52) permanece ativo no Nível 4 quando o baixo virtual está mutado e o usuário não toca baixo/cello', () => {
    const engine = new JazzClubEngine();
    engine.setControlLevel(4);
    engine.applyHumanInstrument('trumpet');
    // Muta baixo virtual para acionar o LH_BASS_FALLBACK
    engine.setBandChannel('bass', { mute: true });
    expect(engine.getInstrumentConfig().lhBassFallback).toBe(true);

    const inspected = engine.inspectActivePlanEvents(JAZZ_THEMES[0]);
    const lhEvents = inspected.filter(e => e.channel === 'keys' && !e.fromPianoRoll);
    expect(lhEvents.length).toBeGreaterThan(0);
    for (const ev of lhEvents) {
      expect(ev.midi).toBeLessThan(52);
    }
  });

  it('Achado 5: articulações accent e ghost na bateria escalam efetivamente o velocity sem mover slider', () => {
    expect(effectiveDrumMidiVelocity(90, 'normal')).toBe(90);
    expect(effectiveDrumMidiVelocity(90, 'accent')).toBe(113); // 90 * 1.25 = 112.5 -> 113
    expect(effectiveDrumMidiVelocity(120, 'accent')).toBe(127); // teto 127
    expect(effectiveDrumMidiVelocity(90, 'ghost')).toBe(41); // 90 * 0.45 = 40.5 -> 41
    expect(effectiveDrumMidiVelocity(30, 'ghost')).toBe(20); // piso 20
  });

  it('Achado 6: temas Gospel no Piano Roll materializam padrões Gospel (e não Jazz)', () => {
    const gospelTheme: JazzTheme = {
      ...JAZZ_THEMES[0],
      id: 'gospel-test',
      title: 'Gospel Worship Test',
      style: 'gospel',
    };
    const jazzTheme: JazzTheme = {
      ...JAZZ_THEMES[0],
      id: 'jazz-test',
      style: 'jazz',
    };
    const gospelDrums = generateDefaultPianoRollChannel(gospelTheme, 'drums');
    const jazzDrums = generateDefaultPianoRollChannel(jazzTheme, 'drums');
    const gospelKeys = generateDefaultPianoRollChannel(gospelTheme, 'keys');
    const jazzKeys = generateDefaultPianoRollChannel(jazzTheme, 'keys');

    expect(gospelDrums.length).toBeGreaterThan(0);
    expect(gospelKeys.length).toBeGreaterThan(0);
    // Assinatura rítmica distinta entre Gospel e Jazz
    expect(JSON.stringify(gospelDrums.slice(0, 12))).not.toBe(JSON.stringify(jazzDrums.slice(0, 12)));
    expect(JSON.stringify(gospelKeys.slice(0, 12))).not.toBe(JSON.stringify(jazzKeys.slice(0, 12)));
  });

  it('Achado 7, 8 e 9: CSS .jazz-sticky-bar fica abaixo do nav, Piano Roll distingue toque (< 8 px) e possui Seguir cursor', () => {
    const css = readFileSync(resolve(__dirname, '../src/styles.css'), 'utf-8');
    const navZ = /nav\s*\{[\s\S]*?z-index:\s*(\d+)/.exec(css);
    const stickyZ = /\.jazz-sticky-bar\s*\{[\s\S]*?z-index:\s*(\d+)/.exec(css);
    expect(navZ).not.toBeNull();
    expect(stickyZ).not.toBeNull();
    expect(Number(navZ![1])).toBeGreaterThan(Number(stickyZ![1]));
    expect(css).toContain('top: calc(var(--sticky-offset');

    const prSrc = readFileSync(resolve(__dirname, '../src/ui/JazzPianoRoll.tsx'), 'utf-8');
    expect(prSrc).toContain('pendingTapRef');
    expect(prSrc).toContain('8');
    expect(prSrc).toContain('Seguir cursor');
    expect(prSrc).toContain('followPlayhead');
  });

  it('Achado 10: título do tema transposto é inequívoco (sem duplicar tonalidade ambígua)', () => {
    const bluesF = JAZZ_THEMES.find(t => t.id === 'jazz-blues-f')!;
    expect(formatThemeBannerTitle(bluesF, 'F')).toBe(bluesF.title);

    const transposed = { ...bluesF, key: 'Bb' };
    const title = formatThemeBannerTitle(transposed, 'F');
    expect(title).toContain('Tom: Bb');
    expect(title).toContain('original: F');
    expect(title).not.toContain('em F (Bb)');
  });
});
