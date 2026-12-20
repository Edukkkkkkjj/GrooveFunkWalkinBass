// Acompanhamento original (bateria + teclado) gerado a partir da grade de acordes.
// Inclui padrões dedicados para Valsa Jazz 3/4, Compasso Composto 6/8 e opção de entrada gradual por seção.
import { PPQ, Meter, Segment, barTicks, beatTicks, chordTone, pcOf, mod } from './music';

export type Style = 'simples' | 'swing' | 'funk' | 'soul' | 'bossa';
export type Drum = 'kick' | 'snare' | 'hat' | 'ride' | 'rim';
export interface DrumHit { tick: number; drum: Drum; vel: number }
export interface KeyNote { tick: number; dur: number; midi: number; vel: number }

export interface BackingOptions {
  /** Quando true em músicas com >= 8 compassos, bateria e teclado entram gradualmente nos 2 primeiros compassos em vez de bater tudo forte no tick 0. */
  gradualIntro?: boolean;
}

export function drums(style: Style, bars: number, m: Meter, opts?: BackingOptions): DrumHit[] {
  const out: DrumHit[] = [];
  const bar = barTicks(m), beat = beatTicks(m), beats = bar / beat;
  const gradual = !!opts?.gradualIntro && bars >= 8;
  const isWaltz34 = m.num === 3 && m.den === 4;
  const isCompound = beat === PPQ * 1.5;

  const hit = (tick: number, drum: Drum, vel: number) => out.push({ tick, drum, vel });

  for (let b = 0; b < bars; b++) {
    const s = b * bar;
    const isIntroBar1 = gradual && b === 0;
    const isIntroBar2 = gradual && b === 1;

    // 1. VALSA JAZZ 3/4: pulso ternário real (1 forte no prato/bumbo leve, 2 e 3 no chimbal + skip no "e" do 2)
    if (isWaltz34) {
      hit(s, 'ride', isIntroBar1 ? 0.48 : 0.68);
      if (!isIntroBar1) hit(s, 'kick', isIntroBar2 ? 0.2 : 0.3);
      hit(s + beat, 'ride', isIntroBar1 ? 0.42 : 0.56);
      hit(s + beat, 'hat', isIntroBar1 ? 0.36 : 0.54);
      if (!isIntroBar1) hit(s + beat + beat / 2, 'ride', 0.42);
      hit(s + 2 * beat, 'ride', isIntroBar1 ? 0.4 : 0.52);
      hit(s + 2 * beat, 'hat', isIntroBar1 ? 0.32 : 0.46);
      continue;
    }

    // 2. COMPASSO COMPOSTO (6/8, 12/8): subdivisão ternária 3+3, bumbo no 1 e caixa/aro no 4 (2º pulso pontuado)
    if (isCompound) {
      for (let i = 0; i < beats; i++) {
        const t = s + i * beat;
        const subStep = beat / 3;
        for (let k = 0; k < 3; k++) {
          const piece: Drum = style === 'swing' ? 'ride' : 'hat';
          hit(t + k * subStep, piece, (k === 0 ? 0.58 : k === 2 ? 0.36 : 0.26) * (isIntroBar1 ? 0.78 : 1));
        }
        if (!isIntroBar1) {
          if (i % 2 === 0) {
            hit(t, 'kick', isIntroBar2 ? 0.62 : 0.82);
            if (!isIntroBar2 && style === 'soul') hit(t + 2 * subStep, 'kick', 0.42);
          } else {
            hit(t, style === 'soul' ? 'rim' : 'snare', isIntroBar2 ? 0.55 : 0.78);
          }
        }
      }
      continue;
    }

    for (let i = 0; i < beats; i++) {
      const t = s + i * beat;
      const back = i % 2 === 1 && beats % 2 === 0 ? true : beats % 2 === 1 && i === Math.floor(beats / 2) + (beats > 3 ? 1 : 0);

      if (style === 'swing') {
        hit(t, 'ride', isIntroBar1 ? 0.46 : 0.6);
        if (i % 2 === 1) {
          hit(t + beat / 2, 'ride', isIntroBar1 ? 0.34 : 0.45);
          hit(t, 'hat', isIntroBar1 ? 0.4 : 0.55);
        }
        if (!isIntroBar1) hit(t, 'kick', isIntroBar2 ? 0.14 : 0.18);
        continue;
      }
      if (style === 'bossa') {
        hit(t, 'hat', isIntroBar1 ? 0.3 : 0.38);
        hit(t + beat / 2, 'hat', isIntroBar1 ? 0.2 : 0.25);
        if (!isIntroBar1) {
          if (i % 2 === 0) hit(t, 'kick', isIntroBar2 ? 0.46 : 0.6);
          else hit(t + beat / 2, 'kick', isIntroBar2 ? 0.38 : 0.5);
        }
        if (!isIntroBar1 || i === 0) {
          if (i === 0 || i === 3) hit(t, 'rim', isIntroBar1 ? 0.36 : 0.5);
          if (i === 1) hit(t + beat / 2, 'rim', isIntroBar1 ? 0.34 : 0.48);
        }
        continue;
      }
      const sub = style === 'funk' ? 4 : 2;
      for (let k = 0; k < sub; k++) {
        hit(t + (k * beat) / sub, 'hat', (k === 0 ? 0.55 : 0.3) * (isIntroBar1 ? 0.78 : 1));
      }
      if (!isIntroBar1) {
        if (back) hit(t, style === 'soul' ? 'rim' : 'snare', isIntroBar2 ? 0.6 : 0.8);
        else hit(t, 'kick', isIntroBar2 ? 0.65 : 0.85);
      }
    }
    if (!isIntroBar1 && !isIntroBar2 && style === 'funk' && beats === 4) {
      hit(s + PPQ * 1.75, 'kick', 0.6);
      hit(s + PPQ * 2.5, 'kick', 0.7);
      hit(s + PPQ * 1.75, 'snare', 0.2);
    }
    if (!isIntroBar1 && !isIntroBar2 && style === 'soul' && beats === 4) {
      hit(s + PPQ * 2.5, 'kick', 0.55);
    }
  }
  return out;
}

