// Exportação MIDI (SMF tipo 1) e MusicXML.
import { PPQ, Meter, ChordEvent, Key, barTicks, beatTicks, parseChord, pcOf, scaleOf, spelledName, swingTick, mod } from './music';
import type { Note } from './generator';
import { STRINGS } from './cello';

export interface MidiTrack { name: string; channel: number; program?: number; notes: { tick: number; dur: number; midi: number; vel: number }[] }

const varLen = (n: number) => {
  const out = [n & 0x7f];
  while ((n >>= 7)) out.unshift((n & 0x7f) | 0x80);
  return out;
};
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const chunk = (id: string, data: number[]) => [...id].map(c => c.charCodeAt(0)).concat(u32(data.length), data);

export function toMidi(tracks: MidiTrack[], bpm: number, meter: Meter, swing = 0.5): Uint8Array {
  const usPerQuarter = Math.round(60_000_000 / ((bpm * beatTicks(meter)) / PPQ));
  const meta = [0, 0xff, 0x51, 3, ...u32(usPerQuarter).slice(1), 0, 0xff, 0x58, 4, meter.num, Math.log2(meter.den), 24, 8, 0, 0xff, 0x2f, 0];
  const bytes = chunk('MThd', [0, 1, 0, tracks.length + 1, PPQ >> 8, PPQ & 255]).concat(chunk('MTrk', meta));
  for (const t of tracks) {
    const ev: { at: number; order: number; data: number[] }[] = [];
    for (const n of t.notes) {
      const on = Math.round(swingTick(n.tick, swing, meter));
      const off = Math.max(on + 1, Math.round(swingTick(n.tick + n.dur, swing, meter)));
      ev.push({ at: on, order: 1, data: [0x90 | t.channel, n.midi, Math.max(1, Math.round(n.vel * 127))] });
      ev.push({ at: off, order: 0, data: [0x80 | t.channel, n.midi, 0] });
    }
    ev.sort((a, b) => a.at - b.at || a.order - b.order);
    const name = [...new TextEncoder().encode(t.name)];
    const data = [0, 0xff, 3, name.length, ...name];
    if (t.program !== undefined) data.push(0, 0xc0 | t.channel, t.program);
    let last = 0;
    for (const e of ev) { data.push(...varLen(e.at - last), ...e.data); last = e.at; }
    data.push(0, 0xff, 0x2f, 0);
    bytes.push(...chunk('MTrk', data));
  }
  return new Uint8Array(bytes);
}

// ---------- MusicXML ----------

const TYPES: [number, string, number][] = [ // ticks, figura, pontos
  [PPQ * 4, 'whole', 0], [PPQ * 3, 'half', 1], [PPQ * 2, 'half', 0], [PPQ * 1.5, 'quarter', 1], [PPQ, 'quarter', 0],
  [PPQ * 0.75, 'eighth', 1], [PPQ / 2, 'eighth', 0], [PPQ / 4, '16th', 0],
];

export interface Piece { tick: number; dur: number; type: string; dots: number; note: Note | null; tieStart: boolean; tieStop: boolean }

/** Quebra a linha em figuras escritas por compasso, preenchendo pausas e criando ligaduras. */
export function notate(notes: Note[], bars: number, meter: Meter): Piece[][] {
  const bar = barTicks(meter), beat = beatTicks(meter);
  return Array.from({ length: bars }, (_, b) => {
    const start = b * bar, end = start + bar;
    const pieces: Piece[] = [];
    const fill = (from: number, to: number, note: Note | null) => {
      let t = from;
      while (t < to) {
        const inBeat = (t - start) % beat;
        // fora do início do pulso, não atravessa o pulso: deixa a síncopa legível
        const limit = inBeat ? Math.min(to - t, beat - inBeat) : to - t;
        const [dur, type, dots] = TYPES.find(x => x[0] <= limit) ?? [limit, '16th', 0];
        pieces.push({ tick: t, dur, type, dots, note, tieStop: !!note && t > note.tick, tieStart: !!note && t + dur < note.tick + note.dur });
        t += dur;
      }
    };
    let cursor = start;
    for (const n of notes.filter(n => n.tick < end && n.tick + n.dur > start)) {
      const from = Math.max(n.tick, start);
      if (from > cursor) fill(cursor, from, null);
      cursor = Math.min(n.tick + n.dur, end);
      fill(from, cursor, n);
    }
    if (cursor < end) fill(cursor, end, null);
    return pieces;
  });
}

