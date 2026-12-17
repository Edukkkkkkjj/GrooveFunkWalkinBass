// Aba "Ritmos": ouvir cada gênero para familiarizar o ouvido (a Biblioteca é para tocar junto).
import { useEffect, useRef, useState } from 'react';
import { RHYTHMS, RhythmDef } from '../core/rhythms';
import { SynthLoop } from '../audio/rhythmLoop';
import { engine } from '../audio/engine';
import type { DrumLoop } from './pages';

const SPEEDS = [{ f: 1, label: '100%' }, { f: 0.75, label: '75%' }, { f: 0.5, label: '50%' }];
const GROUPS: RhythmDef['group'][] = ['Brasileiros', 'Percussivos', 'Internacionais'];

export function Ritmos() {
  const [loops, setLoops] = useState<DrumLoop[]>([]);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState<string | null>(null);
  const synth = useRef(new SynthLoop());
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(() => { fetch('/library/metadata/catalog.json').then(r => r.json()).then(d => setLoops(d.drumLoops ?? [])).catch(() => setLoops([])); }, []);
  const silence = () => { synth.current.stop(); audio.current?.pause(); audio.current = null; };
  useEffect(() => silence, []);

  const loopOf = (r: RhythmDef) => (r.real ? loops.find(l => l.id === r.real) : undefined);
  const bpmOf = (r: RhythmDef) => Math.round((loopOf(r)?.bpm ?? r.bpm) * speed);
  function start(r: RhythmDef, f = speed) {
    silence();
    engine.stopPreview();
    if (engine.playing) engine.stop();
    const real = loopOf(r);
    if (real) {
      const a = new Audio('/library/' + real.file);
      a.loop = true; a.preservesPitch = true; a.playbackRate = f;
      void a.play();
      audio.current = a;
    } else synth.current.start(r, Math.round(r.bpm * f));
    setPlaying(r.id);
  }
  const stop = () => { silence(); setPlaying(null); };
  const changeSpeed = (f: number) => { setSpeed(f); const r = RHYTHMS.find(x => x.id === playing); if (r) start(r, f); };

  return (
    <div className="narrow">
      <h1>Ritmos</h1>
      <p className="hint">Para ouvir e familiarizar o ouvido com cada gênero, em loop. Para tocar junto de uma base, use a Biblioteca. Onde o acervo tem gravação real de bateria, ela toca; nos demais, a bateria sintetizada do app (uma aproximação).</p>
      <div className="row">
        <label>Andamento <select aria-label="Andamento" value={speed} onChange={e => changeSpeed(+e.target.value)}>{SPEEDS.map(s => <option key={s.f} value={s.f}>{s.label}</option>)}</select></label>
        {playing && <button onClick={stop}>■ Parar tudo</button>}
      </div>
      {GROUPS.map(g => (
        <section key={g}>
          <h2>{g}</h2>
          <div className="cards">{RHYTHMS.filter(r => r.group === g).map(r => {
            const real = loopOf(r), on = playing === r.id;
            return (
              <div className="card" key={r.id}>
                <b>{r.name}</b> <span className="tag">{real ? 'gravação real' : 'bateria sintetizada'}</span>
                <p className="hint">{bpmOf(r)} BPM{speed < 1 ? ` (${r.real ? Math.round(real?.bpm ?? r.bpm) : r.bpm} no original)` : ''} · {r.beatsPerBar === 2 ? '2/4' : r.beatsPerBar === 3 ? '6/8' : r.beatsPerBar === 6 ? '12/8' : '4/4'}{r.lesson ? ` · aula ${r.lesson}` : ''}</p>
                <p>{r.pulse}</p>
                {real && <p className="hint">{real.title} — {real.author}, {real.license} · <a href={real.pageUrl} target="_blank" rel="noreferrer">página original</a></p>}
                <button className={on ? 'primary' : ''} onClick={() => (on ? stop() : start(r))}>{on ? '■ Parar' : '▶ Tocar'}</button>
              </div>
            );
          })}</div>
        </section>
      ))}
    </div>
  );
}
