// Pista fluida de notas chegando (Note Highway):
// Transições suaves, rastro luminoso (motion blur sutil), pulso no tempo forte e destaque no ataque exato da nota.
import { NOTE_COLORS } from '../learn/motion';
import { pitch } from '../learn/theory';

export interface HighwayNote {
  label: string;       // ex.: "A2" ou "C2"
  sublabel?: string;   // ex.: "dum", "T", "arpejo ↑"
  badge?: string;      // ex.: "M1", "C4", "★"
  midi: number;
  strongBeat?: boolean;
}

export function NoteHighway({
  notes,
  activeIndex,
  playing,
  onSelect,
}: {
  notes: HighwayNote[];
  activeIndex: number;
  playing: boolean;
  onSelect?: (index: number) => void;
}) {
  if (!notes.length) return null;
  const focus = Math.max(0, Math.min(notes.length - 1, activeIndex >= 0 ? activeIndex : 0));
  const minMidi = Math.min(...notes.map(n => n.midi));
  const maxMidi = Math.max(...notes.map(n => n.midi));
  const span = Math.max(1, maxMidi - minMidi);

  // Largura de cada passo na pista; a linha de ataque fica em 22% da esquerda
  const STEP_PX = 96;

  return (
    <div className={'highway' + (playing ? ' playing' : '')} aria-label="Pista visual de notas">
      <div className={'highway-strike' + (playing && activeIndex >= 0 && notes[focus]?.strongBeat ? ' strong-pulse' : '')} aria-hidden="true">
        <span className="highway-strike-label">AGORA</span>
      </div>
      <div
        className="highway-track"
        style={{ transform: `translateX(calc(22% - ${focus * STEP_PX}px))` }}
      >
        {notes.map((n, i) => {
          const isNow = i === focus && (playing || activeIndex >= 0);
          const isPast = i < focus;
          const isIncoming = i > focus && i <= focus + 3;
          const relY = 1 - (n.midi - minMidi) / span; // 0 = topo (agudo), 1 = base (grave)
          const topPct = 16 + relY * 56;
          let color = 'var(--accent)';
          try {
            color = NOTE_COLORS[pitch(n.label.replace(/♯/g, '#').replace(/♭/g, 'b')).letter] ?? 'var(--accent)';
          } catch {
            color = 'var(--accent)';
          }
          return (
            <button
              key={i}
              type="button"
              onClick={() => onSelect?.(i)}
              className={[
                'highway-note',
                isNow ? 'now' : '',
                isPast ? 'past' : '',
                isIncoming ? 'incoming' : '',
                n.strongBeat ? 'strong' : '',
              ].join(' ')}
              style={{
                left: `${i * STEP_PX}px`,
                top: `${topPct}%`,
                ['--note-color' as string]: color,
              }}
            >
              <span className="highway-trail" aria-hidden="true" />
              <span className="highway-core">
                <b>{n.label}</b>
                {n.sublabel && <small>{n.sublabel}</small>}
              </span>
              {n.badge && <em className="highway-badge">{n.badge}</em>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
