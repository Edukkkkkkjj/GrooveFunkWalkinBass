import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StorageLike } from '../src/core/jazzCustomThemes';
import {
  JAZZ_TOUR_STEPS,
  JAZZ_TOUR_STORAGE_KEY,
  TourSessionStore,
  computeTourLayout,
  createInitialTourState,
  hasSeenJazzTour,
  markJazzTourSeen,
  needsScrollIntoView,
  reduceJazzTour,
  resetJazzTourSession,
  shouldAutoOpenJazzTour,
  syncJazzTourSeenOnConsentGrant,
  tourActionFromKey,
} from '../src/core/jazzTour';
import { JazzClubTour } from '../src/ui/JazzClubTour';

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

describe('Tour Interativo com Spotlight no Clube de Jazz', () => {
  it('abre automaticamente na primeira visita e não reabre após concluir ou pular', () => {
    const storage = makeMemoryStorage();
    const session: TourSessionStore = { seen: false };

    // 1ª visita com consentimento granted: deve abrir automaticamente no passo 0
    expect(shouldAutoOpenJazzTour('granted', storage, session)).toBe(true);
    let state = createInitialTourState(shouldAutoOpenJazzTour('granted', storage, session));
    expect(state.open).toBe(true);
    expect(state.stepIndex).toBe(0);

    // Concluir o tour fecha e marca como visto no localStorage
    state = reduceJazzTour(state, { type: 'finish' });
    const persisted = markJazzTourSeen('granted', storage, session);
    expect(state.open).toBe(false);
    expect(persisted).toBe(true);
    expect(storage.store[JAZZ_TOUR_STORAGE_KEY]).toBe('true');

    // Na mesma sessão: não reabre automaticamente
    expect(shouldAutoOpenJazzTour('granted', storage, session)).toBe(false);

    // Em nova sessão (reload simulado com memória limpa): continua sem reabrir
    resetJazzTourSession(session);
    expect(session.seen).toBe(false);
    expect(hasSeenJazzTour('granted', storage, session)).toBe(true);
    expect(shouldAutoOpenJazzTour('granted', storage, session)).toBe(false);

    // Pular tour também marca como visto e evita reabertura
    const storageSkip = makeMemoryStorage();
    const sessionSkip: TourSessionStore = { seen: false };
    let skipState = createInitialTourState(shouldAutoOpenJazzTour('granted', storageSkip, sessionSkip));
    expect(skipState.open).toBe(true);
    skipState = reduceJazzTour(skipState, { type: 'skip' });
    markJazzTourSeen('granted', storageSkip, sessionSkip);
    expect(skipState.open).toBe(false);
    expect(shouldAutoOpenJazzTour('granted', storageSkip, sessionSkip)).toBe(false);
  });

  it('respeita estritamente o consentimento local: não grava em localStorage quando denied ou undecided', () => {
    // Consentimento denied: nunca toca no localStorage, mas mantém visto em memória na sessão atual
    const deniedStorage = makeMemoryStorage();
    const deniedSession: TourSessionStore = { seen: false };
    expect(shouldAutoOpenJazzTour('denied', deniedStorage, deniedSession)).toBe(true);

    const wroteDenied = markJazzTourSeen('denied', deniedStorage, deniedSession);
    expect(wroteDenied).toBe(false);
    expect(deniedStorage.setCalls).toBe(0);
    expect(deniedStorage.store[JAZZ_TOUR_STORAGE_KEY]).toBeUndefined();
    // Na mesma sessão não reabre
    expect(shouldAutoOpenJazzTour('denied', deniedStorage, deniedSession)).toBe(false);

    // Consentimento undecided (pendente): também não grava em localStorage
    const pendingStorage = makeMemoryStorage();
    const pendingSession: TourSessionStore = { seen: false };
    const wrotePending = markJazzTourSeen('undecided', pendingStorage, pendingSession);
    expect(wrotePending).toBe(false);
    expect(pendingStorage.setCalls).toBe(0);
    expect(pendingStorage.store[JAZZ_TOUR_STORAGE_KEY]).toBeUndefined();
    expect(shouldAutoOpenJazzTour('undecided', pendingStorage, pendingSession)).toBe(false);

    // Se o usuário depois conceder consentimento na mesma sessão, sincroniza a flag
    expect(syncJazzTourSeenOnConsentGrant('granted', pendingStorage, pendingSession)).toBe(true);
    expect(pendingStorage.store[JAZZ_TOUR_STORAGE_KEY]).toBe('true');

    // Se o usuário recusar depois, continua sem gravar nada
    const recStorage = makeMemoryStorage();
    const recSession: TourSessionStore = { seen: true };
    expect(syncJazzTourSeenOnConsentGrant('denied', recStorage, recSession)).toBe(false);
    expect(recStorage.setCalls).toBe(0);
  });

  it('permite reabertura manual (? Dica / Tour) e navegação completa entre todos os 7 passos (botões e teclado ← / → / Esc)', () => {
    const storage = makeMemoryStorage();
    const session: TourSessionStore = { seen: true };
    markJazzTourSeen('granted', storage, session);

    // Começa fechado pois já foi visto
    let state = createInitialTourState(shouldAutoOpenJazzTour('granted', storage, session), JAZZ_TOUR_STEPS.length);
    expect(state.open).toBe(false);

    // Reabertura manual pelo botão "? Dica / Tour" volta ao passo 1 (índice 0)
    state = reduceJazzTour(state, { type: 'open', stepIndex: 0 });
    expect(state.open).toBe(true);
    expect(state.stepIndex).toBe(0);

    // Anterior no primeiro passo mantém em 0
    state = reduceJazzTour(state, tourActionFromKey('ArrowLeft')!);
    expect(state.stepIndex).toBe(0);

    // Avança passo a passo por todos os 7 passos com seta →
    for (let expected = 1; expected < JAZZ_TOUR_STEPS.length; expected++) {
      const action = tourActionFromKey('ArrowRight');
      expect(action).toEqual({ type: 'next' });
      state = reduceJazzTour(state, action!);
      expect(state.stepIndex).toBe(expected);
      expect(state.open).toBe(true);
    }

    // Seta → no último passo não estoura o limite
    state = reduceJazzTour(state, tourActionFromKey('ArrowRight')!);
    expect(state.stepIndex).toBe(JAZZ_TOUR_STEPS.length - 1);

    // Volta um passo com seta ←
    state = reduceJazzTour(state, tourActionFromKey('ArrowLeft')!);
    expect(state.stepIndex).toBe(JAZZ_TOUR_STEPS.length - 2);

    // Fecha com tecla Esc
    const escAction = tourActionFromKey('Escape');
    expect(escAction).toEqual({ type: 'skip' });
    state = reduceJazzTour(state, escAction!);
    expect(state.open).toBe(false);

    // Teclas irrelevantes não disparam ação
    expect(tourActionFromKey('KeyA')).toBeNull();
  });

  it('renderiza JazzClubTour corretamente em cada etapa (1/7, último passo com Concluir e fechado)', () => {
    const noop = () => {};

    // Fechado: não renderiza nada
    const closedHtml = renderToStaticMarkup(
      createElement(JazzClubTour, {
        open: false,
        stepIndex: 0,
        onStepChange: noop,
        onFinish: noop,
        onSkip: noop,
      }),
    );
    expect(closedHtml).toBe('');

    // Primeiro passo: contador 1 / 7, Anterior desabilitado, Próximo e Pular tour
    const firstHtml = renderToStaticMarkup(
      createElement(JazzClubTour, {
        open: true,
        stepIndex: 0,
        onStepChange: noop,
        onFinish: noop,
        onSkip: noop,
      }),
    );
    expect(firstHtml).toContain('1 / 7');
    expect(firstHtml).toContain('Barra de Transporte');
    expect(firstHtml).toContain('Quando usar:');
    expect(firstHtml).toContain('Anterior');
    expect(firstHtml).toContain('disabled=""');
    expect(firstHtml).toContain('Próximo');
    expect(firstHtml).toContain('Pular tour');

    // Último passo: contador 7 / 7 e botão Concluir
    const lastHtml = renderToStaticMarkup(
      createElement(JazzClubTour, {
        open: true,
        stepIndex: JAZZ_TOUR_STEPS.length - 1,
        onStepChange: noop,
        onFinish: noop,
        onSkip: noop,
      }),
    );
    expect(lastHtml).toContain('7 / 7');
    expect(lastHtml).toContain('Gravador de Sessão');
    expect(lastHtml).toContain('Concluir');
    expect(lastHtml).not.toContain('>Próximo<');
  });

  it('posiciona spotlight e cartão sem vazar no desktop (1280×800), mobile (390×844) e sem quebrar se o alvo não estiver montado', () => {
    // Desktop: elemento no topo -> cartão posicionado abaixo dentro da tela
    const desk = computeTourLayout(
      { top: 80, left: 100, width: 880, height: 54 },
      { width: 1280, height: 800 },
      { width: 368, height: 260 },
    );
    expect(desk.spotlight).not.toBeNull();
    expect(desk.placement).toBe('below');
    expect(desk.card.left).toBeGreaterThanOrEqual(14);
    expect(desk.card.left + desk.card.width).toBeLessThanOrEqual(1280 - 14);
    expect(desk.card.top).toBeGreaterThanOrEqual(desk.spotlight!.top + desk.spotlight!.height);

    // Mobile 390×844: elemento no rodapé -> cartão posicionado acima e dentro de 390 px
    const mob = computeTourLayout(
      { top: 680, left: 12, width: 366, height: 110 },
      { width: 390, height: 844 },
      { width: 368, height: 260 },
    );
    expect(mob.spotlight).not.toBeNull();
    expect(mob.placement).toBe('above');
    expect(mob.card.left).toBeGreaterThanOrEqual(10);
    expect(mob.card.left + mob.card.width).toBeLessThanOrEqual(380);
    expect(mob.card.top).toBeGreaterThanOrEqual(10);

    // Elemento muito alto (ex.: Mesa de Som aberta no mobile): recorte limitado e cartão visível na tela
    const tall = computeTourLayout(
      { top: 40, left: 12, width: 366, height: 950 },
      { width: 390, height: 844 },
      { width: 368, height: 260 },
    );
    expect(tall.spotlight).not.toBeNull();
    expect(tall.spotlight!.height).toBeLessThanOrEqual(Math.round(844 * 0.46));
    expect(tall.card.top + 260).toBeLessThanOrEqual(844);

    // Alvo ausente/desmontado: fallback centralizado sem quebrar
    const missing = computeTourLayout(null, { width: 390, height: 844 });
    expect(missing.spotlight).toBeNull();
    expect(missing.placement).toBe('center');
    expect(missing.card.left).toBeGreaterThanOrEqual(10);
    expect(missing.card.top).toBeGreaterThanOrEqual(10);

    // Detecção de scrollIntoView para elemento fora da viewport
    expect(needsScrollIntoView({ top: 920, left: 20, width: 300, height: 80 }, { width: 390, height: 844 })).toBe(true);
    expect(needsScrollIntoView({ top: 220, left: 20, width: 300, height: 80 }, { width: 390, height: 844 })).toBe(false);
  });

  it('garante que todos os 7 passos possuem data-tour real em JazzClub/JazzRecorder, botão ? Dica / Tour e CSS do spotlight', () => {
    expect(JAZZ_TOUR_STEPS).toHaveLength(7);

    const jazzClubSrc = readFileSync(resolve(__dirname, '../src/ui/JazzClub.tsx'), 'utf-8');
    const jazzRecorderSrc = readFileSync(resolve(__dirname, '../src/ui/JazzRecorder.tsx'), 'utf-8');
    const css = readFileSync(resolve(__dirname, '../src/styles.css'), 'utf-8');

    // Botão discreto e fixo no topo do Clube de Jazz
    expect(jazzClubSrc).toContain('? Dica / Tour');
    expect(jazzClubSrc).toContain('className="jazz-tour-trigger"');

    // Todos os data-tour referenciados pelos 7 passos existem nos componentes reais
    expect(jazzClubSrc).toContain('data-tour="transport"');
    expect(jazzClubSrc).toContain('data-tour={`level-${lvl}`}');
    expect(jazzClubSrc).toContain('data-tour="mixer"');
    expect(jazzRecorderSrc).toContain('data-tour="recorder"');

    // Estilo do recorte spotlight conforme especificação
    expect(css).toContain('0 0 0 9999px rgba(0, 0, 0, 0.68)');
    expect(css).toContain('.jazz-tour-spotlight');
    expect(css).toContain('.jazz-tour-card');

    // Roteiro cobre os estilos musicais e recursos-chave
    const combinedText = JAZZ_TOUR_STEPS.map(s => `${s.title} ${s.description} ${s.whenToUse}`).join(' ');
    expect(combinedText).toContain('90–120 BPM');
    expect(combinedText).toContain('140–190 BPM');
    expect(combinedText).toContain('Trading Fours');
    expect(combinedText).toContain('8 presets');
    expect(combinedText).toContain('64 compassos');
    expect(combinedText).toContain('Slide');
    expect(combinedText).toContain('Ghost');
    expect(combinedText).toContain('Accent');
    expect(combinedText).toContain('Seguir cursor');
    expect(combinedText).toContain('WAV');
    expect(combinedText).toContain('.json');
  });
});
