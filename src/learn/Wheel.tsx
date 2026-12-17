// Roda harmônica: Círculo das Quintas com o território do tom por função e a bolinha que acompanha o som.
// Sem relógio próprio: quem toca informa o acorde que está soando (`active`), vindo do relógio de áudio.
// A geometria vem de src/core/wheel.ts, que por sua vez deriva tudo de src/core/music.ts.
import { useEffect, useRef, useState } from 'react';
import { FN_NAME, Fn, Place, SLOTS, WHEEL_KEYS, innerName, leadingChords, locate, outerName, pretty, slotOfPc, territory, tonicLabel } from '../core/wheel';
import { parseKey, pcOf } from '../core/music';

const C = 200, R_OUT = 190, R_MID = 143, R_IN = 96;
const FN_FILL: Record<Fn, string> = { T: '#a5d8ff', S: '#ffe066', D: '#ffa8a8' };
const FN_INK: Record<Fn, string> = { T: '#0b3d6b', S: '#4a3200', D: '#8f1d1d' };
const rad = (deg: number) => (deg * Math.PI) / 180;
const pt = (r: number, deg: number): [number, number] => [C + r * Math.sin(rad(deg)), C - r * Math.cos(rad(deg))];
const sector = (r0: number, r1: number, a0: number, a1: number) => {
  const [x1, y1] = pt(r1, a0), [x2, y2] = pt(r1, a1), [x3, y3] = pt(r0, a1), [x4, y4] = pt(r0, a0);
  return `M${x1} ${y1}A${r1} ${r1} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r0} ${r0} 0 0 0 ${x4} ${y4}Z`;
};
/** Centro do ponto onde a bolinha pousa. */
export const spot = (p: Place): [number, number] => pt(p.ring === 'outer' ? (R_OUT + R_MID) / 2 : (R_MID + R_IN) / 2, p.slot * 30);

export function HarmonicWheel({ tonic, active, resetKey }: { tonic: string; active?: string | null; resetKey?: string }) {
  const field = territory(tonic);
  const home = slotOfPc(pcOf(parseKey(tonic).tonic));
  const byPlace = new Map(field.map(f => [`${f.ring}${f.slot}`, f]));
  const lead = leadingChords(tonic);

  // a roda gira pelo caminho mais curto até a nova tônica
  const turn = useRef(0);
  const delta = ((((home * 30 - turn.current) % 360) + 540) % 360) - 180;
  turn.current += delta;

  // caminho já percorrido nesta audição; um novo "play" começa um caminho novo
  const [path, setPath] = useState<Place[]>([]);
  const playing = useRef(false);
  useEffect(() => { setPath([]); playing.current = false; }, [tonic, resetKey]);
  useEffect(() => {
    const place = active ? locate(active) : null;
    if (!place) { playing.current = false; return; }
    setPath(old => (playing.current ? [...old, place] : [place]));
    playing.current = true;
  }, [active]);

  const here = active ? locate(active) : null;
  const ball = here ? spot(here) : null;

  const slotShape = (ring: 'outer' | 'inner', slot: number) => {
    const f = byPlace.get(`${ring}${slot}`);
    const [r0, r1] = ring === 'outer' ? [R_MID + 2, R_OUT] : [R_IN, R_MID - 2];
    const label = f ? pretty(f.symbol) : pretty(ring === 'outer' ? outerName(slot) : innerName(slot));
    const [tx, ty] = pt((r0 + r1) / 2 + (f ? (ring === 'outer' ? -7 : -8) : 0), slot * 30);
    const on = here && here.ring === ring && here.slot === slot;
    return (
      <g key={ring + slot} className={'wslot' + (f ? ' in' : '') + (on ? ' on' : '')}>
        <path d={sector(r0, r1, slot * 30 - 14.4, slot * 30 + 14.4)} fill={f ? FN_FILL[f.fn] : '#f1f3f5'} stroke={on ? '#e8590c' : '#fff'} strokeWidth={on ? 4 : 1.5} />
        <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" className={ring === 'outer' ? 'wchord' : 'wchord small'} fill={f ? '#111' : '#5c636a'}>{label}</text>
        {f && <text x={tx} y={ty + (ring === 'outer' ? 18 : 17)} textAnchor="middle" className="wtag" fill={FN_INK[f.fn]}>{f.roman} · {f.fn}</text>}
      </g>
    );
  };

  return (
    <figure className="wheel">
      <svg viewBox="0 0 400 400" role="img" aria-label={`Roda das quintas em ${tonicLabel(tonic)} maior: ${field.map(f => `${f.roman} ${pretty(f.symbol)} (${FN_NAME[f.fn]})`).join(', ')}`}>
        <circle cx={C} cy={C} r={R_OUT + 4} fill="#fff" />
        {Array.from({ length: SLOTS }, (_, s) => slotShape('outer', s))}
        {Array.from({ length: SLOTS }, (_, s) => slotShape('inner', s))}
        {/* moldura do território: a mesma forma em qualquer tom, só gira */}
        <g className="wframe" style={{ transform: `rotate(${turn.current}deg)`, transformOrigin: `${C}px ${C}px` }}>
          <path d={sector(R_IN - 3, R_OUT + 3, -44.5, 44.5)} fill="none" stroke="#1864ab" strokeWidth="3" />
          <path d={sector(R_IN - 3, R_MID + 2, 45.5, 74.5)} fill="none" stroke="#c92a2a" strokeWidth="2.5" strokeDasharray="5 4" />
        </g>
        {path.length > 1 && path.slice(1).map((p, i) => {
          const [x1, y1] = spot(path[i]), [x2, y2] = spot(p);
          const last = i === path.length - 2;
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className="wpath" strokeOpacity={last ? 0.95 : 0.5} />;
        })}
        {ball && [0, 1, 2].map(i => ( // rastro: cópias que chegam um pouco depois, o que borra o movimento
          <circle key={i} r={15 - i * 3} className="wtrail" style={{ transform: `translate(${ball[0]}px, ${ball[1]}px)`, transition: `transform ${260 + i * 220}ms cubic-bezier(.2,.7,.2,1)`, opacity: 0.38 - i * 0.1 }} />
        ))}
        {ball && (
          <g className="wball" style={{ transform: `translate(${ball[0]}px, ${ball[1]}px)` }}>
            <circle r="17" className="wblur" />
            <circle r="10.5" className="wdot" />
          </g>
        )}
        <text x={C} y={C - 12} textAnchor="middle" className="wcenter">{tonicLabel(tonic)}</text>
        <text x={C} y={C + 10} textAnchor="middle" className="wcenter sub">maior</text>
        <text x={C} y={C + 30} textAnchor="middle" className="wtag" fill="#c92a2a">vii° {pretty(lead.triad)} · viiø {pretty(lead.seventh)}</text>
      </svg>
      <figcaption className="wlegend">
        {(['T', 'S', 'D'] as Fn[]).map(f => <span key={f}><i style={{ background: FN_FILL[f] }} />{FN_NAME[f]} ({f})</span>)}
        <span><i className="dash" />vii° tracejado</span>
      </figcaption>
    </figure>
  );
}

export const KEY_CHOICES = WHEEL_KEYS.map(k => ({ key: k, label: tonicLabel(k) }));
