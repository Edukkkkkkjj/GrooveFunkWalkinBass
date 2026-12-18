// Samplers (VSCO 2 CE, Virtuosity Drums, Karoryfer x bigcat — todos CC0) e fallback sintético. Funciona em AudioContext e OfflineAudioContext.
import type { Artic } from '../core/generator';

export type SampleInst = 'cello' | 'cello-arco' | 'double-bass' | 'piano';
interface Entry { midi: number; velocityLayer: number; peak: number; fpeak: number; confidence: number; buffer: AudioBuffer; rms: number; onset: number }

/** Nível médio do corpo da nota e onde o som realmente começa (arcadas têm entrada lenta). */
function measure(buffer: AudioBuffer) {
  const d = buffer.getChannelData(0), sr = buffer.sampleRate, hop = Math.floor(sr * 0.02);
  const rmsOf = (a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, b - a)); };
  const rms = rmsOf(Math.min(Math.floor(sr * 0.3), d.length), Math.min(sr, d.length));
  let onset = 0;
  for (let i = 0; i + hop < Math.min(d.length, sr); i += hop) if (rmsOf(i, i + hop) > rms * 0.25) { onset = Math.max(0, i - hop) / sr; break; }
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  return { rms, onset, fpeak: peak || 1 };
}

/** Nível do arco (som sustentado), calibrado para soar junto do pizzicato sem estourar. */
const ARCO_RMS = 0.16;

/**
 * Causa do timbre ardido do arco: nas amostras os parciais 4º a 7º chegam a 0 dB e, nas graves, o fundamental fica
 * 8 a 18 dB abaixo deles (medido por FFT). Cada amostra é refiltrada uma vez, ao carregar, acompanhando a própria altura:
 * passa-baixa suave bem acima da região nasal, um corte leve nos parciais nasais e reforço do fundamental nas graves.
 * O nível é medido depois do filtro (RMS) e o pico é limitado em playPitched.
 */
/** `low` vale para as graves (até Dó3), `high` para as agudas (de Dó4 em diante); no meio, mistura gradual. */
export const BOW_TONE = { nasal: 5.5, rawBelow: 55, bassTrim: 0.6, lowpass: { low: 8, high: 14 }, nasalDb: { low: -4, high: -2 }, presenceDb: { low: 0, high: 4 } };
const NASAL_X = BOW_TONE.nasal;
/** Graves (abaixo de Sol♯2) tocam o som ORIGINAL, sem filtro; só o volume cai um pouco (bassTrim, 1 = igual). */
const bassTrim = (midi: number) => 1 - (1 - BOW_TONE.bassTrim) * Math.min(1, Math.max(0, (60 - midi) / 12));
const mix = (v: { low: number; high: number }, midi: number) => v.low + (v.high - v.low) * Math.min(1, Math.max(0, (midi - 48) / 12));
async function softenBow(buffer: AudioBuffer, midi: number): Promise<AudioBuffer> {
  if (typeof OfflineAudioContext === 'undefined' || midi < BOW_TONE.rawBelow) return buffer;
  const f0 = midiHz(midi);
  const off = new OfflineAudioContext(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
  const src = off.createBufferSource();
  src.buffer = buffer;
  const chain: BiquadFilterNode[] = [];
  const add = (type: BiquadFilterType, freq: number, gain = 0, q = 1) => {
    const f = off.createBiquadFilter();
    f.type = type; f.frequency.value = Math.min(freq, 18000); f.gain.value = gain; f.Q.value = q;
    chain.push(f);
  };
  add('lowpass', Math.min(9000, Math.max(1200, f0 * mix(BOW_TONE.lowpass, midi))), 0, -3.01); // 2ª ordem, sem pico (Q do passa-baixa é em dB)
  if (BOW_TONE.presenceDb.high) add('peaking', 2400, mix(BOW_TONE.presenceDb, midi), 0.7);                                    // presença e brilho do arco (crina na corda)
  add('peaking', f0 * NASAL_X, mix(BOW_TONE.nasalDb, midi), 0.9);                               // abaixa a região nasal (4º a 7º parciais)
  let node: AudioNode = src;
  for (const f of chain) { node.connect(f); node = f; }
  node.connect(off.destination);
  src.start();
  return off.startRendering();
}
const bank: Partial<Record<SampleInst, Entry[]>> = {};

export const loaded = (i: SampleInst) => !!bank[i]?.length;

export async function loadInstrument(ctx: BaseAudioContext, inst: SampleInst): Promise<boolean> {
  if (loaded(inst)) return true;
  try {
    const base = `${import.meta.env.BASE_URL}library/instruments/`;
    const manifest = await (await fetch(`${base}manifest.json`)).json();
    const list = manifest.instruments[inst] as { file: string; midi: number; velocityLayer: number; peak: number; confidence: number }[];
    bank[inst] = await Promise.all(list.map(async e => {
      const data = await (await fetch(base + e.file)).arrayBuffer();
      let buffer = await ctx.decodeAudioData(data);
      if (inst === 'cello-arco') buffer = await softenBow(buffer, e.midi);
      return { ...e, buffer, ...measure(buffer) };
    }));
    return true;
  } catch (err) {
    console.warn('Samples indisponíveis:', inst, err);
    return false;
  }
}

function envelope(ctx: BaseAudioContext, out: AudioNode, time: number, gain: number, hold: number, release: number, attack = 0) {
  const g = ctx.createGain();
  if (attack) { g.gain.setValueAtTime(0, time); g.gain.linearRampToValueAtTime(gain, time + attack); hold = Math.max(hold, attack); }
  else g.gain.setValueAtTime(gain, time);
  g.gain.setValueAtTime(gain, time + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, time + hold + release);
  g.connect(out);
  return g;
}

let noiseCache: WeakMap<BaseAudioContext, AudioBuffer> = new WeakMap();
function noise(ctx: BaseAudioContext) {
  let b = noiseCache.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = b.getChannelData(0);
    let seed = 1;
    for (let i = 0; i < d.length; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
    noiseCache.set(ctx, b);
  }
  return b;
}

function burst(ctx: BaseAudioContext, out: AudioNode, time: number, type: BiquadFilterType, freq: number, gain: number, len: number) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  const f = ctx.createBiquadFilter();
  f.type = type; f.frequency.value = freq;
  const g = envelope(ctx, out, time, gain, 0, len);
  src.connect(f).connect(g);
  src.start(time, (time * 7.3) % 0.5);
  src.stop(time + len + 0.02);
}

