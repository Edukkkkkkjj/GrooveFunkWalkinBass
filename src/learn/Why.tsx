// Bloco compacto do Praticar: mapa da progressão, notas livres do acorde atual e o porquê.
import { useState } from 'react';
import { Key, ChordEvent, interval, parseChord, spelledName } from '../core/music';
import { HarmonicWheel } from './Wheel';
import { Note } from '../core/generator';
import { guideNow, role, romanOf } from './guide';

/**
 * Quantos acordes do mapa mostrar: a volta da base uma única vez, terminando no acorde de chegada.
 * D G A7 D G A7 D → 4 (D G A7 D); sem repetição, mostra tudo.
 */
export function mapLength(symbols: string[]) {
  for (let k = 1; k + 2 <= symbols.length; k++) {
    if (symbols[k] === symbols[0] && symbols.every((x, j) => x === symbols[j % k])) return k + 1;
  }
  return symbols.length;
}

export function Why({ musicKey, chords, at, notes, current, barLength, total }: { musicKey: Key; chords: ChordEvent[]; at: number; notes: Note[]; current: Note | null; barLength: number; total: number }) {
  const chord = chords[at];
  const [view, setView] = useState<'mapa' | 'roda'>('mapa');
  if (!chord) return null;
  // em tom menor a roda mostra o relativo maior (a casa passa a ser o vi)
  const wheelKey = spelledName(musicKey.mode === 'menor' ? interval(musicKey.tonic, 2, 3) : musicKey.tonic);
  const next = chords[at + 1] ?? chords[0];
  const end = chords[at + 1]?.tick ?? total;
  // o que a linha faz neste compasso do acorde
  const barStart = current ? Math.floor(current.tick / barLength) * barLength : chord.tick;
  // o que soa no trecho, incluindo a nota antecipada (até um tempo antes) que o atravessa
  const from = Math.max(chord.tick, barStart);
  const inSpan = notes.filter(n => n.tick + n.dur > from && n.tick >= from - 480 && n.tick < Math.min(end, barStart + barLength));
  const info = guideNow(chord.symbol, next?.symbol ?? null, inSpan);
  // o mapa mostra a volta da base uma única vez; a repetição não entra de novo
  const all = chords.filter((c, i) => i === 0 || c.symbol !== chords[i - 1].symbol);
  const size = mapLength(all.map(c => c.symbol)), loop = size - 1;
  const steps = all.slice(0, size);
  const at2 = all.reduce((k, c, i) => (c.tick <= chord.tick ? i : k), 0);
  const litAt = loop > 0 && at2 > 0 ? ((at2 - 1) % loop) + 1 : at2;
  return (
    <div className="panel why">
      <div className="row center whyview" role="group" aria-label="Como ver a progressão">
        <button className={view === 'mapa' ? 'on' : ''} onClick={() => setView('mapa')}>Mapa</button>
        <button className={view === 'roda' ? 'on' : ''} onClick={() => setView('roda')}>Roda das quintas</button>
      </div>
      {view === 'roda' && <HarmonicWheel tonic={wheelKey} active={chord.symbol} resetKey={steps.map(c => c.symbol).join()} />}
      {view === 'roda' && musicKey.mode === 'menor' && <p className="hint">Tom menor: a roda mostra o relativo maior ({wheelKey}); a casa é o vi.</p>}
      <div className="map" aria-label="Mapa da progressão" hidden={view === 'roda'}>
        {steps.map((c, i) => {
          const roman = romanOf(parseChord(c.symbol)!, musicKey);
          return <span key={c.tick} className={i === litAt ? 'on' : ''}><b>{c.symbol}</b><small>{roman} · {role(roman, i === 0)}</small></span>;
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
