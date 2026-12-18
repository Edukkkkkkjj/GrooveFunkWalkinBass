// Partitura em clave de fá (VexFlow) com:
// - Cursor lido do relógio único de áudio (engine.position())
// - Virada Antecipada de Sistemas (Half-Page Turn) para leitura à vista sem interrupção
// - Alternância entre "Virada antecipada (padrão)" e "Rolagem livre"
// - Suporte ao modo Chamada e Resposta (notas-guia fantasma na vez do aluno)
import { useEffect, useMemo, useRef, useState } from 'react';
import { Renderer, Stave, StaveNote, Voice, Formatter, Accidental, Beam, Dot, StaveTie, Annotation, Articulation } from 'vexflow';
import { ChordEvent, Key, Meter, barTicks, beatTicks, keyName } from '../core/music';
import { CallResponseMode, Note, barRoleOf, isStudentTurn } from '../core/generator';
import { ScoreTurnMode, computeHalfPageTurn, recommendedWindowSystems } from '../core/scoreTurn';
import { notate, Piece } from '../core/export';
import { engine } from '../audio/engine';
import { STRINGS } from '../core/cello';
import { stickyHeaderOffsetPx } from './scrollToScore';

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
  loop?: boolean;
  wide?: boolean;
  onToggleWide?: () => void;
  containerRef?: React.RefObject<HTMLDivElement | null>;
}

const LINE_H = 172;
const DIVIDER_H = 34;

