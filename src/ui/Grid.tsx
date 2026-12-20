// Grade de acordes estilo sequenciador. Os dados são eventos {tick, cifra}.
import { useEffect, useRef, useState } from 'react';
import { PPQ, barTicks, beatTicks, parseChord, parseKey, romanToChord, analyzeBass, spelledName, chordTones, DEGREE_NAME, positionLabel } from '../core/music';
import { Project, duplicateBars, prunePinsForChordEdit, removeBars } from '../core/project';
import { engine } from '../audio/engine';

interface Props { project: Project; change: (p: Project) => void; selection: [number, number] | null; select: (s: [number, number] | null) => void }

export function Grid({ project, change, selection, select }: Props) {
  const bar = barTicks(project.meter), beats = bar / beatTicks(project.meter);
  const [cells, setCells] = useState(16);
  const [cursorTick, setCursorTick] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null);
  const count = project.meter.num === 4 && project.meter.den === 4 ? cells : bar / (PPQ / 4);
  const step = bar / count;
  const key = parseKey(project.key);

  useEffect(() => {
    let raf = 0, last: Element | null = null;
    const frame = () => {
      const pos = engine.position();
      const el = root.current?.querySelector(`[data-t="${Math.floor(pos / step) * step}"]`) ?? null;
      if (el !== last) { last?.classList.remove('now'); el?.classList.add('now'); last = el; }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [step]);

  const at = (tick: number) => project.chords.find(c => c.tick >= tick && c.tick < tick + step);
  const set = (chords: Project['chords']) => {
    const sorted = [...chords].sort((a, b) => a.tick - b.tick);
    const pins = prunePinsForChordEdit(project.pins, project.chords, sorted, project.bars, project.meter);
    change({ ...project, chords: sorted, pins });
  };
  const pick = (tick: number) => { setCursorTick(tick); setText(at(tick)?.symbol ?? ''); setError(''); };

  function apply(value: string) {
    if (cursorTick === null) return;
    const symbol = parseChord(value) ? value.trim() : romanToChord(value.trim(), key);
    if (!symbol) { setError(`"${value}" não foi reconhecida. Exemplos: Dm7, G/B, F#m7(b5), A7(b9), ou graus: ii, V7, I/3.`); return; }
    setError('');
    setText(symbol);
    set([...project.chords.filter(c => c !== at(cursorTick)), { tick: at(cursorTick)?.tick ?? cursorTick, symbol }]);
  }
  const erase = () => { const c = cursorTick === null ? undefined : at(cursorTick); if (c) set(project.chords.filter(x => x !== c)); };
  const move = (from: number, to: number, copy: boolean) => {
    const c = project.chords.find(x => x.tick === from);
    if (c && from !== to) set([...project.chords.filter(x => (copy || x !== c) && !(x.tick >= to && x.tick < to + step)), { tick: to, symbol: c.symbol }]);
  };

  const current = cursorTick === null ? undefined : at(cursorTick);
  const chord = current ? parseChord(current.symbol) : null;
  const range: [number, number] = selection ?? [0, project.bars - 1];

  return (
    <div ref={root}>
      <div className="row">
        {project.meter.num === 4 && project.meter.den === 4 && (
          <label>Células por compasso <select value={cells} onChange={e => setCells(+e.target.value)}>
            <option value={4}>4 (semínima)</option><option value={8}>8 (colcheia)</option><option value={12}>12 (tercina)</option><option value={16}>16 (semicolcheia)</option>
          </select></label>
        )}
        <button onClick={() => change(duplicateBars(project, ...range))}>Duplicar {selection ? 'seleção' : 'tudo'}</button>
        <button disabled={!selection} onClick={() => { change(removeBars(project, ...range)); select(null); }}>Excluir compassos</button>
        <button onClick={() => change({ ...project, bars: project.bars + 1 })}>+ compasso</button>
        {selection && <button onClick={() => select(null)}>Limpar seleção (compassos {selection[0] + 1}–{selection[1] + 1})</button>}
      </div>
      <p className="hint">Clique numa célula para pôr um acorde; arraste para mover (Ctrl copia). Clique no número do compasso para selecionar o trecho (Shift estende): o loop segue a seleção.</p>
      {cells === 12 && <p className="warn">Tercinas na partitura ainda não são notadas; acordes em posições tercinadas tocam certo, mas a notação pode ficar aproximada.</p>}
      <div className="grid">
        {Array.from({ length: project.bars }, (_, b) => (
          <div key={b} className={'gbar' + (selection && b >= selection[0] && b <= selection[1] ? ' selected' : '')}>
            <button className="gnum" onClick={e => select(e.shiftKey && selection ? [Math.min(selection[0], b), Math.max(selection[1], b)] : [b, b])}>{b + 1}</button>
            <div className="gcells" style={{ gridTemplateColumns: `repeat(${count}, 1fr)` }}>
              {Array.from({ length: count }, (_, i) => {
                const tick = b * bar + i * step;
                const c = at(tick);
                return (
                  <div key={i} data-t={tick}
                    className={['cell', i % (count / beats) === 0 ? 'beat' : '', cursorTick === tick ? 'cur' : '', c ? 'has' : ''].join(' ')}
                    draggable={!!c}
                    onClick={() => pick(tick)}
                    onDragStart={e => e.dataTransfer.setData('text/plain', String(c!.tick))}
                    onDragOver={e => e.preventDefault()}
                    onDrop={e => { e.preventDefault(); move(+e.dataTransfer.getData('text/plain'), tick, e.ctrlKey); }}
                    title={positionLabel(tick, project.meter)}>
                    {c && <span>{c.symbol}</span>}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      {cursorTick !== null && (
        <div className="panel">
          <b>{positionLabel(cursorTick, project.meter)}</b>
          <form className="row" onSubmit={e => { e.preventDefault(); apply(text); }}>
            <input autoFocus value={text} onChange={e => setText(e.target.value)} placeholder="Cifra ou grau (ex.: Em7 ou ii)" />
            <button>Aplicar</button>
            <button type="button" onClick={erase} disabled={!current}>Apagar</button>
          </form>
          <div className="row">{(key.mode === 'menor' ? ['i', 'ii°', 'III', 'iv', 'v', 'V7', 'VI', 'VII'] : ['I', 'ii', 'iii', 'IV', 'V7', 'vi', 'vii°']).map(r => {
            const s = romanToChord(r, key);
            return s && <button key={r} onClick={() => apply(r)}>{r} <small>{s}</small></button>;
          })}</div>
          <div className="row">{['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'].map(n => <button key={n} onClick={() => setText(n)}>{n}</button>)}</div>
          <div className="row">{['', 'm', '7', 'maj7', 'm7', 'm7(b5)', 'dim7', 'sus4', '9', 'm9'].map(q => (
            <button key={q} onClick={() => apply((/^[A-G](#|b)?/.exec(text)?.[0] ?? spelledName(key.tonic)) + q)}>{q || 'maior'}</button>
          ))}</div>
          {chord && <p>{chordTones(chord).map(t => `${spelledName(t.note)} (${DEGREE_NAME[t.degree]})`).join(' · ')}<br />{analyzeBass(chord).explanation}</p>}
          {error && <p className="warn">{error}</p>}
        </div>
      )}
    </div>
  );
}
