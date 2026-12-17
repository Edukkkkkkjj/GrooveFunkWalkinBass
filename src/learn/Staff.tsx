// Pauta didática em SVG: uma só figura, que ganha camadas. As 5 linhas ficam fixas na cena;
// números, destaques e faixas entram por cima. Cada camada é um <g data-id> que o palco anima.
import { ReactNode, useState } from 'react';
import { pitch, staffStep, noteWord, pitchAtStep, nameOf, midiOf, CIFRA } from './theory';
import { Layer, NOTE_COLORS } from './motion';
import type { StaffView } from './lessons';
import { RhythmStaff } from './RhythmStaff';
import { GrandStaff } from './GrandStaff';

const GAP = 18; // distância entre linhas
const BASE = 150; // y da 1ª linha
const y = (step: number) => BASE - (step * GAP) / 2;
const GLYPH = { fa: '', sol: '', head: '', sharp: '', flat: '', natural: '' };
const music = { fontFamily: 'Bravura', fontSize: GAP * 4 };

const Item = ({ id, layer, x, at, note, index, children }: { id: string; layer: Layer; x: number; at: number; note?: string; index?: number; children: ReactNode }) =>
  <g data-id={id} data-layer={layer} data-x={x} data-y={at} data-note={note} data-index={index}>{children}</g>;

const ledgerSteps = (step: number) => {
  const out: number[] = [];
  for (let s = -2; s >= step; s -= 2) out.push(s);
  for (let s = 10; s <= step; s += 2) out.push(s);
  return out;
};

interface StaffProps { view: StaffView; active?: number; onPick?: (note: string) => void; colored?: boolean }

export function Staff(props: StaffProps) {
  if (props.view.columns) return <GrandStaff view={props.view} active={props.active} />;
  return props.view.rhythm ? <RhythmStaff view={props.view} active={props.active} /> : <PitchStaff {...props} />;
}

