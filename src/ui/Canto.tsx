// Página dedicada "Canto" (Canto de Quarteto — Baixo Vocal).
// Sem braço nem dedilhado de violoncelo. Relógio único via AudioContext (vocalEngine).
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  A_ANCHORS, AnchorId, BARBERSHOP_7TH_CENTS, DEFAULT_ANCHOR, Temperament,
  classifyBassRegister, formatVocalPitch, intervalFromAnchor, midiToBrName, midiToHz12TET, midiToSciName, vocalFrequencyHz,
} from '../core/vocal';
import {
  QuartetMix, VOCAL_VOICES, defaultQuartetMix, vocalEngine,
} from '../audio/vocalEngine';
import {
  QUARTET_ARRANGEMENTS, QuartetArrangement, buildQuartetSong, effectiveBassMidi,
} from '../learn/vocal/arrangements';
import {
  ALL_VOCAL_LESSONS, VOCAL_LEVELS, VocalLesson, resolveExerciseMidi,
} from '../learn/vocal/curriculum';
import { COOLDOWN_PROTOCOL, RoutineStep, VOCAL_HEALTH_WARNING, WARMUP_PROTOCOL } from '../learn/vocal/protocols';
import { Staff } from '../learn/Staff';
import { barInfo } from '../learn/rhythm';
import { engine } from '../audio/engine';
import { read, write } from './store';
import { VocalIllustrations } from './VocalIllustrations';
import { PitchTuner } from './PitchTuner';
import { NoteHighway } from './NoteHighway';
import { scrollScoreIntoView } from './scrollToScore';

type CantoTab = 'trilha' | 'quarteto' | 'rotinas';
const SPEEDS = [
  { f: 0.5, label: '50%' },
  { f: 0.75, label: '75%' },
  { f: 1, label: '100%' },
];

