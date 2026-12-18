import { afterEach, describe, expect, it, vi } from 'vitest';
import { barTicks, beatTicks, pcOf } from '../src/core/music';
import {
  BONE_RANGE, JAZZ_THEMES, buildGuideToneLine, buildJazzDrums, buildJazzHorns, buildJazzPianoComping, nextChordAfter,
  safeSoloPcs, soloGaps, themeSegments,
} from '../src/data/jazzClub';
import {
  LivePitchSample, TRADING_OFF, armTradingFours, avoidPcsForChord, disarmTradingFours, evaluateJazzExam, hornForTurn,
  microTimingSec, splitChorusSamples, tradingTurnAt, validateJazzChorus,
} from '../src/core/jazzValidator';
import { hornArticulationPlan } from '../src/core/hornArticulation';
import { MicTuner } from '../src/audio/tuner';
import { BandleaderCamera } from '../src/audio/handGesture';

const BAR = barTicks({ num: 4, den: 4 });
const BEAT = beatTicks({ num: 4, den: 4 });

describe('Conversa: virada respeita o que o agendador já mandou', () => {
  it('pula um compasso quando o lookahead já passou da barra', () => {
    expect(armTradingFours(3 * BAR - 100, BAR, 3 * BAR + 200).startBar).toBe(4);
    expect(armTradingFours(3 * BAR - 100, BAR, 3 * BAR).startBar).toBe(3);
  });

  it('encerra na virada e cancela se ainda nem começou', () => {
    const on = armTradingFours(0, BAR);
    const ending = disarmTradingFours(on, 2 * BAR + 10, BAR, 2 * BAR + 300);
    expect(ending.endBar).toBe(3);
    expect(tradingTurnAt(2, ending).phase).toBe('student');
    expect(tradingTurnAt(3, ending).phase).toBe('off');
    expect(disarmTradingFours(on, 10, BAR, 300)).toEqual(TRADING_OFF);
  });

  it('na vez do aluno os sopros calam; na resposta um só sopro fala, em rodízio', () => {
    const theme = JAZZ_THEMES[0];
    const { events } = buildJazzHorns(themeSegments(theme), theme.meter, 0, 1);
    const state = { enabled: true, startBar: 0 };
    expect(events.map(e => hornForTurn(e, tradingTurnAt(1, state))).filter(Boolean)).toEqual([]);
    for (const [bar, inst] of [[4, 'trumpet'], [12, 'sax'], [20, 'trombone']] as const) {
      const played = events.map(e => hornForTurn(e, tradingTurnAt(bar, state))).filter(e => e !== null);
      expect(played.some(e => e.role === 'solo')).toBe(false);
      expect(new Set(played.filter(e => e.role === 'trading').map(e => e.inst))).toEqual(new Set([inst]));
      if (inst === 'trombone') expect(played.every(e => e.role === 'trading' && e.midi >= 50 && e.midi <= 72)).toBe(true);
    }
  });
});

describe('Resposta da banda preserva o contorno da frase', () => {
  it('nenhum salto de 10+ semitons é criado pela troca de instrumento', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const theme of JAZZ_THEMES) {
        for (const chorus of [0, 1]) {
          const solo = buildJazzHorns(themeSegments(theme), theme.meter, chorus, seed).events.filter(e => e.role === 'solo');
          for (const bar of [4, 12, 20]) {
            const turn = tradingTurnAt(bar, { enabled: true, startBar: 0 });
            const answer = solo.map(e => hornForTurn(e, turn)!);
            answer.slice(1).forEach((e, i) => {
              const written = Math.abs(solo[i + 1].midi - solo[i].midi);
              const played = Math.abs(e.midi - answer[i].midi);
              if (played >= 10) expect(played, `${theme.id} s${seed} c${chorus} ${e.inst}`).toBeLessThanOrEqual(written);
            });
          }
        }
      }
    }
  });
});

