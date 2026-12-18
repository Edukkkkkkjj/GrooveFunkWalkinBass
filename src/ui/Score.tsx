// Partitura em clave de fá (VexFlow) com cursor lido do relógio de áudio.
import { useEffect, useRef, useState } from 'react';
import { Renderer, Stave, StaveNote, Voice, Formatter, Accidental, Beam, Dot, StaveTie, Annotation, Articulation } from 'vexflow';
import { ChordEvent, Key, Meter, barTicks, beatTicks, keyName } from '../core/music';
import { CallResponseMode, Note, barRoleOf, isStudentTurn } from '../core/generator';
import { notate, Piece } from '../core/export';
import { engine } from '../audio/engine';
import { STRINGS } from '../core/cello';

const DUR: Record<string, string> = { whole: 'w', half: 'h', quarter: 'q', eighth: '8', '16th': '16' };
interface Anchor { tick: number; x: number; y: number }

interface Props {
  notes: Note[];
  chords: ChordEvent[];
  bars: number;
  meter: Meter;
  musicKey: Key;
  selected: number | null;
  onSelect: (tick: number) => void;
  callMode?: CallResponseMode | null;
}

export function Score({ notes, chords, bars, meter, musicKey, selected, onSelect, callMode = null }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const anchors = useRef<Anchor[]>([]);
  const [width, setWidth] = useState(900);
  const [error, setError] = useState('');

  useEffect(() => {
    const obs = new ResizeObserver(e => setWidth(Math.max(340, Math.floor(e[0].contentRect.width))));
    obs.observe(host.current!.parentElement!);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    void document.fonts.ready.then(() => {
      if (cancelled) return;
      const div = host.current!;
      div.innerHTML = '';
      anchors.current = [];
      setError('');
      try { draw(div); } catch (e) { setError('Não foi possível desenhar a partitura (subdivisão ainda não suportada na notação): ' + (e as Error).message); }
    });
    function draw(div: HTMLDivElement) {
      const measures = notate(notes, bars, meter);
      const dense = Math.max(1, ...measures.map(m => m.length));
      const perLine = width < 620 ? 1 : width < 950 || dense > 8 ? (dense > 14 && width < 950 ? 1 : 2) : 4;
      const lineH = 172;
      const renderer = new Renderer(div, Renderer.Backends.SVG);
      renderer.resize(width, Math.ceil(bars / perLine) * lineH + 36);
      const ctx = renderer.getContext();
      const spec = keyName(musicKey);
      let carry: { note: StaveNote; row: number } | null = null;
      const first = 70; // espaço extra para clave e armadura
      const barW = (width - first - 10) / perLine;
      measures.forEach((pieces, b) => {
        const col = b % perLine, row = Math.floor(b / perLine);
        const x = col === 0 ? 5 : 5 + first + col * barW;
        const stave = new Stave(x, row * lineH + 26, col === 0 ? barW + first : barW);
        if (col === 0) stave.addClef('bass').addKeySignature(spec);
        if (b === 0) stave.addTimeSignature(`${meter.num}/${meter.den}`);
        stave.setContext(ctx).draw();
        const isGhostBar = callMode !== null && isStudentTurn(b, callMode);
        const vf = pieces.map((p: Piece) => {
          const n = p.note;
          const oct = n ? Math.floor((n.midi - n.spelled.alter) / 12) - 1 : 0;
          const acc = n ? (n.spelled.alter > 0 ? '#'.repeat(n.spelled.alter) : 'b'.repeat(-n.spelled.alter)) : '';
          const key = n ? `${'cdefgab'[n.spelled.letter]}${acc}/${oct}${n.artic === 'ghost' ? '/x2' : ''}` : 'd/3';
          const sn = new StaveNote({ clef: 'bass', keys: [key], duration: DUR[p.type] + (n ? '' : 'r'), dots: p.dots, autoStem: true });
          if (p.dots) Dot.buildAndAttach([sn], { all: true });
          if (n && !p.tieStop) {
            const a = new Annotation(`${n.fingering.finger}·${STRINGS[n.fingering.string].name}`);
            a.setVerticalJustification(Annotation.VerticalJustify.BOTTOM);
            sn.addModifier(a, 0);
            if (n.artic === 'staccato') sn.addModifier(new Articulation('a.'), 0);
            if (n.artic === 'acento') sn.addModifier(new Articulation('a>'), 0);
            if (n.tick === selected) sn.setStyle({ fillStyle: '#d9480f', strokeStyle: '#d9480f' });
            else if (isGhostBar) sn.setStyle({ fillStyle: 'rgba(110, 102, 92, 0.38)', strokeStyle: 'rgba(110, 102, 92, 0.38)' });
          }
          return sn;
        });
        const voice = new Voice({ numBeats: meter.num, beatValue: meter.den }).setStrict(false).addTickables(vf);
        Accidental.applyAccidentals([voice], spec);
        const beams = Beam.generateBeams(vf, { maintainStemDirections: false, groups: Beam.getDefaultBeamGroups(`${meter.num}/${meter.den}`) });
        new Formatter().joinVoices([voice]).format([voice], stave.getNoteEndX() - stave.getNoteStartX() - 12);
        voice.draw(ctx, stave);
        beams.forEach(bm => bm.setContext(ctx).draw());
        vf.forEach((sn, i) => {
          const p = pieces[i];
          const ax = sn.getAbsoluteX();
          anchors.current.push({ tick: p.tick, x: ax, y: row * lineH + 24 });
          if (p.tieStop && carry && carry.row === row) new StaveTie({ firstNote: carry.note, lastNote: sn }).setContext(ctx).draw();
          carry = p.tieStart ? { note: sn, row } : null;
          if (p.note) {
            const el = sn.getSVGElement();
            if (el) { el.style.cursor = 'pointer'; el.addEventListener('click', () => onSelect(p.note!.tick)); }
          }
        });
        anchors.current.push({ tick: (b + 1) * barTicks(meter) - 0.001, x: stave.getX() + stave.getWidth(), y: row * lineH + 24 });
        const bar = barTicks(meter);
        ctx.save();
        ctx.setFont('sans-serif', 13, 'bold');
        for (const c of chords.filter(c => Math.floor(c.tick / bar) === b)) {
          const frac = (c.tick - b * bar) / bar;
          const at = pieces.findIndex(p => p.tick === c.tick);
          const cx = at >= 0 ? vf[at].getAbsoluteX() : stave.getNoteStartX() + frac * (stave.getNoteEndX() - stave.getNoteStartX());
          ctx.fillText(c.symbol, cx, row * lineH + 28);
        }
        if (callMode !== null) {
          const role = barRoleOf(b);
          const mine = isStudentTurn(b, callMode);
          const label = mine
            ? (role === 'chamada' ? 'SUA VEZ · CHAM.' : 'SUA VEZ · RESP.')
            : (role === 'chamada' ? 'CHAMADA' : 'RESPOSTA');
          ctx.setFont('sans-serif', 10, 'bold');
          ctx.setFillStyle(mine ? '#C56A2E' : '#4A6373');
          ctx.fillText(label, stave.getX() + stave.getWidth() - Math.min(96, label.length * 6.4), row * lineH + 26);
        }
        ctx.restore();
      });
    }
    return () => { cancelled = true; };
  }, [notes, chords, bars, meter, musicKey, width, selected, onSelect, callMode]);

  useEffect(() => {
    let raf = 0;
    const bt = beatTicks(meter);
    const tick = () => {
      const pos = engine.position();
      const list = anchors.current;
      let i = -1;
      for (let k = 0; k < list.length && list[k].tick <= pos + 0.5; k++) i = k;
      const el = cursor.current;
      if (el && i >= 0) {
        const a = list[i], next = list[i + 1];
        const x = next && next.y === a.y && next.tick > a.tick ? a.x + ((next.x - a.x) * Math.min(1, (pos - a.tick) / (next.tick - a.tick))) : a.x;
        el.style.transform = `translate(${x}px, ${a.y}px)`;
        el.style.background = Math.floor(pos / bt) % 2 ? '#0F4C5C' : '#C56A2E';
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [meter]);

  return (
    <div className="score-wrap">
      {error && <p className="warn">{error}</p>}
      <div className="score"><div ref={host} /><div ref={cursor} className="cursor" /></div>
    </div>
  );
}
