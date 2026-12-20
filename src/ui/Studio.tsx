import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PPQ, barTicks, beatTicks, parseKey, prefersFlats, pitchName, positionLabel, spellPc, spelledName, chordTones, parseChord, pcOf, DEGREE_NAME } from '../core/music';
import { Artic, CallResponseMode, Note, VERSIONS, barRoleOf, isStudentTurn, noteName } from '../core/generator';
import { chooseFingering, fingeringText, playable } from '../core/cello';
import { Project, buildSong, lineFor, transposeProject } from '../core/project';
import { toMidi, toMusicXml } from '../core/export';
import { CHANNELS, ChannelId, Mix, defaultMix, engine } from '../audio/engine';
import { PlaybackStatus, resolveLibraryUrl } from '../core/playbackV2';
import { renderWav } from '../audio/render';
import { BASES } from '../data/bases';
import { Why } from '../learn/Why';
import { Score } from './Score';
import { Grid } from './Grid';
import { Fingerboard } from './Fingerboard';
import { RecTag } from './RecTag';
import { PitchTuner } from './PitchTuner';
import { MultiMeasureRestBanner } from './MultiMeasureRestBanner';
import { ALL_KEYS } from '../core/cifra';
import { download, getAudio, read, saveProject, write } from './store';
import { scrollScoreIntoView, syncStickyOffsetVar } from './scrollToScore';

const KEYS = ALL_KEYS;
const METERS = ['4/4', '3/4', '2/4', '5/4', '6/8', '12/8', '7/8'];

export interface Focus { title: string; todo: string[]; versions: string[]; toLab: () => void; back: () => void }
interface Props { project: Project; change: (p: Project) => void; undo: () => void; redo: () => void; advanced: boolean; focus?: Focus }

