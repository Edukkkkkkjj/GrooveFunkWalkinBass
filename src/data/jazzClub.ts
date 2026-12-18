// Repertório 100% original do Clube de Jazz (4 temas clássicos de estudo) + gerador de banda de quinteto:
// - Bateria de jazz (ride swing, chimbal 2 e 4, bumbo feathering, caixa conversando nos contratempos)
// - Piano comping (voicings abertos sem invadir o grave do baixo, >= F3)
// - Trompete (aberto ou surdina Harmon) e Sax alternando solos por chorus com pausas naturais e articulações humanas
// - Trombone fazendo a "cola" harmônica nos médios-graves (3ª e 7ª) sem brigar com o solista
// - Guia de baixo opcional (mudo por padrão no Clube de Jazz para deixar o espaço 100% livre ao aluno)
import { Meter, PPQ, Segment, barTicks, chordTone, fifth, mod, parseKey, pcOf, progression, segments, seventhOrSixth, third } from '../core/music';
import { Note, generateLine } from '../core/generator';
import type { DrumHit, KeyNote } from '../core/backing';

export type HornInst = 'trumpet' | 'sax' | 'trombone';
export type HornArtic = 'normal' | 'scoop' | 'fall' | 'rip' | 'swell' | 'staccato' | 'marcato' | 'ghost';
export type HornRole = 'solo' | 'glue' | 'trading';

export interface HornEvent {
  tick: number;
  dur: number;
  midi: number;
  vel: number;
  inst: HornInst;
  artic: HornArtic;
  role: HornRole;
  bar: number;
  chord: string;
}

export interface JazzTheme {
  id: string;
  title: string;
  subtitle: string;
  key: string;
  bpm: number;
  swing: number;
  meter: Meter;
  chart: string;
  bars: number;
  tip: string;
}

const M44: Meter = { num: 4, den: 4 };

export const JAZZ_THEMES: JazzTheme[] = [
  {
    id: 'jazz-blues-f',
    title: 'Blues de Jazz em F',
    subtitle: '12 compassos · Cadência clássica com turnaround ii–V',
    key: 'F',
    bpm: 116,
    swing: 0.65,
    meter: M44,
    bars: 12,
    chart: 'F7 | Bb7 | F7 | Cm7 F7 | Bb7 | Bdim7 | F7 | D7 | Gm7 | C7 | F7 D7 | Gm7 C7',
    tip: 'Crave a fundamental no tempo 1 (especialmente na chegada em B♭7 no compasso 5 e Gm7 no compasso 9) e deixe o walking respirar com o prato.',
  },
  {
    id: 'standard-iivi-c',
    title: 'Standard ii–V–I em C',
    subtitle: '16 compassos · Progressão de clube com modulação passageira para o IV',
    key: 'C',
    bpm: 122,
    swing: 0.64,
    meter: M44,
    bars: 16,
    chart: 'Dm7 | G7 | Cmaj7 | A7 | Dm7 | G7 | Cmaj7 | C7 | Fmaj7 | Fm7 | Em7 | A7 | Dm7 | G7 | Cmaj7 A7 | Dm7 G7',
    tip: 'Observe a virada C7 → Fmaj7 → Fm7 → Em7 nos compassos 8–11: ótimo trecho para aproximações cromáticas descendentes.',
  },
  {
    id: 'modal-dm',
    title: 'Jazz Modal em Dm',
    subtitle: '16 compassos · Forma AABA dórica subindo meio tom na ponte (E♭m7)',
    key: 'Dm',
    bpm: 112,
    swing: 0.64,
    meter: M44,
    bars: 16,
    chart: 'Dm7 | % | % | % | Dm7 | % | % | % | Ebm7 | % | % | % | Dm7 | % | Dm7 | A7',
    tip: 'Com 8 compassos no mesmo acorde (Dm7), construa arco melódico no seu walking e sinta o salto de meio tom para E♭m7 no compasso 9!',
  },
  {
    id: 'rhythm-changes-bb',
    title: 'Rhythm Changes (Estudo em B♭)',
    subtitle: '16 compassos · Turnarounds ágeis + ponte de dominantes no ciclo das quintas',
    key: 'Bb',
    bpm: 132,
    swing: 0.61,
    meter: M44,
    bars: 16,
    chart: 'Bbmaj7 G7 | Cm7 F7 | Bbmaj7 G7 | Cm7 F7 | Fm7 Bb7 | Ebmaj7 Edim7 | Bbmaj7 F7 | Bbmaj7 | D7 | % | G7 | % | C7 | % | F7 | %',
    tip: 'Na seção A há 2 acordes por compasso (use fundamental + aproximação); na ponte (compassos 9–16) cada dominante dura 2 compassos inteiros.',
  },
];

