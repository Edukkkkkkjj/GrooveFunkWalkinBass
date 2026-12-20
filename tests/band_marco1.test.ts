import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { Meter, PPQ, barTicks, progression, secPerTick, segments } from '../src/core/music';
import {
  BAND_CHANNELS,
  BandChannelId,
  CHANNEL_SPECS,
  GOSPEL_CHOP_CELLS,
  KEYS_LH_FALLBACK_HPF_HZ,
  MAX_MICROTIMING_SEC,
  buildStyledGospelDrums,
  buildStyledJazzDrums,
  concertToWrittenMidi,
  createDefaultBandMixer,
  dynamicSwingColonRatio,
  dynamicSwingRatio,
  effectiveChannelHpfHz,
  enforceTessitura,
  humanizeMicroTimingSec,
  humanizeVelocity,
  rampGainSmooth,
  setChannelState,
  writtenPitchLabel,
} from '../src/core/instrumentEngine';
import {
  BAND_PRESETS,
  applyHumanTakeover,
  armPresetChange,
  buildGuitarComping,
  buildKeysLhBassNotes,
  computeLhBassFallback,
  createPresetState,
  presetsForStyle,
  resolvePresetAtBar,
} from '../src/core/arrangementEngine';
import {
  DEFAULT_GOSPEL_SPOTLIGHT_ORDER,
  DEFAULT_JAZZ_TRADING_ORDER,
  armGospelSpotlight,
  armJazzSpotlight,
  commitGospelSpotlightIfDue,
  countSoloChannels,
  createSpotlightState,
  evaluateSpotlightAtBar,
  passGospelBall,
  setGospelVampBars,
  setJazzAccompMode,
} from '../src/core/spotlightEngine';
import {
  RingBuffer,
  SYMBOLIC_BLOCKS,
  blocksFor,
  enforceWindBreathing,
  pickNonRepeating,
  realizeSymbolicBlock,
} from '../src/core/symbolicBlocks';
import { BandAudioGraph } from '../src/audio/bandGraph';
import { GOSPEL_THEMES, buildJazzPianoComping } from '../src/data/jazzClub';

const M44: Meter = { num: 4, den: 4 };
const BAR = barTicks(M44);
const TWELVE_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

