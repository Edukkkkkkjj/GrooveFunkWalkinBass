// Laboratório interativo de Bebop Instrumental no violoncelo (C2–G2–D3–A3):
// - 5 escalas bebop de 8 notas (notas do acorde sempre nas cabeças dos tempos)
// - Contorno clássico (subir em arpejo, descer pela escala bebop)
// - Enclosures (rotações) e targeting
// - Prática de ii–V–I e turnarounds em C, G, D, F com digitação validada pelo cello.ts
// - Controle de andamento 50% / 75% / 100% no relógio único do engine
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BEBOP_KEYS, BEBOP_SCALES, BebopKey, BebopNote, BebopScaleKind,
  ENCLOSURE_STYLES, EnclosureStyle,
  buildBebopContour, buildBebopIiVI, buildBebopScale, buildBebopTurnaround, buildEnclosure,
} from '../core/bebop';
import { fingeringText } from '../core/cello';
import { engine } from '../audio/engine';
import { Staff } from '../learn/Staff';
import { Fingerboard } from './Fingerboard';
import { NOTE_COLORS } from '../learn/motion';
import { pitch } from '../learn/theory';
import { NoteHighway } from './NoteHighway';
import { PitchTuner } from './PitchTuner';
import { CelloHandOutline } from './CelloHandOutline';
import { scrollScoreIntoView } from './scrollToScore';

type BebopMode = 'escala' | 'contorno' | 'enclosure' | 'iivi' | 'turnaround';
const SPEEDS = [
  { f: 0.5, label: '50%' },
  { f: 0.75, label: '75%' },
  { f: 1, label: '100%' },
];

