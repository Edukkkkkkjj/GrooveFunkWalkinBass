import { STRINGS, chooseFingering, Fingering, fingeringText } from '../core/cello';
import { pitchName, spellPc } from '../core/music';

const OFFSETS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const THICKNESS = [6, 4.2, 2.6, 1.3]; // Dó bem mais grossa que Lá
const NATURAL = [0, 2, 4, 5, 7, 9, 11];

interface Props {
  active: Fingering | null; next?: Fingering | null; onPick?: (midi: number) => void; color?: string; hideNames?: boolean;
  /** Aulas: limitar à 1ª posição, esconder acidentes ou mostrar só as cordas soltas. */
  maxOffset?: number; naturalsOnly?: boolean;
  /** Tonalidades com bemóis: Bb, Eb, Ab, Db, Gb em vez de A#, D#, G#, C#, F#. */
  flats?: boolean;
}

/** Braço do cello visto pelo instrumentista: Dó (grave) à esquerda, pestana em cima. */
export function Fingerboard({ active, next, onPick, color, hideNames, maxOffset = 10, naturalsOnly, flats }: Props) {
  const y = (o: number) => (o === 0 ? 34 : 50 + o * 27);
  const height = maxOffset >= 7 ? 345 : maxOffset === 0 ? 150 : y(maxOffset) + 24;
  return (
    <svg viewBox={`0 0 230 ${height}`} className="board" role="img" aria-label="Braço do violoncelo">
      <line x1="20" x2="210" y1="48" y2="48" stroke="currentColor" strokeWidth="4" />
      {STRINGS.map((s, i) => {
        const x = 40 + i * 50;
        return (
          <g key={s.name}>
            <text x={x} y="14" textAnchor="middle" className="board-title">{['Dó C2', 'Sol G2', 'Ré D3', 'Lá A3'][i]}</text>
            <line x1={x} x2={x} y1="22" y2={height - 8} stroke="currentColor" strokeWidth={THICKNESS[i]} opacity=".55" />
            {OFFSETS.map(o => {
              const midi = s.midi + o;
              if (o > maxOffset || (i < 3 && o > 7)) return null;
              const on = active?.string === i && active.offset === o;
              const soon = !on && next?.string === i && next.offset === o;
              if (naturalsOnly && !NATURAL.includes(midi % 12) && !on && !soon) return null;
              return (
                <g key={o} className="dot" data-midi={midi} onClick={() => onPick?.(midi)}>
                  <circle cx={x} cy={y(o)} r="16" className="dot-hit" />
                  <circle cx={x} cy={y(o)} r="11" className={on ? 'on' : soon ? 'soon' : ''} style={on && color ? { fill: color, stroke: color } : undefined} />
                  <text x={x} y={y(o) + 3.5} textAnchor="middle">{on ? active!.finger : hideNames ? '' : pitchName(midi, spellPc(midi, flats)).replace(/\d/, '')}</text>
                </g>
              );
            })}
          </g>
        );
      })}
      {[[2, 1], [3, 2], [4, 3], [5, 4]].map(([o, finger]) => o <= maxOffset && <text key={o} x="2" y={y(o) + 3} className="board-hint">{finger}</text>)}
    </svg>
  );
}

export const describe = (midi: number) => {
  const f = chooseFingering(midi);
  return f ? fingeringText(f) : 'fora da tessitura';
};