export function Canto() {
  const [subTab, setSubTab] = useState<CantoTab>('trilha');
  const [anchor, setAnchor] = useState<AnchorId>(() => read<AnchorId>('vocal_anchor', DEFAULT_ANCHOR));
  const [anchorBefore, setAnchorBefore] = useState<boolean>(() => read<boolean>('vocal_anchor_before', true));
  const [allowExtremeLow, setAllowExtremeLow] = useState<boolean>(() => read<boolean>('vocal_extreme_low', false));
  const [doneIds, setDoneIds] = useState<string[]>(() => read<string[]>('vocal_done', []));
  const [openLessonId, setOpenLessonId] = useState<string | null>(null);
  const [arrangementId, setArrangementId] = useState<string>(QUARTET_ARRANGEMENTS[0].id);
  const [anchorPlaying, setAnchorPlaying] = useState(false);
  const [sessionMinutes, setSessionMinutes] = useState(0);

  useEffect(() => write('vocal_anchor', anchor), [anchor]);
  useEffect(() => write('vocal_anchor_before', anchorBefore), [anchorBefore]);
  useEffect(() => write('vocal_extreme_low', allowExtremeLow), [allowExtremeLow]);
  useEffect(() => write('vocal_done', doneIds), [doneIds]);

  // Contador discreto de minutos na sessão vocal para lembrar hidratação a cada 15–20 min
  useEffect(() => {
    const start = Date.now();
    const id = window.setInterval(() => {
      setSessionMinutes(Math.floor((Date.now() - start) / 60000));
    }, 30000);
    return () => {
      clearInterval(id);
      vocalEngine.stopAll();
    };
  }, []);

  const activeLesson = useMemo(
    () => (openLessonId ? ALL_VOCAL_LESSONS.find(l => l.id === openLessonId) ?? null : null),
    [openLessonId],
  );
  const activeArr = useMemo(
    () => QUARTET_ARRANGEMENTS.find(a => a.id === arrangementId) ?? QUARTET_ARRANGEMENTS[0],
    [arrangementId],
  );

  // Primeira nota do contexto atual (para exibir o intervalo em relação ao Lá de referência)
  const firstContextMidi = useMemo(() => {
    if (subTab === 'trilha' && activeLesson && activeLesson.exercise.notes.length) {
      return resolveExerciseMidi(activeLesson.exercise.notes[0], allowExtremeLow);
    }
    if (subTab === 'quarteto' && activeArr.steps.length) {
      return effectiveBassMidi(activeArr.steps[0], allowExtremeLow);
    }
    return A_ANCHORS.A2.midi;
  }, [subTab, activeLesson, activeArr, allowExtremeLow]);

  const anchorInfo = A_ANCHORS[anchor];
  const anchorIntervalText = intervalFromAnchor(anchorInfo.midi, firstContextMidi);

  async function handlePlayAnchor() {
    setAnchorPlaying(true);
    const res = await vocalEngine.playAnchor(anchor, 2.5);
    if (!res) {
      setAnchorPlaying(false);
      return;
    }
    window.setTimeout(() => setAnchorPlaying(false), 2550);
  }

  function markLessonDone(id: string) {
    setDoneIds(prev => (prev.includes(id) ? prev : [...prev, id]));
  }

  function openArrangement(id: string) {
    vocalEngine.stopAll();
    setArrangementId(id);
    setOpenLessonId(null);
    setSubTab('quarteto');
  }

  return (
    <div className="narrow canto-page">
      <div className="canto-head">
        <div>
          <p className="kind">Baixo Vocal · Quarteto A Cappella</p>
          <h1>Canto de Quarteto</h1>
        </div>
      </div>

      {/* BLOCO FIXO OBRIGATÓRIO: ÂNCORA DE LÁ NATURAL MÉDIO */}
      <section className="panel vocal-anchor" aria-label="Lá de Referência">
        <div className="card-head">
          <div>
            <span className="tag">Lá de Referência</span>
            <h3 className="anchor-title">{anchorInfo.label}</h3>
          </div>
          <button
            className={'primary' + (anchorPlaying ? ' playing' : '')}
            onClick={() => void handlePlayAnchor()}
          >
            ♪ Ouvir e cantar o Lá
          </button>
        </div>
        <div className="row wrap">
          <div className="seg" role="group" aria-label="Alternância de oitava do Lá">
            {(['A2', 'A3', 'A4'] as AnchorId[]).map(id => (
              <button
                key={id}
                className={anchor === id ? 'active' : ''}
                onClick={() => setAnchor(id)}
              >
                {A_ANCHORS[id].shortLabel}
              </button>
            ))}
          </div>
          <label className="vocal-check">
            <input
              type="checkbox"
              checked={anchorBefore}
              onChange={e => setAnchorBefore(e.target.checked)}
            />
            Tocar Lá antes do exercício
          </label>
        </div>
        <p className="anchor-interval">
          <b>1ª nota ({formatVocalPitch(firstContextMidi)}):</b>{' '}
          <span>{anchorIntervalText}</span>
        </p>
        <div style={{ marginTop: 10 }}>
          <PitchTuner
            compact
            mode="voz"
            targetMidi={anchorInfo.midi}
            targetHz={anchorInfo.hz}
            targetLabel={anchorInfo.shortLabel}
          />
        </div>
      </section>

      {/* CONFIGURAÇÃO DE TESSITURA GRAVE + LEMBRETE DE HIDRATAÇÃO */}
      <section className="panel vocal-range-bar">
        <div className="row between wrap">
          <div>
            <b>Tessitura ativa:</b>{' '}
            <span className="tag">{allowExtremeLow ? 'G1 (49 Hz) – E4 · Extensão gravíssima liberada' : 'C2 (65,4 Hz) – E4 · Piso padrão seguro'}</span>
          </div>
          <label className="vocal-check">
            <input
              type="checkbox"
              checked={allowExtremeLow}
              onChange={e => {
                vocalEngine.stopAll();
                setAllowExtremeLow(e.target.checked);
              }}
            />
            Liberar extensão gravíssima (A1 / G1)
          </label>
        </div>
        {allowExtremeLow && (
          <p className="hint vocal-caution">
            Extensão B1, A1 (55 Hz) e G1 (49 Hz) ativa: use <b>baixo fluxo de ar</b>, garganta e língua relaxadas, <i>chest-fry mix</i> ou sub-harmônicos (F0/2) sem forçar volume — e faça reset em falsete/SOVT logo em seguida.
          </p>
        )}
        <div className="hydration-strip">
          <span>
            💧 {VOCAL_HEALTH_WARNING.hydrationTip}
            {sessionMinutes >= VOCAL_HEALTH_WARNING.hydrationIntervalMin && (
              <strong className="warn"> · Você já praticou {sessionMinutes} min nesta sessão: hora de pausar e beber água!</strong>
            )}
          </span>
        </div>
      </section>

      {/* SUB-NAVEGAÇÃO DO MÓDULO CANTO */}
      <div className="row wrap">
        <button
          className={subTab === 'trilha' ? 'active' : ''}
          onClick={() => { vocalEngine.stopAll(); setSubTab('trilha'); }}
        >
          Trilha V1–V6 ({doneIds.length}/{ALL_VOCAL_LESSONS.length})
        </button>
        <button
          className={subTab === 'quarteto' ? 'active' : ''}
          onClick={() => { vocalEngine.stopAll(); setSubTab('quarteto'); }}
        >
          Quarteto Minus-One (4 vozes + 7-Limit JI)
        </button>
        <button
          className={subTab === 'rotinas' ? 'active' : ''}
          onClick={() => { vocalEngine.stopAll(); setSubTab('rotinas'); }}
        >
          Aquecimento (5–8 min) & Desaquecimento (5–7 min)
        </button>
      </div>

      {/* ABA 1: TRILHA CURRICULAR V1–V6 */}
      {subTab === 'trilha' && (
        activeLesson ? (
          <VocalLessonView
            lesson={activeLesson}
            anchor={anchor}
            anchorBefore={anchorBefore}
            allowExtremeLow={allowExtremeLow}
            done={doneIds.includes(activeLesson.id)}
            onDone={() => markLessonDone(activeLesson.id)}
            onBack={() => { vocalEngine.stopAll(); setOpenLessonId(null); }}
            onOpenQuartet={openArrangement}
          />
        ) : (
          <div>
            <div className="panel vocal-quick-routines">
              <div className="row between wrap">
                <div>
                  <b>Antes e depois de cantar:</b> siga o aquecimento (5–8 min) e o desaquecimento (5–7 min) para proteger a voz.
                </div>
                <button onClick={() => setSubTab('rotinas')}>Abrir rotinas guiadas →</button>
              </div>
            </div>
            <VocalIllustrations compact />
            {VOCAL_LEVELS.map(group => (
              <section key={group.level}>
                <h3>Nível {group.level} · {group.title}</h3>
                <p className="hint">{group.subtitle}</p>
                <ol className="trail">
                  {group.lessons.map(l => {
                    const isDone = doneIds.includes(l.id);
                    return (
                      <li key={l.id} className={isDone ? 'done' : 'current'}>
                        <button onClick={() => { vocalEngine.stopAll(); setOpenLessonId(l.id); }}>
                          <span className="num">{isDone ? '✓' : l.id}</span>
                          <span>
                            <b>{l.title}</b>
                            <small>Você vai {l.goal}</small>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        )
      )}

      {/* ABA 2: MOTOR QUARTETO MINUS-ONE + AFINAÇÃO JUSTA */}
      {subTab === 'quarteto' && (
        <QuartetMinusOne
          arrangement={activeArr}
          onSelectArrangement={id => { vocalEngine.stopAll(); setArrangementId(id); }}
          anchor={anchor}
          anchorBefore={anchorBefore}
          allowExtremeLow={allowExtremeLow}
        />
      )}

      {/* ABA 3: PROTOCOLOS DE AQUECIMENTO, DESAQUECIMENTO E SAÚDE VOCAL */}
      {subTab === 'rotinas' && (
        <>
          <VocalIllustrations />
          <VocalProtocolsView anchor={anchor} anchorBefore={anchorBefore} />
        </>
      )}

      {/* AVISO PERMANENTE DE SAÚDE VOCAL */}
      <aside className="panel vocal-health-box" role="note" aria-label="Sinais de alerta de saúde vocal">
        <h4>{VOCAL_HEALTH_WARNING.redFlagsTitle}</h4>
        <ul>
          {VOCAL_HEALTH_WARNING.redFlags.map(f => <li key={f}>{f}</li>)}
        </ul>
      </aside>
    </div>
  );
}

// =========================================================================
// Aula Vocal Individual (Clave de Fá, sem braço de cello, sílabas/função/registro)
// =========================================================================

function VocalLessonView({
  lesson, anchor, anchorBefore, allowExtremeLow, done, onDone, onBack, onOpenQuartet,
}: {
  lesson: VocalLesson;
  anchor: AnchorId;
  anchorBefore: boolean;
  allowExtremeLow: boolean;
  done: boolean;
  onDone: () => void;
  onBack: () => void;
  onOpenQuartet: (arrId: string) => void;
}) {
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [activeIdx, setActiveIdx] = useState(-1);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [jiMode, setJiMode] = useState<Temperament>('ji7');
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const raf = useRef(0);
  const scoreStageRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    vocalEngine.stopAll();
  }, [lesson.id]);

  const resolvedNotes = useMemo(
    () => lesson.exercise.notes.map(n => ({ ...n, midi: resolveExerciseMidi(n, allowExtremeLow) })),
    [lesson, allowExtremeLow],
  );
  const effectiveBpm = Math.max(36, Math.round(lesson.exercise.bpm * speed));
  const staffNoteNames = resolvedNotes.map(n => midiToSciName(n.midi));
  const focused = resolvedNotes[activeIdx >= 0 ? activeIdx : selectedIdx] ?? resolvedNotes[0];
  const focusedReg = classifyBassRegister(focused.midi, focused.technique);

  async function playExercise() {
    cancelAnimationFrame(raf.current);
    vocalEngine.stopAll();
    const beatSec = 60 / effectiveBpm;
    const info = barInfo(lesson.exercise.time, 4);
    let cursorBeats = 0;
    // Se a pauta começa com pausa de colcheia (ex.: er q e q q), desloque o 1º ataque em 0.5 tempo
    if (lesson.exercise.rhythmText?.trim().startsWith('er')) cursorBeats = 0.5;

    const scheduledNotes = resolvedNotes.map(n => {
      const startBeat = cursorBeats;
      const swingShift = lesson.exercise.swing && Math.abs((startBeat % 1) - 0.5) < 0.01 ? lesson.exercise.swing - 0.5 : 0;
      cursorBeats += n.beats;
      return {
        midi: n.midi,
        atSec: (startBeat + swingShift) * beatSec,
        durSec: Math.max(0.14, n.beats * beatSec * 0.92),
        voice: 'bass' as const,
      };
    });

    setPlaying(true);
    scrollScoreIntoView(scoreStageRef.current);
    const res = await vocalEngine.playVocalExercise({
      notes: scheduledNotes,
      bpm: effectiveBpm,
      meterClicks: info.clicks,
      pulseBeats: info.pulse,
      anchorBefore: anchorBefore ? anchor : null,
      withMetronome: true,
    });
    if (!res || !engine.ctx) { setPlaying(false); return; }

    // Relógio único: a animação lê diretamente engine.ctx.currentTime (com compensação de latência)
    const stepClock = () => {
      const ctx = engine.ctx;
      if (!ctx) { setPlaying(false); setActiveIdx(-1); return; }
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

  function stopExercise() {
    cancelAnimationFrame(raf.current);
    vocalEngine.stopAll();
    setPlaying(false);
    setActiveIdx(-1);
  }

  const allQuizRight = lesson.quiz.every((q, i) => answers[i] === q.answer);

  return (
    <div className="lesson">
      <div className="row between wrap">
        <div className="row">
          <button onClick={onBack}>← Trilha Vocal</button>
          <b>{lesson.id} {lesson.title}</b>
        </div>
        {done && <span className="tag">✓ Concluída</span>}
      </div>

      <p className="goal">Objetivo: {lesson.goal}</p>

      <div className="panel">
        <h4>Conceitos-chave</h4>
        <ul>
          {lesson.concepts.map(c => <li key={c}>{c}</li>)}
        </ul>
      </div>

      {/* PALCO DIDÁTICO VOCAL — CLAVE DE FÁ, SEM BRAÇO DE VIOLONCELO */}
      <div className="panel score-anchor" ref={scoreStageRef}>
        <div className="card-head">
          <h3>{lesson.exercise.title}</h3>
          <div className="row">
            <label>
              Andamento
              <select aria-label="Andamento vocal" value={speed} onChange={e => { stopExercise(); setSpeed(+e.target.value); }}>
                {SPEEDS.map(s => <option key={s.f} value={s.f}>{s.label}</option>)}
              </select>
            </label>
            <span className="tag">{effectiveBpm} BPM</span>
          </div>
        </div>

        <div className="visual">
          <Staff
            colored
            view={{
              clef: 'fa',
              notes: staffNoteNames,
              labels: true,
              captions: resolvedNotes.map(n => `${midiToSciName(n.midi)} · ${n.syllable}`),
            }}
            active={activeIdx}
          />
        </div>

        <NoteHighway
          notes={resolvedNotes.map((n, i) => ({
            label: midiToSciName(n.midi),
            sublabel: `${n.role} · “${n.syllable}”`,
            badge: classifyBassRegister(n.midi, n.technique).id,
            midi: n.midi,
            strongBeat: i === 0 || n.role === 'T',
          }))}
          activeIndex={activeIdx >= 0 ? activeIdx : selectedIdx}
          playing={playing}
          onSelect={i => {
            setSelectedIdx(i);
            void vocalEngine.playVocalExercise({
              notes: [{ midi: resolvedNotes[i].midi, atSec: 0, durSec: 0.9, voice: 'bass' }],
              bpm: effectiveBpm,
              anchorBefore: null,
            });
          }}
        />

        <div style={{ margin: '10px 0' }}>
          <PitchTuner
            compact
            mode="voz"
            targetMidi={focused.midi}
            targetLabel={`${formatVocalPitch(focused.midi)} · ${focused.role}`}
          />
        </div>

        {lesson.exercise.rhythmText && (
          <div className="visual">
            <Staff
              view={{
                rhythm: lesson.exercise.rhythmText,
                meter: barInfo(lesson.exercise.time, 4).beats,
                time: lesson.exercise.time ?? [4, 4],
                compound: barInfo(lesson.exercise.time, 4).compound,
                count: true,
              }}
            />
          </div>
        )}

        <div className="row center wrap">
          <button className={'primary' + (playing ? ' playing' : '')} onClick={() => (playing ? stopExercise() : void playExercise())}>
            {playing ? '■ Parar exercício' : `▶ Tocar ${anchorBefore ? `com Lá (${anchor}) + contagem` : 'exercício'} (${effectiveBpm} BPM)`}
          </button>
          {lesson.arrangementId && (
            <button onClick={() => onOpenQuartet(lesson.arrangementId!)}>
              Abrir no Quarteto Minus-One →
            </button>
          )}
        </div>

        {/* DETALHE VOCAL DA NOTA EM FOCO (SEM BRAÇO DE CELLO) */}
        <div className="vocal-note-detail">
          <div>
            <small>Nota (Científica · BR)</small>
            <strong>{formatVocalPitch(focused.midi)}</strong>
            <span className="hint"> ({midiToHz12TET(focused.midi).toFixed(1)} Hz)</span>
          </div>
          <div>
            <small>Função no acorde{focused.chord ? ` (${focused.chord})` : ''}</small>
            <strong>{focused.role}</strong>
          </div>
          <div>
            <small>Articulação / Sílaba</small>
            <strong>“{focused.syllable}”</strong>
          </div>
          <div>
            <small>Registro vocal esperado</small>
            <strong className={`reg-badge reg-${focusedReg.id}`}>{focusedReg.label}</strong>
          </div>
        </div>
        <p className="hint">{focusedReg.guidance}</p>

        {/* TIRA INTERATIVA DE NOTAS DO EXERCÍCIO */}
        <div className="vocal-strip">
          {resolvedNotes.map((n, i) => {
            const reg = classifyBassRegister(n.midi, n.technique);
            return (
              <button
                key={i}
                className={'vocal-chip' + (activeIdx === i ? ' active' : selectedIdx === i ? ' selected' : '')}
                onClick={() => {
                  setSelectedIdx(i);
                  void vocalEngine.playVocalExercise({
                    notes: [{ midi: n.midi, atSec: 0, durSec: 0.9, voice: 'bass' }],
                    bpm: effectiveBpm,
                    anchorBefore: null,
                  });
                }}
              >
                <b>{midiToSciName(n.midi)}</b>
                <small>{midiToBrName(n.midi)}</small>
                <span>{n.role} · “{n.syllable}”</span>
                <em className={`reg-pill reg-${reg.id}`}>{reg.shortLabel}</em>
              </button>
            );
          })}
        </div>
        <p className="hint"><b>Dica de estudo:</b> {lesson.exercise.tip}</p>
      </div>

      {/* COMPARAÇÃO A/B INTERATIVA 12-TET vs 7-LIMIT JI (NÍVEL V5) */}
      {lesson.jiCompare && (
        <div className="panel">
          <h3>Comparação A/B: 12-TET (Piano) vs. Afinação Justa Barbershop (7-Limit · 4:5:6:7)</h3>
          <p className="hint">
            Acorde <b>{lesson.jiCompare.chordLabel}</b>: ouça primeiro no temperamento igual (piano) e depois na Afinação Justa 7-Limit — perceba os batimentos desaparecerem e o acorde “travar” (lock &amp; ring).
          </p>
          <div className="row wrap">
            <button
              className={jiMode === '12tet' ? 'primary' : ''}
              onClick={() => {
                setJiMode('12tet');
                void vocalEngine.playChordTemperament(lesson.jiCompare!.voices, lesson.jiCompare!.rootMidi, '12tet');
              }}
            >
              ▶ Ouvir A: 12-TET (Piano)
            </button>
            <button
              className={jiMode === 'ji7' ? 'primary' : ''}
              onClick={() => {
                setJiMode('ji7');
                void vocalEngine.playChordTemperament(lesson.jiCompare!.voices, lesson.jiCompare!.rootMidi, 'ji7');
              }}
            >
              ▶ Ouvir B: Afinação Justa 7-Limit (4:5:6:7)
            </button>
          </div>
          <table className="compare">
            <thead>
              <tr><th>Voz</th><th>Função e Altura</th><th>Desvio 7-Limit JI</th></tr>
            </thead>
            <tbody>
              {lesson.jiCompare.voices.map(v => (
                <tr key={v.voice}>
                  <th>{VOCAL_VOICES.find(x => x.id === v.voice)?.name}</th>
                  <td>{v.role} ({midiToBrName(v.midi)})</td>
                  <td>{v.centsLabel}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* VERIFICAÇÃO RÁPIDA DA AULA */}
      <div className="panel">
        <h3>Verificação de entendimento</h3>
        {lesson.quiz.map((q, qi) => {
          const picked = answers[qi];
          const ok = picked === q.answer;
          return (
            <div key={qi} className="vocal-quiz-item">
              <p><b>{qi + 1}. {q.prompt}</b></p>
              <div className="row wrap">
                {q.options.map(opt => (
                  <button
                    key={opt}
                    className={'opt' + (picked ? (opt === q.answer ? ' good' : picked === opt ? ' bad' : '') : '')}
                    disabled={!!picked}
                    onClick={() => setAnswers(a => ({ ...a, [qi]: opt }))}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {picked && (
                <p className={ok ? 'feedback' : 'feedback wrong'}>
                  {ok ? '✓ Certo! ' : 'Quase lá: '}{q.explanation}
                </p>
              )}
            </div>
          );
        })}
        <div className="row">
          <button
            className="primary"
            onClick={() => { onDone(); onBack(); }}
            disabled={!done && !allQuizRight}
          >
            {done ? 'Voltar à Trilha Vocal' : allQuizRight ? '✓ Concluir aula vocal' : 'Responda a verificação acima para concluir'}
          </button>
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// Motor "Quarteto Minus-One" + Afinação Justa (7-Limit JI)
// =========================================================================

function QuartetMinusOne({
  arrangement, onSelectArrangement, anchor, anchorBefore, allowExtremeLow,
}: {
  arrangement: QuartetArrangement;
  onSelectArrangement: (id: string) => void;
  anchor: AnchorId;
  anchorBefore: boolean;
  allowExtremeLow: boolean;
}) {
  const [mix, setMix] = useState<QuartetMix>(() => defaultQuartetMix());
  const [temperament, setTemperament] = useState<Temperament>(arrangement.defaultTemperament);
  const [speed, setSpeed] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const raf = useRef(0);
  const quartetStageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTemperament(arrangement.defaultTemperament);
    setPlaying(false);
    setActiveStepIdx(0);
    cancelAnimationFrame(raf.current);
    vocalEngine.stopAll();
  }, [arrangement.id]);

  useEffect(() => {
    vocalEngine.setMix(mix);
  }, [mix]);

  useEffect(() => () => {
    cancelAnimationFrame(raf.current);
    vocalEngine.stopAll();
  }, []);

  const song = useMemo(
    () => buildQuartetSong(arrangement, { speed, temperament, allowExtremeLow }),
    [arrangement, speed, temperament, allowExtremeLow],
  );

  // Atualiza temperamento ou andamento sem reiniciar o relógio se já estiver tocando
  useEffect(() => {
    if (playing) vocalEngine.updateSong(song);
  }, [song, playing]);

  function startQuartet() {
    cancelAnimationFrame(raf.current);
    setPlaying(true);
    scrollScoreIntoView(quartetStageRef.current);
    void vocalEngine.playQuartet(song, anchorBefore ? anchor : null).then(() => {
      const tick = () => {
        if (!vocalEngine.playing) { setPlaying(false); return; }
        const pos = vocalEngine.position();
        let idx = 0;
        for (let i = 0; i < arrangement.steps.length; i++) {
          if (arrangement.steps[i].tick <= pos) idx = i;
        }
        setActiveStepIdx(idx);
        raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);
    });
  }

  function stopQuartet() {
    cancelAnimationFrame(raf.current);
    vocalEngine.stopAll();
    setPlaying(false);
  }

  function updateChannel(id: keyof QuartetMix, patch: Partial<QuartetMix[keyof QuartetMix]>) {
    setMix(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));
  }

  const currentStep = arrangement.steps[activeStepIdx] ?? arrangement.steps[0];
  const currentBassMidi = effectiveBassMidi(currentStep, allowExtremeLow);
  const currentReg = classifyBassRegister(currentBassMidi, currentStep.technique);
  const bassNotes = arrangement.steps.map(s => midiToSciName(effectiveBassMidi(s, allowExtremeLow)));
  const bassMuted = mix.bass.mute || VOCAL_VOICES.some(v => v.id !== 'bass' && mix[v.id].solo);

  return (
    <div>
      <div className="panel">
        <div className="card-head">
          <h3>Quarteto Minus-One (4 vozes a cappella)</h3>
          <span className="tag">{arrangement.style} · {song.bpm} BPM</span>
        </div>

        <div className="row wrap">
          {QUARTET_ARRANGEMENTS.map(a => (
            <button
              key={a.id}
              className={a.id === arrangement.id ? 'active' : ''}
              onClick={() => onSelectArrangement(a.id)}
            >
              {a.style}: {a.title.split('—')[0].trim()}
            </button>
          ))}
        </div>

        <p>{arrangement.summary}</p>
        <p className="hint"><b>Como estudar:</b> {arrangement.tip}</p>

        {/* SELETOR DE TEMPERAMENTO + VELOCIDADE + PLAY */}
        <div className="row wrap">
          <div className="seg" role="group" aria-label="Seletor de temperamento">
            <button
              className={temperament === '12tet' ? 'active' : ''}
              onClick={() => setTemperament('12tet')}
            >
              Temperamento Igual (12-TET · Piano)
            </button>
            <button
              className={temperament === 'ji7' ? 'active' : ''}
              onClick={() => setTemperament('ji7')}
            >
              Afinação Justa Barbershop (7-Limit · 4:5:6:7)
            </button>
          </div>
          <label>
            Andamento
            <select aria-label="Andamento do quarteto" value={speed} onChange={e => setSpeed(+e.target.value)}>
              {SPEEDS.map(s => <option key={s.f} value={s.f}>{s.label}</option>)}
            </select>
          </label>
          <button className={'primary' + (playing ? ' playing' : '')} onClick={() => (playing ? stopQuartet() : startQuartet())}>
            {playing ? '■ Parar quarteto' : '▶ Tocar quarteto'}
          </button>
          <button
            className={bassMuted ? 'active' : ''}
            onClick={() => updateChannel('bass', { mute: !mix.bass.mute, solo: false })}
          >
            {bassMuted ? '✓ Modo Minus-One (Baixo mudo)' : 'Mutar Baixo (cantar sozinho)'}
          </button>
        </div>

        <p className="hint">
          {temperament === 'ji7'
            ? `7-Limit JI ativo: Fundamental ${BARBERSHOP_7TH_CENTS.root.toFixed(2)} cents · 5ª justa +${BARBERSHOP_7TH_CENTS.fifth.toFixed(2)} cents · 3ª maior ${BARBERSHOP_7TH_CENTS.majorThird.toFixed(2)} cents · 7ª harmônica ${BARBERSHOP_7TH_CENTS.harmonicSeventh.toFixed(2)} cents.`
            : '12-TET ativo: afinação igual do piano (útil para comparar A/B com a Afinação Justa 7-Limit).'}
        </p>

        {/* MIXER VOCAL DE 4 CANAIS + METRÔNOMO */}
        <div className="mixer">
          {[...VOCAL_VOICES, { id: 'metronome' as const, name: 'Metrônomo', short: 'Met' }].map(ch => {
            const st = mix[ch.id];
            return (
              <div className="strip" key={ch.id}>
                <span>{ch.name}</span>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  aria-label={`Volume ${ch.name}`}
                  value={st.volume}
                  onChange={e => updateChannel(ch.id, { volume: +e.target.value })}
                />
                <div>
                  <button
                    className={st.mute ? 'danger' : ''}
                    onClick={() => updateChannel(ch.id, { mute: !st.mute })}
                  >
                    M
                  </button>
                  {ch.id !== 'metronome' && (
                    <button
                      className={st.solo ? 'active' : ''}
                      onClick={() => updateChannel(ch.id, { solo: !st.solo })}
                    >
                      S
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* PALCO DO QUARTETO: PARTITURA EM CLAVE DE FÁ + METADADOS DO BAIXO */}
      <div className="panel score-anchor" ref={quartetStageRef}>
        <div className="vocal-note-detail">
          <div>
            <small>Acorde atual</small>
            <strong>{currentStep.chord}</strong>
          </div>
          <div>
            <small>Nota do Baixo</small>
            <strong>{formatVocalPitch(currentBassMidi)}</strong>
          </div>
          <div>
            <small>Função · Sílaba</small>
            <strong>{currentStep.role} · “{currentStep.syllable}”</strong>
          </div>
          <div>
            <small>Registro esperado</small>
            <strong className={`reg-badge reg-${currentReg.id}`}>{currentReg.label}</strong>
          </div>
        </div>
        {currentStep.note && <p className="hint">{currentStep.note}</p>}

        <div className="visual">
          <Staff
            colored
            view={{
              clef: 'fa',
              notes: bassNotes,
              labels: true,
              captions: arrangement.steps.map(s => `${s.chord} · ${s.syllable}`),
            }}
            active={playing ? activeStepIdx : -1}
          />
        </div>

        <NoteHighway
          notes={arrangement.steps.map((s, i) => {
            const m = effectiveBassMidi(s, allowExtremeLow);
            return {
              label: midiToSciName(m),
              sublabel: `${s.chord} · “${s.syllable}”`,
              badge: s.role,
              midi: m,
              strongBeat: i % 2 === 0 || s.role === 'T',
            };
          })}
          activeIndex={activeStepIdx}
          playing={playing}
          onSelect={i => setActiveStepIdx(i)}
        />

        <div style={{ marginTop: 10 }}>
          <PitchTuner
            compact
            mode="voz"
            targetMidi={currentBassMidi}
            targetHz={vocalFrequencyHz(currentBassMidi, currentStep.rootMidi, temperament)}
            targetLabel={`${formatVocalPitch(currentBassMidi)} (${currentStep.chord} · ${temperament === 'ji7' ? '7-Limit JI' : '12-TET'})`}
          />
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// Protocolos Guiados de Aquecimento (5–8 min) e Desaquecimento (5–7 min)
// =========================================================================

function VocalProtocolsView({ anchor, anchorBefore }: { anchor: AnchorId; anchorBefore: boolean }) {
  const [playingStepId, setPlayingStepId] = useState<string | null>(null);

  useEffect(() => () => vocalEngine.stopAll(), []);

  async function playStepDemo(step: RoutineStep) {
    if (!step.demoMidis?.length) return;
    if (playingStepId === step.id) {
      vocalEngine.stopAll();
      setPlayingStepId(null);
      return;
    }
    setPlayingStepId(step.id);
    const bpm = step.demoBpm ?? 76;
    const beatSec = 60 / bpm;
    const res = await vocalEngine.playVocalExercise({
      notes: step.demoMidis.map((midi, i) => ({
        midi,
        atSec: i * beatSec,
        durSec: beatSec * 0.92,
        voice: 'bass',
      })),
      bpm,
      anchorBefore: anchorBefore ? anchor : null,
    });
    if (!res) { setPlayingStepId(null); return; }
    const totalMs = (res.end - (res.anchorEnd ? res.anchorEnd - 1.85 : res.exerciseStart)) * 1000;
    window.setTimeout(() => setPlayingStepId(cur => (cur === step.id ? null : cur)), Math.max(800, totalMs));
  }

  return (
    <div className="protocols-grid">
      <section className="panel">
        <div className="card-head">
          <h2>{WARMUP_PROTOCOL.title}</h2>
          <span className="tag">{WARMUP_PROTOCOL.totalDuration}</span>
        </div>
        <p className="hint">{WARMUP_PROTOCOL.subtitle}</p>
        {WARMUP_PROTOCOL.steps.map(step => (
          <div className="card" key={step.id}>
            <div className="card-head">
              <b>{step.phase}</b>
              <span className="tag">{step.duration}</span>
            </div>
            <h4>{step.title}</h4>
            <p>{step.instructions}</p>
            <p className="hint"><b>Por quê:</b> {step.why}</p>
            {step.demoMidis && (
              <button
                className={playingStepId === step.id ? 'primary playing' : ''}
                onClick={() => void playStepDemo(step)}
              >
                {playingStepId === step.id ? '■ Parar vocalize' : `▶ Ouvir vocalize (${step.demoSyllable})`}
              </button>
            )}
          </div>
        ))}
      </section>

      <section className="panel">
        <div className="card-head">
          <h2>{COOLDOWN_PROTOCOL.title}</h2>
          <span className="tag">{COOLDOWN_PROTOCOL.totalDuration}</span>
        </div>
        <p className="hint">{COOLDOWN_PROTOCOL.subtitle}</p>
        {COOLDOWN_PROTOCOL.steps.map(step => (
          <div className="card" key={step.id}>
            <div className="card-head">
              <b>{step.phase}</b>
              <span className="tag">{step.duration}</span>
            </div>
            <h4>{step.title}</h4>
            <p>{step.instructions}</p>
            <p className="hint"><b>Por quê:</b> {step.why}</p>
            {step.demoMidis && (
              <button
                className={playingStepId === step.id ? 'primary playing' : ''}
                onClick={() => void playStepDemo(step)}
              >
                {playingStepId === step.id ? '■ Parar desaquecimento' : `▶ Ouvir (${step.demoSyllable})`}
              </button>
            )}
          </div>
        ))}
        <div className="card vocal-avoid">
          <h4>O que EVITAR após cantar</h4>
          <ul>
            {COOLDOWN_PROTOCOL.avoid.map(item => <li key={item}>{item}</li>)}
          </ul>
        </div>
      </section>
    </div>
  );
}