export function themeSegments(theme: JazzTheme): Segment[] {
  const { events, bars } = progression(theme.chart, theme.meter);
  return segments(events, bars, theme.meter);
}

function prng(seed: number) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Notas seguras (chord tones + tensões musicais sem avoid notes) para solos sobre um acorde. */
export function safeSoloPcs(seg: Segment): number[] {
  const c = seg.chord;
  const root = pcOf(c.root);
  const pcs = new Set<number>(c.degrees.map(d => pcOf(chordTone(c, d))));
  // Adiciona tensões seguras conforme a qualidade (jamais avoid notes como 4ª natural em maj7/7 ou b6 em m7!)
  if (c.quality === 'maj') {
    pcs.add(mod(root + 2, 12)); // 9ª
    pcs.add(mod(root + 9, 12)); // 6ª / 13ª
  } else if (c.quality === 'min') {
    pcs.add(mod(root + 2, 12)); // 9ª
    pcs.add(mod(root + 5, 12)); // 11ª
    pcs.add(mod(root + 9, 12)); // 6ª dórica
  }
  return [...pcs];
}

function nearestInRange(pc: number, target: number, lo: number, hi: number): number {
  let best = -1;
  for (let m = lo; m <= hi; m++) {
    if (mod(m, 12) === pc && (best < 0 || Math.abs(m - target) < Math.abs(best - target))) best = m;
  }
  return best >= 0 ? best : target;
}

/** Bateria de jazz humanizada: ride em swing, chimbal pisado no 2 e 4, feathering no bumbo e caixa conversando. */
export function buildJazzDrums(bars: number, meter: Meter, seed = 1): DrumHit[] {
  const rand = prng(seed * 911 + 17);
  const out: DrumHit[] = [];
  const bar = barTicks(meter);
  const q = PPQ;
  const e = PPQ / 2;

  for (let b = 0; b < bars; b++) {
    const s = b * bar;
    for (let beat = 0; beat < 4; beat++) {
      const t = s + beat * q;
      const isBack = beat === 1 || beat === 3;
      // Ride: padrão "ting — ting-ta-ting" com acento musical no 2 e 4 + microvariação humana
      out.push({ tick: t, drum: 'ride', vel: (isBack ? 0.68 : 0.54) + (rand() - 0.5) * 0.08 });
      if (isBack || rand() < 0.22) {
        out.push({ tick: t + e, drum: 'ride', vel: 0.42 + (rand() - 0.5) * 0.08 });
      }
      // Chimbal pisado firme no 2 e no 4
      if (isBack) {
        out.push({ tick: t, drum: 'hat', vel: 0.58 + (rand() - 0.5) * 0.05 });
      }
      // Feathering: bumbo levíssimo no 1-2-3-4 (sentido mais que ouvido)
      out.push({ tick: t, drum: 'kick', vel: 0.14 + (beat === 0 ? 0.03 : 0) });
    }
    // Caixa solta conversando nos contratempos (sem virar marcha robótica!)
    const compPattern = Math.floor(rand() * 4);
    if (compPattern === 0) {
      out.push({ tick: s + q + e, drum: 'snare', vel: 0.28 });
      out.push({ tick: s + 3 * q + e, drum: 'rim', vel: 0.34 });
    } else if (compPattern === 1) {
      out.push({ tick: s + 2 * q + e, drum: 'snare', vel: 0.36 });
    } else if (compPattern === 2) {
      out.push({ tick: s + e, drum: 'rim', vel: 0.26 });
      out.push({ tick: s + 3 * q + e, drum: 'snare', vel: 0.34 });
    } else {
      // Compasso mais aberto com só um comentário discreto
      out.push({ tick: s + 3 * q + e, drum: 'rim', vel: 0.24 });
    }
  }
  return out.sort((a, b) => a.tick - b.tick);
}