function PitchStaff({ view, active, onPick, colored }: StaffProps) {
  const [hover, setHover] = useState<number | null>(null);
  const [placed, setPlaced] = useState<number | null>(null);
  const clef = view.clef ?? 'fa';
  const notes = view.notes ?? [];
  const staffLines = view.lines !== false;
  const width = Math.max(560, 150 + notes.length * 62);
  const ref = clef === 'fa' ? 6 : 2;
  const seen = new Map<string, number>();
  const xOf = (i: number) => (notes.length === 1 ? width / 2 : 185 + i * ((width - 230) / (notes.length - 1)));
  const ghost = onPick ? hover ?? placed : null;

  return (
    <svg className={staffLines ? 'lstaff' : 'lstaff dark'} viewBox={`0 0 ${width} 240`} role="img" aria-label={staffLines ? 'Pentagrama' : 'Altura das notas'}>
      <defs />
      {view.axis && (
        <Item id="axis" layer="clef" x={40} at={20}>
          <line x1="48" x2="48" y1="200" y2="30" className="axis" />
          <path d="M40 42 L48 26 L56 42 Z" className="axis-head" />
          <text x="66" y="38" className="axis-label">agudo ↑</text>
          <text x="66" y="198" className="axis-label">grave ↓</text>
        </Item>
      )}
      {view.markSpaces && [1, 3, 5, 7].map((s, i) => (
        <Item key={`space${s}`} id={`space${s}`} layer="space" x={90} at={y(s)}>
          <rect x="90" y={y(s) - GAP / 2 + 1} width={width - 110} height={GAP - 2} className="mark-space" />
          <text x="82" y={y(s) + 5} textAnchor="end" className="staff-label">{i + 1}º espaço</text>
        </Item>
      ))}
      {staffLines && [0, 2, 4, 6, 8].map(s => (
        <Item key={`line${s}`} id={`line${s}`} layer="line" x={90} at={y(s)}>
          <line x1="90" x2={width - 20} y1={y(s)} y2={y(s)} className="sline" />
        </Item>
      ))}
      {staffLines && [0, 2, 4, 6, 8].map((s, i) => (view.markLines || (view.refLine && s === ref)) && (
        <Item key={`mark${s}`} id={`mark${s}`} layer="ref" x={90} at={y(s)}>
          <line x1="90" x2={width - 20} y1={y(s)} y2={y(s)} className="sline mark" />
          {view.markLines && <text x="82" y={y(s) + 5} textAnchor="end" className="staff-label">{i + 1}ª linha</text>}
        </Item>
      ))}
      {view.clef && <Item key={view.clef} id={`clef-${view.clef}`} layer="clef" x={100} at={y(ref)}><text x="100" y={y(ref)} style={music} className="ink">{GLYPH[view.clef]}</text></Item>}
      {view.refLine && <Item id={`ref-${clef}`} layer="ref" x={width - 24} at={y(ref)}><text x={width - 24} y={y(ref) - 8} textAnchor="end" className="staff-label hot">{clef === 'fa' ? 'linha do Fá' : 'linha do Sol'}</text></Item>}
      {notes.map((n, i) => {
        const p = pitch(n), step = staffStep(p, clef), x = xOf(i);
        const natural = view.naturals?.includes(i);
        // mesma nota (letra, acidente e oitava) = mesmo elemento: desliza em vez de reaparecer
        const base = `${p.letter}${p.alter}${natural ? 'n' : ''}-${p.octave}`;
        const k = seen.get(base) ?? 0;
        seen.set(base, k + 1);
        const color = colored ? { fill: NOTE_COLORS[p.letter] } : undefined;
        const word = noteWord(p).replace(' sustenido', '♯').replace(' bemol', '♭') + (natural ? '♮' : '');
        const sign = p.alter > 0 ? GLYPH.sharp : p.alter < 0 ? GLYPH.flat : natural ? GLYPH.natural : '';
        return (
          <Item key={`${base}-${k}`} id={`note-${base}-${k}`} layer="note" x={x} at={y(step)} note={n} index={i}>
            <g className={active === i ? 'hot sounding' : 'ink'}>
              {staffLines && ledgerSteps(step).map(s => <line key={s} x1={x - 8} x2={x + 30} y1={y(s)} y2={y(s)} className="sline" />)}
              {sign && <text x={x - 20} y={y(step)} style={{ ...music, ...color }}>{sign}</text>}
              {active === i && <circle cx={x + 11} cy={y(step)} r="19" className="halo" style={colored ? { stroke: NOTE_COLORS[p.letter] } : undefined} />}
              <text x={x} y={y(step)} style={{ ...music, ...color }}>{GLYPH.head}</text>
              {view.labels && <text x={x + 11} y="228" textAnchor="middle" className="staff-label" style={color && { ...color, fontWeight: 'bold' }}>{word}{view.cifra ? ` (${CIFRA[p.letter]})` : ''}</text>}
              {view.captions?.[i] && <text x={x + 11} y="228" textAnchor="middle" className="staff-label caption">{view.captions[i]}</text>}
            </g>
          </Item>
        );
      })}
      {view.intervals && notes.slice(1).map((n, i) => {
        const half = Math.abs(midiOf(pitch(n)) - midiOf(pitch(notes[i]))) === 1;
        const a = xOf(i) + 11, b = xOf(i + 1) + 11;
        return (
          <Item key={`int${i}`} id={`int${i}`} layer="ref" x={a} at={200}>
            <path d={`M${a} 182 Q${(a + b) / 2} 214 ${b} 182`} className={half ? 'arc half' : 'arc'} />
            <text x={(a + b) / 2} y="212" textAnchor="middle" className="staff-label hot">{half ? 'S' : 'T'}</text>
          </Item>
        );
      })}
      {ghost !== null && (
        <g className="ghost" pointerEvents="none">
          {ledgerSteps(ghost).map(s => <line key={s} x1={width / 2 - 8} x2={width / 2 + 30} y1={y(s)} y2={y(s)} className="sline" />)}
          <text x={width / 2} y={y(ghost)} style={music}>{GLYPH.head}</text>
          <text x={width / 2 + 38} y={y(ghost) + 4} className="staff-label">{ghost % 2 === 0 ? 'na linha' : 'no espaço'}</text>
        </g>
      )}
      {onPick && Array.from({ length: 15 }, (_, i) => i - 4).map(step => {
        const note = nameOf(pitchAtStep(step, clef));
        return <rect key={step} x="150" y={y(step) - GAP / 4} width={width - 180} height={GAP / 2} className="pickrow" data-note={note}
          onMouseEnter={() => setHover(step)} onMouseLeave={() => setHover(null)} onClick={() => { setPlaced(step); onPick(note); }} />;
      })}
    </svg>
  );
}
