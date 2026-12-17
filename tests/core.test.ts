import { describe, expect, it } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { PPQ, analyzeBass, barTicks, beatTicks, chordTones, parseChord, parseKey, positionLabel, progression, romanToChord, segments, spelledName, secPerTick, swingTick, transposeChord, pitchName } from '../src/core/music';
import { chooseFingering, fingerings, frameHand, playable } from '../src/core/cello';
import { VERSIONS, generateLine, noteName } from '../src/core/generator';
import { notate, toMidi, toMusicXml } from '../src/core/export';
import { eventsBetween, mediaToTick, tickToMedia, wrapTick } from '../src/core/transport';
import { importChords } from '../src/core/cifra';
import { Scheduler, Plan } from '../src/core/scheduler';
import { BASES, EXERCISES, MODULE_1, chartOf } from '../src/data/bases';
import { buildSong, duplicateBars, fromBase, lineFor, removeBars, segmentsOf, transposeProject } from '../src/core/project';
import { encodeWav } from '../src/audio/render';

const tones = (s: string) => chordTones(parseChord(s)!).map(t => spelledName(t.note)).join(' ');
const M44 = { num: 4, den: 4 };

describe('acordes', () => {
  it.each([
    ['C', 'C E G'], ['Dm', 'D F A'], ['G7', 'G B D F'], ['Dmaj7', 'D F# A C#'], ['Am7', 'A C E G'], ['F#m7(b5)', 'F# A C E'],
    ['A7(b9)', 'A C# E G Bb'], ['Dm9', 'D F A C E'], ['Bdim7', 'B D F Ab'], ['Caug', 'C E G#'], ['Dsus4', 'D G A'], ['C7M', 'C E G B'], ['Cm(maj7)', 'C Eb G B'], ['Eb', 'Eb G Bb'], ['C6', 'C E G A'],
  ])('%s = %s', (c, expected) => expect(tones(c)).toBe(expected));
  it('não adivinha cifra desconhecida', () => { expect(parseChord('Cxyz')).toBeNull(); expect(parseChord('Hm')).toBeNull(); });
  it('classifica inversões sem confundir com baixo estranho', () => {
    const kind = (s: string) => analyzeBass(parseChord(s)!).kind;
    expect([kind('C'), kind('C/E'), kind('G/D'), kind('C7/Bb'), kind('F/G'), kind('D/F#')]).toEqual(['fundamental', '1ª inversão', '2ª inversão', '3ª inversão', 'baixo fora do acorde', '1ª inversão']);
  });
});

describe('tonalidade', () => {
  it('graus romanos', () => {
    expect(['I', 'vi', 'ii', 'V7'].map(r => romanToChord(r, parseKey('D')))).toEqual(['D', 'Bm', 'Em', 'A7']);
    expect(romanToChord('I/3', parseKey('D'))).toBe('D/F#');
  });
  it('transposição preserva a grafia', () => {
    expect(transposeChord('D/F#', parseKey('D'), parseKey('Eb'))).toBe('Eb/G');
    expect(transposeChord('Dm7', parseKey('C'), parseKey('G'))).toBe('Am7');
    expect(transposeChord('G7', parseKey('C'), parseKey('F'))).toBe('C7');
  });
});

describe('tempo', () => {
  it('duração de compassos e pulsos', () => {
    expect(barTicks(M44)).toBe(1920);
    expect(barTicks({ num: 6, den: 8 })).toBe(1440);
    expect(beatTicks({ num: 6, den: 8 })).toBe(720);
    expect(barTicks({ num: 7, den: 8 })).toBe(1680);
    expect(secPerTick(60, M44) * 1920).toBeCloseTo(4);
    expect(secPerTick(60, { num: 6, den: 8 }) * 1440).toBeCloseTo(2);
  });
  it('mudança no tempo 3 fica na posição exata', () => {
    const { events, bars } = progression('Dmaj7 Gmaj7 | Em7 A7', M44);
    expect(events.map(e => e.tick)).toEqual([0, 960, 1920, 2880]);
    expect(segments(events, bars, M44).map(s => s.end - s.start)).toEqual([960, 960, 960, 960]);
    expect(positionLabel(960, M44)).toBe('compasso 1, tempo 3');
  });
  it('swing desloca só o contratempo', () => {
    expect(swingTick(0, 2 / 3, M44)).toBe(0);
    expect(swingTick(240, 2 / 3, M44)).toBeCloseTo(320);
    expect(swingTick(480, 2 / 3, M44)).toBe(480);
  });
  it('loop: posição e eventos sem duplicar nem perder na virada', () => {
    expect(wrapTick(2000, 0, 1920)).toBe(80);
    const ev = [{ tick: 0 }, { tick: 960 }];
    const seen: number[] = [];
    for (let t = 0; t < 5000; t += 37) seen.push(...eventsBetween(ev, t, t + 37, 0, 1920, true).map(x => x.at));
    expect(seen.filter(x => x < 4800)).toEqual([0, 960, 1920, 2880, 3840]);
  });
});

