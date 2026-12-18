import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { RHYTHMS, isCompound, stepsOf } from '../src/core/rhythms';
import {
  FEEL_CONCEPTS, SUBDIVISION_MODES, SubdivisionFeel, WORSHIP_TOOLS, buildSubdivisionSong,
} from '../src/core/gospelLab';
import { playable } from '../src/core/cello';

const drumManifest = JSON.parse(readFileSync('library/instruments/drums/manifest.json', 'utf8').replace(/^\uFEFF/, '')) as {
  drums: Record<string, { file: string; license: string }[]>;
};

describe('Black Gospel, Worship e Corinho de Fogo na aba Ritmos', () => {
  const REQUIRED_GOSPEL_IDS = [
    'spiritual-dr-watts',
    'gospel-shuffle',
    'gospel-128',
    'gospel-shout',
    'gospel-contemporaneo',
    'gospel-urban',
    'worship-reto',
    'corinho-de-fogo',
  ];

  it('inclui todo o catálogo de ritmos Gospel, Worship e Corinho de Fogo com feel, compasso e BPM típicos', () => {
    for (const id of REQUIRED_GOSPEL_IDS) {
      const r = RHYTHMS.find(x => x.id === id);
      expect(r, `ritmo ausente: ${id}`).toBeTruthy();
      expect(r!.group).toBe('Gospel & Culto');
      expect(r!.feel).toBeTruthy();
      expect(Object.keys(r!.tracks).length).toBeGreaterThanOrEqual(3);
    }

    const shuffle = RHYTHMS.find(x => x.id === 'gospel-shuffle')!;
    expect(shuffle.bpm).toBeGreaterThanOrEqual(70);
    expect(shuffle.bpm).toBeLessThanOrEqual(100);
    expect(shuffle.swing).toBeGreaterThan(0.6);

    const g128 = RHYTHMS.find(x => x.id === 'gospel-128')!;
    expect(g128.bpm).toBeGreaterThanOrEqual(60);
    expect(g128.bpm).toBeLessThanOrEqual(76);
    expect(isCompound(g128)).toBe(true);
    expect(stepsOf(g128)).toBe(12);
    // Caixa nas colcheias 4 e 10 (índices 3 e 9)
    expect(g128.tracks.snare![3]).toBe('X');
    expect(g128.tracks.snare![9]).toBe('X');

    const shout = RHYTHMS.find(x => x.id === 'gospel-shout')!;
    expect(shout.bpm).toBeGreaterThanOrEqual(140);

    const contemp = RHYTHMS.find(x => x.id === 'gospel-contemporaneo')!;
    expect(contemp.bpm).toBeGreaterThanOrEqual(85);
    expect(contemp.bpm).toBeLessThanOrEqual(110);
    expect(contemp.swing16).toBeGreaterThan(0.5);

    const worship = RHYTHMS.find(x => x.id === 'worship-reto')!;
    expect(worship.feel).toBe('quadrado');
    expect(worship.swing).toBeUndefined();

    const corinho = RHYTHMS.find(x => x.id === 'corinho-de-fogo')!;
    expect(corinho.beatsPerBar).toBe(2);
    expect(corinho.feel).toBe('sincope-br');
    expect(corinho.tracks.pandeiro).toBeTruthy();
  });

  it('expõe o comparativo didático Quadrado vs. Redondo vs. Balanço Brasileiro (síncope reta)', () => {
    expect(FEEL_CONCEPTS.map(c => c.id)).toEqual(['quadrado', 'redondo', 'sincope-br']);
    for (const c of FEEL_CONCEPTS) {
      expect(RHYTHMS.some(r => r.id === c.rhythmId), c.id).toBe(true);
      expect(c.gridLabels.length).toBeGreaterThanOrEqual(8);
    }
  });

  it('exercício de Troca de Subdivisão alterna Reto, Gospel Shuffle e Balada 12/8 com samples reais CC0 e baixo tocável', () => {
    const modes: SubdivisionFeel[] = ['reto', 'shuffle', 'gospel128'];
    for (const mode of modes) {
      const spec = SUBDIVISION_MODES[mode];
      const song100 = buildSubdivisionSong(mode, 1);
      const song50 = buildSubdivisionSong(mode, 0.5);

      expect(song100.meter).toEqual(spec.meter);
      expect(song100.bpm).toBe(spec.baseBpm);
      expect(song50.bpm).toBe(Math.round(spec.baseBpm * 0.5));
      expect(song100.swing).toBe(spec.swing);

      const drums = song100.events.filter(e => e.kind === 'drum');
      const bass = song100.events.filter(e => e.kind === 'bass');
      const keys = song100.events.filter(e => e.kind === 'key');
      expect(drums.length).toBeGreaterThan(0);
      expect(bass.length).toBeGreaterThan(0);
      expect(keys.length).toBeGreaterThan(0);

      for (const d of drums) {
        if (d.kind === 'drum') expect(drumManifest.drums[d.drum]?.length, `${mode}/${d.drum}`).toBeGreaterThanOrEqual(1);
      }
      for (const b of bass) {
        if (b.kind === 'bass') expect(playable(b.midi), `${mode} midi ${b.midi}`).toBe(true);
      }
    }

    // Reto e Shuffle compartilham o mesmo compasso (4/4) para troca sem costura no Scheduler
    expect(SUBDIVISION_MODES.reto.meter).toEqual({ num: 4, den: 4 });
    expect(SUBDIVISION_MODES.shuffle.meter).toEqual({ num: 4, den: 4 });
    expect(SUBDIVISION_MODES.reto.swing).toBe(0.5);
    expect(SUBDIVISION_MODES.shuffle.swing).toBeGreaterThan(0.6);
    expect(SUBDIVISION_MODES.gospel128.meter).toEqual({ num: 12, den: 8 });
  });

  it('ferramentas transversais de culto (Vamp, Chamada e Resposta, Walk-ups e Step Up) geram músicas válidas', () => {
    expect(WORSHIP_TOOLS.map(t => t.id)).toEqual(['vamp', 'chamada-resposta', 'walk-ups', 'step-up']);
    for (const tool of WORSHIP_TOOLS) {
      const song = tool.buildSong(1);
      expect(song.events.length).toBeGreaterThan(10);
      for (const ev of song.events) {
        if (ev.kind === 'drum') expect(drumManifest.drums[ev.drum]?.length, `${tool.id}/${ev.drum}`).toBeGreaterThanOrEqual(1);
        if (ev.kind === 'bass') expect(playable(ev.midi), `${tool.id} midi ${ev.midi}`).toBe(true);
      }
    }

    // Step Up sobe exatamente meio tom: começa em C2 (36), passa por Ab2 (44 = V7 de Db) e resolve em Db2 (37)
    const stepUp = WORSHIP_TOOLS.find(t => t.id === 'step-up')!.buildSong(1);
    const bassMidis = stepUp.events.filter(e => e.kind === 'bass').map(e => (e.kind === 'bass' ? e.midi : 0));
    expect(bassMidis[0]).toBe(36); // C2
    expect(bassMidis).toContain(44); // Ab2 (V7 da nova tonalidade)
    expect(bassMidis[bassMidis.length - 1]).toBe(37); // Db2 (+½ tom)
  });
});
