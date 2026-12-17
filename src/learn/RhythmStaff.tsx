// Pauta de ritmo: a nota fica sempre na 3ª linha (Ré), só a duração muda.
import { Beat, FIG_NAME, parseRhythm, syllable } from './rhythm';
import type { StaffView } from './lessons';

const GAP = 18;
const Y = (step: number) => 150 - (step * GAP) / 2;
const MID = Y(4), TOP = MID - 58;
const music = { fontFamily: 'Bravura', fontSize: GAP * 4 };
const HEAD: Record<string, string> = { w: '', h: '' };
const REST: Record<string, string> = { w: '', h: '', q: '', e: '', s: '' };
const digit = (n: number) => String.fromCharCode(0xe080 + n);
REST.t = REST.e; // pausa de colcheia de tercina
const short = (i: Beat) => (i.fig === 'e' || i.fig === 's' || i.fig === 't') && !i.rest;
const digits = (n: number) => String(n).split('').map(d => digit(+d)).join('');

/** Colcheias e semicolcheias do mesmo pulso ganham uma barra comum (grupos de 3 em compasso composto). */
function beamGroups(items: Beat[], compound = false) {
  const groups: number[][] = [];
  const unit = compound ? 1.5 : 1;
  items.forEach((it, i) => {
    if (!short(it)) return;
    const last = groups[groups.length - 1];
    const prev = last && items[last[last.length - 1]];
    if (prev && last[last.length - 1] === i - 1 && prev.bar === it.bar && Math.floor((prev.start + 1e-6) / unit) === Math.floor((it.start + 1e-6) / unit)) last.push(i);
    else groups.push([i]);
  });
  return groups;
}

export function RhythmStaff({ view, active }: { view: StaffView; active?: number }) {
  const items = parseRhythm(view.rhythm!);
  const meter = view.meter;
  const time = view.time ?? [meter ?? 4, 4];
  const left = meter ? 165 : 130;
  // espaço proporcional à duração, com um mínimo para cada figura
  const xs: number[] = [], bars: number[] = [];
  let x = left;
  items.forEach((it, i) => {
    xs.push(x);
    x += (view.names ? 46 : 26) + it.beats * 44;
    if (items[i + 1]?.bar !== it.bar) { bars.push(x); x += 24; }
  });
  const width = Math.max(560, x + 16);
  const shift = (width - x) / 2; // exemplo curto fica centralizado
  const groups = beamGroups(items, !!view.compound);
  const beamed = new Set(groups.filter(g => g.length > 1).flat());

  return (
    <svg className="lstaff" viewBox={`0 0 ${width} 240`} role="img" aria-label={`Ritmo: ${items.map(i => (i.rest ? 'pausa de ' : '') + FIG_NAME[i.fig]).join(', ')}`}>
      <defs />
      {[0, 2, 4, 6, 8].map(s => <g key={s} data-id={`line${s}`} data-layer="line" data-x={20} data-y={Y(s)}><line x1="20" x2={width - 20} y1={Y(s)} y2={Y(s)} className="sline" /></g>)}
      <g data-id="clef-fa" data-layer="clef" data-x={40} data-y={Y(6)}><text x="40" y={Y(6)} style={music} className="ink">{''}</text></g>
      {meter && (
        <g data-id={`meter${time[0]}-${time[1]}`} data-layer="ref" data-x={105} data-y={Y(4)}>
          <text x={time[0] > 9 ? 92 : 105} y={Y(6)} style={music} className="ink">{digits(time[0])}</text>
          <text x={time[1] > 9 ? 92 : 105} y={Y(2)} style={music} className="ink">{digits(time[1])}</text>
        </g>
      )}
      {items.map((it, i) => {
        const nx = xs[i] + shift, hot = active === i;
        const stem = !it.rest && it.fig !== 'w';
        return (
          <g key={`${it.start}-${it.fig}${it.rest}`} data-id={`fig-${it.start}-${it.fig}${it.dot ? '.' : ''}${it.rest ? 'r' : ''}`} data-layer="fig" data-x={nx} data-y={MID}>
            <g className={hot ? 'hot sounding' : 'ink'}>
              {hot && <circle cx={nx + 11} cy={MID} r="21" className="halo" />}
              {it.rest
                ? <text x={nx} y={it.fig === 'w' ? Y(6) : MID} style={music}>{REST[it.fig]}</text>
                : <text x={nx} y={MID} style={music}>{HEAD[it.fig] ?? ''}</text>}
              {stem && <line x1={nx + 20} x2={nx + 20} y1={MID - 3} y2={TOP} className="stem" />}
              {short(it) && !beamed.has(i) && <text x={nx + 20} y={TOP} style={music}>{it.fig === 's' ? '' : ''}</text>}
              {it.dot && <text x={nx + (it.fig === 'w' ? 38 : 29)} y={Y(5)} style={music}>{''}</text>}
              {view.count && meter && (() => { const syl = syllable(it.start, meter, view.compound), strong = /^\d+$/.test(syl); return <text x={nx + 11} y="214" textAnchor="middle" className={`${it.rest ? 'staff-label faded' : 'staff-label count'}${strong ? ' strong' : ' weak'}`}>{syl}</text>; })()}
              {view.names && <text x={nx + 11} y="236" textAnchor="middle" className="staff-label">{it.rest ? 'pausa' : FIG_NAME[it.fig]}{it.dot ? ' com ponto' : ''}</text>}
            </g>
          </g>
        );
      })}
      {groups.filter(g => g.length > 1).map(g => (
        <g key={`beam${items[g[0]].start}`} data-id={`beam${items[g[0]].start}`} data-layer="fig" data-x={xs[g[0]] + shift} data-y={TOP}>
          <rect x={xs[g[0]] + shift + 19} y={TOP} width={xs[g[g.length - 1]] - xs[g[0]] + 2} height="8" className="beam" />
          {items[g[0]].fig === 't' && <text x={(xs[g[0]] + xs[g[g.length - 1]]) / 2 + shift + 20} y={TOP - 8} textAnchor="middle" className="staff-label count">3</text>}
          {g.map((i, k) => {
            if (items[i].fig !== 's') return null;
            const next = g[k + 1] !== undefined && items[g[k + 1]].fig === 's';
            const prev = k > 0 && items[g[k - 1]].fig === 's';
            if (next) return <rect key={i} x={xs[i] + shift + 19} y={TOP + 13} width={xs[g[k + 1]] - xs[i] + 2} height="8" className="beam" />;
            return prev ? null : <rect key={i} x={xs[i] + shift + (k ? 6 : 19)} y={TOP + 13} width="15" height="8" className="beam" />;
          })}
        </g>
      ))}
      {items.map((it, i) => it.tie && xs[i + 1] !== undefined && (
        <g key={`tie${it.start}`} data-id={`tie${it.start}`} data-layer="ref" data-x={xs[i] + shift} data-y={MID}>
          <path d={`M${xs[i] + shift + 14} ${MID + 14} Q${(xs[i] + xs[i + 1]) / 2 + shift + 11} ${MID + 40} ${xs[i + 1] + shift + 8} ${MID + 14}`} className="tie" />
        </g>
      ))}
      {meter && bars.map((bx, i) => (
        <g key={`bar${i}`} data-id={`bar${i}`} data-layer="ref" data-x={bx + shift} data-y={Y(4)}>
          <line x1={bx + shift} x2={bx + shift} y1={Y(8)} y2={Y(0)} className="sline" />
          {i === bars.length - 1 && <line x1={bx + shift + 6} x2={bx + shift + 6} y1={Y(8)} y2={Y(0)} className="final" />}
        </g>
      ))}
    </svg>
  );
}
