// Pauta de harmonia: notas empilhadas em colunas, clave de Sol (acorde) sobre clave de Fá (baixo),
// com armadura. Sem notas na de cima, mostra só a de Fá.
import { pitch, staffStep, Clef } from './theory';
import { NOTE_COLORS } from './motion';
import { signatureOf } from './GrandStaffData';
import type { StaffView } from './lessons';

const GAP = 16;
const music = { fontFamily: 'Bravura', fontSize: GAP * 4 };
const WHOLE = '\uE0A2', HALF = '\uE0A3';
const GLYPH = { fa: '', sol: '', head: '', sharp: '', flat: '', natural: '' };
export function GrandStaff({ view, active }: { view: StaffView; active?: number }) {
  const columns = view.columns!;
  const grand = columns.some(c => c.t?.length);
  const sig = view.signature ? signatureOf(view.signature) : [];
  const bases: Record<Clef, number> = grand ? { sol: 110, fa: 210 } : { sol: 0, fa: 150 };
  const clefs: Clef[] = grand ? ['sol', 'fa'] : ['fa'];
  const y = (clef: Clef, step: number) => bases[clef] - (step * GAP) / 2;
    const wide = columns.length > 8; // linhas longas usam a largura toda da aula
  const left = (wide ? 110 : 140) + sig.length * 16;
  const width = Math.max(560, left + columns.length * (wide ? 58 : 74));
  const space = (width - left - 20) / columns.length;
  const height = grand ? 270 : 240;

  const head = (clef: Clef, name: string, x: number, col: number, prev: number | null, fig?: 'w' | 'h' | 'q', stem = false) => {
    const p = pitch(name), step = staffStep(p, clef);
    const shown = sig.find(s => s.letter === p.letter)?.alter ?? 0;
    const sign = p.alter === shown ? '' : p.alter > 0 ? GLYPH.sharp : p.alter < 0 ? GLYPH.flat : GLYPH.natural;
    const cx = x + (prev !== null && step - prev === 1 ? 19 : 0); // segundas não se sobrepõem
    const color = { fill: NOTE_COLORS[p.letter] };
    const ledgers: number[] = [];
    for (let s = -2; s >= step; s -= 2) ledgers.push(s);
    for (let s = 10; s <= step; s += 2) ledgers.push(s);
    const hot = active === col;
    return (
      <g key={`${clef}${name}`} data-id={`c${col}-${clef}-${name}`} data-layer="fig" data-col={col} data-x={cx} data-y={y(clef, step)}>
        <g className={hot ? 'hot sounding' : 'ink'}>
          {ledgers.map(s => <line key={s} x1={cx - 6} x2={cx + 25} y1={y(clef, s)} y2={y(clef, s)} className="sline" />)}
          {sign && <text x={x - 17} y={y(clef, step)} style={{ ...music, ...color }}>{sign}</text>}
          {hot && <circle cx={cx + 9} cy={y(clef, step)} r="15" className="halo" />}
          <text x={cx} y={y(clef, step)} style={{ ...music, ...color }}>{fig === 'w' ? WHOLE : fig === 'h' ? HALF : GLYPH.head}</text>
          {stem && fig && fig !== 'w' && (step < 4
            ? <line x1={cx + 18.2} x2={cx + 18.2} y1={y(clef, step)} y2={y(clef, step) - GAP * 3.4} className="sline stem" />
            : <line x1={cx + 0.8} x2={cx + 0.8} y1={y(clef, step)} y2={y(clef, step) + GAP * 3.4} className="sline stem" />)}
        </g>
      </g>
    );
  };

  return (
    <svg className={wide ? 'lstaff wide' : 'lstaff'} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={columns.map(c => [...(c.b ?? []), ...(c.t ?? [])].join(' ')).join(', ')}>
      <defs />
      {clefs.map(clef => (
        <g key={clef}>
          {[0, 2, 4, 6, 8].map(s => <g key={s} data-id={`${clef}-line${s}`} data-layer="line" data-x={20} data-y={y(clef, s)}><line x1="20" x2={width - 20} y1={y(clef, s)} y2={y(clef, s)} className="sline" /></g>)}
          <g data-id={`clef-${clef}`} data-layer="clef" data-x={40} data-y={y(clef, clef === 'fa' ? 6 : 2)}>
            <text x="40" y={y(clef, clef === 'fa' ? 6 : 2)} style={music} className="ink">{GLYPH[clef]}</text>
          </g>
          {sig.map((s, i) => {
            const at = y(clef, s.step + (clef === 'sol' ? 2 : 0));
            return (
              <g key={i} data-id={`sig-${clef}-${s.letter}${s.alter}`} data-layer="ref" data-x={90 + i * 16} data-y={at}>
                <text x={90 + i * 16} y={at} style={music} className="ink">{s.alter > 0 ? GLYPH.sharp : GLYPH.flat}</text>
              </g>
            );
          })}
        </g>
      ))}
      {grand && <line x1="20" x2="20" y1={y('sol', 8)} y2={y('fa', 0)} className="sline" />}
      {columns.map((c, col) => {
        const x = left + space * col + space / 2 - 9;
        const stack = (clef: Clef, names: string[], fig?: 'w' | 'h' | 'q') => {
          const sorted = [...names].sort((a, b) => staffStep(pitch(a), clef) - staffStep(pitch(b), clef));
          let prev: number | null = null;
          return sorted.map(n => {
            const node = head(clef, n, x, col, prev, fig, names.length === 1);
            const step = staffStep(pitch(n), clef);
            prev = prev !== null && step - prev === 1 ? null : step;
            return node;
          });
        };
        return (
          <g key={col}>
            {c.t && stack('sol', c.t, c.tf)}
            {c.b && stack('fa', c.b, c.bf)}
            {c.bar && col > 0 && (
              <g data-id={`bar${col}`} data-layer="line" data-col={col} data-x={left + space * col} data-y={y(grand ? 'sol' : 'fa', 8)}>
                <line x1={left + space * col} x2={left + space * col} y1={y(grand ? 'sol' : 'fa', 8)} y2={y('fa', 0)} className="sline" />
              </g>
            )}
            {c.label && (
              <g data-id={`label${col}-${c.label}`} data-layer="ref" data-col={col} data-x={x} data-y={height - 8}>
                <text x={x + 9} y={height - 8} textAnchor="middle" className="staff-label count">{c.label}</text>
              </g>
            )}
          </g>
        );
      })}
    </svg>
  );
}