export function keyFifths(key: Key): number {
  const sharps = scaleOf(key).reduce((a, s) => a + s.alter, 0);
  return Math.max(-7, Math.min(7, sharps));
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function toMusicXml(title: string, notes: Note[], chords: ChordEvent[], bars: number, meter: Meter, key: Key): string {
  const bar = barTicks(meter);
  const measures = notate(notes, bars, meter).map((pieces, i) => {
    const attrs = i ? '' : `<attributes><divisions>${PPQ}</divisions><key><fifths>${keyFifths(key)}</fifths><mode>${key.mode === 'menor' ? 'minor' : 'major'}</mode></key><time><beats>${meter.num}</beats><beat-type>${meter.den}</beat-type></time><clef><sign>F</sign><line>4</line></clef></attributes>`;
    const harmony = chords.filter(c => Math.floor(c.tick / bar) === i).map(c => {
      const p = parseChord(c.symbol);
      if (!p) return '';
      const has = (d: string) => (p.degrees as string[]).includes(d);
      const minor = has('b3');
      const kind = has('bb7') ? 'diminished-seventh' : has('b7') ? (minor && has('b5') ? 'half-diminished' : minor ? (has('9') ? 'minor-ninth' : 'minor-seventh') : p.quality === 'sus' ? (has('2') ? 'suspended-second' : 'suspended-fourth') : has('#5') ? 'augmented-seventh' : has('9') ? 'dominant-ninth' : 'dominant')
        : has('7') ? (minor ? 'major-minor' : has('9') ? 'major-ninth' : 'major-seventh') : has('6') ? (minor ? 'minor-sixth' : 'major-sixth') : p.quality === 'min' ? 'minor' : p.quality === 'dim' ? 'diminished' : p.quality === 'aug' ? 'augmented' : p.quality === 'sus' ? (has('2') ? 'suspended-second' : 'suspended-fourth') : !has('3') ? 'power' : 'major';
      const root = (tag: string, s: { letter: number; alter: number }) => `<${tag}><${tag}-step>${spelledName({ letter: s.letter, alter: 0 })}</${tag}-step>${s.alter ? `<${tag}-alter>${s.alter}</${tag}-alter>` : ''}</${tag}>`;
      return `<harmony>${root('root', p.root)}<kind text="${esc(c.symbol.replace(/^[A-G](#|b)?/, '').split('/')[0])}">${kind}</kind>${p.bass ? root('bass', p.bass) : ''}<offset>${c.tick - i * bar}</offset></harmony>`;
    }).join('');
    const body = pieces.map(p => {
      const n = p.note;
      const tie = (p.tieStop ? '<tie type="stop"/>' : '') + (p.tieStart ? '<tie type="start"/>' : '');
      const tied = (p.tieStop ? '<tied type="stop"/>' : '') + (p.tieStart ? '<tied type="start"/>' : '');
      const head = n
        ? `<pitch><step>${spelledName({ letter: n.spelled.letter, alter: 0 })}</step>${n.spelled.alter ? `<alter>${n.spelled.alter}</alter>` : ''}<octave>${Math.floor((n.midi - n.spelled.alter) / 12) - 1}</octave></pitch>`
        : '<rest/>';
      const techInner = n && !p.tieStop ? `<technical>${n.fingering.finger ? `<fingering>${n.fingering.finger}</fingering>` : '<open-string/>'}<string>${4 - n.fingering.string}</string></technical>${n.artic === 'staccato' ? '<articulations><staccato/></articulations>' : n.artic === 'acento' ? '<articulations><accent/></articulations>' : ''}` : '';
      const notations = tied || techInner ? `<notations>${tied}${techInner}</notations>` : '';
      return `<note>${head}<duration>${p.dur}</duration>${tie}<type>${p.type}</type>${'<dot/>'.repeat(p.dots)}${n?.artic === 'ghost' ? '<notehead>x</notehead>' : ''}${notations}</note>`;
    }).join('');
    return `<measure number="${i + 1}">${attrs}${harmony}${body}</measure>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE score-partwise PUBLIC "-//Recordare//DTD MusicXML 4.0 Partwise//EN" "http://www.musicxml.org/dtds/partwise.dtd">
<score-partwise version="4.0"><work><work-title>${esc(title)}</work-title></work><part-list><score-part id="P1"><part-name>Violoncelo (pizz.)</part-name></score-part></part-list><part id="P1">
${measures}
</part></score-partwise>`;
}

export const stringName = (i: number) => STRINGS[i].name;
export const pitchClass = (s: { letter: number; alter: number }) => mod(pcOf(s), 12);