describe('gravações', () => {
  const map = { baseBpm: 60, offsetSec: 0.5, beats: [0.5, 1.5, 2.3, 3.0] };
  it('mapa de pulsos variável ida e volta, com ajuste do tempo 1', () => {
    expect(mediaToTick(1.9, map, PPQ)).toBeCloseTo(1.5 * PPQ);
    expect(tickToMedia(1.5 * PPQ, map, PPQ)).toBeCloseTo(1.9);
    expect(tickToMedia(0, { ...map, shiftBeats: 1 }, PPQ)).toBeCloseTo(1.5);
    expect(mediaToTick(2.5, { baseBpm: 60, offsetSec: 0.5 }, PPQ)).toBeCloseTo(2 * PPQ);
  });
});

describe('violoncelo C2 G2 D3 A3', () => {
  const at = (m: number) => { const f = chooseFingering(m)!; return `${'CGDA'[f.string]}${f.finger}`; };
  it('Ré maior na primeira posição', () => expect([38, 45, 50, 57, 42, 43].map(at)).toEqual(['C1', 'G1', 'D0', 'A0', 'C4', 'G0']));
  it('F#2 é sinalizado como extensão', () => expect(chooseFingering(42)!.position).toContain('extensão'));
  it('D-E-F# na corda Dó usa 1-2-4 (extensão), e D-E-F-G continua fechado', () => {
    const fingers = (ms: number[]) => frameHand(ms.map(m => chooseFingering(m)!)).map(f => f.finger);
    expect(fingers([38, 40, 42])).toEqual([1, 2, 4]);
    expect(fingers([45, 47, 49])).toEqual([1, 2, 4]);
    expect(fingers([42, 40, 38])).toEqual([4, 2, 1]);
    expect(fingers([38, 40, 41])).toEqual([1, 3, 4]);
  });
  it('notas vizinhas na mesma corda usam a mesma forma de mão sempre que uma forma comporta as duas', () => {
    const frames: Record<number, number>[] = [{ 2: 1, 3: 2, 4: 3, 5: 4 }, { 2: 1, 4: 2, 5: 3, 6: 4 }, { 3: 1, 4: 2, 5: 3, 6: 4 }];
    for (const base of BASES) for (const v of VERSIONS) {
      const l = lineFor(fromBase(base), v.id);
      l.slice(1).forEach((n, i) => {
        const a = l[i].fingering, b = n.fingering, bar = 480 * (base.meter.num * 4) / base.meter.den;
        if (Math.floor(l[i].tick / bar) !== Math.floor(n.tick / bar)) return; // entre compassos a forma pode mudar
        if (a.string !== b.string || a.offset < 2 || b.offset < 2 || a.offset > 6 || b.offset > 6) return;
        const holds = frames.filter(f => f[a.offset] && f[b.offset]);
        if (!holds.length) return; // mudança de forma inevitável
        const same = holds.some(f => f[a.offset] === a.finger && f[b.offset] === b.finger);
        // soltar a extensão (6º semitom ↔ 3º, com o dedo 1 parado) é mudança de forma legítima
        const release = [a, b].some(x => x.offset === 6 && x.finger === 4) && [a, b].some(x => x.offset === 3 && x.finger === 2);
        const shift = a.finger === b.finger; // o mesmo dedo desliza meio tom
        expect(same || shift || release, `${base.id} ${v.id} t${n.tick}: ${a.offset}/${a.finger} → ${b.offset}/${b.finger}`).toBe(true);
      });
    }
  });
  it('2ª posição baixa quando o trecho vai do 3º ao 6º semitom', () => {
    const f = frameHand([46, 49].map(m => chooseFingering(m)!));
    expect(f.map(x => x.finger)).toEqual([1, 4]);
  });
  it('respeita a tessitura', () => { expect(playable(35)).toBe(false); expect(playable(36)).toBe(true); expect(playable(68)).toBe(false); expect(fingerings(30)).toEqual([]); });
  it('altura científica', () => { expect(pitchName(36, { letter: 0, alter: 0 })).toBe('C2'); expect(pitchName(57, { letter: 5, alter: 0 })).toBe('A3'); });
  it('exercícios são tocáveis', () => EXERCISES.forEach(e => e.pattern.forEach(m => expect(playable(m), `${e.id} ${m}`).toBe(true))));
});