function tone(ctx: BaseAudioContext, out: AudioNode, time: number, freq: number, gain: number, len: number, type: OscillatorType = 'sine', endFreq?: number) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, time);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, time + len * 0.6);
  o.connect(envelope(ctx, out, time, gain, 0, len));
  o.start(time);
  o.stop(time + len + 0.02);
}

export const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

export function playPitched(ctx: BaseAudioContext, out: AudioNode, inst: SampleInst, midi: number, time: number, dur: number, vel: number, artic: Artic = 'normal') {
  if (artic === 'ghost') {
    burst(ctx, out, time, 'lowpass', 900, vel * 0.7, 0.05);
    tone(ctx, out, time, midiHz(midi), vel * 0.12, 0.04, 'triangle');
    return;
  }
  const hold = artic === 'staccato' ? Math.min(dur * 0.45, 0.18) : dur * 0.95;
  const gain = vel * (artic === 'acento' ? 1.25 : 1);
  const entries = bank[inst];
  if (!entries?.length) { // substituto sintético, sinalizado na interface
    tone(ctx, out, time, midiHz(midi), gain * 0.5, Math.max(0.1, hold), 'triangle');
    return;
  }
  const layer = vel > 0.82 ? 2 : 1;
  const best = entries.reduce((a, b) => {
    const da = Math.abs(a.midi - midi) * 10 + Math.abs(a.velocityLayer - layer);
    const db = Math.abs(b.midi - midi) * 10 + Math.abs(b.velocityLayer - layer);
    return db < da ? b : a;
  });
  const src = ctx.createBufferSource();
  src.buffer = best.buffer;
  src.playbackRate.value = 2 ** ((midi - best.midi) / 12);
  if (artic === 'slide') { src.detune.setValueAtTime(-200, time); src.detune.linearRampToValueAtTime(0, time + 0.12); }
  const bowed = inst === 'cello-arco';
  const release = artic === 'staccato' ? 0.08 : bowed ? 0.3 : 0.12;
  const attack = bowed ? 0.05 : 0.004; // sem rampa, o arquivo começa no meio da onda e estala
  const offset = bowed ? best.onset : 0;
  // nunca passar do fim do arquivo (cortaria em seco)
  const longest = (best.buffer.duration - offset) / src.playbackRate.value - release - 0.02;
  const length = Math.min(artic === 'staccato' || !bowed ? hold : dur, longest);
  const level = bowed ? bassTrim(midi) * Math.min((gain * ARCO_RMS) / Math.max(0.01, best.rms), (gain * 0.85) / best.fpeak) : (gain * 0.7) / Math.max(0.05, best.peak);
  src.connect(envelope(ctx, out, time, level, length, release, attack));
  src.start(time, offset);
  src.stop(time + Math.max(length, attack) + release + 0.02);
}

