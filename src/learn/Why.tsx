// Bloco compacto do Praticar: mapa da progressão, notas livres do acorde atual e o porquê.
import { Key, ChordEvent, parseChord } from '../core/music';
import { Note } from '../core/generator';
import { guideNow, role, romanOf } from './guide';

export function Why({ musicKey, chords, at, notes, current, barLength, total }: { musicKey: Key; chords: ChordEvent[]; at: number; notes: Note[]; current: Note | null; barLength: number; total: number }) {
  const chord = chords[at];
  if (!chord) return null;
  const next = chords[at + 1] ?? chords[0];
  const end = chords[at + 1]?.tick ?? total;
  // o que a linha faz neste compasso do acorde
  const barStart = current ? Math.floor(current.tick / barLength) * barLength : chord.tick;
  // o que soa no trecho, incluindo a nota antecipada (até um tempo antes) que o atravessa
  const from = Math.max(chord.tick, barStart);
  const inSpan = notes.filter(n => n.tick + n.dur > from && n.tick >= from - 480 && n.tick < Math.min(end, barStart + barLength));
  const info = guideNow(chord.symbol, next?.symbol ?? null, inSpan);
  const steps = chords.filter((c, i) => i === 0 || c.symbol !== chords[i - 1].symbol);
  const lit = [...steps].reverse().find(c => c.tick <= chord.tick);
  return (
    <div className="panel why">
      <div className="map" aria-label="Mapa da progressão">
        {steps.map((c, i) => {
          const roman = romanOf(parseChord(c.symbol)!, musicKey);
          return <span key={c.tick} className={c === lit ? 'on' : ''}><b>{c.symbol}</b><small>{roman} · {role(roman, i === 0)}</small></span>;
        })}
      </div>
      {info && (
        <>
          <p><b>Livres sobre {chord.symbol}:</b> {info.tones.map(t => <span key={t.degree} className="tag">{t.name} · {t.degree}</span>)}</p>
          <p><b>Ligação:</b> {info.connectors.length ? info.connectors.map(c => `${c.name} (${c.role})`).join(', ') : 'nenhuma neste compasso'}{info.next ? ` · depois vem ${info.next}` : ''}</p>
          <p><b>No baixo:</b> {info.bass}</p>
          {current?.why && <p className="hint">Nota atual: {current.why}</p>}
        </>
      )}
    </div>
  );
}