describe('gerador: todas as bases x todas as versões', () => {
  it('notas na tessitura, grafia coerente, sem sobreposição, com justificativa', () => {
    for (const base of BASES) {
      const p = fromBase(base);
      for (const v of VERSIONS) {
        const line = generateLine(segmentsOf(p), { meter: p.meter, key: parseKey(p.key), version: v.id, seed: 3 });
        expect(line.length, `${base.id} ${v.id}`).toBeGreaterThan(0);
        line.forEach((n, i) => {
          const id = `${base.id} ${v.id} ${noteName(n)} t${n.tick}`;
          expect(playable(n.midi), id).toBe(true);
          expect((((n.midi - n.spelled.alter) % 12) + 12) % 12, id).toBe([0, 2, 4, 5, 7, 9, 11][n.spelled.letter]);
          expect(n.dur, id).toBeGreaterThan(0);
          expect(n.tick + n.dur, id).toBeLessThanOrEqual(line[i + 1]?.tick ?? p.bars * barTicks(p.meter));
          expect(n.why.length, id).toBeGreaterThan(10);
        });
      }
    }
  });
  it('mesma semente, mesma linha; fundamentais caem na troca de acorde', () => {
    const p = fromBase(MODULE_1);
    expect(lineFor(p, 'walking')).toEqual(lineFor(p, 'walking'));
    const roots = lineFor(p, 'raiz');
    expect(roots.map(n => noteName(n).slice(0, -1))).toEqual(segmentsOf(p).map(s => spelledName(s.chord.root)));
  });
  it('walking: uma nota por tempo e fundamental no tempo 1', () => {
    const p = fromBase(BASES.find(b => b.id === 'jz01')!);
    const line = lineFor(p, 'walking');
    expect(line.length).toBe(p.bars * 4);
    for (const s of segmentsOf(p)) expect(((line.find(n => n.tick === s.start)!.midi % 12) + 12) % 12).toBe([0, 2, 4, 5, 7, 9, 11][s.chord.root.letter]);
  });
  it('antecipação entra meio tempo antes', () => {
    const line = lineFor(fromBase(MODULE_1), 'antecipacao');
    expect(line.some(n => n.tick === 1920 - PPQ / 2)).toBe(true);
    expect(line.some(n => n.tick === 1920)).toBe(false);
  });
});

describe('edição e projeto', () => {
  it('nota fixada sobrevive à nova variação e remoção vale', () => {
    let p = { ...fromBase(MODULE_1), version: 'walking' as const };
    const n = lineFor(p)[1];
    const pinned = { ...p, pins: { walking: { [n.tick]: { ...n, midi: 45 } } }, seed: 99 };
    expect(lineFor(pinned).find(x => x.tick === n.tick)!.midi).toBe(45);
    expect(lineFor({ ...p, pins: { walking: { [n.tick]: null } } }).some(x => x.tick === n.tick)).toBe(false);
  });
  it('duplicar e excluir compassos', () => {
    const p = fromBase(MODULE_1);
    const symbolsByBar = (q: typeof p) => segmentsOf(q).map(s => s.symbol).join(' ');
    expect(symbolsByBar(duplicateBars(p, 0, 1))).toBe('D G D G A7 D D G A7 D');
    expect(symbolsByBar(removeBars(p, 1, 2))).toBe('D D D G A7 D');
  });
  it('transpor projeto', () => expect(transposeProject(fromBase(MODULE_1), 'G').chords[2].symbol).toBe('D7'));
  it('todas as bases têm cifras válidas e compassos preenchidos', () => BASES.forEach(b => {
    const c = chartOf(b);
    c.events.forEach(e => expect(parseChord(e.symbol), `${b.id} ${e.symbol}`).not.toBeNull());
    expect(segments(c.events, c.bars, b.meter).reduce((a, s) => a + s.end - s.start, 0)).toBe(c.bars * barTicks(b.meter));
  }));
});

