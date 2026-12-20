// Um foco por vez: passo da aula → exercício → resumo. Nada além do necessário na tela.
// Regra de som: qualquer som novo (ou troca de passo/pergunta) cala o anterior.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { chooseFingering, frameHand } from '../core/cello';
import { Fingerboard } from '../ui/Fingerboard';
import { engine } from '../audio/engine';
import { BoardRules, Lesson, Question, Sound, Step, examQuestions, matches, rulesFor, tapScore } from './lessons';
import { Staff } from './Staff';
import { attacks, barInfo, parseRhythm, totalBeats } from './rhythm';
import { useStage } from './useStage';
import { NOTE_COLORS } from './motion';
import { midiOf, noteFromMidi, noteWord, pitch } from './theory';
import { HarmonicWheel } from './Wheel';
import { column } from './harmony';
import { PROGRESSIONS, WHEEL_KEYS, degreesToChords, pretty, territory, tonicLabel } from '../core/wheel';
import { scrollScoreIntoView } from '../ui/scrollToScore';

const midi = (note: string) => midiOf(pitch(note));

type Playing = { sound: Sound; i: number };
type Inst = 'cello' | 'cello-arco';

/** Toca exemplos no relógio de áudio e informa o que está soando (nota e botão). */
function useSound(inst: Inst = 'cello') {
  const [active, setActive] = useState<Playing | null>(null);
  const [playing, setPlaying] = useState<string | null>(null);
  const raf = useRef(0), turn = useRef(0);
  const stop = () => { turn.current++; cancelAnimationFrame(raf.current); engine.stopPreview(); setActive(null); setPlaying(null); };
  useEffect(() => () => { turn.current++; cancelAnimationFrame(raf.current); engine.stopPreview(); }, []);

  /** Vários trechos em sequência, cada um no seu andamento. Devolve quando cada nota soa. */
  const play = async (...sounds: Sound[]): Promise<number[]> => {
    stop();
    const mine = turn.current;
    setPlaying(sounds[0].label);
    const first = sounds[0];
    if (first.columns) {
      // harmonia: cada coluna soa junta (piano no acorde, violoncelo no baixo); aceita `at` e `dur` em tempos para antecipações ligadas
      const colItems: { sound: Sound; col: NonNullable<Sound['columns']>[number]; i: number; at: number; beat: number; durSec: number }[] = [];
      let cursor = 0;
      sounds.forEach((s, si) => {
        const beat = 60 / (s.bpm ?? 96);
        const baseCursor = cursor;
        let soundEnd = baseCursor;
        (s.columns ?? []).forEach((col, i) => {
          const startSec = col.at !== undefined ? baseCursor + col.at * beat : cursor;
          const durSec = (col.dur ?? 1) * beat;
          colItems.push({ sound: s, col, i, at: startSec, beat, durSec });
          cursor = Math.max(cursor, startSec + durSec);
          soundEnd = Math.max(soundEnd, startSec + durSec);
        });
        cursor = soundEnd;
        if (si + 1 < sounds.length) cursor += beat;
      });
      const t0 = await engine.playTimed(colItems.flatMap(it => [
        ...(it.col.t ?? []).map(n => ({ midi: midi(n), at: it.at, dur: it.col.dur !== undefined ? it.durSec * 0.96 : it.beat * 0.95 * (it.col.tf === 'w' ? 4 : it.col.tf === 'h' ? 2 : 1), inst: 'piano' as const })),
        ...(it.col.b ?? []).map(n => ({ midi: midi(n), at: it.at, dur: it.col.dur !== undefined ? it.durSec * 0.96 : it.beat * 0.95, inst: 'cello' as const })),
      ]));
      if (t0 === null || mine !== turn.current) return [];
      const starts = colItems.map(it => t0 + it.at);
      const end = t0 + cursor;
      const frame = () => {
        if (mine !== turn.current) return;
        const ctx = engine.ctx!;
        const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
        if (now > end) { setActive(null); setPlaying(null); return; }
        const k = starts.filter(t => t <= now).length - 1;
        if (k >= 0) {
          const cur = colItems[k];
          setActive({ sound: cur.sound, i: cur.sound.indices?.[cur.i] ?? cur.i });
          setPlaying(cur.sound.label);
        }
        raf.current = requestAnimationFrame(frame);
      };
      frame();
      return starts;
    }
    if (first.rhythm) {
      // ritmo: um compasso de preparo, depois a nota Ré (3ª linha) com o metrônomo junto
      const items = parseRhythm(first.rhythm), notes = attacks(items), bar = barInfo(first.time, first.meter ?? 4);
      const times = await engine.playRhythm(notes.map(n => ({ ...n, start: n.start + (first.swing && n.start % 1 === 0.5 ? first.swing - 0.5 : 0) })).map(n => (first.soft?.includes(n.index) ? { midi: 50, at: n.start, beats: n.beats, vel: 0.22, ratio: 0.3 } : { midi: 50, at: n.start, beats: n.beats, ...(first.staccato ? { ratio: 0.3 } : {}) })), first.bpm ?? 72, bar.clicks, totalBeats(items), 'piano', bar.pulse);
      if (!times || mine !== turn.current) return [];
      const frame = () => {
        if (mine !== turn.current) return;
        const ctx = engine.ctx!;
        const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
        if (now > times.end) { setActive(null); setPlaying(null); return; }
        const k = times.starts.filter(t => t <= now).length - 1;
        const rest = items.findIndex(it => it.rest && times.count + (bar.beats + it.start) * 60 / (first.bpm ?? 72) <= now && now < times.count + (bar.beats + it.start + it.beats) * 60 / (first.bpm ?? 72));
        setActive(rest >= 0 ? { sound: first, i: rest } : k >= 0 ? { sound: first, i: notes[k].index } : null);
        raf.current = requestAnimationFrame(frame);
      };
      frame();
      return times.starts;
    }
    const notes = sounds.flatMap(s => s.notes.map((note, i) => ({ note, sound: s, i, beat: 60 / (s.bpm ?? 72) })));
    // entre um trecho e outro, uma pausa de um pulso
    const gaps = sounds.length > 1 ? notes.map((n, k) => (notes[k + 1] && notes[k + 1].sound !== n.sound ? n.beat * 2 : n.beat)) : undefined;
    const times = await engine.playSequence(notes.map(n => midi(n.note)), sounds[0].bpm ?? 72, sounds[0].together, inst, gaps);
    if (!times || mine !== turn.current) return [];
    const { starts, end } = times;
    const frame = () => {
      if (mine !== turn.current) return;
      const now = engine.ctx!.currentTime;
      if (now > end) { setActive(null); setPlaying(null); return; }
      const k = starts.filter(t => t <= now).length - 1;
      if (k >= 0) { setActive({ sound: notes[k].sound, i: notes[k].i }); setPlaying(notes[k].sound.label); }
      raf.current = requestAnimationFrame(frame);
    };
    frame();
    return starts;
  };
  return { play, stop, active, playing };
}


