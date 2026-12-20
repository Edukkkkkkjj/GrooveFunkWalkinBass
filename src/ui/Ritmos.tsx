// Aba "Ritmos": escuta e familiarização de gêneros + Quadrado vs. Redondo (Black Gospel, Worship, Corinho de Fogo)
// + Exercício de Troca de Subdivisão em tempo real + Ferramentas Transversais de Culto.
// Áudio 100% real: loops CC BY 3.0 + samples acústicos CC0 1.0 (Virtuosity Drums + VSCO 2 CE) no relógio único do engine.
import { useEffect, useRef, useState } from 'react';
import { RHYTHMS, RhythmDef, RhythmFeel, RhythmGroup, isCompound, stepsOf } from '../core/rhythms';
import { resolveLibraryUrl } from '../core/playbackV2';
import {
  FEEL_CONCEPTS, SUBDIVISION_MODES, SubdivisionFeel, WORSHIP_TOOLS, WorshipToolId, buildSubdivisionSong,
} from '../core/gospelLab';
import { SynthLoop } from '../audio/rhythmLoop';
import { defaultMix, engine } from '../audio/engine';
import { loadDrums } from '../audio/instruments';
import type { DrumLoop } from './pages';

const SPEEDS = [{ f: 1, label: '100%' }, { f: 0.75, label: '75%' }, { f: 0.5, label: '50%' }];
const GROUPS: RhythmGroup[] = ['Gospel & Culto', 'Brasileiros', 'Percussivos', 'Internacionais'];
const FEEL_LABEL: Record<RhythmFeel, string> = {
  quadrado: 'Quadrado (reto)',
  redondo: 'Redondo (tercina/swing)',
  'sincope-br': 'Síncope reta BR',
};

