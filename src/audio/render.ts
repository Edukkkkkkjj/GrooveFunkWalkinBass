// Renderização offline para WAV (mesmas funções de som da reprodução ao vivo).
import { secPerTick, swingTick } from '../core/music';
import { CHANNELS, ChannelId, Mix, Song, effectiveGain, playEvent } from './engine';
import { loadInstrument } from './instruments';

export async function renderWav(song: Song, mix: Mix): Promise<Blob> {
  const rate = 44100;
  const spt = secPerTick(song.bpm, song.meter);
  const ctx = new OfflineAudioContext(2, Math.ceil((song.totalTicks * spt + 2) * rate), rate);
  await Promise.all([song.cello, 'double-bass' as const, 'piano' as const].map(i => loadInstrument(ctx, i)));
  const comp = ctx.createDynamicsCompressor();
  comp.connect(ctx.destination);
  const out = Object.fromEntries(CHANNELS.map(c => {
    const g = ctx.createGain();
    g.gain.value = effectiveGain(mix, c.id);
    g.connect(comp);
    return [c.id, g];
  })) as Record<ChannelId, GainNode>;
  for (const ev of song.events) playEvent(ctx, out, song, ev, 0.05 + swingTick(ev.tick, song.swing, song.meter) * spt, spt);
  const buf = await ctx.startRendering();
  return encodeWav([buf.getChannelData(0), buf.getChannelData(1)], rate);
}

export function encodeWav(channels: Float32Array[], rate: number): Blob {
  const n = channels[0].length, block = channels.length * 2;
  const view = new DataView(new ArrayBuffer(44 + n * block));
  const text = (at: number, s: string) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + n * block, true); text(8, 'WAVE'); text(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels.length, true);
  view.setUint32(24, rate, true); view.setUint32(28, rate * block, true); view.setUint16(32, block, true); view.setUint16(34, 16, true);
  text(36, 'data'); view.setUint32(40, n * block, true);
  for (let i = 0; i < n; i++) channels.forEach((ch, c) => view.setInt16(44 + i * block + c * 2, Math.max(-1, Math.min(1, ch[i])) * 0x7fff, true));
  return new Blob([view.buffer], { type: 'audio/wav' });
}