function Board({ notes, lit, rules, onPick }: { notes: string[]; lit?: string; rules: BoardRules; onPick?: (m: number) => void }) {
  const [last, setLast] = useState<string | null>(null);
  const key = notes.join();
  useEffect(() => setLast(null), [key]);
  useEffect(() => { if (lit) setLast(lit); }, [lit]);
  const shown = lit ?? last ?? notes[0];
  const hand = frameHand(notes.map(n => chooseFingering(midi(n))!));
  const f = shown ? hand[notes.indexOf(shown)] ?? chooseFingering(midi(shown)) : null;
  const next = !lit && !last && notes[1] ? chooseFingering(midi(notes[1])) : null;
  return (
    <figure className="lboard">
      <Fingerboard {...rules} active={f} next={next} color={shown ? NOTE_COLORS[pitch(shown).letter] : undefined}
        onPick={m => { setLast(noteFromMidi(m)); void engine.preview(m); onPick?.(m); }} />
      <figcaption>{shown && f ? <><b>{noteWord(pitch(shown))}</b>: corda {['Dó', 'Sol', 'Ré', 'Lá'][f.string]}, {f.finger ? `dedo ${f.finger}` : 'solta'}</> : 'Clique no braço'}</figcaption>
    </figure>
  );
}

/** Pulso visível: uma bolinha por batida, acesa no instante em que soa. */
function Pulse({ sounds, active }: { sounds: Sound[]; active: Playing | null }) {
  return (
    <div className="pulse">
      {sounds.map(s => (
        <div key={s.label} className="pulse-row">
          <span>{s.label}</span>
          {s.notes.map((_, i) => <i key={i} className={active?.sound.label === s.label && active.i === i ? 'on' : ''} />)}
        </div>
      ))}
    </div>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const tapText = (r: ReturnType<typeof tapScore>) =>
  `${plural(r.hits, 'toque junto do pulso', 'toques junto do pulso')}, erro médio de ${r.meanMs} ms (tendência: ${r.biasMs < 0 ? 'adiantado' : 'atrasado'} ${Math.abs(r.biasMs)} ms)${r.extra ? `, ${plural(r.extra, 'toque a mais', 'toques a mais')}` : ''}.`;

const SPEEDS = [{ f: 1, label: 'normal' }, { f: 0.75, label: 'devagar (75%)' }, { f: 0.5, label: 'bem devagar (50%)' }];
function Tap({ bpm: baseBpm, beats, rhythm, time, onDone }: { bpm: number; beats: number; rhythm?: string; time?: [number, number]; onDone: (r: ReturnType<typeof tapScore>) => void }) {
  const [running, setRunning] = useState(false);
  const [count, setCount] = useState(0);
  const [stage, setStage] = useState(''); // "1 · 2" durante a contagem, depois "AGORA"
  const [speed, setSpeed] = useState(1);
  const [listening, setListening] = useState(false);
  const bpm = Math.max(30, Math.round(baseBpm * speed));
  const taps = useRef<number[]>([]);
  const raf = useRef(0);
  const listenTimer = useRef(0);
  useEffect(() => () => { cancelAnimationFrame(raf.current); clearTimeout(listenTimer.current); engine.stopPreview(); }, []);
  const tap = (stamp: number) => {
    if (!running) return;
    taps.current.push(engine.audibleTimeAt(stamp));
    setCount(taps.current.length);
  };
  useEffect(() => {
    if (!running) return;
    const key = (e: KeyboardEvent) => { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) tap(e.timeStamp); } };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [running]);
  const items = parseRhythm(rhythm ?? Array(beats).fill('q').join(' '));
  const bar = barInfo(time, rhythm ? totalBeats(items.filter(i => i.bar === 0)) : 4);
  /** Solfejo ouvido antes de tocar: mesmo ritmo, mesmo metrônomo, sem nota de aula. */
  async function listen() {
    clearTimeout(listenTimer.current);
    setListening(true);
    const t = await engine.playRhythm(attacks(items).map(n => ({ midi: 50, at: n.start, beats: n.beats })), bpm, bar.clicks, totalBeats(items), 'piano', bar.pulse);
    if (t) listenTimer.current = window.setTimeout(() => setListening(false), Math.max(0, (t.end - engine.ctx!.currentTime) * 1000 + 100)); else setListening(false);
  }
  async function start() {
    clearTimeout(listenTimer.current);
    setListening(false);
    taps.current = [];
    setCount(0);
    const expected = attacks(items);
    const times = await engine.playRhythm(expected.map(n => ({ midi: null, at: n.start, beats: n.beats })), bpm, bar.clicks, totalBeats(items), 'piano', bar.pulse);
    if (!times) return;
    setRunning(true);
    const { starts: graded, end, count: first } = times;
    const meter = bar.clicks, gap = bar.pulse * 60 / bpm;
    const starts = Array.from({ length: meter }, (_, i) => first + i * gap);
    // a tela lê o mesmo relógio que toca os cliques
    const frame = () => {
      const ctx = engine.ctx!;
      const now = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0);
      const heard = starts.filter(t => t <= now).length;
      setStage(now < first + meter * gap - 0.1 ? `Ouça: ${starts.slice(0, heard).map((_, i) => i + 1).join(' · ')}` : rhythm ? 'AGORA! Toque o ritmo' : 'AGORA! Toque no pulso');
      if (now < end + 0.25) { raf.current = requestAnimationFrame(frame); return; }
      setRunning(false);
      setStage('');
      onDone(tapScore(taps.current.filter(t => t > graded[0] - 30 / bpm), graded));
    };
    frame();
  }
  return (
    <div className="tap">
      {running && <p className={stage.startsWith('AGORA') ? 'countin now' : 'countin'} role="status">{stage}</p>}
      {running
        ? <button key="tap" className="primary big" onPointerDown={e => tap(e.timeStamp)}>TOQUE AQUI (ou espaço) · {count}</button>
        : (
          <div className="row center">
            {rhythm && <button className={listening ? 'playing' : ''} onClick={() => void listen()}>♪ Ouvir o solfejo antes</button>}
            <label>Andamento <select aria-label="Andamento" value={speed} onChange={e => setSpeed(+e.target.value)}>{SPEEDS.map(x => <option key={x.f} value={x.f}>{x.label}</option>)}</select></label>
            <button key="start" className="primary" onClick={() => void start()}>▶ Começar ({bar.compound ? `♩. = ${Math.round(bpm / bar.pulse)} BPM` : `♩ = ${bpm} BPM`})</button>
          </div>
        )}
      <p className="hint">O clique mais forte marca o tempo 1{bar.compound ? `; em compasso composto, cada clique vale uma semínima pontuada (três colcheias · ♩. = ${Math.round(bpm / bar.pulse)} BPM)` : ` (♩ = ${bpm} BPM)`}.</p>
      <p className="hint">Primeiro vem um compasso de preparo. Use fones com fio ou o alto-falante: fones Bluetooth atrasam o som.</p>
    </div>
  );
}


