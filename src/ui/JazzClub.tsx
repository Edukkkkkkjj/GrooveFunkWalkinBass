// Fase Final · "Clube de Jazz" — Improviso livre ao vivo com quinteto (Bateria, Piano comping, Trompete/Sax/Trombone),
// ambiente de barzinho, Trading Fours (4×4), avaliação ao vivo com Microfone YIN e gestos de Bandleader (MediaPipe local).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { JAZZ_THEMES, JazzTheme, themeSegments } from '../data/jazzClub';
import {
  JazzExamVerdict, LivePitchSample, TRADING_OFF, TradingFoursState, evaluateJazzExam, splitChorusSamples,
} from '../core/jazzValidator';
import { PitchDetection, analyzePitch } from '../core/pitch';
import { barTicks, beatTicks, chordTone, pcOf, spelledName } from '../core/music';
import {
  JazzChannelId, JazzClubPosition, JazzMix, TrumpetTimbre, defaultJazzMix, jazzEngine,
} from '../audio/jazzEngine';
import { MicTuner } from '../audio/tuner';
import { BandleaderCamera } from '../audio/handGesture';
import { scrollScoreIntoView } from './scrollToScore';

const SPEEDS = [
  { f: 1, label: '100%' },
  { f: 0.75, label: '75%' },
  { f: 0.5, label: '50%' },
];

const MIX_LABELS: { id: JazzChannelId; name: string }[] = [
  { id: 'drums', name: 'Bateria de Jazz' },
  { id: 'piano', name: 'Piano (Comping)' },
  { id: 'horns', name: 'Sopros (Tpt/Sax/Tbn)' },
  { id: 'ambience', name: 'Ambiente de Clube' },
  { id: 'bassGuide', name: 'Guia de Baixo' },
];

