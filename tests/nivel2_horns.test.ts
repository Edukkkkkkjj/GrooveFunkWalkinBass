import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { JAZZ_THEMES, buildHornBackgroundComping, themeSegments } from '../src/data/jazzClub';
import { computeKeysDuckingScale } from '../src/core/instrumentEngine';
import { getPreset, presetsForStyle } from '../src/core/arrangementEngine';
import { countSoloChannels } from '../src/core/spotlightEngine';
import { hornArticulationPlan } from '../src/core/hornArticulation';
import { blocksFor } from '../src/core/symbolicBlocks';
import { JazzClubEngine, defaultJazzMix } from '../src/audio/jazzEngine';

describe('Correção Nível 2 — 8 Presets Gradativos sem Solo Virtual e Autonomia Total', () => {
  it('oferece os 8 presets gradativos na ordem exata e com ZERO canal virtual em SOLO', () => {
    const jazzPresets = presetsForStyle('jazz');
    expect(jazzPresets.map(p => p.name)).toEqual([
      'Só Cozinha',
      'Piano + Bateria',
      'Trio Clássico',
      'Cozinha + Trombone',
      'Cozinha + Sax Tenor',
      'Cozinha + Trompete',
      'Naipe Cheio (Tutti)',
      'Break de Bateria',
    ]);

    // Nenhum preset do Nível 2 permite solo virtual (só o usuário sola!)
    for (const p of jazzPresets) {
      expect(countSoloChannels(p.roles), `preset ${p.id}`).toBe(0);
    }

    // Formações exatas pedidas
    expect(getPreset('jazz-piano-bateria').roles).toMatchObject({ keys: 'COMP', drums: 'COMP', bass: 'MUTED' });
    expect(getPreset('jazz-trio-classico').roles).toMatchObject({ keys: 'COMP', bass: 'COMP', drums: 'COMP', trumpet: 'MUTED', trombone: 'MUTED', sax: 'MUTED' });
    expect(getPreset('jazz-cozinha-trombone').roles).toMatchObject({ keys: 'COMP', bass: 'COMP', drums: 'COMP', trombone: 'BACKGROUND', sax: 'MUTED', trumpet: 'MUTED' });
    expect(getPreset('jazz-cozinha-sax').roles).toMatchObject({ keys: 'COMP', bass: 'COMP', drums: 'COMP', sax: 'BACKGROUND', trombone: 'MUTED', trumpet: 'MUTED' });
    expect(getPreset('jazz-cozinha-trompete').roles).toMatchObject({ keys: 'COMP', bass: 'COMP', drums: 'COMP', trumpet: 'BACKGROUND', sax: 'MUTED', trombone: 'MUTED' });
    expect(getPreset('jazz-tutti').roles).toMatchObject({ keys: 'COMP', guitar: 'COMP', bass: 'COMP', drums: 'COMP', trumpet: 'BACKGROUND', trombone: 'BACKGROUND', sax: 'BACKGROUND' });
    expect(getPreset('jazz-drum-break').roles).toMatchObject({ drums: 'COMP', keys: 'MUTED', bass: 'MUTED' });
  });

  it('Nível 2 desativa 100% o SpotlightEngine e não força auto-mute sobre presets escolhidos manualmente', () => {
    const eng = new JazzClubEngine();
    eng.setControlLevel(2);

    // Escolhe Trio Clássico (Piano + Baixo + Bateria) mesmo estando no perfil Violoncelo:
    // NÃO deve mutar automaticamente o baixo!
    eng.applyHumanInstrument('cello');
    eng.armPreset('jazz-trio-classico');

    const mixer = eng.getBandMixer();
    expect(mixer.keys.mute).toBe(false);
    expect(mixer.bass.mute).toBe(false);
    expect(mixer.drums.mute).toBe(false);
    expect(countSoloChannels(Object.fromEntries(Object.entries(mixer).map(([k, v]) => [k, v.role])) as Parameters<typeof countSoloChannels>[0])).toBe(0);

    // Trocar perfil no Nível 2 também não força auto-mute sobre o preset ativo
    eng.applyHumanInstrument('trumpet');
    eng.armPreset('jazz-cozinha-trompete');
    expect(eng.getBandMixer().trumpet.mute).toBe(false);
    expect(eng.getBandMixer().trumpet.role).toBe('BACKGROUND');

    // SpotlightEngine 100% inativo na posição reportada
    expect(eng.position().spotlight.active).toBe(false);
  });

  it('preserva o Ambiente do Clube intacto no motor de áudio', () => {
    const mix = defaultJazzMix();
    expect(mix.ambience.mute).toBe(false);
    expect(mix.ambience.volume).toBeGreaterThan(0);

    const eng = new JazzClubEngine();
    expect(eng.getAmbience().mute).toBe(false);
    expect(eng.getAmbience().volume).toBeGreaterThan(0);

    const code = readFileSync(resolve(process.cwd(), 'src/audio/jazzEngine.ts'), 'utf8');
    expect(code).toContain('function startClubAmbience');
    expect(code).toContain('this.stopAmbience = startClubAmbience');
  });
});