/** Piano elétrico por FM (sintético: não há Rhodes livre incluído). */
export function playEPiano(ctx: BaseAudioContext, out: AudioNode, midi: number, time: number, dur: number, vel: number) {
  const car = ctx.createOscillator(), md = ctx.createOscillator(), depth = ctx.createGain();
  car.frequency.value = md.frequency.value = midiHz(midi);
  depth.gain.setValueAtTime(midiHz(midi) * 1.2 * vel, time);
  depth.gain.exponentialRampToValueAtTime(midiHz(midi) * 0.1, time + 0.4);
  md.connect(depth).connect(car.frequency);
  car.connect(envelope(ctx, out, time, vel * 0.16, dur * 0.9, 0.2));
  for (const o of [car, md]) { o.start(time); o.stop(time + dur + 0.25); }
}

// --- Samples reais de bateria acústica e percussão (Virtuosity Drums + VSCO 2 CE, CC0 1.0) ---
type DrumManifest = { drums: Record<string, { file: string; rr: number; peak: number }[]> };
let drumManifest: DrumManifest | null = null;
const drumBank: Record<string, AudioBuffer[]> = {};
const drumLoading: Record<string, Promise<boolean> | undefined> = {};
const drumRR: Record<string, number> = {};
const openHatChoke = new WeakMap<AudioNode, { gain: GainNode; src: AudioBufferSourceNode }>();

/** Balanço de mixagem por peça (mantém percussão aguda/chocalho sob controle perto de bumbo/surdo). */
const DRUM_MIX: Record<string, number> = {
  kick: 0.95, snare: 0.85, rim: 0.72, hat: 0.42, hat_open: 0.46, ride: 0.48, crash: 0.55,
  tom: 0.82, htom: 0.78, surdo: 0.96, surdo_mute: 0.82, tamborim: 0.54, caixa: 0.68,
  pandeiro: 0.56, shaker: 0.34, triangulo: 0.42, triangulo_mute: 0.30,
  agogo_hi: 0.48, agogo_lo: 0.52, conga: 0.74, conga_mute: 0.58, tumba: 0.86, cowbell: 0.46,
};

export const drumsLoaded = (names?: string[]) =>
  names?.length ? names.every(n => !!drumBank[n]?.length) : Object.keys(drumBank).length > 0;

export async function loadDrums(ctx: BaseAudioContext, only?: string[]): Promise<boolean> {
  try {
    const base = `${import.meta.env.BASE_URL}library/instruments/`;
    if (!drumManifest) {
      const res = await fetch(`${base}drums/manifest.json`);
      if (!res.ok) return false;
      drumManifest = (await res.json()) as DrumManifest;
    }
    const keys = (only?.length ? only : Object.keys(drumManifest.drums)).filter(k => drumManifest!.drums[k]);
    if (!keys.length) return false;
    const results = await Promise.all(keys.map(k => {
      if (drumBank[k]?.length) return Promise.resolve(true);
      if (drumLoading[k]) return drumLoading[k]!;
      const p = Promise.all(drumManifest!.drums[k].map(async e => {
        const data = await (await fetch(base + e.file)).arrayBuffer();
        return ctx.decodeAudioData(data);
      })).then(bufs => {
        drumBank[k] = bufs;
        return bufs.length > 0;
      }).catch(err => {
        console.warn('Sample de percussão indisponível:', k, err);
        return false;
      }).finally(() => {
        delete drumLoading[k];
      });
      drumLoading[k] = p;
      return p;
    }));
    return results.every(Boolean);
  } catch (err) {
    console.warn('Manifesto de bateria/percussão indisponível:', err);
    return false;
  }
}

