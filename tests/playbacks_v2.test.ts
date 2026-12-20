import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  MediaElementLike,
  MediaPlaybackController,
  PlaybackMetadataV2,
  PlaybackStatus,
  getActiveMultiMeasureRest,
  resolveLibraryUrl,
  validatePlaybackV2,
} from '../src/core/playbackV2';
import { buildRecordingAlignment } from '../src/core/project';
import { MultiMeasureRestBanner } from '../src/ui/MultiMeasureRestBanner';

interface FakeAudio extends MediaElementLike {
  emit(type: string): void;
  pauseCalls: number;
  playCalls: number;
  loadCalls: number;
  setPlayImpl(fn: () => Promise<void> | void): void;
}

function createFakeAudio(opts: {
  readyState?: number;
  duration?: number;
  errorCode?: number | null;
  asyncSeek?: boolean;
} = {}): FakeAudio {
  const listeners = new Map<string, Set<() => void>>();
  let playImpl: () => Promise<void> | void = () => Promise.resolve();
  let _currentTime = 0;

  const audio: FakeAudio = {
    src: 'https://example.com/library/playbacks/test.mp3',
    get currentTime() {
      return _currentTime;
    },
    set currentTime(v: number) {
      _currentTime = v;
      if (opts.asyncSeek) {
        audio.seeking = true;
      }
    },
    duration: opts.duration ?? 120,
    paused: true,
    ended: false,
    seeking: false,
    readyState: opts.readyState ?? 0,
    networkState: 0,
    playbackRate: 1,
    error: opts.errorCode ? { code: opts.errorCode } : null,
    pauseCalls: 0,
    playCalls: 0,
    loadCalls: 0,
    setPlayImpl(fn) {
      playImpl = fn;
    },
    play() {
      audio.playCalls += 1;
      const res = playImpl();
      return Promise.resolve(res).then(() => {
        if (!audio.error) audio.paused = false;
      });
    },
    pause() {
      audio.pauseCalls += 1;
      audio.paused = true;
    },
    load() {
      audio.loadCalls += 1;
    },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    emit(type) {
      for (const fn of [...(listeners.get(type) ?? [])]) fn();
    },
  };
  return audio;
}

describe('Playbacks v2 — Máquina de Estados Segura do Player (Zero Travamento)', () => {
  it('reverte para error e nunca fica preso em playing quando áudio retorna 404 (MediaError 4) ou play() rejeita com NotSupportedError', async () => {
    const states: PlaybackStatus[] = [];
    const ctrl = new MediaPlaybackController();
    ctrl.onStatusChange = st => states.push(st);

    // Caso 1: MediaError code 4 (HTTP 404)
    const audio404 = createFakeAudio({ readyState: 0, errorCode: 4 });
    ctrl.attach(audio404);
    const res404 = await ctrl.startAt(0.07);
    expect(res404.ok).toBe(false);
    expect(ctrl.status).toBe('error');
    expect(ctrl.errorMessage).toContain('404');
    expect(states).not.toContain('playing');

    // Caso 2: readyState ok, mas play() rejeita com NotSupportedError
    const audioReject = createFakeAudio({ readyState: 4 });
    audioReject.setPlayImpl(() => Promise.reject(Object.assign(new Error('no supported sources'), { name: 'NotSupportedError' })));
    ctrl.attach(audioReject);
    const resRej = await ctrl.startAt(0.6);
    expect(resRej.ok).toBe(false);
    expect(ctrl.status).toBe('error');
    expect(ctrl.errorMessage).toContain('404');
    expect(audioReject.pauseCalls).toBeGreaterThanOrEqual(1);
    expect(audioReject.paused).toBe(true);
  });

  it('aguarda canplay e seeked antes de entrar em playing, suporta cancelamento em loading e erro mid-playback', async () => {
    const audio = createFakeAudio({ readyState: 0, duration: 175.2, asyncSeek: true });
    const ctrl = new MediaPlaybackController();
    const seen: PlaybackStatus[] = [];
    ctrl.onStatusChange = st => seen.push(st);
    ctrl.attach(audio);

    const startPromise = ctrl.startAt(0.6);
    // Enquanto carrega, permanece em loading e ainda não chamou play()
    expect(ctrl.status).toBe('loading');
    expect(audio.playCalls).toBe(0);

    // Dispara canplay -> faz seek para 0.6 -> dispara seeked
    audio.readyState = 4;
    audio.emit('canplay');
    await new Promise(r => setTimeout(r, 15));
    expect(audio.currentTime).toBeCloseTo(0.6, 3);
    audio.seeking = false;
    audio.emit('seeked');

    const res = await startPromise;
    expect(res.ok).toBe(true);
    expect(ctrl.status).toBe('playing');
    expect(audio.paused).toBe(false);
    expect(seen).toContain('loading');
    expect(seen.at(-1)).toBe('playing');

    // Erro em tempo real durante a execução reverte imediatamente para error e pausa
    audio.error = { code: 2 };
    audio.emit('error');
    expect(ctrl.status).toBe('error');
    expect(audio.paused).toBe(true);

    // Cancelamento durante loading (ex.: usuário clicou Pausar antes do canplay) não gera race condition
    const slowAudio = createFakeAudio({ readyState: 0 });
    ctrl.attach(slowAudio);
    const pending = ctrl.startAt(6.857);
    expect(ctrl.status).toBe('loading');
    ctrl.pause();
    expect(ctrl.status).toBe('paused');
    slowAudio.readyState = 4;
    slowAudio.emit('canplay');
    const cancelled = await pending;
    expect(cancelled.ok).toBe(false);
    if (!cancelled.ok) expect(cancelled.cancelled).toBe(true);
    expect(slowAudio.playCalls).toBe(0);
    expect(ctrl.status).toBe('paused');
  });

  it('resolve URLs de library/ corretamente tanto localmente (/) quanto no GitHub Pages (/GrooveFunkWalkinBass/)', () => {
    expect(resolveLibraryUrl('/', 'playbacks/funk/ccmixter-57029-sem-baixo.mp3'))
      .toBe('/library/playbacks/funk/ccmixter-57029-sem-baixo.mp3');
    expect(resolveLibraryUrl('/GrooveFunkWalkinBass/', 'playbacks/soul-rnb/ccmixter-30769-sem-baixo.mp3'))
      .toBe('/GrooveFunkWalkinBass/library/playbacks/soul-rnb/ccmixter-30769-sem-baixo.mp3');
    expect(resolveLibraryUrl('/GrooveFunkWalkinBass', '/library/metadata/catalog.json'))
      .toBe('/GrooveFunkWalkinBass/library/metadata/catalog.json');
  });
});