export function Studio({ project, change, undo, redo, advanced, focus }: Props) {
  const [playing, setPlaying] = useState(false);
  const [playStatus, setPlayStatus] = useState<PlaybackStatus>('idle');
  const [mix, setMix] = useState<Mix>(defaultMix);
  const [loop, setLoop] = useState(true);
  const [countIn, setCountIn] = useState(true);
  const [ramp, setRamp] = useState(0);
  const [selection, select] = useState<[number, number] | null>(null);
  const [selTick, setSelTick] = useState<number | null>(null);
  const [now, setNow] = useState({ active: -1 as number, chord: 0, barIndex: 0, beat: 1, label: '' });
  const [compare, setCompare] = useState<string[]>(['raiz', 'two']);
  const [comparing, setComparing] = useState(false);
  const [status, setStatus] = useState('');
  const [insertLen, setInsertLen] = useState(PPQ);
  const [insertAt, setInsertAt] = useState(0);
  const [wideScore, setWideScore] = useState<boolean>(() => read<boolean>('studio_wide_score', false));
  const scoreRef = useRef<HTMLDivElement>(null);
  useEffect(() => write('studio_wide_score', wideScore), [wideScore]);
  useEffect(() => {
    syncStickyOffsetVar();
    const onResize = () => syncStickyOffsetVar();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const initialBpm = useRef(project.bpm);
  const blobUrlRef = useRef<string>('');
  const passRef = useRef({ compare, comparing, ramp, project });
  passRef.current = { compare, comparing, ramp, project };

  const bar = barTicks(project.meter);
  const notes = useMemo(() => lineFor(project), [project]);
  const musicKey = useMemo(() => parseKey(project.key), [project.key]);
  const chords = useMemo(() => [...project.chords].sort((a, b) => a.tick - b.tick), [project.chords]);
  const song = useMemo(() => buildSong(project), [project]);

  // gravação real (biblioteca ou arquivo local): só recria ObjectURL quando o arquivo muda
  const [recUrl, setRecUrl] = useState<string | null>(null);
  useEffect(() => {
    let dead = false;
    const r = project.recording;
    if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = ''; }
    if (!r) { setRecUrl(null); engine.setRecording(null); return; }
    if (r.source === 'biblioteca') { setRecUrl(resolveLibraryUrl(import.meta.env.BASE_URL, r.ref)); return; }
    void (async () => {
      const blob = await getAudio(r.ref);
      if (dead) return;
      if (!blob) { setRecUrl(null); setStatus('Áudio importado não encontrado neste navegador; importe novamente.'); return; }
      const url = URL.createObjectURL(blob);
      blobUrlRef.current = url;
      setRecUrl(url);
    })();
    return () => { dead = true; if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = ''; } };
  }, [project.recording?.source, project.recording?.ref]);

  useEffect(() => {
    const r = project.recording;
    if (!r || !recUrl) return;
    engine.setRecording({ url: recUrl, baseBpm: r.baseBpm, offsetSec: r.offsetSec, beats: r.beats, shiftBeats: r.shiftBeats });
  }, [recUrl, project.recording?.baseBpm, project.recording?.offsetSec, project.recording?.shiftBeats]);

  useEffect(() => { engine.setSong(song); }, [song]);
  useEffect(() => { engine.setMix(mix); }, [mix]);
  useEffect(() => {
    const total = project.bars * bar;
    const [a, b] = selection ?? [0, project.bars - 1];
    engine.setLoop(loop, a * bar, Math.min(total, (b + 1) * bar));
  }, [loop, selection, project.bars, bar]);

  useEffect(() => {
    engine.onStop = () => { setPlaying(false); setComparing(false); };
    engine.onError = msg => {
      setPlaying(false);
      setPlayStatus('error');
      setStatus(msg);
    };
    engine.onStateChange = (st, err) => {
      setPlayStatus(st);
      setPlaying(st === 'playing');
      if (st === 'error' && err) setStatus(err);
      else if (st === 'playing') setStatus(prev => (prev.startsWith('Carregando') || prev.includes('404') || prev.includes('playback') ? '' : prev));
    };
    // decidido no agendador, na virada exata do loop (mesma grade de tempo)
    engine.nextPass = pass => {
      const s = passRef.current;
      if (s.comparing && s.compare.length) return buildSong(s.project, s.compare[pass % s.compare.length] as Project['version']);
      if (s.ramp) return buildSong({ ...s.project, bpm: Math.min(240, s.project.bpm + s.ramp) });
      return null;
    };
    engine.onPass = pass => {
      const s = passRef.current;
      if (s.comparing && s.compare.length) change({ ...s.project, version: s.compare[pass % s.compare.length] as Project['version'] });
      else if (s.ramp) change({ ...s.project, bpm: Math.min(240, s.project.bpm + s.ramp) });
    };
    return () => {
      engine.onPass = engine.nextPass = null;
      engine.onStop = null;
      engine.onError = null;
      engine.onStateChange = null;
      engine.stop();
      engine.setMix(defaultMix());
    };
  }, [change]);

  // UI lê a posição do relógio de áudio a cada quadro
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      const pos = engine.position();
      let active = -1, chord = 0;
      for (let i = 0; i < notes.length && notes[i].tick <= pos + 1; i++) active = i;
      if (active >= 0 && notes[active].tick + notes[active].dur < pos) active = -1;
      for (let i = 0; i < chords.length && chords[i].tick <= pos + 1; i++) chord = i;
      const barIndex = Math.max(0, Math.min(project.bars - 1, Math.floor(pos / bar)));
      const beat = Math.floor((pos % bar) / beatTicks(project.meter)) + 1;
      const label = `compasso ${barIndex + 1} · tempo ${beat}${(pos % beatTicks(project.meter)) >= beatTicks(project.meter) / 2 ? ' e' : ''}`;
      setNow(o => (o.active === active && o.chord === chord && o.barIndex === barIndex && o.beat === beat && o.label === label ? o : { active, chord, barIndex, beat, label }));
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [notes, chords, bar, project.meter]);

  const starting = useRef(false);
  const toggle = useCallback(async () => {
    if (engine.playing || engine.status === 'loading') {
      engine.pause();
      setPlaying(false);
      setPlayStatus('paused');
      starting.current = false;
      return;
    }
    if (starting.current) return;
    starting.current = true;
    setPlayStatus('loading');
    setStatus(project.recording ? 'Carregando áudio do playback…' : 'Carregando instrumentos…');
    try {
      await engine.init();
      const ok = await engine.load([project.cello, 'double-bass', 'piano']);
      if (!ok.every(Boolean)) {
        setStatus('Samples não encontrados: tocando sons sintéticos. Rode "npm run instrumentos".');
      }
      engine.setSong(buildSong(project));
      const started = await engine.play(countIn ? 1 : 0);
      if (started) {
        setPlaying(true);
        setPlayStatus('playing');
        if (ok.every(Boolean)) setStatus('');
        scrollScoreIntoView(scoreRef.current);
      } else {
        setPlaying(false);
        if (engine.status === 'error' && engine.lastError) {
          setPlayStatus('error');
          setStatus(engine.lastError);
        } else {
          setPlayStatus(engine.status);
        }
      }
    } catch {
      setPlaying(false);
      setPlayStatus('error');
      setStatus('Não foi possível iniciar a reprodução do playback.');
    } finally {
      starting.current = false;
    }
  }, [project, countIn]);

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return;
      if (e.code === 'Space') { e.preventDefault(); void toggle(); }
      if (e.ctrlKey && e.key === 'z') undo();
      if (e.ctrlKey && e.key === 'y') redo();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [toggle, undo, redo]);

  const current = now.active >= 0 ? notes[now.active] : null;
  const upcoming = notes[now.active + 1];
  const selected = notes.find(n => n.tick === selTick) ?? null;
  const version = VERSIONS.find(v => v.id === project.version);

  function editNote(n: Note, patch: Partial<Note> | null) {
    if (project.version === 'minha') {
      change({ ...project, myLine: patch ? project.myLine.map(x => (x.tick === n.tick ? { ...x, ...patch } : x)) : project.myLine.filter(x => x.tick !== n.tick) });
      return;
    }
    const pins = { ...(project.pins[project.version] ?? {}) };
    pins[n.tick] = patch ? { ...n, ...patch } : null;
    change({ ...project, pins: { ...project.pins, [project.version]: pins } });
  }

  function repitch(n: Note, midi: number) {
    if (!playable(midi)) return;
    const chord = parseChord(n.chord);
    const tone = chord && chordTones(chord).find(t => pcOf(t.note) === midi % 12);
    const spelled = tone?.note ?? spellPc(midi, prefersFlats(musicKey));
    editNote(n, { midi, spelled, fingering: chooseFingering(midi)!, role: tone ? DEGREE_NAME[tone.degree] : 'nota fora do acorde', why: tone ? `Você escolheu a ${DEGREE_NAME[tone.degree]} de ${n.chord}.` : `Você escolheu ${spelledName(spelled)}, que não pertence a ${n.chord}: ouça se resolve como passagem ou se soa como erro.` });
    void engine.preview(midi, project.cello);
  }

  function insert(midi: number) {
    void engine.preview(midi, project.cello);
    if (project.version !== 'minha') return;
    const chordAt = [...chords].reverse().find(c => c.tick <= insertAt) ?? chords[0];
    const total = project.bars * bar;
    if (!chordAt || insertAt >= total) return;
    const note: Note = { tick: insertAt, dur: Math.min(insertLen, total - insertAt), midi, spelled: spellPc(midi, prefersFlats(musicKey)), vel: 0.8, artic: 'normal', role: 'sua escolha', why: '', fingering: chooseFingering(midi)!, chord: chordAt.symbol };
    const chord = parseChord(chordAt.symbol)!;
    const tone = chordTones(chord).find(t => pcOf(t.note) === midi % 12);
    if (tone) Object.assign(note, { spelled: tone.note, role: DEGREE_NAME[tone.degree], why: `${spelledName(tone.note)} é a ${DEGREE_NAME[tone.degree]} de ${chordAt.symbol}.` });
    else note.why = `Não pertence a ${chordAt.symbol}: funciona melhor em tempo fraco, resolvendo por semitom ou tom.`;
    const rest = project.myLine.filter(n => n.tick + n.dur <= insertAt || n.tick >= insertAt + note.dur);
    change({ ...project, myLine: [...rest, note] });
    setInsertAt(Math.min(total - 1, insertAt + note.dur));
  }

  async function exportWav() {
    setStatus('Renderizando WAV…');
    const blob = await renderWav(buildSong(project), mix);
    download(`${project.id}-${project.version}-${project.bpm}bpm.wav`, blob, 'audio/wav');
    setStatus(project.recording ? 'WAV exportado só com as linhas e o metrônomo: a gravação original não é incluída.' : '');
  }
  const exportMidi = () => {
    const s = buildSong(project);
    const pick = (kind: 'bass' | 'key') => s.events.flatMap(e => (e.kind === kind ? [{ tick: e.tick, dur: e.dur, midi: e.midi, vel: e.vel }] : []));
    const drumMap: Record<string, number> = { kick: 36, snare: 38, hat: 42, ride: 51, rim: 37 };
    const tracks = [
      { name: 'Violoncelo', channel: 0, program: 42, notes: pick('bass') },
      { name: 'Teclado', channel: 1, program: 0, notes: pick('key') },
      { name: 'Bateria', channel: 9, notes: s.events.flatMap(e => (e.kind === 'drum' ? [{ tick: e.tick, dur: 60, midi: drumMap[e.drum], vel: e.vel }] : [])) },
    ];
    download(`${project.id}-${project.version}.mid`, toMidi(tracks, project.bpm, project.meter, project.swing) as BlobPart, 'audio/midi');
  };

  const channel = (id: ChannelId, patch: Partial<Mix[ChannelId]>) => setMix(m => ({ ...m, [id]: { ...m[id], ...patch } }));

  return (
    <div>
      {focus && (
        <div className="panel">
          <div className="row between"><button onClick={focus.back}>← Praticar</button><button onClick={focus.toLab}>Abrir no Laboratório (todas as ferramentas)</button></div>
          <h2>{focus.title}</h2>
          <ol>{focus.todo.map(t => <li key={t}>{t}</li>)}</ol>
        </div>
      )}
      {!focus && <h2>{project.title}{project.rec && <RecTag rec={project.rec} />}</h2>}
      <div className="transport">
        <button className="primary" onClick={() => void toggle()}>
          {playStatus === 'loading' ? '⏳ Carregando…' : playing ? '⏸ Pausar' : '▶ Tocar'}
        </button>
        <button onClick={() => { engine.stop(); setPlaying(false); setPlayStatus('idle'); }}>⏹ Parar</button>
        <button onClick={() => engine.seek(selection ? selection[0] * bar : 0)}>⏮ Reiniciar</button>
        <label><input type="checkbox" checked={loop} onChange={e => setLoop(e.target.checked)} /> Loop</label>
        <label><input type="checkbox" checked={countIn} onChange={e => setCountIn(e.target.checked)} /> Contagem</label>
        {!project.recording && project.bars >= 8 && (
          <label title="Nos compassos 1–2 a bateria e o teclado entram de forma gradual em vez de tudo junto no tempo 1">
            <input
              type="checkbox"
              checked={project.introMode === 'gradual'}
              onChange={e => change({ ...project, introMode: e.target.checked ? 'gradual' : 'direto' })}
            /> Entrada gradual
          </label>
        )}
        <label>BPM <BpmInput value={project.bpm} onCommit={bpm => change({ ...project, bpm })} /></label>
        <button onClick={() => change({ ...project, bpm: Math.round((project.recording?.baseBpm ?? BASES.find(b => b.id === project.baseId)?.bpm ?? initialBpm.current) * 0.7) })}>Lento (70%)</button>
        {(project.recording || BASES.some(b => b.id === project.baseId) || project.bpm !== initialBpm.current) && <button onClick={() => change({ ...project, bpm: Math.round(project.recording?.baseBpm ?? BASES.find(b => b.id === project.baseId)?.bpm ?? initialBpm.current) })}>Original</button>}
        {!focus && <label title="Opcional: só use se as repetições anteriores saíram limpas">+BPM por volta <select value={ramp} onChange={e => setRamp(+e.target.value)}><option value={0}>não</option><option value={2}>2</option><option value={4}>4</option></select></label>}
        <label>Metrônomo <select value={project.subdivision} onChange={e => change({ ...project, subdivision: +e.target.value })}><option value={1}>pulso</option><option value={2}>colcheias (1 e 2 e)</option><option value={3}>tercinas</option><option value={4}>semicolcheias</option></select></label>
        <span className="pos">{now.label}</span>
      </div>
      {status && <p className={'warn' + (playStatus === 'error' ? ' transport-error' : '')} role="alert">{status}</p>}
      {project.recording && (
        <div className="row wrap panel">
          <span>Gravação: <b>{project.recording.name}</b></span>
          {project.recording.tempoMap?.mode === 'constant' && (
            <span className="tag">
              Pulso constante · {Math.round(project.recording.tempoMap.bpm)} BPM
            </span>
          )}
          {project.recording.tempoMap?.mode === 'variable' && project.recording.tempoMap.intendedRangeBpm && (
            <span className="tag">
              Curva real: {project.recording.tempoMap.intendedRangeBpm[0]} → {project.recording.tempoMap.intendedRangeBpm[1]} BPM
            </span>
          )}
          <span>Alinhar o tempo 1:</span>
          {[-1, 1].map(d => <button key={d} onClick={() => change({ ...project, recording: { ...project.recording!, shiftBeats: (project.recording!.shiftBeats ?? 0) + d } })}>{d > 0 ? '+1 pulso' : '−1 pulso'}</button>)}
          {!project.recording.beats && <label>1º tempo (s) <input type="number" step={0.05} value={project.recording.offsetSec} onChange={e => change({ ...project, recording: { ...project.recording!, offsetSec: +e.target.value } })} /></label>}
          {project.recording.leadingSilenceSec !== undefined && project.recording.leadingSilenceSec >= 1 && (
            <span className="hint">Silêncio inicial de {project.recording.leadingSilenceSec.toFixed(2)} s compensado automaticamente.</span>
          )}
          <span className="hint">Confira com o metrônomo ligado.</span>
          {(project.recording.tempoMap?.mode === 'variable' || (!project.recording.tempoMap && Boolean(project.recording.beats))) && (
            <span className="warn">
              ⚠ ANDAMENTO PROGRESSIVO: esta faixa acelera gradualmente no arquivo
              {project.recording.tempoMap?.intendedRangeBpm ? ` (${project.recording.tempoMap.intendedRangeBpm[0]}→${project.recording.tempoMap.intendedRangeBpm[1]} BPM)` : ''}.
              {project.recording.tempoMap?.stableSegments?.[0] ? ` Sugestão de trecho estável: ${project.recording.tempoMap.stableSegments[0].label}.` : ''}
            </span>
          )}
          {project.recording.originalKey && project.recording.originalKey !== project.key && (
            <span className="warn">⚠ TOM DIVERGENTE: a grade foi transposta para <b>{project.key}</b>, mas o áudio gravado continua no tom original (<b>{project.recording.originalKey}</b>). Para tocar junto da gravação, volte para {project.recording.originalKey} ou silencie a gravação no Mixer.</span>
          )}
          {((project.recording.keyConfidence !== undefined && project.recording.keyConfidence < 0.65) || (project.recording.lowConfidenceBars && project.recording.lowConfidenceBars.length > 0)) && (
            <span className="warn">
              ⚠ ANÁLISE COM BAIXA CONFIANÇA
              {project.recording.keyConfidence !== undefined && project.recording.keyConfidence < 0.65 ? ` (tom: ${Math.round(project.recording.keyConfidence * 100)}%)` : ''}
              {project.recording.lowConfidenceBars && project.recording.lowConfidenceBars.length > 0 ? ` — revise os compassos: ${project.recording.lowConfidenceBars.slice(0, 8).join(', ')}${project.recording.lowConfidenceBars.length > 8 ? '…' : ''}` : ''}.
            </span>
          )}
        </div>
      )}

      {project.recording && (
        <MultiMeasureRestBanner
          barIndex={now.barIndex}
          beat={now.beat}
          beatsPerBar={Math.max(1, Math.round(bar / beatTicks(project.meter)))}
          playing={playing}
          multiMeasureRest={project.recording.multiMeasureRest}
          sections={project.recording.sections}
        />
      )}

      <div className="now-chords" role="status" aria-live="polite">
        <div><small>pulso</small><strong className="pulse-readout">Comp. {now.barIndex + 1} · Tempo {now.beat}</strong></div>
        <div><small>acorde atual</small><strong>{chords[now.chord]?.symbol ?? '—'}</strong></div>
        <div><small>próximo</small><span>{(chords[now.chord + 1] ?? chords[0])?.symbol ?? '—'}</span></div>
        <div><small>nota</small><strong>{current ? noteName(current) : '—'}</strong><span>{current ? `${current.role} · ${fingeringText(current.fingering)}` : ''}</span></div>
      </div>

      <PitchTuner
        compact
        mode="cello"
        targetMidi={current?.midi}
        targetLabel={current ? `${noteName(current)} (${current.role})` : undefined}
      />

      {focus && <Why musicKey={musicKey} chords={chords} at={now.chord} notes={notes} current={current} barLength={bar} total={project.bars * bar} />}

      <h3>Linha de baixo sobre a mesma base</h3>
      <div className="row wrap">
        {VERSIONS.filter(v => (focus ? focus.versions.includes(v.id) : advanced || v.level <= 3) || v.id === project.version || v.id === project.rec?.version).map(v => (
          <span key={v.id} className={project.rec?.version === v.id ? 'rec' : undefined}>
            {project.rec?.version === v.id && <i className="rec-badge">Estilo recomendado</i>}
            <button className={project.version === v.id ? 'active' : ''} title={v.desc} onClick={() => change({ ...project, version: v.id })}>{v.name} <small>nível {v.level}</small></button>
          </span>
        ))}
        {!focus && <button className={project.version === 'minha' ? 'active' : ''} onClick={() => change({ ...project, version: 'minha' })}>✎ Minha linha</button>}
      </div>
      {focus ? <p className="hint">{version?.desc}</p> : <>
      <p className="hint">{version?.desc ?? 'Escolha a posição e a duração e clique no braço para escrever suas notas.'}{' '}
        <button onClick={() => change({ ...project, seed: project.seed + 1, barSeeds: {} })}>Gerar outra variação</button>
        <button disabled={project.version === 'minha'} onClick={() => change({ ...project, myLine: notes, version: 'minha' })}>Copiar para Minha linha</button>
        <button onClick={() => change({ ...project, pins: { ...project.pins, [project.version]: {} } })}>Desfazer minhas edições nesta versão</button></p>

      <details className="panel">
        <summary><b>COMPARAR LINHAS</b></summary>
        <div className="row wrap">{[...VERSIONS.map(v => [v.id, v.name]), ['minha', 'Minha linha']].map(([id, name]) => (
          <label key={id}><input type="checkbox" checked={compare.includes(id)} onChange={e => setCompare(e.target.checked ? [...compare, id] : compare.filter(x => x !== id))} />{name}</label>
        ))}</div>
        <div className="row">
          <button className={comparing ? 'active' : ''} disabled={compare.length < 2} onClick={async () => {
            if (comparing) return setComparing(false);
            engine.stop(); setLoop(true); setComparing(true);
            const next = { ...project, version: compare[0] as Project['version'] };
            change(next);
            await engine.init(); await engine.load([project.cello, 'double-bass', 'piano']);
            engine.setSong(buildSong(next));
            const ok = await engine.play(countIn ? 1 : 0);
            if (!ok) setComparing(false);
          }}>{comparing ? 'Parar de alternar' : 'Alternar a cada volta'}</button>
          {compare.slice(0, 4).map((id, i) => <button key={id} onClick={() => change({ ...project, version: id as Project['version'] })}>{'ABCD'[i]}: {VERSIONS.find(v => v.id === id)?.name ?? 'Minha linha'}</button>)}
          <button onClick={() => channel('guia', { mute: !mix.guia.mute })}>{mix.guia.mute ? 'Ligar a linha' : 'Silenciar a linha'}</button>
          <button onClick={() => channel('guia', { solo: !mix.guia.solo })}>{mix.guia.solo ? 'Voltar a base' : 'Só a linha'}</button>
        </div>
        <p className="hint">Para repetir só um trecho, selecione os compassos na grade.</p>
      </details>

      </>}

      {project.version === 'chamada' && (() => {
        const mode: CallResponseMode = project.callMode ?? 'completo';
        const barRole = barRoleOf(now.barIndex);
        const studentTurn = isStudentTurn(now.barIndex, mode);
        const turnTitle =
          mode === 'completo'
            ? (barRole === 'chamada' ? 'CHAMADA · Compasso ímpar (pergunta aberta)' : 'RESPOSTA · Compasso par (fechamento)')
            : studentTurn
              ? (barRole === 'chamada' ? 'SUA VEZ · CHAMADA' : 'SUA VEZ · RESPOSTA')
              : (barRole === 'chamada' ? 'BANDA · CHAMADA' : 'BANDA · RESPOSTA');
        const totalBeatsBar = Math.max(1, Math.round(bar / beatTicks(project.meter)));
        return (
          <div className="panel call-panel">
            <div className="row between wrap" style={{ margin: 0 }}>
              <div>
                <span className="deck-kicker">Prática ao vivo · Chamada e Resposta</span>
                <div className="row wrap" style={{ margin: '6px 0 0' }}>
                  {([
                    ['completo', '1. Ouvir completo'],
                    ['voce-chamada', '2. Você faz a Chamada'],
                    ['voce-resposta', '3. Você faz a Resposta'],
                  ] as [CallResponseMode, string][]).map(([m, lbl]) => (
                    <button
                      key={m}
                      className={mode === m ? 'primary' : ''}
                      onClick={() => change({ ...project, callMode: m })}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
              <div className={'call-turn-badge ' + (mode === 'completo' ? barRole : studentTurn ? 'your-turn' : 'band-turn')} role="status">
                <strong>{turnTitle}</strong>
                <div className="call-beat-dots" aria-hidden="true">
                  {Array.from({ length: totalBeatsBar }, (_, i) => (
                    <i key={i} className={playing && now.beat === i + 1 ? 'on' : ''} />
                  ))}
                </div>
              </div>
            </div>
            <p className="hint" style={{ margin: '8px 0 0' }}>
              {mode === 'completo'
                ? 'Ouça o diálogo completo: compassos ímpares puxam uma frase aberta/suspensiva; pares respondem fechando no acorde.'
                : mode === 'voce-chamada'
                  ? 'Compassos ímpares ficam livres (notas fantasma na partitura como guia) para você tocar/improvisar a Chamada — a banda responde nos pares!'
                  : 'O app toca a Chamada nos compassos ímpares e abre espaço nos compassos pares para você responder no violoncelo ou na voz!'}
            </p>
          </div>
        );
      })()}

      <div className={'split' + (wideScore ? ' wide-mode' : '')}>
        <div className="main">
          <Score
            containerRef={scoreRef}
            notes={notes}
            chords={chords}
            bars={project.bars}
            meter={project.meter}
            musicKey={musicKey}
            selected={selTick}
            onSelect={setSelTick}
            loop={loop}
            wide={wideScore}
            onToggleWide={() => setWideScore(w => !w)}
            callMode={project.version === 'chamada' ? (project.callMode ?? 'completo') : null}
          />
          <p className="hint">Sob cada nota: dedo·corda (0 = solta).{notes.some(n => n.artic === 'ghost') && ' Cabeça em "x" = ghost note.'} Clique numa nota para ver o porquê.</p>
          {project.version === 'minha' && (
            <div className="panel row wrap">
              <label>Inserir em (compasso) <input type="number" min={1} max={project.bars} value={Math.floor(insertAt / bar) + 1} onChange={e => setInsertAt((Math.max(1, +e.target.value) - 1) * bar + (insertAt % bar))} /></label>
              <label>posição <select value={insertAt % bar} onChange={e => setInsertAt(insertAt - (insertAt % bar) + +e.target.value)}>
                {Array.from({ length: bar / (PPQ / 4) }, (_, i) => <option key={i} value={(i * PPQ) / 4}>{positionLabel((i * PPQ) / 4, project.meter).split(', ')[1]}</option>)}
              </select></label>
              <label>duração <select value={insertLen} onChange={e => setInsertLen(+e.target.value)}><option value={PPQ * 2}>mínima</option><option value={PPQ}>semínima</option><option value={PPQ / 2}>colcheia</option><option value={PPQ / 4}>semicolcheia</option></select></label>
              <button onClick={() => setInsertAt(Math.min(project.bars * bar - 1, insertAt + insertLen))}>Pausa →</button>
              <button onClick={() => change({ ...project, myLine: [] })}>Limpar linha</button>
            </div>
          )}
          {selected && (
            <div className="panel">
              <h4>POR QUE TOCAR ESTA NOTA?</h4>
              <p><b>{noteName(selected)}</b> · {selected.role} sobre {selected.chord} · {positionLabel(selected.tick, project.meter)} · duração {selected.dur / PPQ} semínima(s) · {fingeringText(selected.fingering)}</p>
              {selected.fingering.note && <p className="warn">{selected.fingering.note}</p>}
              <p>{selected.why}</p>
              <div className="row wrap">
                <button onClick={() => repitch(selected, selected.midi - 1)}>− semitom</button>
                <button onClick={() => repitch(selected, selected.midi + 1)}>+ semitom</button>
                <button onClick={() => repitch(selected, selected.midi - 12)}>8ª abaixo</button>
                <button onClick={() => repitch(selected, selected.midi + 12)}>8ª acima</button>
                <select value={selected.artic} onChange={e => editNote(selected, { artic: e.target.value as Artic })}>
                  <option value="normal">normal</option><option value="staccato">staccato</option><option value="ghost">ghost</option><option value="acento">acento</option><option value="slide">slide</option>
                </select>
                <button onClick={() => editNote(selected, {})}>📌 Fixar nota</button>
                <button onClick={() => { editNote(selected, null); setSelTick(null); }}>Remover</button>
                {project.version !== 'minha' && <button onClick={() => { const b = Math.floor(selected.tick / bar); change({ ...project, barSeeds: { ...project.barSeeds, [b]: (project.barSeeds[b] ?? project.seed) + 1 } }); }}>Outra ideia só para este compasso</button>}
              </div>
            </div>
          )}
        </div>
        {!wideScore && (
          <aside>
            <Fingerboard flats={prefersFlats(musicKey)} active={current?.fingering ?? selected?.fingering ?? null} next={upcoming?.fingering} onPick={insert} />
            <p className="hint">Laranja: nota atual. Contorno: próxima.</p>
          </aside>
        )}
      </div>

      {focus ? (
        <div className="row">
          <button onClick={() => channel('guia', { mute: !mix.guia.mute })}>{mix.guia.mute ? 'Ouvir a linha-guia' : 'Silenciar a linha e tocar sozinho(a)'}</button>
        </div>
      ) : <>
      <h3>Mixer</h3>
      <div className="mixer">{CHANNELS.map(c => (
        <div key={c.id} className="strip">
          <span>{c.name}</span>
          <input type="range" min={0} max={1.2} step={0.05} value={mix[c.id].volume} onChange={e => channel(c.id, { volume: +e.target.value })} aria-label={'Volume ' + c.name} />
          <div><button className={mix[c.id].mute ? 'active' : ''} onClick={() => channel(c.id, { mute: !mix[c.id].mute })}>M</button><button className={mix[c.id].solo ? 'active' : ''} onClick={() => channel(c.id, { solo: !mix[c.id].solo })}>S</button></div>
        </div>
      ))}</div>

      </>}

      <Recorder />

      {!focus && <>
      <h3>Grade de acordes</h3>
      <div className="row wrap">
        <label>Tom da música <select value={project.key} onChange={e => change({ ...project, key: e.target.value })} title="Só muda a armadura e a grafia das notas; os acordes ficam como estão">{KEYS.map(k => <option key={k}>{k}</option>)}</select></label>
        <label>Transpor para <select value="" onChange={e => e.target.value && change(transposeProject(project, e.target.value))} title="Muda os acordes e o tom"><option value="">—</option>{KEYS.filter(k => k !== project.key).map(k => <option key={k}>{k}</option>)}</select></label>
        <label>Compasso <select value={`${project.meter.num}/${project.meter.den}`} onChange={e => {
          const [num, den] = e.target.value.split('/').map(Number);
          const meter = { num, den };
          engine.stop(); setPlaying(false); select(null);
          change({ ...project, meter, chords: project.chords.map(c => ({ ...c, tick: Math.floor(c.tick / bar) * barTicks(meter) + Math.min(c.tick % bar, barTicks(meter) - PPQ / 2) })), pins: {}, myLine: [] });
        }}>{METERS.map(m => <option key={m}>{m}</option>)}</select></label>
        <span className="field">Levada{' '}
          <span className="seg">{(['simples', 'swing', 'funk', 'soul', 'bossa'] as const).map(st => (
            <span key={st} className={project.rec?.style === st ? 'rec' : undefined}>
              {project.rec?.style === st && <i className="rec-badge">Estilo recomendado</i>}
              <button className={project.style === st ? 'active' : ''} onClick={() => change({ ...project, style: st, swing: st === 'swing' ? 0.64 : 0.5 })}>{st}</button>
            </span>
          ))}</span>
        </span>
        <label>Swing <input type="range" min={0.5} max={0.72} step={0.01} value={project.swing} onChange={e => change({ ...project, swing: +e.target.value })} />{Math.round(project.swing * 100)}%</label>
        <label>Timbre do cello <select value={project.cello} onChange={e => change({ ...project, cello: e.target.value as Project['cello'] })}><option value="cello">pizzicato</option><option value="cello-arco">arco</option></select></label>
        <label>Teclado <select value={project.keysSound} onChange={e => change({ ...project, keysSound: e.target.value as Project['keysSound'] })}><option value="piano">piano (sample)</option><option value="epiano">elétrico (sintético)</option></select></label>
        <button onClick={undo}>↶ Desfazer</button><button onClick={redo}>↷ Refazer</button>
      </div>
      <Grid project={project} change={change} selection={selection} select={select} />

      <h3>Salvar e exportar</h3>
      <div className="row wrap">
        <label>Nome <input value={project.title} onChange={e => change({ ...project, title: e.target.value })} style={{ minWidth: 220 }} /></label>
        <button onClick={() => { saveProject({ ...project, title: project.title.trim() || 'Sem nome', mine: true }); setStatus('Projeto salvo neste navegador. Ele aparece em Biblioteca › Minhas músicas.'); }}>Salvar projeto</button>
        <button onClick={() => download(project.id + '.groovelab.json', JSON.stringify(project), 'application/json')}>Exportar projeto</button>
        <button onClick={exportMidi}>MIDI</button>
        <button onClick={() => void exportWav()}>WAV</button>
        <button onClick={() => download(project.id + '.musicxml', toMusicXml(project.title, notes, chords, project.bars, project.meter, musicKey), 'application/xml')}>MusicXML</button>
        <button onClick={() => window.print()}>Partitura em PDF (imprimir)</button>
        <span className="hint">MP4: não implementado.</span>
      </div>
      <p className="hint">Nota: nomes em altura científica real (Ré solta = {pitchName(50, spellPc(50))}).</p>
      </>}
    </div>
  );
}

/** Só aplica o número quando a digitação termina (Enter ou sair do campo). */
function BpmInput({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = Math.round(Number(text));
    const v = n > 0 ? Math.max(30, Math.min(240, n)) : value;
    setText(String(v));
    if (v !== value) onCommit(v);
  };
  return <input type="number" min={30} max={240} value={text} onChange={e => setText(e.target.value)} onBlur={commit} onKeyDown={e => e.key === 'Enter' && commit()} />;
}

function Recorder() {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  const recRef = useRef<MediaRecorder | null>(null);
  const urlRef = useRef('');
  useEffect(() => () => {
    const r = recRef.current;
    if (r && r.state !== 'inactive') r.stop();
    r?.stream.getTracks().forEach(t => t.stop());
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);
  return (
    <div className="row wrap">
      <button onClick={async () => {
        if (rec) { rec.stop(); recRef.current = null; setRec(null); return; }
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
          const m = new MediaRecorder(stream);
          const chunks: Blob[] = [];
          m.ondataavailable = e => chunks.push(e.data);
          m.onstop = () => {
            if (urlRef.current) URL.revokeObjectURL(urlRef.current);
            const nextUrl = URL.createObjectURL(new Blob(chunks, { type: m.mimeType }));
            urlRef.current = nextUrl;
            setUrl(nextUrl);
            stream.getTracks().forEach(t => t.stop());
          };
          m.start(); recRef.current = m; setRec(m); setError('');
        } catch { setError('Microfone indisponível ou sem permissão.'); }
      }}>{rec ? '⏺ Parar gravação' : '🎙 Gravar minha execução'}</button>
      {url && <audio controls src={url} />}
      <span className="hint">Fica só na memória desta página (use fones para não captar a base). Avaliação automática de ritmo/afinação: não implementada.</span>
      {error && <span className="warn">{error}</span>}
    </div>
  );
}
