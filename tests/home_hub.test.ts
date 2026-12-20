import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { HumanInstrument } from '../src/core/arrangementEngine';
import type { StorageLike } from '../src/core/jazzCustomThemes';
import {
  INSTRUMENT_PROFILES,
  LAST_LESSON_STORAGE_KEY,
  LastLessonSessionStore,
  hubModulesForProfile,
  loadLastLessonId,
  resetLastLessonSession,
  resolveResumeLessonId,
  saveHumanInstrument,
  saveLastLessonId,
  syncLastLessonOnConsentGrant,
  visibleMoreTabsForProfile,
  visibleTabsForProfile,
} from '../src/core/userProfile';
import { ALL } from '../src/learn/curriculum';
import { HomeHub } from '../src/ui/HomeHub';

function makeMemoryStorage(): StorageLike & { store: Record<string, string>; setCalls: number } {
  const store: Record<string, string> = {};
  const api = {
    store,
    setCalls: 0,
    getItem: (k: string) => (k in store ? store[k] : null),
    setItem: (k: string, v: string) => {
      api.setCalls += 1;
      store[k] = v;
    },
  };
  return api;
}

describe('Hub "Início" Inteligente por Instrumento — Matriz dos 9 Perfis', () => {
  it('retorna os módulos exatos e sincroniza a barra superior para cada um dos 9 instrumentos', () => {
    expect(INSTRUMENT_PROFILES).toHaveLength(9);

    const expectedModules: Record<HumanInstrument, string[]> = {
      cello: ['Aprender', 'Praticar', 'Laboratório', 'Canto', 'Ritmos', 'Clube de Jazz'],
      bass: ['Clube de Jazz', 'Laboratório', 'Praticar', 'Ritmos'],
      voice: ['Canto', 'Clube de Jazz', 'Ritmos'],
      drums: ['Clube de Jazz', 'Ritmos'],
      trumpet: ['Clube de Jazz', 'Laboratório', 'Ritmos'],
      trombone: ['Clube de Jazz', 'Laboratório', 'Ritmos'],
      sax: ['Clube de Jazz', 'Laboratório', 'Ritmos'],
      keys: ['Clube de Jazz', 'Laboratório', 'Ritmos'],
      guitar: ['Clube de Jazz', 'Laboratório', 'Ritmos'],
    };

    for (const [inst, expected] of Object.entries(expectedModules) as [HumanInstrument, string[]][]) {
      const mods = hubModulesForProfile(inst);
      expect(mods.map(m => m.tab), `módulos de ${inst}`).toEqual(expected);

      // Barra superior sincronizada: sempre inclui Início + os módulos do instrumento
      expect(visibleTabsForProfile(inst, false), `abas de ${inst}`).toEqual(['Início', ...expected]);

      // Modo Treino Livre mantém foco exclusivo no Clube de Jazz para todos os perfis
      expect(visibleTabsForProfile(inst, true), `treino livre de ${inst}`).toEqual(['Clube de Jazz']);
    }

    // Destaques esperados
    expect(hubModulesForProfile('voice').find(m => m.tab === 'Canto')?.featured).toBe(true);
    expect(hubModulesForProfile('trumpet').find(m => m.tab === 'Clube de Jazz')?.featured).toBe(true);
    expect(hubModulesForProfile('cello').find(m => m.tab === 'Aprender')?.supportsResumeLesson).toBe(true);

    // Telas exclusivas de violoncelo não vazam para outros perfis
    expect(visibleMoreTabsForProfile('cello')).toContain('Técnica');
    for (const nonCello of ['bass', 'trumpet', 'trombone', 'sax', 'drums', 'keys', 'guitar', 'voice'] as HumanInstrument[]) {
      expect(visibleMoreTabsForProfile(nonCello)).not.toContain('Técnica');
      expect(hubModulesForProfile(nonCello).map(m => m.tab)).not.toContain('Aprender');
    }
  });

  it('renderiza HomeHub com seletor visual dos 9 instrumentos e filtra cartões por instrumento sem jogar na Aula 1.1', () => {
    const noop = () => {};

    // Violoncelo com última lição salva "3.2"
    const celloHtml = renderToStaticMarkup(
      createElement(HomeHub, {
        humanInstrument: 'cello',
        onChangeInstrument: noop,
        onNavigate: noop,
        onResumeLesson: noop,
        lastLessonId: '3.2',
        doneLessonIds: ['1.1', '1.2'],
      }),
    );
    expect(celloHtml).toContain('O que você toca?');
    expect(celloHtml).toContain('data-instrument="cello"');
    expect(celloHtml).toContain('data-instrument="bass"');
    expect(celloHtml).toContain('data-instrument="voice"');
    expect(celloHtml).toContain('data-instrument="drums"');
    expect(celloHtml).toContain('data-instrument="trumpet"');
    expect(celloHtml).toContain('data-hub-module="Aprender"');
    expect(celloHtml).toContain('data-hub-module="Clube de Jazz"');
    // Atalho aponta para a última lição 3.2 (e não para a Aula 1.1)
    expect(celloHtml).toContain('data-hub-resume="3.2"');
    expect(celloHtml).toContain('Continuar lição');
    expect(celloHtml).not.toContain('data-hub-resume="1.1"');

    // Contrabaixo: vê Clube de Jazz, Laboratório, Praticar e Ritmos (sem Aprender / Canto)
    const bassHtml = renderToStaticMarkup(
      createElement(HomeHub, {
        humanInstrument: 'bass',
        onChangeInstrument: noop,
        onNavigate: noop,
        onResumeLesson: noop,
        lastLessonId: null,
        doneLessonIds: [],
      }),
    );
    expect(bassHtml).toContain('data-hub-module="Clube de Jazz"');
    expect(bassHtml).toContain('data-hub-module="Laboratório"');
    expect(bassHtml).toContain('data-hub-module="Praticar"');
    expect(bassHtml).toContain('data-hub-module="Ritmos"');
    expect(bassHtml).not.toContain('data-hub-module="Aprender"');
    expect(bassHtml).not.toContain('data-hub-module="Canto"');

    // Voz: vê Canto em destaque, Clube de Jazz e Ritmos
    const voiceHtml = renderToStaticMarkup(
      createElement(HomeHub, {
        humanInstrument: 'voice',
        onChangeInstrument: noop,
        onNavigate: noop,
        onResumeLesson: noop,
        lastLessonId: null,
        doneLessonIds: [],
      }),
    );
    expect(voiceHtml).toContain('data-hub-module="Canto"');
    expect(voiceHtml).toContain('data-hub-module="Clube de Jazz"');
    expect(voiceHtml).toContain('data-hub-module="Ritmos"');
    expect(voiceHtml).not.toContain('data-hub-module="Laboratório"');

    // Bateria: apenas Clube de Jazz e Ritmos
    const drumsHtml = renderToStaticMarkup(
      createElement(HomeHub, {
        humanInstrument: 'drums',
        onChangeInstrument: noop,
        onNavigate: noop,
        onResumeLesson: noop,
        lastLessonId: null,
        doneLessonIds: [],
      }),
    );
    expect(drumsHtml).toContain('data-hub-module="Clube de Jazz"');
    expect(drumsHtml).toContain('data-hub-module="Ritmos"');
    expect(drumsHtml).not.toContain('data-hub-module="Laboratório"');
    expect(drumsHtml).not.toContain('data-hub-module="Praticar"');

    // Trompete (sopro): Clube de Jazz, Laboratório e Ritmos
    const trumpetHtml = renderToStaticMarkup(
      createElement(HomeHub, {
        humanInstrument: 'trumpet',
        onChangeInstrument: noop,
        onNavigate: noop,
        onResumeLesson: noop,
        lastLessonId: null,
        doneLessonIds: [],
      }),
    );
    expect(trumpetHtml).toContain('data-hub-module="Clube de Jazz"');
    expect(trumpetHtml).toContain('data-hub-module="Laboratório"');
    expect(trumpetHtml).toContain('data-hub-module="Ritmos"');
    expect(trumpetHtml).not.toContain('data-hub-module="Aprender"');
  });

  it('persiste última lição ("Continuar de onde parei") respeitando consentimento local (localStorage só quando granted)', () => {
    const allIds = ALL.map(l => l.id);

    // Consentimento denied: nunca grava em localStorage, mantém em memória na sessão
    const deniedStorage = makeMemoryStorage();
    const deniedSession: LastLessonSessionStore = { lessonId: null };
    expect(saveLastLessonId('4.2', 'denied', deniedStorage, deniedSession)).toBe(false);
    expect(deniedStorage.setCalls).toBe(0);
    expect(deniedStorage.store[LAST_LESSON_STORAGE_KEY]).toBeUndefined();
    expect(loadLastLessonId('denied', deniedStorage, deniedSession)).toBe('4.2');

    // Consentimento undecided (pendente): também não grava em localStorage
    const pendingStorage = makeMemoryStorage();
    const pendingSession: LastLessonSessionStore = { lessonId: null };
    expect(saveLastLessonId('6.1', 'undecided', pendingStorage, pendingSession)).toBe(false);
    expect(saveHumanInstrument('bass', 'undecided', pendingStorage)).toBe(false);
    expect(pendingStorage.setCalls).toBe(0);
    expect(loadLastLessonId('undecided', pendingStorage, pendingSession)).toBe('6.1');

    // Ao conceder consentimento depois na mesma sessão, sincroniza no localStorage
    expect(syncLastLessonOnConsentGrant('granted', pendingStorage, pendingSession)).toBe(true);
    expect(pendingStorage.store[LAST_LESSON_STORAGE_KEY]).toBe('"6.1"');

    // Consentimento granted: persiste e sobrevive a reload (sessão limpa)
    const grantedStorage = makeMemoryStorage();
    const grantedSession: LastLessonSessionStore = { lessonId: null };
    expect(saveLastLessonId('5.3', 'granted', grantedStorage, grantedSession)).toBe(true);
    expect(grantedStorage.store[LAST_LESSON_STORAGE_KEY]).toBe('"5.3"');

    resetLastLessonSession(grantedSession);
    expect(grantedSession.lessonId).toBeNull();
    const reloaded = loadLastLessonId('granted', grantedStorage, grantedSession);
    expect(reloaded).toBe('5.3');

    // resolveResumeLessonId prioriza a última lição válida e faz fallback para próxima pendente se nula/inválida
    expect(resolveResumeLessonId({ lastLessonId: reloaded, allLessonIds: allIds, fallbackNextId: '1.1' })).toBe('5.3');
    expect(resolveResumeLessonId({ lastLessonId: null, allLessonIds: allIds, fallbackNextId: '2.1' })).toBe('2.1');
    expect(resolveResumeLessonId({ lastLessonId: 'inexistente', allLessonIds: allIds, fallbackNextId: '1.3' })).toBe('1.3');
  });

  it('roteia o botão "Início" e a abertura inicial em App.tsx para HomeHub (e não para a Aula 1.1)', () => {
    const appSrc = readFileSync(resolve(__dirname, '../src/App.tsx'), 'utf-8');
    const learnPagesSrc = readFileSync(resolve(__dirname, '../src/learn/pages.tsx'), 'utf-8');

    // Abertura inicial: abre Início (ou Clube de Jazz apenas quando Treino Livre está marcado)
    expect(appSrc).toContain("loadFreePracticeMode() ? 'Clube de Jazz' : 'Início'");
    // Aba Início renderiza HomeHub (nunca <Home ... />)
    expect(appSrc).toContain("{tab === 'Início' && (");
    expect(appSrc).toContain('<HomeHub');
    expect(appSrc).not.toContain('<Home ');

    // Trail retoma lastLessonId em vez de resetar para a Aula 1.1
    expect(appSrc).toContain('lastLessonId={lastLessonId}');
    expect(appSrc).toContain('onOpenLesson={handleOpenLesson}');
    expect(learnPagesSrc).toContain('initial ?? (skipAutoResume ? null : lastLessonId ?? null)');
  });
});