describe('Articulações e timbres dos sopros', () => {
  const plan = (artic: Parameters<typeof hornArticulationPlan>[0]['artic'], mode: 'open' | 'harmon' | 'cup' = 'open', vel = 0.8) =>
    hornArticulationPlan({ inst: 'trumpet', artic, vel }, 0.6, mode);
  const last = <T>(a: T[]) => a[a.length - 1];

  it('scoop e rip chegam à nota cedo; fall desce e doit sobe no fim', () => {
    for (const a of ['scoop', 'rip'] as const) {
      expect(plan(a).detune[0].v).toBeLessThan(0);
      expect(last(plan(a).detune).v).toBe(0);
      expect(last(plan(a).detune).t).toBeLessThan(0.2);
    }
    expect(last(plan('fall').detune).v).toBeLessThan(-200);
    expect(last(plan('doit').detune).v).toBeGreaterThan(200);
  });

  it('swell ataca, recua e cresce além do ataque', () => {
    const [, attack, dip, crest, end] = plan('swell').gain;
    expect(dip.v).toBeLessThan(attack.v);
    expect(crest.v).toBeGreaterThan(attack.v);
    expect(end.v).toBe(0);
  });

  it('surdinas são mais fechadas e baixas que o aberto, e o brilho acompanha a dinâmica', () => {
    const level = (m: 'open' | 'harmon' | 'cup') => plan('normal', m).gain[1].v;
    expect(level('harmon')).toBeLessThan(level('cup'));
    expect(level('cup')).toBeLessThan(level('open'));
    expect(plan('normal', 'harmon').highpass).toBeGreaterThan(plan('normal').highpass);
    expect(plan('normal', 'cup').lowpass).toBeLessThan(plan('normal').lowpass);
    expect(plan('normal', 'open', 0.9).lowpass).toBeGreaterThan(plan('normal', 'open', 0.4).lowpass);
  });
});

describe('Harmonia e orquestração em 20 sementes', () => {
  it('todos os temas passam no validador aprofundado', () => {
    for (let seed = 1; seed <= 20; seed++) {
      for (const theme of JAZZ_THEMES) {
        const segs = themeSegments(theme);
        const piano = buildJazzPianoComping(segs, theme.meter, seed);
        for (const chorus of [0, 1]) {
          const r = validateJazzChorus(theme, buildJazzHorns(segs, theme.meter, chorus, seed).events, piano);
          const at = `${theme.id} seed ${seed} chorus ${chorus}`;
          expect(r.ok, `${at} ${JSON.stringify(r)}`).toBe(true);
          expect(r.accentRatio, at).toBeGreaterThan(1.05);
          expect(r.guideResolutionRate, at).toBeGreaterThanOrEqual(0.85);
          expect(Math.min(...r.sectionDensity), at).toBeGreaterThan(0.1);
          expect(Math.max(...r.sectionDensity), at).toBeLessThan(0.9);
        }
      }
    }
  });

  it('usa b9/b13 no dominante que resolve em menor e não a 13ª natural', () => {
    const segs = themeSegments(JAZZ_THEMES[0]); // Blues: D7 → Gm7
    const i = segs.findIndex((s, k) => s.symbol === 'D7' && nextChordAfter(segs, k).symbol === 'Gm7');
    const next = nextChordAfter(segs, i);
    const root = pcOf(segs[i].chord.root);
    expect(safeSoloPcs(segs[i], next)).toContain((root + 1) % 12);
    expect(safeSoloPcs(segs[i], next)).not.toContain((root + 9) % 12);
    expect(avoidPcsForChord(segs[i], next)).toContain((root + 9) % 12);
  });

  it('trombone anda por notas-guia acima do registro do walking; há doit no repertório', () => {
    const artics = new Set<string>();
    for (const theme of JAZZ_THEMES) {
      const segs = themeSegments(theme);
      expect(buildGuideToneLine(segs).every(m => m >= BONE_RANGE[0] && m <= BONE_RANGE[1])).toBe(true);
      buildJazzHorns(segs, theme.meter, 0, 1).events.forEach(e => artics.add(e.artic));
    }
    expect(artics.has('doit')).toBe(true);
  });

  it('caixa responde dentro da respiração do solista e a microvariação é limitada', () => {
    const theme = JAZZ_THEMES[0];
    const { events } = buildJazzHorns(themeSegments(theme), theme.meter, 0, 3);
    const gaps = soloGaps(events, theme.bars * BAR);
    const hits = buildJazzDrums(theme.bars, theme.meter, 3, gaps).filter(d => d.drum === 'snare' && d.vel === 0.38);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every(h => gaps.some(g => h.tick >= g.start && h.tick < g.end))).toBe(true);

    const jitter = Array.from({ length: 400 }, (_, i) => microTimingSec('ride', i * 240));
    expect(Math.max(...jitter.map(Math.abs))).toBeLessThanOrEqual(0.004);
    expect(Math.abs(jitter.reduce((a, b) => a + b, 0) / jitter.length)).toBeLessThan(0.0005);
    expect(microTimingSec('hat', 480)).toBe(0);
  });
});