function playDrumSynth(ctx: BaseAudioContext, out: AudioNode, drum: string, time: number, vel: number) {
  if (drum === 'kick' || drum === 'surdo') tone(ctx, out, time, drum === 'surdo' ? 95 : 130, vel * 0.9, 0.24, 'sine', 45);
  else if (drum === 'surdo_mute') tone(ctx, out, time, 105, vel * 0.75, 0.12, 'sine', 58);
  else if (drum === 'snare' || drum === 'caixa') { burst(ctx, out, time, 'bandpass', 1900, vel * 0.55, 0.16); tone(ctx, out, time, 190, vel * 0.25, 0.09, 'triangle'); }
  else if (drum === 'tom' || drum === 'htom' || drum === 'tumba' || drum === 'conga' || drum === 'conga_mute') {
    const f0 = drum === 'tumba' ? 145 : drum === 'conga' ? 240 : drum === 'conga_mute' ? 290 : drum === 'htom' ? 230 : 190;
    tone(ctx, out, time, f0, vel * 0.7, drum === 'conga_mute' ? 0.09 : 0.2, 'sine', f0 * 0.55);
    burst(ctx, out, time, 'bandpass', 900, vel * 0.08, 0.05);
  }
  else if (drum === 'hat' || drum === 'shaker' || drum === 'pandeiro' || drum === 'triangulo_mute') burst(ctx, out, time, 'highpass', 7500, vel * 0.28, 0.045);
  else if (drum === 'hat_open' || drum === 'ride' || drum === 'crash' || drum === 'triangulo') {
    burst(ctx, out, time, 'highpass', 6500, vel * 0.18, 0.3);
    tone(ctx, out, time, drum === 'triangulo' ? 4200 : 3150, vel * 0.04, 0.35, 'square');
  }
  else {
    const f = drum === 'agogo_hi' ? 1150 : drum === 'agogo_lo' ? 860 : drum === 'cowbell' ? 680 : 1700;
    tone(ctx, out, time, f, vel * 0.25, 0.06, 'square');
    burst(ctx, out, time, 'bandpass', 3000, vel * 0.22, 0.03);
  }
}

export function playDrum(ctx: BaseAudioContext, out: AudioNode, drum: string, time: number, vel: number, gainJitter = 0) {
  const bufs = drumBank[drum];
  if (!bufs?.length) {
    playDrumSynth(ctx, out, drum, time, vel);
    return;
  }
  const idx = (drumRR[drum] = ((drumRR[drum] ?? 0) + 1) % bufs.length);
  const src = ctx.createBufferSource();
  src.buffer = bufs[idx];
  src.playbackRate.value = 1; // preserva pitch e timbre originais em 100%, 75% e 50%
  const g = ctx.createGain();
  // Curva de dinâmica natural (fantasmas leves, acentos encorpados) + microvariação sutil (±5%)
  const curved = Math.pow(Math.max(0.05, Math.min(1.2, vel)), 1.15);
  const level = curved * (DRUM_MIX[drum] ?? 0.8) * (1 + gainJitter);
  g.gain.setValueAtTime(level, time);
  src.connect(g).connect(out);
  // Choke orgânico: chimbal fechado corta o chimbal aberto anterior
  if (drum === 'hat') {
    const prev = openHatChoke.get(out);
    if (prev) {
      try {
        prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), time);
        prev.gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.025);
        prev.src.stop(time + 0.035);
      } catch { /* já encerrou */ }
      openHatChoke.delete(out);
    }
  } else if (drum === 'hat_open') {
    openHatChoke.set(out, { gain: g, src });
  }
  src.start(time);
}

export function playClick(ctx: BaseAudioContext, out: AudioNode, level: 'um' | 'tempo' | 'sub', time: number) {
  if (level === 'um') tone(ctx, out, time, 1760, 0.5, 0.06, 'square');
  else if (level === 'tempo') tone(ctx, out, time, 1175, 0.32, 0.05, 'square');
  else tone(ctx, out, time, 740, 0.22, 0.03, 'triangle');
}