describe('notação e exportação', () => {
  const p = { ...fromBase(MODULE_1), version: 'ghost' as const };
  it('cada compasso escrito soma a duração exata', () => {
    for (const base of BASES) for (const v of VERSIONS) {
      const q = fromBase(base);
      notate(lineFor(q, v.id), q.bars, q.meter).forEach((bar, i) => expect(bar.reduce((a, x) => a + x.dur * 1, 0), `${base.id} ${v.id} c${i + 1}`).toBe(barTicks(q.meter)));
    }
  });
  it('MIDI: cabeçalho, andamento e pares on/off', () => {
    const notes = lineFor(p);
    const bytes = toMidi([{ name: 'cello', channel: 0, notes }], 80, M44);
    expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd');
    const hex = Buffer.from(bytes).toString('hex');
    expect(hex).toContain('ff51030b71b0'); // 750000 µs por semínima
    expect((hex.match(/90[0-7][0-9a-f]/g) ?? []).length).toBeGreaterThanOrEqual(notes.length);
  });
  it('MusicXML em clave de fá com 8 compassos', () => {
    const xml = toMusicXml('x', lineFor(p), p.chords, p.bars, p.meter, parseKey(p.key));
    expect(xml).toContain('<sign>F</sign>');
    expect(xml.match(/<measure /g)).toHaveLength(8);
    expect(xml).toContain('<fifths>2</fifths>');
  });
  it('WAV PCM estéreo', async () => {
    const b = new DataView(await encodeWav([new Float32Array([0, 1]), new Float32Array([0, -1])], 44100).arrayBuffer());
    expect(b.byteLength).toBe(52);
    expect(b.getUint32(24, true)).toBe(44100);
  });
  it('música montada: gravação substitui a base sintetizada', () => {
    const rec = buildSong({ ...p, recording: { source: 'arquivo', ref: 'x', name: 'x', baseBpm: 80, offsetSec: 0 } });
    expect(rec.events.some(e => e.kind === 'drum' || e.kind === 'key')).toBe(false);
    expect(buildSong(p).events.some(e => e.kind === 'drum')).toBe(true);
  });
});

describe('importação', () => {
  it('cifra sobre letra, barras e seções', () => {
    const r = importChords('[Intro]\nD  A/C#  Bm\nminha letra aqui\nRefrão:\nG A7 | D |', M44);
    expect(r.events.map(e => e.symbol)).toEqual(['D', 'A/C#', 'Bm', 'G', 'A7', 'D']);
    expect(r.events.map(e => e.tick)).toEqual([0, 1920, 3840, 5760, 6720, 7680]);
    expect(r.bars).toBe(5);
  });
  it('ChordPro', () => expect(importChords('{title: x}\n[C]la [G/B]la', M44).events.map(e => e.symbol)).toEqual(['C', 'G/B']));
});

describe('licenças e catálogo', () => {
  const file = 'library/metadata/catalog.json';
  it.skipIf(!existsSync(file))('só licenças permitidas, com origem e arquivo presente', () => {
    const items = JSON.parse(readFileSync(file, 'utf8')).items;
    for (const it of items) {
      expect(it.license, it.id).toMatch(/^(CC0|Domínio público|CC BY(-SA)? )/);
      expect(it.license, it.id).not.toMatch(/NC|ND/);
      expect(it.pageUrl && it.licenseUrl && it.checkedAt && it.author, it.id).toBeTruthy();
      expect(existsSync('library/' + it.file), it.file).toBe(true);
    }
  });
  it.skipIf(!existsSync('library/instruments/manifest.json'))('samples declarados existem', () => {
    const m = JSON.parse(readFileSync('library/instruments/manifest.json', 'utf8'));
    expect(m.license).toBe('CC0-1.0');
    Object.values(m.instruments as Record<string, { file: string }[]>).flat().forEach(e => expect(existsSync('library/instruments/' + e.file), e.file).toBe(true));
  });
});