describe('Prova Final tolerante', () => {
  const theme = JAZZ_THEMES[0];
  const segs = themeSegments(theme);
  const rootAt = (tick: number) => 36 + pcOf((segs.find(s => tick >= s.start && tick < s.end) ?? segs[0]).chord.root);
  /** Walking de fundamentais: 4 ataques por compasso, cada um com 3 leituras. */
  const walking = (shift = 0, wobble = 0): LivePitchSample[] =>
    Array.from({ length: theme.bars * 4 }, (_, i) => i * BEAT).flatMap(t =>
      [0, 1, 2].map(k => ({ tick: t + shift + k * 100, midi: rootAt(t), cents: k === 1 ? wobble : -wobble, onset: k === 0 })));

  it('aceita ataque adiantado e vibrato largo', () => {
    const v = evaluateJazzExam(theme, walking(-90, 45));
    expect(v.chordAccuracyPct).toBe(100);
    expect(v.pulseConsistencyPct).toBe(100);
    expect(v.advice).toBeNull();
    expect(v.midBar.length).toBeGreaterThan(0);
    expect(v.midBar.every(r => r.hit === 'fundamental')).toBe(true);
  });

  it('ignora o transiente errado do ataque', () => {
    const noisy = walking().map(s => (s.onset ? { ...s, midi: s.midi + 6 } : s));
    expect(evaluateJazzExam(theme, noisy).chordAccuracyPct).toBe(100);
  });

  it('nota presa não conta como pulso', () => {
    const held = Array.from({ length: theme.bars * 16 }, (_, i) => ({ tick: i * 120, midi: rootAt(0), cents: 0, onset: i === 0 }));
    expect(evaluateJazzExam(theme, held).pulseConsistencyPct).toBeLessThan(10);
  });

  it('aponta o trecho que escapou', () => {
    const v = evaluateJazzExam(theme, walking().filter(s => s.tick < 4 * BAR - BEAT / 2 || s.tick >= 8 * BAR - BEAT / 2));
    expect(v.advice).toContain('compassos 5–8');
  });

  it('separa o chorus encerrado do próximo, mantendo o ataque adiantado', () => {
    const total = theme.bars * BAR;
    const s = (tick: number) => ({ tick, midi: 40, cents: 0 });
    const { done, rest } = splitChorusSamples([s(-100), s(total - 400), s(total - 100), s(total + 50)], 0, total, BEAT);
    expect(done.map(x => x.tick)).toEqual([-100, total - 400]);
    expect(rest.map(x => x.tick)).toEqual([total - 100, total + 50]);
  });
});

describe('Câmera e microfone não vazam ao sair da tela', () => {
  afterEach(() => vi.unstubAllGlobals());

  const fakeMedia = () => {
    const track = { stop: vi.fn() };
    let grant!: () => void;
    const pending = new Promise<unknown>(res => { grant = () => res({ getTracks: () => [track] }); });
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: () => pending } });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    return { track, grant: () => grant() };
  };

  it('microfone liberado depois do stop é desligado na hora', async () => {
    const { track, grant } = fakeMedia();
    const mic = new MicTuner();
    const started = mic.start({ onPitch: () => {}, onError: () => {} });
    mic.stop();
    grant();
    expect(await started).toBe(false);
    expect(track.stop).toHaveBeenCalled();
    expect(mic.active).toBe(false);
  });

  it('câmera liberada depois do stop é desligada na hora', async () => {
    const { track, grant } = fakeMedia();
    const cam = new BandleaderCamera();
    const video = { play: async () => {}, srcObject: null } as unknown as HTMLVideoElement;
    const started = cam.start(video, { onFistSignal: () => {}, onStatus: () => {}, onError: () => {} });
    cam.stop();
    grant();
    expect(await started).toBe(false);
    expect(track.stop).toHaveBeenCalled();
    expect(video.srcObject).toBeNull();
  });
});