/** Voicing médio (G3–F#4) sem a fundamental grave, para não ocupar o registro do baixo. */
export function voicing(seg: Segment): number[] {
  const c = seg.chord;
  const degrees = c.degrees.length > 3 ? c.degrees.filter(d => d !== '5' && d !== '1') : c.degrees;
  return degrees.slice(0, 4).map(d => 55 + mod(pcOf(chordTone(c, d)) - 55, 12)).sort((a, b) => a - b);
}

export function keys(style: Style, segs: Segment[], m: Meter, opts?: BackingOptions): KeyNote[] {
  const out: KeyNote[] = [];
  const beat = beatTicks(m), bar = barTicks(m);
  const totalBars = segs.length ? Math.round(segs[segs.length - 1].end / bar) : 0;
  const gradual = !!opts?.gradualIntro && totalBars >= 8;
  const isWaltz34 = m.num === 3 && m.den === 4;
  const isCompound = beat === PPQ * 1.5;

  for (const seg of segs) {
    // Em entrada gradual, o teclado deixa o 1º compasso respirar com a condução (entra suavemente a partir do 2º compasso)
    if (gradual && seg.end <= bar) continue;
    const notes = voicing(seg);
    const velScale = gradual && seg.start < 2 * bar ? 0.78 : 1;
    const chord = (tick: number, dur: number, vel: number) => {
      if (tick < seg.end && (!gradual || tick >= bar)) {
        for (const midi of notes) out.push({ tick, dur: Math.min(dur, seg.end - tick), midi, vel: vel * velScale });
      }
    };

    if (isWaltz34) {
      for (let t = seg.start - (seg.start % bar); t < seg.end; t += bar) {
        if (t >= seg.start) chord(t, PPQ * 0.85, 0.42);
        if (t + 2 * PPQ >= seg.start) chord(t + 2 * PPQ, PPQ * 0.7, 0.34);
      }
    } else if (isCompound) {
      for (let t = seg.start; t < seg.end; t += beat) {
        const isFirstPulse = mod(t, bar) === 0;
        chord(t, beat * 0.85, isFirstPulse ? 0.42 : 0.34);
      }
    } else if (style === 'swing' && beat === PPQ) {
      chord(seg.start, PPQ * 0.75, 0.45);
      chord(seg.start + PPQ * 1.5, PPQ / 2, 0.35);
    } else if (style === 'funk' && beat === PPQ) {
      for (let t = seg.start - (seg.start % bar); t < seg.end; t += bar) {
        for (const p of [1.5, 2.75, 3.5]) if (t + p * PPQ >= seg.start) chord(t + p * PPQ, PPQ / 4, 0.45);
        if (t >= seg.start) chord(t, PPQ / 4, 0.4);
      }
    } else if (style === 'bossa' && beat === PPQ) {
      for (let t = seg.start; t < seg.end; t += PPQ * 2) {
        chord(t, PPQ / 2, 0.4);
        chord(t + PPQ * 0.75, PPQ / 2, 0.35);
        chord(t + PPQ * 1.5, PPQ / 2, 0.35);
      }
    } else {
      chord(seg.start, seg.end - seg.start, 0.4);
    }
  }
  return out;
}