export function JazzClub() {
  const [themeId, setThemeId] = useState(JAZZ_THEMES[0].id);
  const theme: JazzTheme = useMemo(
    () => JAZZ_THEMES.find(t => t.id === themeId) ?? JAZZ_THEMES[0],
    [themeId],
  );
  const segs = useMemo(() => themeSegments(theme), [theme]);
  const barChords = useMemo(() => {
    const barLen = barTicks(theme.meter);
    return Array.from({ length: theme.bars }, (_, b) => {
      const t0 = b * barLen;
      const inBar = segs.filter(s => s.start >= t0 && s.start < t0 + barLen);
      return inBar.length ? inBar.map(s => s.symbol).join(' · ') : (segs[0]?.symbol ?? '');
    });
  }, [theme, segs]);

  const [speed, setSpeed] = useState(1);
  const [trumpetMode, setTrumpetMode] = useState<TrumpetTimbre>('harmon');
  const [mix, setMix] = useState<JazzMix>(() => defaultJazzMix());
  const [playing, setPlaying] = useState(false);
  const [tradingState, setTradingState] = useState<TradingFoursState>(TRADING_OFF);
  const [signalToast, setSignalToast] = useState('');
  const [pos, setPos] = useState<JazzClubPosition>(() => jazzEngine.position());

  // Microfone YIN + Prova Final ao vivo
  const [micOn, setMicOn] = useState(false);
  const [micError, setMicError] = useState('');
  const [livePitch, setLivePitch] = useState<PitchDetection | null>(null);
  const [verdict, setVerdict] = useState<JazzExamVerdict | null>(null);
  const [sampleCount, setSampleCount] = useState(0);
  const examSamplesRef = useRef<LivePitchSample[]>([]);
  const micRef = useRef<MicTuner | null>(null);

  // Câmera + MediaPipe Hands (local, sob demanda)
  const [camOn, setCamOn] = useState(false);
  const [camStatus, setCamStatus] = useState('');
  const [camError, setCamError] = useState('');
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const camRef = useRef<BandleaderCamera | null>(null);

  const camTimer = useRef(0);
  const guideOnRef = useRef(false);
  guideOnRef.current = !mix.bassGuide.mute;
  const stageRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef(0);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const effectiveBpm = Math.max(52, Math.round(theme.bpm * speed));

  useEffect(() => {
    jazzEngine.setMix(mix);
  }, [mix]);

  useEffect(() => {
    jazzEngine.setTrumpetTimbre(trumpetMode);
  }, [trumpetMode]);

  useEffect(() => {
    if (playing) jazzEngine.setBpm(effectiveBpm);
  }, [effectiveBpm, playing]);

  // Limpeza completa ao sair da tela (áudio, microfone e câmera desligados!)
  useEffect(() => {
    micRef.current = new MicTuner();
    camRef.current = new BandleaderCamera();
    return () => {
      clearTimeout(toastTimer.current);
      clearTimeout(camTimer.current);
      jazzEngine.onChorusComplete = null;
      jazzEngine.stop();
      micRef.current?.stop();
      camRef.current?.stop();
    };
  }, []);

  // Ao completar um chorus com o microfone ligado, fecha automaticamente o veredito da Prova Final!
  useEffect(() => {
    jazzEngine.onChorusComplete = finished => {
      const t = themeRef.current;
      const { done, rest } = splitChorusSamples(examSamplesRef.current, finished, t.bars * barTicks(t.meter), beatTicks(t.meter));
      if (done.length >= 6) setVerdict(evaluateJazzExam(t, done));
      examSamplesRef.current = rest;
      setSampleCount(rest.length);
    };
    return () => { jazzEngine.onChorusComplete = null; };
  }, []);

  // Leitura contínua do relógio único via requestAnimationFrame (zero setInterval paralelo!)
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      const p = jazzEngine.position();
      setPos(prev =>
        prev.playing === p.playing &&
        prev.bar === p.bar &&
        prev.beat === p.beat &&
        prev.chorus === p.chorus &&
        prev.trading.phase === p.trading.phase &&
        prev.trading.barInBlock === p.trading.barInBlock &&
        prev.trading.barsUntilStart === p.trading.barsUntilStart
          ? prev
          : p,
      );
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const showToast = useCallback((msg: string) => {
    setSignalToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setSignalToast(''), 3800);
  }, []);

  const triggerTradingSignal = useCallback((armOnly = false) => {
    if (!jazzEngine.playing) {
      showToast('Inicie a banda primeiro para disparar a Conversa (Trading Fours)!');
      return;
    }
    const next = armOnly ? jazzEngine.armTradingFoursNow() : jazzEngine.toggleTradingFours();
    setTradingState(next);
    showToast(
      next.enabled && next.endBar === undefined
        ? '✊ Sinal recebido: Conversa (4×4) na virada do compasso!'
        : 'Conversa encerrada — voltando ao chorus da banda.',
    );
  }, [showToast]);

  // Atalho de teclado / pedal USB-Bluetooth: Espaço ou C dispara o sinal de Bandleader sem tirar as mãos do violoncelo!
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName ?? '')) return;
      if (e.code === 'KeyC' || (e.code === 'Space' && jazzEngine.playing)) {
        e.preventDefault();
        if (!e.repeat) triggerTradingSignal(false);
      }
    };
    // Espaço num botão focado clica no keyup: cancela também, senão a banda para junto
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' && jazzEngine.playing) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerTradingSignal]);

  async function togglePlay() {
    if (playing) {
      jazzEngine.stop();
      setPlaying(false);
      setTradingState(TRADING_OFF);
      return;
    }
    examSamplesRef.current = [];
    setSampleCount(0);
    setVerdict(null);
    setTradingState(TRADING_OFF);
    await jazzEngine.start(theme, effectiveBpm, true);
    setPlaying(jazzEngine.playing);
    scrollScoreIntoView(stageRef.current);
  }

  function selectTheme(id: string) {
    jazzEngine.stop();
    setPlaying(false);
    setTradingState(TRADING_OFF);
    setVerdict(null);
    examSamplesRef.current = [];
    setSampleCount(0);
    setThemeId(id);
  }

  async function toggleMic() {
    if (!micRef.current) return;
    if (micOn) {
      micRef.current.stop();
      setMicOn(false);
      setLivePitch(null);
      return;
    }
    setMicError('');
    examSamplesRef.current = [];
    setSampleCount(0);
    setVerdict(null);
    const ok = await micRef.current.start({
      onPitch: det => {
        setLivePitch(det);
        // Com o guia de baixo ligado o microfone ouviria o próprio app: não vale nota
        if (det && jazzEngine.playing && !guideOnRef.current) {
          const analyzed = analyzePitch(det.hz);
          examSamplesRef.current.push({
            tick: jazzEngine.unrolledTickAt(det.latencySec),
            midi: analyzed.midi,
            cents: analyzed.cents,
            onset: det.onset,
            probability: det.probability,
          });
          setSampleCount(examSamplesRef.current.length);
        }
      },
      onError: msg => {
        setMicError(msg);
        setMicOn(false);
      },
    });
    if (ok) setMicOn(true);
  }

  async function toggleCamera() {
    if (!camRef.current) return;
    if (camOn) {
      camRef.current.stop();
      setCamOn(false);
      setCamStatus('');
      return;
    }
    setCamError('');
    setCamOn(true);
    // Aguarda o <video> montar no DOM antes de iniciar a câmera local
    camTimer.current = window.setTimeout(async () => {
      if (!videoRef.current || !camRef.current) return;
      const ok = await camRef.current.start(videoRef.current, {
        onFistSignal: () => triggerTradingSignal(true),
        onStatus: st => setCamStatus(st),
        onError: msg => {
          setCamError(msg);
          setCamOn(false);
          setCamStatus('');
        },
      });
      if (!ok) setCamOn(false);
    }, 40);
  }

  function gradeNow() {
    // A posição zera ao parar a banda: o chorus é o da última leitura gravada
    const total = theme.bars * barTicks(theme.meter);
    const beat = beatTicks(theme.meter);
    const last = examSamplesRef.current[examSamplesRef.current.length - 1];
    const chorus = Math.max(0, Math.floor(((last?.tick ?? 0) + beat * 0.5) / total));
    const { done } = splitChorusSamples(examSamplesRef.current, chorus, total, beat);
    if (done.length) setVerdict(evaluateJazzExam(theme, done));
    examSamplesRef.current = [];
    setSampleCount(0);
  }

  const updateMix = (id: JazzChannelId, patch: Partial<JazzMix[JazzChannelId]>) =>
    setMix(prev => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const currentSeg = segs.find(s => pos.tick >= s.start && pos.tick < s.end) ?? segs[0];
  const nextBarIdx = (pos.bar + 1) % theme.bars;
  const activeRootName = currentSeg ? spelledName(currentSeg.chord.root) : '';
  const activeChordTonesText = currentSeg
    ? currentSeg.chord.degrees.slice(0, 4).map(d => spelledName(chordTone(currentSeg.chord, d))).join(' · ')
    : '';
  const bassGuideMuted = mix.bassGuide.mute;
  const tradingOn = tradingState.enabled && tradingState.endBar === undefined;

  const pitchAnalysis = useMemo(() => {
    if (!livePitch || !currentSeg) return null;
    const rootPc = pcOf(currentSeg.chord.root);
    // Alvo na oitava grave confortável mais próxima (C2..D3)
    const targetMidi = 36 + ((rootPc - 0 + 12) % 12);
    return analyzePitch(livePitch.hz, { targetMidi, toleranceCents: 18 });
  }, [livePitch, currentSeg]);

  return (
    <div className="jazz-page">
      <div className="jazz-header">
        <div>
          <p className="kind">Fase Final · Palco ao Vivo</p>
          <h1>Clube de Jazz</h1>
          <p className="hint">
            Quinteto acústico ao vivo com espaço livre para o seu baixo (guia mudo por padrão). Toque walking bass no violoncelo ou cante no palco!
          </p>
        </div>
        <div className="row wrap">
          {JAZZ_THEMES.map(t => (
            <button
              key={t.id}
              className={t.id === theme.id ? 'active' : ''}
              onClick={() => selectTheme(t.id)}
            >
              {t.title}
              <small>{t.bars} comp. · {t.bpm} BPM</small>
            </button>
          ))}
        </div>
      </div>

      {/* BARRA DE CONTROLES DO PALCO */}
      <div className="transport jazz-transport">
        <button className={'primary' + (playing ? ' playing' : '')} onClick={() => void togglePlay()}>
          {playing ? '■ Parar banda' : `▶ Tocar no Palco (${effectiveBpm} BPM)`}
        </button>

        <label>
          Andamento
          <select aria-label="Andamento Clube de Jazz" value={speed} onChange={e => setSpeed(+e.target.value)}>
            {SPEEDS.map(s => <option key={s.f} value={s.f}>{s.label}</option>)}
          </select>
        </label>

        <div className="seg" role="group" aria-label="Timbre do trompete">
          <button className={trumpetMode === 'harmon' ? 'active' : ''} onClick={() => setTrumpetMode('harmon')}>
            Trompete: Surdina (Harmon)
          </button>
          <button className={trumpetMode === 'cup' ? 'active' : ''} onClick={() => setTrumpetMode('cup')}>
            Cup
          </button>
          <button className={trumpetMode === 'open' ? 'active' : ''} onClick={() => setTrumpetMode('open')}>
            Aberto
          </button>
        </div>

        <button
          className={!bassGuideMuted ? 'active' : ''}
          onClick={() => updateMix('bassGuide', { mute: !mix.bassGuide.mute })}
        >
          {bassGuideMuted ? 'Ouvir guia de baixo (mudo)' : '✓ Guia de baixo ligado'}
        </button>

        <button
          className={tradingOn ? 'danger' : ''}
          onClick={() => triggerTradingSignal(false)}
          title="Atalho de teclado / pedal: tecla C ou Barra de Espaço"
        >
          {tradingOn ? '■ Encerrar Conversa (4×4)' : '✊ Conversa (Trading Fours 4×4)'}
        </button>
      </div>

      {signalToast && (
        <div className="jazz-toast" role="status">{signalToast}</div>
      )}

      {/* PALCO AO VIVO (ENQUADRADO AUTOMATICAMENTE AO DAR PLAY) */}
      <section ref={stageRef} className="panel jazz-stage score-anchor">
        {/* Banner gigante de Trading Fours ou Soloista atual */}
        <div className={
          'jazz-banner ' +
          (pos.trading.phase === 'student'
            ? 'student-turn'
            : pos.trading.phase === 'band'
              ? 'band-turn'
              : pos.trading.phase === 'armed'
                ? 'armed-turn'
                : 'normal-turn')
        }>
          <div>
            <small>
              {pos.trading.phase === 'off'
                ? `Chorus ${pos.chorus + 1} · Soloista: ${pos.soloist === 'trumpet' ? ({ harmon: 'Trompete (Harmon mute)', cup: 'Trompete (Cup mute)', open: 'Trompete aberto' })[trumpetMode] : 'Sax Tenor'} · Trombone na cola`
                : 'Modo Conversa · Trading Fours (4×4)'}
            </small>
            <h2>
              {pos.trading.phase === 'off'
                ? `${theme.title} (${theme.key})`
                : pos.trading.headline}
            </h2>
          </div>
          <div className="call-beat-dots" aria-hidden="true">
            {[1, 2, 3, 4].map(b => (
              <i key={b} className={playing && pos.beat === b ? 'on' : ''} />
            ))}
          </div>
        </div>

        {/* Acorde atual + próximo + notas do acorde */}
        <div className="now-chords jazz-chords-now">
          <div>
            <small>acorde atual (comp. {pos.bar + 1}/{theme.bars})</small>
            <strong>{currentSeg?.symbol ?? '—'}</strong>
            <span className="hint">Fundamental: <b>{activeRootName}</b> · Acorde: {activeChordTonesText}</span>
          </div>
          <div>
            <small>próximo compasso</small>
            <strong>{barChords[nextBarIdx]}</strong>
          </div>
          <div>
            <small>espaço do baixo</small>
            <span className="tag">{bassGuideMuted ? '100% livre para você' : 'Guia de baixo ativo'}</span>
          </div>
        </div>

        {/* Grade de compassos da forma do tema */}
        <div className="jazz-chart-grid">
          {barChords.map((sym, b) => {
            const isNow = playing && pos.bar === b;
            const barVerdict = verdict?.bars[b];
            return (
              <div
                key={b}
                className={[
                  'jazz-bar-cell',
                  isNow ? 'now' : '',
                  barVerdict ? `hit-${barVerdict.hit}` : '',
                ].join(' ')}
              >
                <span className="jazz-bar-num">{b + 1}</span>
                <b>{sym}</b>
                {barVerdict && (
                  <small className="jazz-bar-mark">
                    {barVerdict.hit === 'fundamental' ? '✓ Fund.' : barVerdict.hit === 'acorde' ? '✓ Acorde' : barVerdict.hit === 'fora' ? '· Fora' : '—'}
                  </small>
                )}
              </div>
            );
          })}
        </div>
        <p className="hint" style={{ marginTop: 10 }}>
          <b>Dica do Clube:</b> {theme.tip} · Atalho de pedal/teclado para <b>Conversa 4×4</b>: <code>Espaço</code> ou <code>C</code>.
        </p>
      </section>

      {/* DEGRAU 2 & 3: PROVA FINAL COM MICROFONE (YIN) + GESTOS DE BANDLEADER (CÂMERA LOCAL) */}
      <div className="jazz-tools-grid">
        {/* Prova Final ao Vivo (Microfone YIN) */}
        <section className="panel">
          <div className="card-head">
            <div>
              <span className="deck-kicker">Degrau 2 · Avaliação em tempo real</span>
              <h3>Prova Final (Microfone YIN)</h3>
            </div>
            <button className={micOn ? 'danger' : 'primary'} onClick={() => void toggleMic()}>
              {micOn ? '■ Desligar microfone' : '🎤 Ativar Microfone / Avaliar Chorus'}
            </button>
          </div>
          <p className="hint">
            Toque um chorus inteiro com a banda ligada: avaliamos a <b>cabeça do compasso (Tempo 1)</b> e a <b>constância do pulso</b>.
          </p>
          <p className="hint">Use <b>fones de ouvido</b>: pelas caixas, o microfone ouve a banda e a nota fica errada.</p>
          {!bassGuideMuted && <p className="warn">Desligue o guia de baixo para a avaliação valer.</p>}
          {micError && <p className="warn">{micError}</p>}

          {micOn && (
            <div className="tuner-live">
              <div className="tuner-readout">
                <div>
                  <small>Nota ouvida pelo YIN</small>
                  <strong className="tuner-note">
                    {pitchAnalysis ? `${pitchAnalysis.sciName} · ${pitchAnalysis.brName}` : 'Toque o baixo…'}
                  </strong>
                </div>
                {pitchAnalysis && (
                  <span className="mono">
                    {pitchAnalysis.cents > 0 ? `+${pitchAnalysis.cents}` : pitchAnalysis.cents}c · {pitchAnalysis.hz.toFixed(1)} Hz
                  </span>
                )}
              </div>
              <div className="row between wrap" style={{ margin: 0 }}>
                <span className="hint">Amostras captadas neste chorus: <b>{sampleCount}</b></span>
                <button
                  disabled={sampleCount < 4}
                  onClick={gradeNow}
                >
                  Ver Veredito Agora
                </button>
              </div>
            </div>
          )}

          {verdict && (
            <div className={'jazz-verdict ' + (verdict.passed ? 'passed' : 'retry')} role="status">
              <div className="card-head">
                <strong>{verdict.badge}</strong>
                <span className="tag">Nota geral: {verdict.overallPct}%</span>
              </div>
              <p>{verdict.summary}</p>
              {verdict.advice && <p>{verdict.advice}</p>}
              <div className="row wrap">
                <span className="tag">Tempo 1 (acordes): {verdict.chordAccuracyPct}% ({verdict.chordHits}/{verdict.totalChordChanges})</span>
                <span className="tag">Constância de pulso: {verdict.pulseConsistencyPct}%</span>
                {verdict.midBar.length > 0 && (
                  <span className="tag">
                    Trocas no meio do compasso: {verdict.midBar.filter(r => r.hit === 'fundamental' || r.hit === 'acorde').length}/{verdict.midBar.length}
                  </span>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Câmera Local e Gestos de Bandleader (MediaPipe Hands) */}
        <section className="panel">
          <div className="card-head">
            <div>
              <span className="deck-kicker">Degrau 3 · 100% local no navegador</span>
              <h3>Gestos de Bandleader</h3>
            </div>
            <button className={camOn ? 'danger' : ''} onClick={() => void toggleCamera()}>
              {camOn ? '■ Desligar câmera' : '📷 Ativar Câmera (Sinais de Bandleader)'}
            </button>
          </div>
          <p className="hint">
            <b>Punho cerrado levantado:</b> agenda <b>Conversa (Trading Fours 4×4)</b> na virada do próximo compasso. Com o violoncelo nas mãos, use também <code>Espaço</code> ou <code>C</code> (compatível com pedal USB/Bluetooth).
          </p>
          {camError && <p className="warn">{camError}</p>}
          {camStatus && <p className="hint"><i>{camStatus}</i></p>}
          {camOn && (
            <div className="bandleader-preview">
              <video ref={videoRef} muted playsInline width={240} height={180} />
              <span className="tag">Processamento 100% local (sem upload)</span>
            </div>
          )}
        </section>
      </div>

      {/* MIXER DO CLUBE DE JAZZ (INCLUINDO AMBIENTE DE CLUBE E GUIA DE BAIXO MUDO POR PADRÃO) */}
      <section className="panel">
        <div className="card-head">
          <h3>Mesa de Som do Clube</h3>
          <span className="hint">Regule o clima de barzinho e o equilíbrio do quinteto</span>
        </div>
        <div className="mixer">
          {MIX_LABELS.map(ch => {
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
                  onChange={e => updateMix(ch.id, { volume: +e.target.value })}
                />
                <div>
                  <button
                    className={st.mute ? 'danger' : ''}
                    onClick={() => updateMix(ch.id, { mute: !st.mute })}
                  >
                    {st.mute ? 'Mudo' : 'Ativo'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