/** Piano comping aberto (3ª, 7ª e 9ª/6ª na região F3–B4, nunca invadindo a região grave do baixo). */
export function buildJazzPianoComping(segs: Segment[], meter: Meter, seed = 1): KeyNote[] {
  const rand = prng(seed * 613 + 7);
  const out: KeyNote[] = [];
  const q = PPQ;
  const e = PPQ / 2;
  const bar = barTicks(meter);

  for (const seg of segs) {
    const c = seg.chord;
    const root = pcOf(c.root);
    const t3 = pcOf(chordTone(c, third(c)));
    const t7 = pcOf(chordTone(c, seventhOrSixth(c) ?? fifth(c)));
    const t9 = mod(root + 2, 12);
    const t5 = pcOf(chordTone(c, fifth(c)));
    // Voicing sem fundamental grave (rootless A/B): 3ª, 7ª e tensão segura, tudo >= F3 (MIDI 53)
    const rawPcs = c.quality === 'dim' ? [t3, t5, t7] : [t3, t7, t9];
    const voiced = [...new Set(rawPcs)].map(pc => 53 + mod(pc - 53, 12)).sort((a, b) => a - b);
    // Abre um pouco se ficou muito fechado
    if (voiced.length >= 2 && voiced[1] - voiced[0] <= 2) voiced[1] += 12;

    const len = seg.end - seg.start;
    const pushChord = (tick: number, dur: number, vel: number) => {
      if (tick >= seg.end) return;
      const safeDur = Math.min(dur, seg.end - tick);
      for (const midi of voiced) out.push({ tick, dur: safeDur, midi, vel });
    };

    if (len < bar) {
      // 2 acordes por compasso: ataque sincopado limpo
      pushChord(seg.start, Math.min(q * 0.9, len), 0.44);
      if (len >= q * 1.5 && rand() < 0.65) pushChord(seg.start + q + e, e * 0.85, 0.36);
    } else {
      const style = Math.floor(rand() * 3);
      if (style === 0) {
        // Charleston swing: tempo 1 + "e" do 2
        pushChord(seg.start, q * 0.85, 0.46);
        pushChord(seg.start + q + e, q * 1.1, 0.40);
      } else if (style === 1) {
        // Antecipação no "e" do 1 + acento curto no 3
        pushChord(seg.start + e, q * 1.1, 0.42);
        pushChord(seg.start + 2 * q + e, e * 0.9, 0.38);
      } else {
        // Comping aberto (deixa espaço)
        pushChord(seg.start + q + e, q * 1.4, 0.42);
        if (rand() < 0.5) pushChord(seg.start + 3 * q + e, e * 0.85, 0.34);
      }
    }
  }
  return out.sort((a, b) => a.tick - b.tick);
}

/**
 * Gera os sopros de um chorus:
 * - Soloista único por chorus (Trompete nos chorus pares, Sax nos ímpares — nunca dois solando ao mesmo tempo!)
 * - Pausas naturais de respiração entre frases
 * - Articulações humanas (scoop, fall, rip, swell, staccato, marcato, ghost)
 * - Trombone fazendo a "cola" harmônica (notas-guia de 3ª e 7ª nos médios-graves)
 */