describe('Presença, Ducking e Frases Melódicas de Trombone e Sax Tenor', () => {
  it('Trombone e Sax Tenor têm presença clara em médios, brilho quente, slide de vara e ducking de -5 a -6 dB no Teclado', () => {
    const tbnLoud = hornArticulationPlan({ inst: 'trombone', artic: 'normal', vel: 0.95 }, 0.9, 'open', 0.5);
    const saxLoud = hornArticulationPlan({ inst: 'sax', artic: 'normal', vel: 0.95 }, 0.9, 'open', 0.5);
    const tptLoud = hornArticulationPlan({ inst: 'trumpet', artic: 'normal', vel: 0.95 }, 0.9, 'open', 0.5);

    // Trombone: brilho até ~3.2–3.8 kHz, presença 800–1800 Hz e nível no mesmo plano do trompete
    expect(tbnLoud.lowpass).toBeGreaterThanOrEqual(3100);
    expect(tbnLoud.lowpass).toBeLessThanOrEqual(3800);
    expect(tbnLoud.peak.hz).toBeGreaterThanOrEqual(800);
    expect(tbnLoud.peak.hz).toBeLessThanOrEqual(1800);
    expect(tbnLoud.gain[1].v).toBeGreaterThanOrEqual(tptLoud.gain[1].v * 0.95);

    // Slide longo de vara no Trombone
    const tbnSlide = hornArticulationPlan({ inst: 'trombone', artic: 'slide', vel: 0.9 }, 0.8, 'open', 0.5);
    expect(tbnSlide.detune[0].v).toBeLessThan(-180);
    expect(tbnSlide.detune[tbnSlide.detune.length - 1].v).toBe(0);

    // Sax Tenor: presença em 700–2200 Hz e nível no mesmo plano do trompete
    expect(saxLoud.peak.hz).toBeGreaterThanOrEqual(700);
    expect(saxLoud.peak.hz).toBeLessThanOrEqual(2200);
    expect(saxLoud.gain[1].v).toBeGreaterThanOrEqual(tptLoud.gain[1].v * 0.95);

    // Ducking do Teclado em -5 a -6 dB (0.501..0.562) quando Trombone ou Sax estão em SOLO
    const duckTbn = computeKeysDuckingScale({
      trumpet: 'MUTED', trombone: 'SOLO', sax: 'MUTED', keys: 'COMP', guitar: 'MUTED', bass: 'COMP', drums: 'COMP',
    });
    const duckSax = computeKeysDuckingScale({
      trumpet: 'MUTED', trombone: 'MUTED', sax: 'SOLO', keys: 'COMP', guitar: 'MUTED', bass: 'COMP', drums: 'COMP',
    });
    const dbTbn = 20 * Math.log10(duckTbn);
    const dbSax = 20 * Math.log10(duckSax);
    expect(dbTbn).toBeLessThanOrEqual(-5);
    expect(dbTbn).toBeGreaterThanOrEqual(-6);
    expect(dbSax).toBeLessThanOrEqual(-5);
    expect(dbSax).toBeGreaterThanOrEqual(-6);
  });

  it('blocos de solo de Trombone e Sax Tenor ocupam ~65–75% do turno com frases cantáveis e ~25–35% de respiração', () => {
    for (const ch of ['trombone', 'sax'] as const) {
      const blocks = blocksFor(ch, 'jazz').filter(b => b.kind === 'solo-4bar' || b.kind === 'solo-2bar');
      expect(blocks.length).toBeGreaterThanOrEqual(4);
      for (const blk of blocks) {
        const totalBeats = blk.bars * 4;
        const soundingBeats = blk.notes.reduce((sum, n) => sum + n.durBeats, 0);
        const density = soundingBeats / totalBeats;
        expect(density, `${blk.id} densidade`).toBeGreaterThanOrEqual(0.65);
        expect(density, `${blk.id} densidade`).toBeLessThanOrEqual(0.76);
      }
      if (ch === 'trombone') {
        expect(blocks.some(b => b.notes.some(n => n.artic === 'slide'))).toBe(true);
      }
    }
  });

  it('gera acompanhamento vivo BACKGROUND com dinâmica variada para Trombone, Sax Tenor e Trompete', () => {
    const theme = JAZZ_THEMES[0];
    const bg = buildHornBackgroundComping(themeSegments(theme), theme.meter, 1);
    for (const inst of ['trombone', 'sax', 'trumpet'] as const) {
      const mine = bg.filter(e => e.inst === inst);
      expect(mine.length, `bg ${inst}`).toBeGreaterThanOrEqual(6);
      expect(mine.every(e => e.role === 'glue')).toBe(true);
      // Dinâmica nunca plana
      expect(new Set(mine.map(e => e.vel.toFixed(2))).size, `vel variado ${inst}`).toBeGreaterThan(3);
    }
  });
});