/** Roda harmônica da aula: a bolinha segue o acorde que soa; com `selector`, o aluno gira o tom e troca a progressão. */
function WheelStage({ spec, sounds, play, active, playing }: { spec: NonNullable<Step['wheel']>; sounds?: Sound[]; play: (...s: Sound[]) => Promise<number[]>; active: Playing | null; playing: string | null }) {
  const [key, setKey] = useState(spec.key);
  const [prog, setProg] = useState(spec.progression ?? 'campo');
  const chords = prog === 'campo' ? territory(key).map(f => f.symbol) : degreesToChords(prog, key);
  const labels = prog === 'campo' ? territory(key).map(f => `${f.roman} ${pretty(f.symbol)}`) : chords.map(pretty);
  const generated: Sound = { label: prog === 'campo' ? 'Os sete acordes' : prog, notes: [], bpm: prog === 'campo' ? 80 : 66, chords, columns: chords.map((c, i) => column(c, labels[i])) };
  const list = spec.selector || !sounds ? [generated] : sounds;
  const now = active?.sound.chords ? active.sound.chords[active.i] : null;
  return (
    <div className="wheelstage">
      <HarmonicWheel tonic={key} active={now} resetKey={prog} />
      <div className="wcontrols">
        {spec.selector && (
          <>
            <label>Tom <select aria-label="Tom" value={key} onChange={e => setKey(e.target.value)}>
              {WHEEL_KEYS.map(k => <option key={k} value={k}>{tonicLabel(k)} maior</option>)}
            </select></label>
            {['campo', ...PROGRESSIONS].map(p => <button key={p} className={p === prog ? 'on' : ''} onClick={() => setProg(p)}>{p === 'campo' ? 'Campo' : p}</button>)}
          </>
        )}
        {list.map(s => <button key={s.label} className={'primary' + (playing === s.label ? ' playing' : '')} onClick={() => void play(s)}>▶ {s.label}</button>)}
      </div>
      {spec.selector && <p className="hint">{prog === 'campo' ? 'Troque o tom: a moldura gira, mas a forma é sempre a mesma.' : `${chords.map(pretty).join(' – ')}: o desenho na roda é o mesmo em qualquer tom.`}</p>}
    </div>
  );
}