function makeMockAudioContext() {
  const createdFilters: { type: string; frequency: { value: number; setTargetAtTime: ReturnType<typeof vi.fn> }; Q: { value: number } }[] = [];
  const createdGains: {
    gain: {
      _v: number;
      value: number;
      rawZeroWrites: number;
      cancelScheduledValues: ReturnType<typeof vi.fn>;
      setValueAtTime: ReturnType<typeof vi.fn>;
      linearRampToValueAtTime: ReturnType<typeof vi.fn>;
      setTargetAtTime: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }[] = [];

  const makeParam = (init = 1) => {
    const p = {
      _v: init,
      rawZeroWrites: 0,
      get value() {
        return this._v;
      },
      set value(v: number) {
        if (v === 0) this.rawZeroWrites++;
        this._v = v;
      },
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn((v: number) => { p._v = v; }),
      linearRampToValueAtTime: vi.fn((v: number) => { p._v = v; }),
      setTargetAtTime: vi.fn((v: number) => { p._v = v; }),
    };
    return p;
  };

  const ctx = {
    currentTime: 10.0,
    destination: { connect: vi.fn() },
    createGain: vi.fn(() => {
      const node = { gain: makeParam(1), connect: vi.fn(), disconnect: vi.fn() };
      createdGains.push(node);
      return node;
    }),
    createBiquadFilter: vi.fn(() => {
      const node = {
        type: 'lowpass',
        frequency: makeParam(1000),
        Q: makeParam(1),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      createdFilters.push(node);
      return node;
    }),
    createStereoPanner: vi.fn(() => ({
      pan: makeParam(0),
      connect: vi.fn(),
      disconnect: vi.fn(),
    })),
    createDynamicsCompressor: vi.fn(() => ({
      threshold: makeParam(-10),
      ratio: makeParam(3),
      connect: vi.fn(),
    })),
  };
  return { ctx: ctx as unknown as AudioContext, createdFilters, createdGains };
}

describe('Marco 1 — 7 Canais Independentes, HPF Permanente e Rampas Sem Clique', () => {
  it('expõe exatamente 7 canais independentes com HPF permanente nas frequências corretas', () => {
    expect(BAND_CHANNELS).toEqual(['trumpet', 'trombone', 'sax', 'keys', 'guitar', 'bass', 'drums']);
    expect(CHANNEL_SPECS.trumpet.hpfHz).toBe(200);
    expect(CHANNEL_SPECS.trombone.hpfHz).toBe(100);
    expect(CHANNEL_SPECS.sax.hpfHz).toBe(100);
    expect(CHANNEL_SPECS.keys.hpfHz).toBe(80);
    expect(CHANNEL_SPECS.guitar.hpfHz).toBe(90);
    expect(CHANNEL_SPECS.bass.hpfHz).toBe(35);
    expect(CHANNEL_SPECS.drums.hpfHz).toBeGreaterThan(0);

    // Violoncelo usa HPF 50 Hz; Teclado com LH_BASS_FALLBACK usa HPF 40 Hz
    expect(effectiveChannelHpfHz('bass', { bassMode: 'cello', lhBassFallback: false })).toBe(50);
    expect(effectiveChannelHpfHz('keys', { bassMode: 'double-bass', lhBassFallback: true })).toBe(40);
  });

  it('mutar qualquer 1 dos 7 canais nunca afeta os outros 6 (modelo puro + grafo Web Audio)', () => {
    const initial = createDefaultBandMixer(false);
    const { ctx } = makeMockAudioContext();
    const graph = new BandAudioGraph(ctx, initial);

    // Todos os 7 canais têm BiquadFilterNode highpass permanente ativo
    for (const id of BAND_CHANNELS) {
      expect(graph.channels[id].hpf.type).toBe('highpass');
      expect(graph.channels[id].hpf.frequency.value).toBe(CHANNEL_SPECS[id].hpfHz);
    }

    // Mutar 1 canal por vez e confirmar que os outros 6 permanecem intactos
    for (const target of BAND_CHANNELS) {
      const muted = setChannelState(initial, target, { mute: true });
      expect(muted[target].mute).toBe(true);
      for (const other of BAND_CHANNELS) {
        if (other !== target) {
          expect(muted[other]).toEqual(initial[other]);
        }
      }

      // No grafo Web Audio, applyChannel altera apenas o fader do canal alvo
      for (const id of BAND_CHANNELS) {
        (graph.channels[id].fader.gain.linearRampToValueAtTime as unknown as ReturnType<typeof vi.fn>).mockClear();
      }
      graph.applyChannel(target, muted[target]);
      expect(graph.channels[target].fader.gain.linearRampToValueAtTime).toHaveBeenCalledTimes(1);
      for (const other of BAND_CHANNELS) {
        if (other !== target) {
          expect(graph.channels[other].fader.gain.linearRampToValueAtTime).not.toHaveBeenCalled();
        }
      }
    }
  });

  it('usa apenas rampas suaves (20–60 ms) e zero atribuição seca de gain.value = 0', () => {
    const { ctx, createdGains } = makeMockAudioContext();
    const mix = createDefaultBandMixer(false);
    const graph = new BandAudioGraph(ctx, mix);

    // Simula mutar todos, resetar inputs e silenciar durante playback
    for (const id of BAND_CHANNELS) {
      graph.applyChannel(id, { ...mix[id], mute: true });
    }
    graph.resetSessionInputs();
    graph.silenceAllSmooth(0.035);
    graph.setAmbience(0.25, true);

    for (const g of createdGains) {
      expect(g.gain.rawZeroWrites).toBe(0);
    }

    // Verifica que rampGainSmooth respeita janela 20–60 ms
    const fakeParam = {
      value: 0.8,
      cancelScheduledValues: vi.fn(),
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      setTargetAtTime: vi.fn(),
    };
    rampGainSmooth(fakeParam, 0, 5.0, 0.005, 'linear'); // abaixo de 20 ms -> clamp para 20 ms
    expect(fakeParam.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 5.02);
    rampGainSmooth(fakeParam, 0, 5.0, 0.25, 'linear'); // acima de 60 ms -> clamp para 60 ms
    expect(fakeParam.linearRampToValueAtTime).toHaveBeenLastCalledWith(0, 5.06);

    // Auditoria estática (ignorando comentários): zero `.gain.value = 0` em bandGraph.ts e jazzEngine.ts
    for (const rel of ['src/audio/bandGraph.ts', 'src/audio/jazzEngine.ts']) {
      const raw = readFileSync(resolve(process.cwd(), rel), 'utf8');
      const code = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code).not.toMatch(/\.gain\.value\s*=\s*0(?![.\d])/);
    }
  });
});

describe('Marco 1 — Trava de Tessitura MIDI nas 12 Tonalidades, Anti-Colisão e Transposição Visual', () => {
  it('mantém todas as notas dentro da tessitura MIDI exata nas 12 tonalidades e piano >= 52 com baixo ativo', () => {
    for (const key of TWELVE_KEYS) {
      const { events, bars } = progression(`${key}7 | ${key}m7 | ${key}maj7 | ${key}7`, M44);
      const segs = segments(events, bars, M44);

      const piano = buildJazzPianoComping(segs, M44, 1);
      expect(piano.every(n => n.midi >= 52 && n.midi <= 74), `piano em ${key}`).toBe(true);

      // Guitarra com piano ativo em COMP: zero colisões na faixa 48–64 (sobe para >= 64 e <= 76)
      const guitar = buildGuitarComping(segs, M44, 'jazz', piano, true, 1);
      expect(guitar.every(n => n.midi >= 64 && n.midi <= 76), `guitarra anti-colisão em ${key}`).toBe(true);

      // Blocos simbólicos realizados em todas as 12 tonalidades respeitam a trava de tessitura
      for (const block of SYMBOLIC_BLOCKS) {
        const realized = realizeSymbolicBlock(block, segs, 0, M44, 'SOLO', 120, { bassPresent: true });
        for (const note of realized) {
          if (block.channel === 'trumpet') expect(note.midi).toBeGreaterThanOrEqual(65), expect(note.midi).toBeLessThanOrEqual(84);
          if (block.channel === 'trombone') expect(note.midi).toBeGreaterThanOrEqual(53), expect(note.midi).toBeLessThanOrEqual(72);
          if (block.channel === 'sax') expect(note.midi).toBeGreaterThanOrEqual(48), expect(note.midi).toBeLessThanOrEqual(72);
          if (block.channel === 'keys') expect(note.midi).toBeGreaterThanOrEqual(52), expect(note.midi).toBeLessThanOrEqual(81);
          if (block.channel === 'guitar') expect(note.midi).toBeGreaterThanOrEqual(55), expect(note.midi).toBeLessThanOrEqual(81);
          if (block.channel === 'bass') expect(note.midi).toBeGreaterThanOrEqual(31), expect(note.midi).toBeLessThanOrEqual(55);
        }
      }
    }

    // Violoncelo: 36–64 sem baixo, e >= 48 quando baixo está ligado
    expect(enforceTessitura('bass', 38, 'COMP', { bassMode: 'cello', bassPresent: false })).toBe(38);
    expect(enforceTessitura('bass', 38, 'COMP', { bassMode: 'cello', bassPresent: true })).toBe(50);
    // Trompete/Trombone Acomp vs Solo
    expect(enforceTessitura('trumpet', 55, 'COMP')).toBe(67);
    expect(enforceTessitura('trombone', 40, 'COMP')).toBe(52);
  });

  it('mantém concert pitch interno (C4 = 60) e transpõe apenas na exibição visual (Trompete Bb, Sax Tenor Bb)', () => {
    expect(concertToWrittenMidi(60, 'trumpet')).toBe(62); // D4 escrito para C4 concert
    expect(writtenPitchLabel(60, 'trumpet')).toBe('D4');
    expect(concertToWrittenMidi(60, 'sax')).toBe(74); // D5 escrito para C4 concert
    expect(writtenPitchLabel(60, 'sax')).toBe('D5');
    expect(concertToWrittenMidi(60, 'trombone')).toBe(60); // C4 som real
  });
});

describe('Marco 1 — Swing Dinâmico, Hierarquia de Bateria, Humanização e Respiração', () => {
  it('curva de swing é estritamente monotônica decrescente por BPM (~2:1 em 120 até ~1.55:1 em 190+)', () => {
    const bpms = [100, 120, 130, 140, 155, 170, 180, 190, 200, 210];
    const ratios = bpms.map(b => dynamicSwingColonRatio(b));
    for (let i = 1; i < ratios.length; i++) {
      expect(ratios[i], `swing em ${bpms[i]} < ${bpms[i - 1]}`).toBeLessThan(ratios[i - 1]);
    }
    expect(dynamicSwingColonRatio(120)).toBeCloseTo(2.0, 2);
    expect(dynamicSwingColonRatio(190)).toBeCloseTo(1.55, 2);
    expect(dynamicSwingRatio(120)).toBeCloseTo(2 / 3, 2);
    expect(dynamicSwingRatio(190)).toBeCloseTo(1.55 / 2.55, 2);
  });

  it('microtiming limitado estritamente a ±10 ms, 0 ms no tempo 1 de band hits e velocity nunca plano', () => {
    for (const ch of BAND_CHANNELS) {
      // Tempo 1 de band hit: exatamente 0 ms
      expect(humanizeMicroTimingSec(ch, 0, M44, { isBandHit: true })).toBe(0);
      expect(humanizeMicroTimingSec(ch, BAR * 3, M44, { isBandHit: true })).toBe(0);

      for (let i = 0; i < 60; i++) {
        const dt = humanizeMicroTimingSec(ch, i * 240, M44);
        expect(Math.abs(dt)).toBeLessThanOrEqual(MAX_MICROTIMING_SEC);
      }
    }

    // Velocity nunca plano
    const vels = Array.from({ length: 16 }, (_, i) => humanizeVelocity(0.75, i * 240, 1));
    expect(new Set(vels.map(v => v.toFixed(3))).size).toBeGreaterThan(6);
  });

  it('respeita hierarquia de bateria Jazz (Ride > Hat > Feathering) e Gospel (Kick/Snare 100–118 > Ghost 35–55 + chops)', () => {
    const jazz = buildStyledJazzDrums(8, M44, 1);
    const rides = jazz.filter(h => h.drum === 'ride');
    const hats = jazz.filter(h => h.drum === 'hat');
    const kicks = jazz.filter(h => h.drum === 'kick');

    expect(rides.every(h => h.midiVel >= 80 && h.midiVel <= 100)).toBe(true);
    expect(hats.every(h => h.midiVel >= 70 && h.midiVel <= 90)).toBe(true);
    expect(kicks.every(h => h.midiVel >= 25 && h.midiVel <= 40)).toBe(true);
    expect(new Set(rides.map(h => h.midiVel)).size).toBeGreaterThan(3);

    const gospel = buildStyledGospelDrums(8, M44, 1, { tribal: false, shout: false });
    const gBackbeat = gospel.filter(h => h.drum === 'snare' && h.midiVel >= 90);
    const gGhosts = gospel.filter(h => h.drum === 'snare' && h.midiVel <= 60);
    const gKicks = gospel.filter(h => h.drum === 'kick');

    expect(gBackbeat.length).toBeGreaterThan(0);
    expect(gBackbeat.every(h => h.midiVel >= 100 && h.midiVel <= 118)).toBe(true);
    expect(gGhosts.length).toBeGreaterThan(0);
    expect(gGhosts.every(h => h.midiVel >= 35 && h.midiVel <= 55)).toBe(true);
    expect(gKicks.every(h => h.midiVel >= 92 && h.midiVel <= 118)).toBe(true);

    // Chops lineares RLK, RLRK, RLRLKK presentes
    expect(Object.keys(GOSPEL_CHOP_CELLS)).toEqual(['RLK', 'RLRK', 'RLRLKK']);
    const tribal = buildStyledGospelDrums(4, M44, 1, { tribal: true });
    expect(tribal.some(h => h.drum === 'tom' || h.drum === 'htom')).toBe(true);
  });

  it('Ring Buffer anti-repetição (N = 3) nunca repete os últimos 3 blocos e sopros respeitam respiração (6 s / 8 s)', () => {
    const ring = new RingBuffer<string>(3);
    const tptBlocks = blocksFor('trumpet', 'jazz').filter(b => b.kind !== 'anacrusis-1beat');
    expect(tptBlocks.length).toBeGreaterThanOrEqual(4);

    let seed = 42;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };

    const history: string[] = [];
    for (let i = 0; i < 24; i++) {
      const picked = pickNonRepeating(tptBlocks, ring, rand);
      const last3 = history.slice(-3);
      expect(last3).not.toContain(picked.id);
      history.push(picked.id);
    }

    // Respiração forçada para frase contínua longa (10 s sem pausa -> cortada em <= 6 s no trompete, <= 8 s no sax)
    const bpm = 120; // 1 beat = 0.5 s, 1 bar = 2 s
    const spt = secPerTick(bpm, M44);
    const continuous = Array.from({ length: 20 }, (_, i) => ({ tick: i * PPQ, dur: PPQ })); // 10 s contínuos
    const breathedTpt = enforceWindBreathing(continuous, 'trumpet', bpm, M44);
    const breathedSax = enforceWindBreathing(continuous, 'sax', bpm, M44);

    const maxPhraseSec = (evs: { tick: number; dur: number }[]) => {
      let start = evs[0].tick;
      let prevEnd = evs[0].tick;
      let longest = 0;
      for (const e of evs) {
        if (e.tick - prevEnd >= PPQ / 2) start = e.tick;
        longest = Math.max(longest, (e.tick + e.dur - start) * spt);
        prevEnd = e.tick + e.dur;
      }
      return longest;
    };

    expect(maxPhraseSec(breathedTpt)).toBeLessThanOrEqual(6.05);
    expect(maxPhraseSec(breathedSax)).toBeLessThanOrEqual(8.05);
  });
});