describe('Playbacks v2 — Schema v2 no Catálogo, Just Foolish, Winter Fusion e MultiMeasureRest', () => {
  const catalogPath = resolve(__dirname, '../library/metadata/catalog.json');
  const catalog = JSON.parse(readFileSync(catalogPath, 'utf-8')) as {
    items: Array<{
      id: string;
      title: string;
      file: string;
      v2: PlaybackMetadataV2;
      analysis: {
        bpm: number;
        durationSec: number;
        firstBeatSec: number;
        key: string;
        bars: number;
        constantTempo: boolean;
        chords: Array<{ bar: number; time: number; symbol: string; confidence: string }>;
      };
    }>;
    drumLoops: Array<{ id: string; file: string }>;
  };

  it('valida schema v2 em todas as 10 faixas (sem faixa constante com aviso 60–120/100–200) e garante bundle de deploy sem 404', () => {
    expect(catalog.items).toHaveLength(10);

    const constantIds = new Set(['out-of-step-e2ed93', 'outta-sight-6bb0c0', 'ccmixter-30769', 'ccmixter-57029']);

    for (const item of catalog.items) {
      expect(item.v2, `schema v2 ausente em ${item.id}`).toBeDefined();
      const validation = validatePlaybackV2(item.v2, item.analysis.durationSec);
      expect(validation.errors, `erros schema v2 em ${item.id}`).toEqual([]);
      expect(validation.ok).toBe(true);

      if (constantIds.has(item.id)) {
        expect(item.v2.tempoMap.mode, `${item.id} deve ser constante`).toBe('constant');
        expect(item.v2.tempoMap.intendedRangeBpm, `${item.id} não deve ter range 60-120`).toBeUndefined();
        expect(item.v2.tempoMap.residualMs).toBeLessThan(40);
      } else {
        expect(item.v2.tempoMap.mode, `${item.id} deve preservar curva variável`).toBe('variable');
        expect(item.v2.tempoMap.intendedRangeBpm).toHaveLength(2);
      }

      // Todos os arquivos do catálogo existem fisicamente em library/
      expect(existsSync(resolve(__dirname, '../library', item.file)), `arquivo ausente: ${item.file}`).toBe(true);
    }

    // Validação específica da valsa 3/4
    const waltz = catalog.items.find(i => i.id === 'jazz-3-temps-bb-tempo-80-160-0694d9')!;
    expect(waltz.v2.meter?.num).toBe(3);
    expect(waltz.v2.meter?.den).toBe(4);
    expect(waltz.v2.keyOverride).toBe('Bb');
    expect(waltz.v2.tempoMap.bpm).toBeCloseTo(80.5, 1);

    // Workflow de deploy copia library/playbacks e roda verificação de integridade
    const workflow = readFileSync(resolve(__dirname, '../.github/workflows/deploy.yml'), 'utf-8');
    expect(workflow).toContain('cp -r library/playbacks dist/library/');
    expect(workflow).toContain('verify_playbacks_bundle.mjs');
  });

  it('corrige estrutura e harmonia de Just Foolish (silêncio inicial de 6,86 s + seção B G/Dm7) e Winter Fusion (grade 0,600 s, intro comp. 1 e Bm–Em)', () => {
    // 1) Just Foolish
    const jf = catalog.items.find(i => i.id === 'ccmixter-30769')!;
    expect(jf.v2.leadingSilenceSec).toBeCloseTo(6.844, 2);
    expect(jf.v2.audioOffsetSec).toBeCloseTo(6.857, 2);
    expect(jf.v2.tempoMap.bpm).toBe(70);
    expect(jf.v2.tempoMap.mode).toBe('constant');
    // Não começa mais com Db7 / Bmaj7 sobre silêncio
    expect(jf.analysis.chords[0].symbol).not.toBe('Db7');
    expect(jf.analysis.chords[1].symbol).not.toBe('Bmaj7');
    // Seção B reflete G / Dm7 do stem de baixo
    expect(jf.analysis.chords[8].symbol).toBe('G');
    expect(jf.analysis.chords[10].symbol).toBe('Dm7');

    const jfAligned = buildRecordingAlignment({ title: jf.title, analysis: jf.analysis, v2: jf.v2 });
    expect(jfAligned.bars).toBe(29);
    expect(jfAligned.key).toBe('C');

    // 2) Winter Fusion (Instrumental)
    const wf = catalog.items.find(i => i.id === 'ccmixter-57029')!;
    expect(wf.v2.leadingSilenceSec).toBeCloseTo(0.439, 3);
    expect(wf.v2.anacrusisSec).toBeCloseTo(0.161, 3);
    expect(wf.v2.audioOffsetSec).toBeCloseTo(0.6, 3);
    expect(wf.v2.introBars).toBe(1);
    expect(wf.v2.bassEntryBar.originalStem).toBe(2);
    expect(wf.v2.multiMeasureRest).toHaveLength(1);
    expect(wf.v2.multiMeasureRest[0]).toMatchObject({ startBar: 1, bars: 1 });
    expect(wf.v2.keyOverride).toBe('Bm');
    expect(wf.analysis.chords[1].symbol).toBe('Bm7');
    expect(wf.analysis.chords[3].symbol).toBe('Em7');

    const wfAligned = buildRecordingAlignment({ title: wf.title, analysis: wf.analysis, v2: wf.v2 });
    expect(wfAligned.key).toBe('Bm');
    expect(wfAligned.chords[0].symbol).toBe('Bm7');
  });

  it('calcula contagem regressiva e renderiza MultiMeasureRestBanner com barra numerada e seção ativa', () => {
    const rests = [
      {
        startBar: 1,
        bars: 4,
        appliesTo: 'bass',
        cue: 'Intro: só piano/bateria',
        evidence: 'stem_isolated' as const,
      },
    ];
    const sections = [
      { id: 'intro', label: 'Intro (Só Piano/Bateria)', startBar: 1, endBar: 4, role: 'intro' as const, bassRole: 'tacet' as const },
      { id: 'head', label: 'Tema Principal', startBar: 5, endBar: 16, role: 'head' as const, bassRole: 'active' as const },
    ];

    // No compasso 2 (barIndex=1), tempo 3 de um 4/4: faltam 3 compassos (10 tempos) até o compasso 5
    const info = getActiveMultiMeasureRest(1, 3, 4, rests);
    expect(info).not.toBeNull();
    expect(info!.barInRest).toBe(2);
    expect(info!.barsRemaining).toBe(3);
    expect(info!.beatsUntilEntry).toBe(10);
    expect(info!.entryBar).toBe(5);

    // No compasso 5 (barIndex=4): fora da pausa
    expect(getActiveMultiMeasureRest(4, 1, 4, rests)).toBeNull();

    // Renderização visual da pausa ativa durante reprodução
    const htmlActive = renderToStaticMarkup(
      createElement(MultiMeasureRestBanner, {
        barIndex: 1,
        beat: 3,
        beatsPerBar: 4,
        playing: true,
        multiMeasureRest: rests,
        sections,
      }),
    );
    expect(htmlActive).toContain('data-mmr-active="true"');
    expect(htmlActive).toContain('[ 4 ] compassos de espera');
    expect(htmlActive).toContain('Intro: só piano/bateria');
    expect(htmlActive).toContain('10 tempos');
    expect(htmlActive).toContain('entre no compasso 5');
    expect(htmlActive).toContain('Intro (Só Piano/Bateria)');

    // Após a entrada (compasso 5): não mostra alerta de espera ativo, mas mostra a seção atual
    const htmlAfter = renderToStaticMarkup(
      createElement(MultiMeasureRestBanner, {
        barIndex: 4,
        beat: 1,
        beatsPerBar: 4,
        playing: true,
        multiMeasureRest: rests,
        sections,
      }),
    );
    expect(htmlAfter).not.toContain('data-mmr-active="true"');
    expect(htmlAfter).toContain('Tema Principal');
  });
});