/** Palco da aula: a mesma pauta atravessa os passos; só o que muda entra animado. */
function LessonStage({ lessonId, index, step, onSolved }: { lessonId: string; index: number; step: Step; onSolved: () => void }) {
  const [inst, setInst] = useState<Inst>('cello');
  const { play, stop, active, playing } = useSound(inst);
  const [replay, setReplay] = useState(0);
  const [message, setMessage] = useState({ index: -1, text: '' });
  const box = useRef<HTMLDivElement>(null);
  const feedback = message.index === index ? message.text : '';
  const say = (text: string) => setMessage({ index, text });

  useLayoutEffect(() => () => stop(), [index]); // trocar de passo cala o anterior
  // cada nota nova soa no instante em que pousa na pauta
  useStage(box, `${lessonId}-${index}`, replay, fresh =>
    play({ label: 'entrada', notes: fresh.map(f => f.note), indices: fresh.map(f => f.index), bpm: step.sounds?.[0].bpm ?? (step.staff?.lines === false ? 60 : 84) }),
    step.staff?.columns && step.sounds && !step.tap ? () => play(step.sounds![0]) : undefined);

  useEffect(() => { if (step.staff?.rhythm && step.sounds && !step.tap) void play(step.sounds[0]); }, [index]);
  const lit = active && !active.sound.together ? active.sound.notes[active.i] : undefined;
  // se o som é a própria pauta, destaca pela posição (notas repetidas acendem uma a uma)
  const shown = step.staff?.notes;
  const playingColumns = step.staff?.columns && active && !active.sound.indices ? active.sound.columns : undefined;
  const playingRhythm = step.staff?.rhythm && active?.sound.rhythm ? active.sound : undefined;
  const shownStaff = playingColumns
    ? { ...step.staff, columns: playingColumns }
    : playingRhythm
      ? { ...step.staff, rhythm: playingRhythm.rhythm, meter: playingRhythm.meter ?? step.staff?.meter, time: playingRhythm.time ?? step.staff?.time, compound: barInfo(playingRhythm.time ?? step.staff?.time, playingRhythm.meter ?? step.staff?.meter ?? 4).compound }
      : step.staff;
  const staffIndex = step.staff?.columns ? (active?.sound.columns ? active.i : -1) : step.staff?.rhythm ? (active?.sound.rhythm ? active.i : -1) : !lit || !shown ? -1 : active!.sound.indices?.[active!.i] ?? (active!.sound.notes.join() === shown.join() ? active!.i : shown.indexOf(lit));
  const answer = (note: string) => {
    const target = step.find!.note;
    if (matches(note, target, step.find!.anyOctave)) { say('✓ Isso mesmo.'); onSolved(); return; }
    const higher = midi(note) > midi(target);
    say(noteWord(pitch(note)) === noteWord(pitch(target))
      ? `É um ${noteWord(pitch(note))}, mas em outra oitava (mais ${higher ? 'aguda' : 'grave'}). ${step.staff ? 'Procure o que está dentro da pauta.' : 'Procure na outra oitava.'}`
      : `Essa é ${noteWord(pitch(note))}. Procure um som mais ${higher ? 'grave' : 'agudo'}.`);
  };
  const board = step.board ?? (step.find?.where === 'braço' ? [] : null);
  const showReplay = !!(step.staff || step.sounds) && !step.find && !step.wheel && !(step.sounds?.length === 1 && (step.staff?.rhythm || step.staff?.columns));
  return (
    <div className="step">
      <p className="kind">{step.kind}</p>
      <p className="lead enter" key={`lead-${index}`}>{step.text}</p>
      <div className={(board && step.staff ? 'visual two' : 'visual') + ' score-anchor'} ref={box}>
        {step.staff && <Staff key={step.find?.where === 'pauta' ? `pick${index}` : 'stage'} colored view={shownStaff!} active={staffIndex} onPick={step.find?.where === 'pauta' ? n => { void engine.preview(midi(n)); answer(n); } : undefined} />}
        {board && <Board rules={rulesFor(lessonId)} notes={step.find?.where === 'braço' ? [] : board} lit={lit} onPick={step.find?.where === 'braço' ? m => answer(noteFromMidi(m)) : undefined} />}
        {step.wheel && <WheelStage key={`${lessonId}-${index}`} spec={step.wheel} sounds={step.sounds} play={play} active={active} playing={playing} />}
        {step.table && (
          <figure className="compare-box">
            <table className="compare"><thead><tr>{step.table.head.map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{step.table.rows.map(r => <tr key={r[0]}>{r.map((c, i) => i ? <td key={i}>{c}</td> : <th key={i} scope="row">{c}</th>)}</tr>)}</tbody></table>
            {step.table.note && <figcaption>{step.table.note}</figcaption>}
          </figure>
        )}
        {step.pulse && step.sounds && <Pulse sounds={step.sounds} active={active} />}
      </div>
      <div className="row center">
        {showReplay && <button className={playing === 'entrada' ? 'playing' : ''} onClick={() => {
          scrollScoreIntoView(box.current);
          if (step.staff?.columns && step.sounds) void play(step.sounds[0]);
          else if (step.staff?.rhythm) void play(step.sounds?.[0] ?? { label: 'entrada', notes: [], rhythm: step.staff.rhythm, meter: step.staff.meter, time: step.staff.time, bpm: step.tap?.bpm });
          else if (!step.staff?.notes && step.sounds) void play(step.sounds[0]);
          else setReplay(replay + 1);
        }}>▶ Reproduzir</button>}
        {!step.wheel && step.sounds?.map(s => <button key={s.label} className={playing === s.label ? 'playing' : ''} onClick={() => { scrollScoreIntoView(box.current); void play(s); }}>♪ {s.label}</button>)}
        {step.sounds && !step.wheel && !step.staff?.rhythm && !step.staff?.columns && <select aria-label="Timbre" value={inst} onChange={e => { stop(); setInst(e.target.value as Inst); }}><option value="cello">pizzicato</option><option value="cello-arco">arco</option></select>}
      </div>
      {step.tap && <Tap key={`tap-${index}`} {...step.tap} onDone={r => {
        const enough = r.hits >= step.tap!.beats - (step.tap!.rhythm ? 1 : 2) && r.extra <= 2;
        say(tapText(r) + (enough ? '' : step.tap!.rhythm ? ' Tente de novo: um toque no início de cada nota.' : ' Tente de novo: um toque por clique.'));
        if (enough) onSolved();
      }} />}
      {feedback && <p className="feedback" role="status">{feedback}</p>}
    </div>
  );
}

function QuestionView({ q, lessonId, onAnswer }: { q: Question; lessonId: string; onAnswer: (right: boolean) => void }) {
  const { play, active, playing } = useSound();
  const [given, setGiven] = useState<string | null>(null);
  const right = given !== null && (q.find ? matches(given, q.answer, q.find.anyOctave) : given === q.answer);
  // pergunta de escuta toca sozinha ao abrir; em "Que nota é esta?" o som viria antes da leitura
  const listening = !!q.sounds && q.prompt !== 'Que nota é esta?';
  useEffect(() => { if (listening) void play(...q.sounds!); }, []);
  const answer = (v: string) => {
    if (given !== null) return;
    setGiven(v);
    const ok = q.find ? matches(v, q.answer, q.find.anyOctave) : v === q.answer;
    if (ok && !listening && !q.find && q.staff?.notes) void play({ label: 'resposta', notes: q.staff.notes });
    if (ok && !listening && q.staff?.columns?.some(c => c.b || c.t)) void play({ label: 'resposta', notes: [], columns: q.staff.columns, bpm: 72 });
  };
  const wrong = given !== null && !right;
  const view = wrong && q.explain ? q.explain : q.staff;
  return (
    <div className="step">
      <p className="lead">{q.prompt}</p>
      <div className={view && q.find?.where === 'braço' ? 'visual two' : 'visual'}>
        {view && <Staff view={view} active={!active ? -1 : view.rhythm || view.columns ? active.i : view.notes ? view.notes.indexOf(active.sound.notes[active.i]) : -1} onPick={q.find?.where === 'pauta' && given === null ? n => { void engine.preview(midi(n)); answer(n); } : undefined} />}
        {q.find?.where === 'braço' && <Board rules={rulesFor(lessonId)} notes={given !== null ? [q.answer] : []} onPick={m => answer(noteFromMidi(m))} />}
      </div>
      {q.choices && <div className="choices">{q.choices.map((c, i) => (
        <figure key={c} className={given !== null && q.answer === 'ABC'[i] ? 'good' : given === 'ABC'[i] ? 'bad' : ''}>
          <figcaption>{'ABC'[i]}</figcaption>
          <Staff view={{ rhythm: c, meter: q.meter, time: q.time, compound: barInfo(q.time).compound, count: given !== null }} />
        </figure>
      ))}</div>}
      {listening && <div className="row center">{q.sounds!.map(s => (
        <button key={s.label} className={playing === s.label ? 'playing' : ''} onClick={() => void play(s)}>{q.sounds!.length === 1 ? '↻ Ouvir de novo' : `↻ ${s.label.replace('▶ ', '')}`}</button>
      ))}</div>}
      {q.options && <div className="row center">{q.options.map(o => (
        <button key={o} className={'opt' + (given !== null && o === q.answer ? ' good' : given === o ? ' bad' : '')} disabled={given !== null} onClick={() => answer(o)}>{o}</button>
      ))}</div>}
      {given !== null && (
        <div className={right ? 'feedback' : 'feedback wrong'} role="status">
          <p>{right ? '✓ Certo.' : q.retry}</p>
          <button className="primary" autoFocus onClick={() => onAnswer(right)}>Continuar</button>
        </div>
      )}
    </div>
  );
}

/** Sequência de perguntas; as erradas voltam uma vez, depois de explicadas. Só as `graded` primeiras valem nota. */
export function Quiz({ questions, graded, lessonId = '1.7', onFinish }: { questions: Question[]; graded: number; lessonId?: string; onFinish: (firstTry: number) => void }) {
  const [queue, setQueue] = useState(() => questions.map((q, i) => ({ q, i, again: false })));
  const [at, setAt] = useState(0);
  const [score, setScore] = useState(0);
  const item = queue[at];
  return (
    <>
      <p className="hint">{item.again ? 'Revendo uma que você errou' : `Pergunta ${item.i + 1} de ${questions.length}${item.i >= graded ? ' (revisão)' : ''}`}</p>
      <QuestionView key={at} lessonId={lessonId} q={item.q} onAnswer={ok => {
        const points = score + (ok && !item.again && item.i < graded ? 1 : 0);
        const next = !ok && !item.again ? [...queue, { ...item, again: true }] : queue;
        setScore(points);
        setQueue(next);
        if (at + 1 >= next.length) onFinish(points);
        else setAt(at + 1);
      }} />
    </>
  );
}

export function LessonPlayer({ lesson, review, onPass, onExit, onPractice }: { lesson: Lesson; review: Question[]; onPass: () => void; onExit: () => void; onPractice: () => void }) {
  const [step, setStep] = useState(0);
  const [solved, setSolved] = useState<number[]>([]);
  const [phase, setPhase] = useState<'aula' | 'exercicio' | 'ritmo' | 'resultado'>('aula');
  const [attempt, setAttempt] = useState(1);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [score, setScore] = useState(0);
  const [tapMsg, setTapMsg] = useState('');
  const [tapOk, setTapOk] = useState(false);
  const current = lesson.steps[step];
  const needsAction = !!(current.find || current.tap) && !solved.includes(step);
  const passed = score >= lesson.pass && (!lesson.tapExam || tapOk);
  const total = lesson.steps.length + 2;
  const progress = phase === 'aula' ? step : phase === 'resultado' ? total : lesson.steps.length + 1;

  useEffect(() => { scrollTo(0, 0); }, [step, phase]);
  const startQuiz = () => {
    setQuestions([...examQuestions(lesson, Date.now() % 1e6), ...review]);
    setPhase('exercicio');
  };
  const retry = () => { setStep(0); setSolved([]); setAttempt(attempt + 1); setTapOk(false); setTapMsg(''); setPhase('aula'); };

  return (
    <div className="lesson">
      <div className="row"><button onClick={onExit}>← Trilha</button><b>{lesson.id} {lesson.title}</b></div>
      <progress max={total} value={progress} aria-label="Progresso da aula" />
      {phase === 'aula' && (
        <>
          {step === 0 && <p className="goal">Ao final, você vai {lesson.goal}</p>}
          <LessonStage key={attempt} lessonId={lesson.id} index={step} step={current} onSolved={() => setSolved(x => [...x, step])} />
          <div className="row between navrow">
            <button disabled={step === 0} onClick={() => setStep(step - 1)}>Voltar</button>
            <button className="primary" disabled={needsAction} onClick={() => (step + 1 < lesson.steps.length ? setStep(step + 1) : startQuiz())}>
              {needsAction ? 'Faça a atividade acima' : step + 1 < lesson.steps.length ? 'Continuar' : 'Ir para os exercícios'}
            </button>
          </div>
        </>
      )}
      {phase === 'exercicio' && <Quiz key={attempt} lessonId={lesson.id} questions={questions} graded={lesson.count} onFinish={n => { setScore(n); setPhase(lesson.tapExam ? 'ritmo' : 'resultado'); }} />}
      {phase === 'ritmo' && lesson.tapExam && (
        <div className="step">
          {lesson.tapExam.rhythm && <Staff view={{ rhythm: lesson.tapExam.rhythm, meter: barInfo(lesson.tapExam.time).beats, time: lesson.tapExam.time, compound: barInfo(lesson.tapExam.time).compound, count: true }} />}
          <p className="lead">Última parte: {lesson.tapExam.rhythm ? 'toque o ritmo escrito.' : `marque ${lesson.tapExam.beats} pulsos.`} Meta: erro médio de até {lesson.tapExam.maxMs} ms.</p>
          <Tap bpm={lesson.tapExam.bpm} beats={lesson.tapExam.beats} rhythm={lesson.tapExam.rhythm} time={lesson.tapExam.time} onDone={r => {
            const ok = r.hits >= lesson.tapExam!.beats - (lesson.tapExam!.rhythm ? 1 : 2) && r.extra <= 2 && r.meanMs <= lesson.tapExam!.maxMs;
            setTapOk(ok);
            setTapMsg(`${tapText(r)} ${ok ? 'Muito bem.' : 'Ainda não: ouça a contagem antes de entrar e toque junto, sem correr.'}`);
          }} />
          {tapMsg && <p className={tapOk ? 'feedback' : 'feedback wrong'}>{tapMsg}</p>}
          {tapMsg && <button className={tapOk ? 'primary' : ''} onClick={() => setPhase('resultado')}>Ver resultado</button>}
        </div>
      )}
      {phase === 'resultado' && (
        <div className="step">
          <h2>{passed ? 'Unidade concluída' : 'Quase lá'}</h2>
          <p className="lead">{score} de {lesson.count} na primeira tentativa (precisa de {lesson.pass}).</p>
          {lesson.tapExam && <p className={tapOk ? 'feedback' : 'feedback wrong'}>Pulso: {tapMsg}</p>}
          <ul>{lesson.summary.map(s => <li key={s}>{s}</li>)}</ul>
          <div className="row center">
            {passed
              ? <><button className="primary" onClick={onPass}>Concluir</button><button onClick={onPractice}>Concluir e praticar no violoncelo</button></>
              : <button onClick={retry}>Rever a aula e tentar de novo</button>}
          </div>
        </div>
      )}
    </div>
  );
}