describe('estabilidade de andamento (relógio simulado)', () => {
  type E = { tick: number; ch: string };
  const spt = (bpm: number) => 60 / (bpm * PPQ);
  const bar = 1920, total = bar * 8;
  const channels = ['metronomo', 'cello', 'piano', 'bateria'];
  const events: E[] = [];
  for (let t = 0; t < total; t += PPQ) for (const ch of channels) events.push({ tick: t, ch });

  /** Roda com despertares irregulares (5 a 200 ms), como um navegador ocupado. */
  function run(seconds: number, hooks: Record<number, (s: Scheduler<E>) => void> = {}, boundary?: (pass: number) => Plan<E> | void) {
    const s = new Scheduler<E>();
    s.loopStart = 0; s.loopEnd = total; s.loop = true;
    s.onBoundary = boundary ?? null;
    s.start({ events, spt: spt(80) }, 0, 1);
    const out: { at: number; time: number; ch: string }[] = [];
    let now = 0.9, seed = 7;
    const todo = Object.keys(hooks).map(Number).sort((a, b) => a - b);
    // o motor agenda uma primeira vez logo ao iniciar, antes do primeiro pulso
    s.advance(now + 0.35, e => out.push({ at: e.at, time: e.time, ch: e.ev.ch }));
    while (now < 1 + seconds) {
      seed = (seed * 48271) % 2147483647;
      now += 0.005 + (seed % 195) / 1000;
      while (todo.length && todo[0] <= now - 1) hooks[todo.shift()!](s);
      s.advance(now + 0.35, e => { out.push({ at: e.at, time: e.time, ch: e.ev.ch }); expect(e.time).toBeGreaterThanOrEqual(now - 1e-9); });
    }
    return { s, out };
  }
  const maxDrift = (times: number[], step: number) => Math.max(...times.map((t, i) => Math.abs(t - (times[0] + i * step))));

  it('5 minutos a 80 BPM: cada canal a 0,750 s, sem deriva, sem perda nem repetição', () => {
    const { out } = run(300);
    for (const ch of channels) {
      const t = out.filter(e => e.ch === ch).map(e => e.time);
      expect(t.length).toBeGreaterThan(395);
      expect(maxDrift(t, 0.75)).toBeLessThan(1e-6);
    }
  });
  it('trocar de variação durante a execução não desloca a grade', () => {
    const other = { events: events.map(e => ({ ...e })), spt: spt(80) };
    const { out } = run(60, { 7: s => s.update(other, PPQ), 13: s => s.update({ events, spt: spt(80) }, PPQ), 31: s => s.update(other, PPQ) });
    const t = out.filter(e => e.ch === 'cello').map(e => e.time);
    expect(maxDrift(t, 0.75)).toBeLessThan(1e-6);
  });
  it('troca na virada do loop (comparar linhas) mantém o pulso', () => {
    const { out, s } = run(100, {}, () => ({ events: [...events], spt: spt(80) }));
    expect(s.pass).toBeGreaterThanOrEqual(4);
    expect(maxDrift(out.filter(e => e.ch === 'bateria').map(e => e.time), 0.75)).toBeLessThan(1e-6);
  });
  it('80 para 90 BPM: entra num pulso, todos os canais juntos, sem salto', () => {
    const { out } = run(40, { 10: s => s.update({ events, spt: spt(90) }, PPQ) });
    const t = out.filter(e => e.ch === 'metronomo').map(e => e.time);
    const gaps = t.slice(1).map((x, i) => +(x - t[i]).toFixed(6));
    const change = gaps.indexOf(+(60 / 90).toFixed(6));
    expect(change).toBeGreaterThan(10);
    expect(new Set(gaps.slice(0, change))).toEqual(new Set([0.75]));
    expect(new Set(gaps.slice(change))).toEqual(new Set([+(60 / 90).toFixed(6)]));
    for (const ch of channels) expect(out.filter(e => e.ch === ch).map(e => e.time)).toEqual(t);
  });
  it('posição (cursor e braço) é contínua, inclusive na mudança de BPM', () => {
    const s = new Scheduler<E>();
    s.loopStart = 0; s.loopEnd = total;
    s.start({ events, spt: spt(80) }, 0, 1);
    s.advance(10, () => {});
    s.update({ events, spt: spt(90) }, PPQ);
    let last = s.unrolledAt(9.9);
    for (let now = 9.9; now < 13; now += 1 / 60) {
      s.advance(now + 0.35, () => {});
      const u = s.unrolledAt(now);
      expect(u - last).toBeGreaterThanOrEqual(-1e-6);
      expect(u - last).toBeLessThan((1 / 60) / spt(90) + 1);
      last = u;
    }
  });
  it('reiniciar volta ao mesmo andamento e ao tick pedido', () => {
    const s = new Scheduler<E>();
    s.loopEnd = total;
    s.start({ events, spt: spt(80) }, 0, 1);
    s.advance(20, () => {});
    s.start({ events, spt: spt(80) }, bar, 30);
    const got: number[] = [];
    s.advance(32, e => got.push(e.time));
    expect(got[0]).toBe(30);
    expect(s.positionAt(30.75)).toBeCloseTo(bar + PPQ);
  });
});