export function buildJazzHorns(
  segs: Segment[],
  meter: Meter,
  chorusIndex: number,
  seed = 1,
): { soloist: 'trumpet' | 'sax'; events: HornEvent[] } {
  const soloist: 'trumpet' | 'sax' = chorusIndex % 2 === 0 ? 'trumpet' : 'sax';
  const rand = prng((seed + 1) * 1009 + chorusIndex * 313);
  const bar = barTicks(meter);
  const q = PPQ;
  const e = PPQ / 2;
  const out: HornEvent[] = [];

  // Faixas confortáveis para cada instrumento (sem invadir o registro grave do baixo!)
  const soloRange: [number, number] = soloist === 'trumpet' ? [62, 79] : [55, 72]; // D4–G5 (tpt) / G3–C5 (sax)
  const boneRange: [number, number] = [48, 60]; // C3–C4 (cola nos médios-graves)

  let prevSoloMidi = soloist === 'trumpet' ? 69 : 62;
  let prevBoneMidi = 54;

  // Agrupa segmentos por compasso para construir frases naturais de 2 compassos + respiração
  const totalBars = Math.max(1, Math.round(segs[segs.length - 1].end / bar));
  const segAt = (tick: number) => segs.find(s => tick >= s.start && tick < s.end) ?? segs[segs.length - 1];

  for (let b = 0; b < totalBars; b++) {
    const barStart = b * bar;
    const barSeg = segAt(barStart);

    // ---- 1. SOLOISTA (Trompete OU Sax) com pausas naturais de respiração ----
    // A cada 4 compassos, o 4º compasso respira (pausa longa de 2–4 tempos) + variação orgânica
    const phrasePos = b % 4;
    const isRestBar = phrasePos === 3 && rand() < 0.7;

    if (!isRestBar) {
      const pattern = phrasePos === 0 ? 0 : phrasePos === 2 ? 2 : Math.floor(rand() * 3);
      // Cada padrão deixa espaço real (pausas antes/depois) para soar como músico respirando
      const slots: { offset: number; dur: number; artic: HornArtic; vel: number }[] =
        pattern === 0
          ? [
              // Entra no "e" do 1 com scoop + frase sincopada terminando em fall
              { offset: e, dur: q, artic: 'scoop', vel: 0.78 },
              { offset: q + e, dur: e, artic: 'ghost', vel: 0.45 },
              { offset: 2 * q, dur: e, artic: 'marcato', vel: 0.86 },
              { offset: 2 * q + e, dur: q, artic: 'fall', vel: 0.76 },
            ]
          : pattern === 1
            ? [
                // Nota longa com swell (fp/crescendo) + comentário staccato
                { offset: q, dur: q + e, artic: 'swell', vel: 0.80 },
                { offset: 3 * q, dur: e, artic: 'staccato', vel: 0.84 },
              ]
            : [
                // Rip expressivo entrando na 2ª metade do compasso + resolução leve
                { offset: q + e, dur: q, artic: phrasePos === 2 ? 'rip' : 'scoop', vel: 0.86 },
                { offset: 2 * q + e, dur: e, artic: 'staccato', vel: 0.78 },
                { offset: 3 * q, dur: q * 0.8, artic: 'fall', vel: 0.72 },
              ];

      for (const sl of slots) {
        const tick = barStart + sl.offset;
        const activeSeg = segAt(tick);
        const safePcs = safeSoloPcs(activeSeg);
        // Escolhe nota próxima da anterior (condução melódica suave) dentro dos tons seguros do acorde atual
        const candidates = safePcs
          .map(pc => nearestInRange(pc, prevSoloMidi + (rand() < 0.5 ? 2 : -2), soloRange[0], soloRange[1]))
          .sort((a, bMidi) => Math.abs(a - prevSoloMidi) - Math.abs(bMidi - prevSoloMidi));
        const pickIdx = Math.min(candidates.length - 1, Math.floor(rand() * Math.min(3, candidates.length)));
        const midi = candidates[pickIdx];
        prevSoloMidi = midi;
        // Garante que a nota não invada o acorde seguinte (evita choque harmônico na troca de acorde!)
        const maxDur = Math.max(e * 0.6, activeSeg.end - tick - 20);
        out.push({
          tick,
          dur: Math.min(sl.dur, maxDur),
          midi,
          vel: sl.vel,
          inst: soloist,
          artic: sl.artic,
          role: 'solo',
          bar: b,
          chord: activeSeg.symbol,
        });
      }
    }

    // ---- 2. TROMBONE ("Cola" nos médios-graves: notas-guia 3ª e 7ª nos compassos de apoio) ----
    // Entra suavemente em compassos alternados ou na respiração do solista, sem competir com o trompete
    const boneSpeaks = isRestBar || (b % 2 === 1 && rand() < 0.75);
    if (boneSpeaks) {
      const guideDeg = rand() < 0.55 ? third(barSeg.chord) : (seventhOrSixth(barSeg.chord) ?? third(barSeg.chord));
      const guidePc = pcOf(chordTone(barSeg.chord, guideDeg));
      const boneMidi = nearestInRange(guidePc, prevBoneMidi, boneRange[0], boneRange[1]);
      prevBoneMidi = boneMidi;
      const tick = isRestBar ? barStart + e : barStart + 2 * q + e;
      const activeSeg = segAt(tick);
      const safeGuideDeg = third(activeSeg.chord);
      const finalMidi = activeSeg === barSeg
        ? boneMidi
        : nearestInRange(pcOf(chordTone(activeSeg.chord, safeGuideDeg)), prevBoneMidi, boneRange[0], boneRange[1]);
      const maxDur = Math.max(e * 0.7, activeSeg.end - tick - 20);
      out.push({
        tick,
        dur: Math.min(isRestBar ? q * 1.6 : q * 1.1, maxDur),
        midi: finalMidi,
        vel: isRestBar ? 0.66 : 0.54,
        inst: 'trombone',
        artic: isRestBar ? 'swell' : 'normal',
        role: 'glue',
        bar: b,
        chord: activeSeg.symbol,
      });
    }
  }

  return { soloist, events: out.sort((a, b) => a.tick - b.tick) };
}

/** Gera a linha de baixo de referência (walking bass) para quem ligar o botão opcional "Ouvir guia de baixo". */
export function buildOptionalJazzBassGuide(theme: JazzTheme, seed = 1): Note[] {
  const segs = themeSegments(theme);
  return generateLine(segs, {
    meter: theme.meter,
    key: parseKey(theme.key),
    version: 'walking',
    seed,
  });
}