export function Ritmos() {
  const [loops, setLoops] = useState<DrumLoop[] | null>(null);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState<string | null>(null);
  const [step, setStep] = useState(-1);
  const [fallback, setFallback] = useState(false);

  // Exercício de Troca de Subdivisão em tempo real (Reto -> Gospel Shuffle -> Balada 12/8)
  const [subFeel, setSubFeel] = useState<SubdivisionFeel>('reto');
  const [subPlaying, setSubPlaying] = useState(false);

  // Ferramentas transversais de culto (Vamp, Chamada e Resposta, Walk-ups, Step Up)
  const [toolPlaying, setToolPlaying] = useState<WorshipToolId | null>(null);

  const synth = useRef(new SynthLoop());
  const audio = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    fetch(resolveLibraryUrl(import.meta.env.BASE_URL, 'metadata/catalog.json'))
      .then(r => r.json())
      .then(d => setLoops(d.drumLoops ?? []))
      .catch(() => setLoops([]));
  }, []);

  const silenceAll = () => {
    synth.current.stop();
    audio.current?.pause();
    audio.current = null;
    engine.stopPreview();
    if (engine.playing) engine.stop();
    setStep(-1);
    setPlaying(null);
    setSubPlaying(false);
    setToolPlaying(null);
  };

  useEffect(() => silenceAll, []);

  const loopOf = (r: RhythmDef) => (r.real && loops ? loops.find(l => l.id === r.real) : undefined);
  const bpmOf = (r: RhythmDef) => Math.round((loopOf(r)?.bpm ?? r.bpm) * speed);

  function startRhythm(r: RhythmDef, f = speed) {
    silenceAll();
    const real = loopOf(r);
    if (r.real) {
      if (!real) return;
      const a = new Audio(resolveLibraryUrl(import.meta.env.BASE_URL, real.file));
      a.loop = true;
      a.preservesPitch = true;
      a.playbackRate = f;
      void a.play();
      audio.current = a;
    } else {
      void synth.current.start(r, Math.round(r.bpm * f), setStep, ok => setFallback(!ok));
    }
    setPlaying(r.id);
  }

  async function ensureGospelAssets() {
    await engine.init();
    await Promise.all([
      engine.load(['cello', 'piano']),
      loadDrums(engine.ctx!, ['kick', 'snare', 'hat', 'ride', 'rim', 'pandeiro', 'crash']),
    ]);
    const mix = defaultMix();
    mix.metronomo.mute = true;
    mix.bateria.volume = 0.85;
    mix.teclado.volume = 0.65;
    mix.guia.volume = 0.88;
    engine.setMix(mix);
    engine.setRecording(null);
  }

  async function startSubdivision(nextFeel: SubdivisionFeel = subFeel, f: number = speed) {
    const song = buildSubdivisionSong(nextFeel, f);
    const sameMeter = engine.playing && subPlaying && SUBDIVISION_MODES[subFeel].meter.num === SUBDIVISION_MODES[nextFeel].meter.num;
    setSubFeel(nextFeel);
    if (sameMeter) {
      // Troca em tempo real na MESMA grade do Scheduler sem interromper o pulso (Reto <-> Shuffle)!
      engine.setSong(song);
      return;
    }
    silenceAll();
    await ensureGospelAssets();
    engine.setSong(song);
    engine.setLoop(true, 0, song.totalTicks);
    setSubPlaying(true);
    await engine.play(0);
  }

  async function toggleTool(toolId: WorshipToolId, f: number = speed) {
    if (toolPlaying === toolId) {
      silenceAll();
      return;
    }
    const tool = WORSHIP_TOOLS.find(t => t.id === toolId);
    if (!tool) return;
    silenceAll();
    await ensureGospelAssets();
    const song = tool.buildSong(f);
    engine.setSong(song);
    engine.setLoop(true, 0, song.totalTicks);
    setToolPlaying(toolId);
    await engine.play(0);
  }

  const changeSpeed = (f: number) => {
    setSpeed(f);
    if (playing) {
      const r = RHYTHMS.find(x => x.id === playing);
      if (r) startRhythm(r, f);
    } else if (subPlaying) {
      const song = buildSubdivisionSong(subFeel, f);
      engine.setSong(song);
    } else if (toolPlaying) {
      const tool = WORSHIP_TOOLS.find(t => t.id === toolPlaying);
      if (tool) engine.setSong(tool.buildSong(f));
    }
  };

  const anythingPlaying = Boolean(playing || subPlaying || toolPlaying);

  return (
    <div className="narrow ritmos-page">
      <h1>Ritmos &amp; Black Gospel</h1>
      <p className="hint">
        Ouça e familiarize o ouvido com cada gênero em loop (100%, 75% e 50%). Onde o acervo tem gravação completa de bateria acústica (CC BY 3.0), ela toca; nos demais, tocam samples reais de bateria acústica e percussão (Virtuosity Drums e VSCO 2 CE, CC0 1.0), mantendo o timbre original em qualquer velocidade.
      </p>

      <div className="row wrap">
        <label>
          Andamento global{' '}
          <select aria-label="Andamento" value={speed} onChange={e => changeSpeed(+e.target.value)}>
            {SPEEDS.map(s => <option key={s.f} value={s.f}>{s.label}</option>)}
          </select>
        </label>
        {anythingPlaying && <button className="danger" onClick={silenceAll}>■ Parar tudo</button>}
      </div>

      {/* 1. CONCEITO CENTRAL: QUADRADO VS. REDONDO VS. BALANÇO BRASILEIRO */}
      <section className="panel">
        <p className="kind">Conceito central · Percepção rítmica</p>
        <h2>“Quadrado” vs. “Redondo” vs. Balanço Brasileiro</h2>
        <p className="hint">
          Antes de acelerar, compare o <b>feel</b> (subdivisão interna): a mesma harmonia muda completamente de estilo conforme a subdivisão é reta (quadrada), ternária/swingada (redonda) ou sincopada em 2/4 (brasileira).
        </p>
        <div className="cards">
          {FEEL_CONCEPTS.map(c => {
            const target = RHYTHMS.find(r => r.id === c.rhythmId);
            const on = playing === c.rhythmId;
            return (
              <div className={'card' + (on ? ' playing-card' : '')} key={c.id}>
                <div className="card-head">
                  <b>{c.title}</b>
                  <span className={`tag feel-tag feel-${c.id}`}>{c.meterLabel}</span>
                </div>
                <p className="hint">{c.badge}</p>
                <p>{c.summary}</p>
                <div className="feel-grid" aria-hidden="true">
                  {c.gridLabels.map((lbl, idx) => (
                    <span key={idx} className={c.accentIndices.includes(idx) ? 'acc' : ''}>{lbl}</span>
                  ))}
                </div>
                <p className="hint"><b>Exemplos:</b> {c.examples}</p>
                {target && (
                  <button
                    className={on ? 'primary' : ''}
                    onClick={() => (on ? silenceAll() : startRhythm(target))}
                  >
                    {on ? '■ Parar exemplo' : `▶ Ouvir ${c.title.split(' ')[0]}`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* 2. EXERCÍCIO INTERATIVO: TROCA DE SUBDIVISÃO EM TEMPO REAL */}
      <section className="panel">
        <p className="kind">Exercício prático · Transformando “quadrado” em “redondo”</p>
        <div className="card-head">
          <h2>Troca de Subdivisão em Tempo Real</h2>
          <span className="tag">Hino base: C | F | C/E | G7</span>
        </div>
        <p className="hint">
          Aperte Play e alterne ao vivo entre <b>Reto (marcha)</b> → <b>Gospel Shuffle (tercina)</b> → <b>Balada 12/8 lenta</b> sobre a mesma progressão com bateria real (samples CC0), piano e baixo.
        </p>
        <div className="row wrap">
          {(['reto', 'shuffle', 'gospel128'] as SubdivisionFeel[]).map(id => {
            const spec = SUBDIVISION_MODES[id];
            const active = subFeel === id;
            return (
              <button
                key={id}
                className={active ? (subPlaying ? 'primary playing' : 'active') : ''}
                onClick={() => (subPlaying ? void startSubdivision(id) : setSubFeel(id))}
              >
                {spec.label}
                <small>{spec.feelTag} · {Math.round(spec.baseBpm * speed)} BPM</small>
              </button>
            );
          })}
          <button
            className={'primary' + (subPlaying ? ' playing' : '')}
            onClick={() => (subPlaying ? silenceAll() : void startSubdivision(subFeel))}
          >
            {subPlaying ? '■ Parar exercício' : '▶ Tocar exercício'}
          </button>
        </div>
        <div className="card">
          <div className="card-head">
            <b>{SUBDIVISION_MODES[subFeel].label}</b>
            <span className="tag">{SUBDIVISION_MODES[subFeel].countHint}</span>
          </div>
          <p>{SUBDIVISION_MODES[subFeel].summary}</p>
        </div>
      </section>

      {/* 3. FERRAMENTAS TRANSVERSAIS DE CULTO */}
      <section className="panel">
        <p className="kind">Ferramentas transversais de culto</p>
        <h2>Vamp, Chamada e Resposta, Walk-ups e Step Up (+½ tom)</h2>
        <p className="hint">
          Recursos práticos usados tanto no Black Gospel quanto nos cultos pentecostais brasileiros — todos tocados com bateria real CC0, piano e baixo no relógio único.
        </p>
        <div className="cards">
          {WORSHIP_TOOLS.map(tool => {
            const on = toolPlaying === tool.id;
            return (
              <div className={'card' + (on ? ' playing-card' : '')} key={tool.id}>
                <div className="card-head">
                  <b>{tool.title}</b>
                  <span className="tag">{tool.tag}</span>
                </div>
                <p className="hint"><b>Progressão:</b> {tool.chordsLabel}</p>
                <p>{tool.description}</p>
                <button className={on ? 'primary' : ''} onClick={() => void toggleTool(tool.id)}>
                  {on ? '■ Parar demonstração' : '▶ Ouvir demonstração'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. CATÁLOGO COMPLETO DE RITMOS POR GRUPO */}
      {GROUPS.map(g => (
        <section key={g}>
          <h2>{g}</h2>
          <div className="cards">
            {RHYTHMS.filter(r => r.group === g).map(r => {
              const real = loopOf(r), on = playing === r.id, total = stepsOf(r);
              const stepsPerBeat = isCompound(r) ? 3 : Math.round(1 / r.unit);
              return (
                <div className={'card' + (on ? ' playing-card' : '')} key={r.id}>
                  <div className="card-head">
                    <b>{r.name}</b>
                    <div className="row" style={{ margin: 0, gap: 4 }}>
                      {r.feel && <span className={`tag feel-tag feel-${r.feel}`}>{FEEL_LABEL[r.feel]}</span>}
                      <span className="tag">{r.real ? 'gravação real' : fallback ? 'bateria sintetizada' : 'samples reais'}</span>
                    </div>
                  </div>
                  <p className="hint">
                    {bpmOf(r)} BPM{isCompound(r) ? ' (pulso composto)' : ''}
                    {speed < 1 ? ` (${r.real ? Math.round(real?.bpm ?? r.bpm) : r.bpm} no original)` : ''} ·{' '}
                    {r.beatsPerBar === 2 ? '2/4' : r.beatsPerBar === 3 ? '6/8' : r.beatsPerBar === 6 ? '12/8' : '4/4'}
                    {r.lesson ? ` · aula ${r.lesson}` : ''}
                  </p>
                  {r.feelNote && <p className="hint"><i>{r.feelNote}</i></p>}
                  <p>{r.pulse}</p>
                  {!r.real && (
                    <div className="step-strip" aria-hidden="true">
                      {Array.from({ length: total }, (_, i) => {
                        const hasAccent = Object.values(r.tracks).some(l => l?.[i] === 'X');
                        const hasHit = Object.values(r.tracks).some(l => l?.[i] && l[i] !== '.');
                        return <i key={i} className={[i % stepsPerBeat === 0 ? 'beat' : '', hasAccent ? 'acc' : hasHit ? 'hit' : '', on && step === i ? 'on' : ''].join(' ')} />;
                      })}
                    </div>
                  )}
                  {real && (
                    <p className="hint">
                      {real.title} — {real.author}, {real.license} ·{' '}
                      <a href={real.pageUrl} target="_blank" rel="noreferrer">página original</a>
                    </p>
                  )}
                  <button
                    className={on ? 'primary' : ''}
                    disabled={!!r.real && !real}
                    onClick={() => (on ? silenceAll() : startRhythm(r))}
                  >
                    {on ? '■ Parar' : r.real && loops === null ? 'Carregando…' : '▶ Tocar'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