describe('Marco 1 — Presets Quantizados, Spotlight Exclusivo, LH_BASS_FALLBACK e HUMAN_TAKEOVER', () => {
  it('todos os presets (8 Jazz gradativos + 5 Gospel) respeitam exclusividade SOLO <= 1 e trocam apenas na cabeça do compasso', () => {
    expect(presetsForStyle('jazz')).toHaveLength(8);
    expect(presetsForStyle('gospel')).toHaveLength(5);
    for (const preset of BAND_PRESETS) {
      expect(countSoloChannels(preset.roles), preset.id).toBeLessThanOrEqual(1);
    }

    // Quantização na cabeça do próximo compasso livre
    const s0 = createPresetState('jazz-cozinha');
    const armed = armPresetChange(s0, 'jazz-tutti', 2 * BAR + 600, BAR, 2 * BAR + 900);
    expect(armed.pendingPresetId).toBe('jazz-tutti');
    expect(armed.effectiveBar).toBe(3);
    expect(resolvePresetAtBar(armed, 2).presetId).toBe('jazz-cozinha');
    const switched = resolvePresetAtBar(armed, 3);
    expect(switched.presetId).toBe('jazz-tutti');
    expect(switched.justSwitched).toBe(true);
    expect(switched.nextState.pendingPresetId).toBeNull();
  });

  it('Jazz Trading Fours: ordem padrão 5 participantes, 3 modos de acomp., Só Bateria cala 1-3 e chama no 4, e SOLO <= 1', () => {
    let spot = createSpotlightState('jazz');
    expect(spot.jazz.order).toEqual(DEFAULT_JAZZ_TRADING_ORDER);

    // Armado no meio do compasso 1 -> só entra no compasso 2 (barPosition === 0)
    spot = armJazzSpotlight(spot, 1 * BAR + 500, BAR, 1 * BAR + 800);
    const baseRoles = BAND_PRESETS[3].roles;

    const pre = evaluateSpotlightAtBar(1, spot, baseRoles);
    expect(pre.active).toBe(false);
    expect(pre.armed).toBe(true);
    expect(pre.barsUntilChange).toBe(1);

    // Percorre os 5 blocos de 4 compassos (20 compassos: Aluno, Trompete, Trombone, Sax, Bateria)
    for (const mode of ['open', 'stop-time', 'break'] as const) {
      const withMode = setJazzAccompMode(spot, mode);
      for (let offset = 0; offset < 20; offset++) {
        const snap = evaluateSpotlightAtBar(2 + offset, withMode, baseRoles);
        expect(snap.active).toBe(true);
        expect(countSoloChannels(snap.roles)).toBeLessThanOrEqual(1);

        const expectedPart = DEFAULT_JAZZ_TRADING_ORDER[Math.floor(offset / 4)];
        expect(snap.jazzParticipant).toBe(expectedPart);

        if (expectedPart === 'drums') {
          expect(snap.roles.drums).toBe('SOLO');
          const barInBlock = (offset % 4) + 1;
          if (barInBlock <= 3) {
            expect(snap.muteHarmonyAndBass).toBe(true);
            expect(snap.roles.keys).toBe('MUTED');
            expect(snap.roles.bass).toBe('MUTED');
          } else {
            // Compasso 4: chamada no tempo 4 para devolver cabeça ao Aluno
            expect(snap.drumSoloReturnCueBar).toBe(true);
          }
        }
        if (mode === 'open' && expectedPart !== 'drums') {
          expect(snap.rhythmSectionScale).toBeLessThanOrEqual(0.71); // -3 a -6 dB
          expect(snap.rhythmDensityCap).toBeLessThanOrEqual(0.5);
        }
      }
    }
  });

  it('Gospel Spotlight: vamp 2/4 compassos, Passar a Bola quantizado na cabeça do bloco, energia e SOLO <= 1', () => {
    let spot = setGospelVampBars(createSpotlightState('gospel'), 2);
    const baseRoles = presetsForStyle('gospel')[1].roles;
    expect(GOSPEL_THEMES.length).toBeGreaterThanOrEqual(3);

    // Arma no meio do comp. 0 -> entra no comp. 1 com 'keys'
    spot = armGospelSpotlight(spot, 400, BAR, 600);
    expect(evaluateSpotlightAtBar(0, spot, baseRoles).armed).toBe(true);
    const b1 = evaluateSpotlightAtBar(1, spot, baseRoles);
    expect(b1.active).toBe(true);
    expect(b1.gospelTarget).toBe('keys');
    expect(countSoloChannels(b1.roles)).toBeLessThanOrEqual(1);

    // Passar a Bola no meio do comp. 1 (vamp 2 comp. iniciado no 1 -> próximo bloco no comp. 3!)
    spot = passGospelBall(spot, 1 * BAR + 300, BAR, 1 * BAR + 500);
    const stillKeys = evaluateSpotlightAtBar(2, spot, baseRoles);
    expect(stillKeys.gospelTarget).toBe('keys');
    expect(stillKeys.pendingGospelTarget).toBe('drums');
    expect(stillKeys.leslieSpeed).toBe('fast'); // Leslie lento -> rápido no comp. 2 do bloco de órgão

    const nextBlock = evaluateSpotlightAtBar(3, spot, baseRoles);
    expect(nextBlock.gospelTarget).toBe('drums');
    expect(nextBlock.roles.drums).toBe('SOLO');
    expect(countSoloChannels(nextBlock.roles)).toBeLessThanOrEqual(1);

    spot = commitGospelSpotlightIfDue(spot, 3);
    expect(spot.gospel.currentIndex).toBe(1);

    // Verifica todos os 5 alvos gospel respeitando SOLO <= 1
    for (const target of DEFAULT_GOSPEL_SPOTLIGHT_ORDER) {
      const s = armGospelSpotlight(createSpotlightState('gospel'), 0, BAR, 0, target);
      const snap = evaluateSpotlightAtBar(1, s, baseRoles);
      expect(snap.gospelTarget).toBe(target);
      expect(countSoloChannels(snap.roles)).toBeLessThanOrEqual(1);
    }
  });

  it('LH_BASS_FALLBACK e HUMAN_TAKEOVER funcionam com exatidão', () => {
    const mixer = createDefaultBandMixer(true); // bass muted

    // Com humano tocando baixo/cello -> NÃO dispara fallback (espaço livre para o aluno)
    const withStudentBass = computeLhBassFallback(mixer, true);
    expect(withStudentBass.active).toBe(false);
    expect(withStudentBass.keysHpfHz).toBe(80);

    // Sem baixista humano e baixo virtual mutado -> dispara LH_BASS_FALLBACK (HPF 40 Hz + 1 e 5 na LH)
    const fallback = computeLhBassFallback(mixer, false);
    expect(fallback.active).toBe(true);
    expect(fallback.keysHpfHz).toBe(KEYS_LH_FALLBACK_HPF_HZ);

    const { events, bars } = progression('C7 | F7 | G7 | C7', M44);
    const lhNotes = buildKeysLhBassNotes(segments(events, bars, M44), M44);
    expect(lhNotes.length).toBe(8); // 2 notas por compasso (tempo 1 = fundamental, tempo 3 = quinta)
    expect(lhNotes[0].tick).toBe(0);
    expect(lhNotes[1].tick).toBe(2 * PPQ);
    expect(lhNotes.every(n => n.midi >= 36 && n.midi <= 50)).toBe(true);

    // HUMAN_TAKEOVER: humano no Trompete -> muta Trompete virtual, liga Baixo virtual e põe Sax/Trombone em BACKGROUND
    const taken = applyHumanTakeover(createDefaultBandMixer(true), 'trumpet');
    expect(taken.humanPlaysBass).toBe(false);
    expect(taken.mutedChannel).toBe('trumpet');
    expect(taken.mixer.trumpet.mute).toBe(true);
    expect(taken.mixer.bass.mute).toBe(false);
    expect(taken.mixer.bass.role).toBe('COMP');
    expect(taken.mixer.sax.role).toBe('BACKGROUND');
    expect(taken.mixer.trombone.role).toBe('BACKGROUND');
  });
});