describe('regressões da revisão musical', () => {
  it('cifras brasileiras', () => {
    expect(tones('C(9)')).toBe('C E G D');
    expect(tones('Em7(5-)')).toBe('E G Bb D');
    expect(tones('G7/4')).toBe('G C D F');
    expect(tones('D4')).toBe('D G A');
    expect(tones('C5')).toBe('C G');
    expect(importChords('| D4 D | G7/4 G | A | Em7(5-) |', M44).bars).toBe(4);
  });
  it('walking não usa nota que contradiz a terça e aproxima na oitava certa, inclusive na volta', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const p = { ...fromBase(BASES.find(b => b.id === 'jz01')!), seed };
      const line = lineFor(p, 'cromatico');
      line.filter(n => n.chord === 'A7' && n.role.startsWith('nota de passagem')).forEach(n => expect(noteName(n).startsWith('C') && !noteName(n).startsWith('C#')).toBe(false));
      const last = line[line.length - 1];
      expect(Math.abs(last.midi - line[0].midi), `semente ${seed}`).toBeLessThanOrEqual(2);
    }
  });
  it('arpejo não salta oitava acima da própria fundamental', () => {
    const line = lineFor(fromBase(MODULE_1), 'arpejo');
    line.slice(1).forEach((n, i) => { if (n.tick % 1920 !== 0) expect(Math.abs(n.midi - line[i].midi), `t${n.tick}`).toBeLessThan(10); });
  });
});

describe('revisão do usuário: walking e forma da mão', () => {
  const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
  const walks = ['walking', 'cromatico'] as const;
  it('toda aproximação chega à próxima nota por até 2 semitons (ou quinta), inclusive na volta do loop', () => {
    for (const base of BASES) for (const v of walks) for (const seed of seeds) {
      const l = lineFor({ ...fromBase(base), seed }, v);
      l.forEach((n, i) => {
        if (!/aproximação/.test(n.role)) return;
        const d = Math.abs(l[(i + 1) % l.length].midi - n.midi);
        const fine = n.role === 'aproximação diatônica' ? d <= 2 || d === 5 || d === 7 : d <= 2;
        expect(fine, `${base.id} ${v} s${seed} t${n.tick}: ${d} semitons`).toBe(true);
      });
    }
  });
  it('Módulo 1: o 4º tempo nunca salta para a fundamental em outra oitava', () => {
    for (const seed of seeds) {
      const l = lineFor({ ...fromBase(MODULE_1), seed }, 'walking');
      l.forEach((n, i) => { if (n.tick % 1920 === 1440) expect(Math.abs(l[(i + 1) % l.length].midi - n.midi), `s${seed} t${n.tick}`).toBeLessThanOrEqual(7); });
    }
  });
  it('mesma nota no mesmo compasso tem o mesmo dedo; extensão só onde o compasso pede', () => {
    for (const base of BASES) for (const v of VERSIONS) {
      const bar = 480 * (base.meter.num * 4) / base.meter.den;
      const bars = new Map<number, ReturnType<typeof lineFor>>();
      lineFor(fromBase(base), v.id).forEach(n => bars.set(Math.floor(n.tick / bar), [...(bars.get(Math.floor(n.tick / bar)) ?? []), n]));
      for (const [b, notes] of bars) {
        const needs = notes.some(n => n.fingering.offset === 6);
        notes.forEach(n => {
          if (!needs && n.fingering.offset >= 2 && n.fingering.offset <= 5) expect(n.fingering.position, `${base.id} ${v.id} c${b + 1}`).toBe('1ª posição');
        });
      }
    }
  });
});

describe('forma fechada quando a 1ª posição resolve o compasso', () => {
  it('walking e demais linhas do módulo 1 não usam extensão à toa', () => {
    const closed: Record<number, number> = { 2: 1, 3: 2, 4: 3, 5: 4 };
    for (const version of ['raiz', 'two', 'walking'] as const) {
      const line = lineFor(fromBase(MODULE_1), version);
      const bars = new Map<number, typeof line>();
      for (const n of line) bars.set(Math.floor(n.tick / 1920), [...(bars.get(Math.floor(n.tick / 1920)) ?? []), n]);
      for (const [bar, notes] of bars) {
        const stopped = notes.filter(n => n.fingering.offset > 0);
        if (!stopped.every(n => closed[n.fingering.offset])) continue;
        for (const n of stopped) expect(n.fingering.finger, `${version} compasso ${bar + 1}`).toBe(closed[n.fingering.offset]);
      }
    }
  });
});