export function Score({
  notes, chords, bars, meter, musicKey, selected, onSelect,
  callMode = null, loop = true, wide = false, onToggleWide, containerRef,
}: Props) {
  const host = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLDivElement>(null);
  const anchors = useRef<Anchor[]>([]);
  const activeSysRef = useRef(0);
  const perLineRef = useRef(4);

  const [width, setWidth] = useState(900);
  const [viewportH, setViewportH] = useState(() => (typeof window !== 'undefined' ? window.innerHeight : 900));
  const [turnMode, setTurnMode] = useState<ScoreTurnMode>('half-turn');
  const [activeSystem, setActiveSystem] = useState(0);
  const [error, setError] = useState('');

  useEffect(() => {
    const obs = new ResizeObserver(e => setWidth(Math.max(320, Math.floor(e[0].contentRect.width))));
    obs.observe(host.current!.parentElement!);
    const onResize = () => setViewportH(window.innerHeight);
    window.addEventListener('resize', onResize);
    return () => { obs.disconnect(); window.removeEventListener('resize', onResize); };
  }, []);

  const measures = useMemo(() => notate(notes, bars, meter), [notes, bars, meter]);
  const dense = useMemo(() => Math.max(1, ...measures.map(m => m.length)), [measures]);
  const perLine = width < 620 ? 1 : width < 920 || dense > 8 ? (dense > 14 && width < 920 ? 1 : 2) : 4;
  perLineRef.current = perLine;

  const totalSystems = Math.max(1, Math.ceil(bars / perLine));
  const windowSize = useMemo(
    () => recommendedWindowSystems(viewportH, stickyHeaderOffsetPx() + 64, LINE_H),
    [viewportH],
  );

  // Garante activeSystem válido quando a música ou perLine muda
  const clampedActive = Math.max(0, Math.min(totalSystems - 1, activeSystem));
  const turn = useMemo(
    () => computeHalfPageTurn({ totalSystems, activeSystem: clampedActive, windowSize, loop, mode: turnMode }),
    [totalSystems, clampedActive, windowSize, loop, turnMode],
  );

  // Reset suave para o sistema 0 quando a música muda de tamanho
  useEffect(() => {
    activeSysRef.current = 0;
    setActiveSystem(0);
  }, [bars, perLine]);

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
      const ordered = [...turn.top, ...turn.bottom];
      const hasDivider = Boolean(turn.halfTurnActive && turn.dividerLabel && turn.bottom.length > 0);
      const topCount = turn.top.length;
      const totalHeight = ordered.length * LINE_H + (hasDivider ? DIVIDER_H : 0) + 36;

      const renderer = new Renderer(div, Renderer.Backends.SVG);
      renderer.resize(width, totalHeight);
      const ctx = renderer.getContext();
      const spec = keyName(musicKey);
      const first = 70; // espaço extra para clave e armadura
      const barW = (width - first - 10) / perLine;
      const barLen = barTicks(meter);

      // Linha divisória editorial + badge "Próximos" quando há metade antecipada
      if (hasDivider && turn.dividerLabel) {
        const divY = topCount * LINE_H + 18;
        ctx.save();
        ctx.setStrokeStyle('#C56A2E');
        ctx.setLineWidth(1.5);
        ctx.setLineDash([6, 5]);
        ctx.beginPath();
        ctx.moveTo(10, divY);
        ctx.lineTo(width - 10, divY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.setFont('sans-serif', 11, 'bold');
        ctx.setFillStyle('#C56A2E');
        ctx.fillText(`↻ ${turn.dividerLabel.toUpperCase()}`, 14, divY - 5);
        ctx.restore();
      }

      const rawAnchors: Anchor[] = [];

      ordered.forEach((slotItem, visualRow) => {
        const sysIdx = slotItem.systemIndex;
        const extraY = hasDivider && visualRow >= topCount ? DIVIDER_H : 0;
        const rowTop = visualRow * LINE_H + extraY;
        const isUpcomingBlock =
          (slotItem.slot === 'top' && turn.topIsUpcoming) ||
          (slotItem.slot === 'bottom' && turn.bottomIsUpcoming);

        // Sombra suave no fundo do bloco antecipado ("Próximos") para diferenciar à primeira vista
        if (isUpcomingBlock) {
          ctx.save();
          ctx.setFillStyle('rgba(197, 106, 46, 0.065)');
          ctx.fillRect(4, rowTop + 8, width - 8, LINE_H - 12);
          ctx.restore();
        }

        // Indicador discreto do número do sistema na margem
        if (turn.halfTurnActive) {
          ctx.save();
          ctx.setFont('sans-serif', 10, 'bold');
          ctx.setFillStyle(isUpcomingBlock ? '#C56A2E' : '#6A6154');
          ctx.fillText(
            `S${sysIdx + 1}${isUpcomingBlock ? ' · Próximo' : ''}`,
            8,
            rowTop + 20,
          );
          ctx.restore();
        }

        let carry: { note: StaveNote; row: number } | null = null;
        const startBar = sysIdx * perLine;
        const endBar = Math.min(bars, startBar + perLine);

        for (let b = startBar; b < endBar; b++) {
          const col = b - startBar;
          const pieces = measures[b] ?? [];
          const x = col === 0 ? 5 : 5 + first + col * barW;
          const stave = new Stave(x, rowTop + 26, col === 0 ? barW + first : barW);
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
              else if (isUpcomingBlock) sn.setStyle({ fillStyle: '#4C4339', strokeStyle: '#4C4339' });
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
            rawAnchors.push({ tick: p.tick, x: ax, y: rowTop + 24 });
            if (p.tieStop && carry && carry.row === visualRow) new StaveTie({ firstNote: carry.note, lastNote: sn }).setContext(ctx).draw();
            carry = p.tieStart ? { note: sn, row: visualRow } : null;
            if (p.note) {
              const el = sn.getSVGElement();
              if (el) { el.style.cursor = 'pointer'; el.addEventListener('click', () => onSelect(p.note!.tick)); }
            }
          });
          rawAnchors.push({ tick: (b + 1) * barLen - 0.001, x: stave.getX() + stave.getWidth(), y: rowTop + 24 });

          ctx.save();
          ctx.setFont('sans-serif', 13, 'bold');
          for (const c of chords.filter(c => Math.floor(c.tick / barLen) === b)) {
            const frac = (c.tick - b * barLen) / barLen;
            const at = pieces.findIndex(p => p.tick === c.tick);
            const cx = at >= 0 ? vf[at].getAbsoluteX() : stave.getNoteStartX() + frac * (stave.getNoteEndX() - stave.getNoteStartX());
            ctx.fillText(c.symbol, cx, rowTop + 28);
          }
          if (callMode !== null) {
            const role = barRoleOf(b);
            const mine = isStudentTurn(b, callMode);
            const label = mine
              ? (role === 'chamada' ? 'SUA VEZ · CHAM.' : 'SUA VEZ · RESP.')
              : (role === 'chamada' ? 'CHAMADA' : 'RESPOSTA');
            ctx.setFont('sans-serif', 10, 'bold');
            ctx.setFillStyle(mine ? '#C56A2E' : '#4A6373');
            ctx.fillText(label, stave.getX() + stave.getWidth() - Math.min(96, label.length * 6.4), rowTop + 26);
          }
          ctx.restore();
        }
      });

      // Ordena anchors por tick para que o cursor siga a linha do tempo mesmo quando o topo mostra sistemas futuros!
      anchors.current = rawAnchors.sort((a, b) => a.tick - b.tick);
    }

    return () => { cancelled = true; };
  }, [measures, chords, bars, meter, musicKey, width, selected, onSelect, callMode, turn, perLine]);

  // Relógio único: posiciona o cursor e dispara a Virada Antecipada somente quando o sistema ativo muda
  useEffect(() => {
    let raf = 0;
    const bt = beatTicks(meter);
    const barLen = barTicks(meter);
    const tick = () => {
      const pos = engine.position();
      const curBar = Math.max(0, Math.min(bars - 1, Math.floor(pos / barLen)));
      const curSys = Math.floor(curBar / perLineRef.current);
      if (curSys !== activeSysRef.current) {
        activeSysRef.current = curSys;
        setActiveSystem(curSys);
      }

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
  }, [meter, bars]);

  const showTurnControls = totalSystems > windowSize;

  return (
    <div ref={containerRef} className="score-wrap score-anchor">
      <div className="score-toolbar">
        <div className="score-meta">
          <span className="score-pill">
            {turn.halfTurnActive
              ? `Virada antecipada · janela de ${windowSize} sistemas (${totalSystems} no total)`
              : `${totalSystems} ${totalSystems === 1 ? 'sistema' : 'sistemas'} · ${perLine} ${perLine === 1 ? 'compasso' : 'compassos'}/linha`}
          </span>
          {turn.dividerLabel && <span className="score-upcoming-tag">↻ {turn.dividerLabel}</span>}
        </div>
        <div className="score-actions">
          {showTurnControls && (
            <button
              type="button"
              className="score-mini-btn"
              onClick={() => setTurnMode(m => (m === 'half-turn' ? 'scroll' : 'half-turn'))}
              title="Alternar entre virada antecipada automática (leitura à vista) e rolagem livre"
            >
              {turnMode === 'half-turn' ? 'Virada antecipada (padrão)' : 'Rolagem livre'}
            </button>
          )}
          {onToggleWide && (
            <button
              type="button"
              className={'score-mini-btn' + (wide ? ' on' : '')}
              onClick={onToggleWide}
            >
              {wide ? 'Mostrar braço' : '⤢ Partitura ampla (ocultar braço)'}
            </button>
          )}
        </div>
      </div>

      <div className="score">
        {error && <p className="warn">{error}</p>}
        <div ref={host} />
        <div ref={cursor} className="cursor" />
      </div>
    </div>
  );
}