export function BebopLab() {
  const [mode, setMode] = useState<BebopMode>('escala');
  const [key, setKey] = useState<BebopKey>('G');
  const [scaleKind, setScaleKind] = useState<BebopScaleKind>('dominante');
  const [descending, setDescending] = useState(true);
  const [encStyle, setEncStyle] = useState<EnclosureStyle>('diatonico-cromatico');
  const [speed, setSpeed] = useState(0.75);
  const [playing, setPlaying] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [wideScore, setWideScore] = useState(false);
  const raf = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    engine.stopPreview();
  }, []);

  const data = useMemo((): { title: string; subtitle: string; baseBpm: number; notes: (BebopNote & { chord?: string })[] } => {
    if (mode === 'escala') {
      const spec = BEBOP_SCALES[scaleKind];
      const notes = buildBebopScale(key, scaleKind, { descending, includeOctave: true });
      return {
        title: `${key} ${spec.name}${spec.aka ? ` (${spec.aka})` : ''}`,
        subtitle: `Fórmula: ${spec.formula} · ${spec.why}`,
        baseBpm: 112,
        notes,
      };
    }
    if (mode === 'contorno') {
      const spec = BEBOP_SCALES[scaleKind];
      const notes = buildBebopContour(key, scaleKind);
      return {
        title: `Contorno Bebop em ${key} (${spec.name})`,
        subtitle: 'Sobe em arpejo (notas do acorde) e desce pela escala bebop de 8 notas mantendo as notas do acorde nas cabeças dos tempos.',
        baseBpm: 116,
        notes,
      };
    }
    if (mode === 'enclosure') {
      const targetMap: Record<BebopKey, number> = { C: 48, G: 43, D: 50, F: 41 };
      const spec = ENCLOSURE_STYLES[encStyle];
      const notes = buildEnclosure(targetMap[key], encStyle, key === 'F');
      return {
        title: `${spec.name} → alvo ${notes[notes.length - 1].name}`,
        subtitle: spec.description,
        baseBpm: 88,
        notes,
      };
    }
    if (mode === 'iivi') {
      const phrase = buildBebopIiVI(key);
      return {
        title: phrase.title,
        subtitle: phrase.description,
        baseBpm: phrase.bpm,
        notes: phrase.notes,
      };
    }
    const turn = buildBebopTurnaround(key);
    return {
      title: turn.title,
      subtitle: turn.description,
      baseBpm: turn.bpm,
      notes: turn.notes,
    };
  }, [mode, key, scaleKind, descending, encStyle]);

  const effectiveBpm = Math.max(44, Math.round(data.baseBpm * speed));
  const focused = data.notes[activeIdx >= 0 ? activeIdx : selectedIdx] ?? data.notes[0];
  const nextNote = data.notes[(activeIdx >= 0 ? activeIdx : selectedIdx) + 1];

  function stop() {
    cancelAnimationFrame(raf.current);
    engine.stopPreview();
    setPlaying(false);
    setActiveIdx(-1);
  }

  async function play() {
    stop();
    scrollScoreIntoView(stageRef.current);
    // Colcheias com leve swing de bebop (2 notas por semínima -> bpm * 2)
    const eighthBpm = effectiveBpm * 2;
    const res = await engine.playSequence(data.notes.map(n => n.midi), eighthBpm, false, 'cello');
    if (!res || !engine.ctx) return;
    setPlaying(true);
    const stepClock = () => {
      const ctx = engine.ctx;
      if (!ctx) { setPlaying(false); return; }
      const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
      if (now >= res.end) {
        setPlaying(false);
        setActiveIdx(-1);
        return;
      }
      let k = -1;
      for (let i = 0; i < res.starts.length; i++) if (res.starts[i] <= now) k = i;
      setActiveIdx(k);
      if (k >= 0) setSelectedIdx(k);
      raf.current = requestAnimationFrame(stepClock);
    };
    raf.current = requestAnimationFrame(stepClock);
  }

  return (
    <div>
      <div className="panel">
        <div className="card-head">
          <h3>Bebop Instrumental no Violoncelo (C2–G2–D3–A3)</h3>
          <span className="tag">{effectiveBpm} BPM ({Math.round(speed * 100)}%)</span>
        </div>
        <p className="hint">
          Escalas bebop de 8 notas (notas do acorde sempre nas cabeças dos tempos), contorno arpejo↑/escala↓, targeting, enclosures e cadências ii–V–I / turnarounds com digitação validada pelo <code>cello.ts</code> (extensão 1–2–4).
        </p>

        <div className="row wrap">
          {([
            ['escala', '5 Escalas Bebop'],
            ['contorno', 'Contorno (Arpejo ↑ / Escala ↓)'],
            ['enclosure', 'Enclosures (Rotações)'],
            ['iivi', 'Prática ii–V–I'],
            ['turnaround', 'Turnaround I–vi–ii–V'],
          ] as [BebopMode, string][]).map(([m, label]) => (
            <button key={m} className={mode === m ? 'active' : ''} onClick={() => { stop(); setMode(m); setSelectedIdx(0); }}>
              {label}
            </button>
          ))}
        </div>

        <div className="row wrap">
          <label>
            Tonalidade ergonômica
            <select aria-label="Tonalidade Bebop" value={key} onChange={e => { stop(); setKey(e.target.value as BebopKey); setSelectedIdx(0); }}>
              {BEBOP_KEYS.map(k => <option key={k} value={k}>{k} maior</option>)}
            </select>
          </label>

          {(mode === 'escala' || mode === 'contorno') && (
            <label>
              Escala Bebop
              <select aria-label="Tipo de escala bebop" value={scaleKind} onChange={e => { stop(); setScaleKind(e.target.value as BebopScaleKind); setSelectedIdx(0); }}>
                {(Object.keys(BEBOP_SCALES) as BebopScaleKind[]).map(k => (
                  <option key={k} value={k}>
                    {BEBOP_SCALES[k].name}{BEBOP_SCALES[k].aka ? ` (${BEBOP_SCALES[k].aka})` : ''}
                  </option>
                ))}
              </select>
            </label>
          )}

          {mode === 'escala' && (
            <label>
              <input type="checkbox" checked={descending} onChange={e => { stop(); setDescending(e.target.checked); }} />
              Descendente (clássico)
            </label>
          )}

          {mode === 'enclosure' && (
            <label>
              Tipo de rotação
              <select aria-label="Tipo de enclosure" value={encStyle} onChange={e => { stop(); setEncStyle(e.target.value as EnclosureStyle); setSelectedIdx(0); }}>
                {(Object.keys(ENCLOSURE_STYLES) as EnclosureStyle[]).map(s => (
                  <option key={s} value={s}>{ENCLOSURE_STYLES[s].name}</option>
                ))}
              </select>
            </label>
          )}

          <label>
            Andamento
            <select aria-label="Andamento Bebop" value={speed} onChange={e => { stop(); setSpeed(+e.target.value); }}>
              {SPEEDS.map(s => <option key={s.f} value={s.f}>{s.label}</option>)}
            </select>
          </label>

          <button className={'primary' + (playing ? ' playing' : '')} onClick={() => (playing ? stop() : void play())}>
            {playing ? '■ Parar' : `▶ Tocar (${effectiveBpm} BPM)`}
          </button>
          <button className={wideScore ? 'active' : ''} onClick={() => setWideScore(w => !w)}>
            {wideScore ? 'Mostrar braço' : '⤢ Partitura ampla (ocultar braço)'}
          </button>
        </div>

        <h4>{data.title}</h4>
        <p className="hint">{data.subtitle}</p>

        <div ref={stageRef} className={(wideScore ? 'visual' : 'visual two') + ' score-anchor'}>
          <Staff
            colored
            view={{
              clef: 'fa',
              notes: data.notes.map(n => n.name),
              labels: true,
              captions: data.notes.map(n => `${n.degree}${n.onDownbeat ? ' ★' : ''}`),
            }}
            active={activeIdx >= 0 ? activeIdx : selectedIdx}
          />
          {!wideScore && (
            <figure className="lboard">
              <Fingerboard
                active={focused.fingering}
                next={nextNote?.fingering ?? null}
                color={NOTE_COLORS[pitch(focused.name).letter]}
                maxOffset={6}
                onPick={m => void engine.preview(m)}
              />
              <figcaption>
                <b>{focused.name}</b> ({focused.degree}) · {fingeringText(focused.fingering)}
                {focused.fingering.note && <span className="warn"> — {focused.fingering.note}</span>}
              </figcaption>
            </figure>
          )}
        </div>

        <NoteHighway
          notes={data.notes.map(n => ({
            label: n.name,
            sublabel: n.chord ? `${n.chord} · ${n.degree}` : n.degree,
            badge: `${'CGDA'[n.fingering.string]}${n.fingering.finger}`,
            midi: n.midi,
            strongBeat: n.onDownbeat,
          }))}
          activeIndex={activeIdx >= 0 ? activeIdx : selectedIdx}
          playing={playing}
          onSelect={i => {
            setSelectedIdx(i);
            void engine.preview(data.notes[i].midi, 'cello', 0.7);
          }}
        />

        <div style={{ margin: '10px 0' }}>
          <PitchTuner
            compact
            mode="cello"
            targetMidi={focused.midi}
            targetLabel={`${focused.name} (${focused.degree} · ${fingeringText(focused.fingering)})`}
          />
        </div>

        <CelloHandOutline />

        <div className="vocal-strip">
          {data.notes.map((n, i) => (
            <button
              key={i}
              className={'vocal-chip' + ((activeIdx === i || (activeIdx < 0 && selectedIdx === i)) ? ' active' : '')}
              onClick={() => {
                setSelectedIdx(i);
                void engine.preview(n.midi, 'cello', 0.7);
              }}
            >
              <b>{n.name}</b>
              <small>{n.chord ? `${n.chord} · ` : ''}{n.degree}</small>
              <span>{n.onDownbeat ? 'cabeça ★' : 'contratempo'}</span>
              <em>{'CGDA'[n.fingering.string]}{n.fingering.finger}</em>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
