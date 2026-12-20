// Palco Ao Vivo · Clube de Jazz & Gospel Pentecostal
// - Motor de 7 canais independentes (Trompete, Trombone, Sax, Teclado, Guitarra, Baixo, Bateria) com HPF permanente
// - Presets ao vivo quantizados na cabeça do próximo compasso
// - Dinâmica "Passa a Bola" (Jazz Trading Fours direcionado + Gospel Spotlight por vamp)
// - Avaliação ao vivo com Microfone YIN e Gestos de Bandleader (MediaPipe local)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GOSPEL_THEMES, JAZZ_THEMES, JazzTheme, themeSegments } from '../data/jazzClub';
import {
  JazzExamVerdict,
  LivePitchSample,
  TRADING_OFF,
  TradingFoursState,
  evaluateJazzExam,
  splitChorusSamples,
} from '../core/jazzValidator';
import { PitchDetection, analyzePitch } from '../core/pitch';
import { barTicks, beatTicks, chordTone, pcOf, spelledName } from '../core/music';
import {
  BAND_CHANNELS,
  BandChannelId,
  BandMixerState,
  BassInstrumentMode,
  CHANNEL_SPECS,
  InstrumentEngineConfig,
  KeysTimbre,
  LeslieSpeed,
  StageStyle,
  dynamicSwingColonRatio,
  writtenPitchLabel,
} from '../core/instrumentEngine';
import {
  BandPresetId,
  QuantizedPresetState,
  presetsForStyle,
} from '../core/arrangementEngine';
import {
  DEFAULT_GOSPEL_SPOTLIGHT_ORDER,
  DEFAULT_JAZZ_TRADING_ORDER,
  GOSPEL_TARGET_LABEL,
  GospelSpotlightTarget,
  PARTICIPANT_LABEL,
  SpotlightState,
  TradingAccompMode,
  TradingParticipant,
} from '../core/spotlightEngine';
import {
  JazzChannelState,
  JazzClubPosition,
  TrumpetTimbre,
  jazzEngine,
} from '../audio/jazzEngine';
import { MicTuner } from '../audio/tuner';
import { BandleaderCamera } from '../audio/handGesture';
import { scrollScoreIntoView } from './scrollToScore';

const SPEEDS = [
  { f: 1, label: '100%' },
  { f: 0.75, label: '75%' },
  { f: 0.5, label: '50%' },
];

const ACCOMP_LABELS: { id: TradingAccompMode; label: string; desc: string }[] = [
  { id: 'open', label: 'Tempo Aberto', desc: 'Cozinha -3 a -6 dB, densidade ≤ 50%' },
  { id: 'stop-time', label: 'Stop-Time', desc: 'Hits curtos no tempo 1' },
  { id: 'break', label: 'Break Total', desc: 'Banda cala nos comp. 1–3' },
];

export function JazzClub() {
  const [stageStyle, setStageStyle] = useState<StageStyle>('jazz');
  const themes = stageStyle === 'gospel' ? GOSPEL_THEMES : JAZZ_THEMES;
  const [themeId, setThemeId] = useState(JAZZ_THEMES[0].id);
  const theme: JazzTheme = useMemo(
    () => themes.find(t => t.id === themeId) ?? themes[0],
    [themes, themeId],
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
  const [customBpm, setCustomBpm] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [bandMixer, setBandMixer] = useState<BandMixerState>(() => jazzEngine.getBandMixer());
  const [instConfig, setInstConfig] = useState<InstrumentEngineConfig>(() => jazzEngine.getInstrumentConfig());
  const [ambience, setAmbience] = useState<JazzChannelState>(() => jazzEngine.getAmbience());
  const [humanPlaysBass, setHumanPlaysBass] = useState<boolean>(() => jazzEngine.getHumanPlaysBass());
  const [presetState, setPresetState] = useState<QuantizedPresetState>(() => jazzEngine.getPresetState());
  const [spotlightState, setSpotlightState] = useState<SpotlightState>(() => jazzEngine.getSpotlightState());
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
  guideOnRef.current = !bandMixer.bass.mute;
  const stageRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef(0);
  const themeRef = useRef(theme);
  themeRef.current = theme;

  const effectiveBpm = Math.max(52, Math.min(220, Math.round((customBpm ?? theme.bpm) * speed)));
  const swingColon = dynamicSwingColonRatio(effectiveBpm);
  const stylePresets = useMemo(() => presetsForStyle(stageStyle), [stageStyle]);

  const syncEngineSnapshot = useCallback(() => {
    setBandMixer({ ...jazzEngine.getBandMixer() });
    setInstConfig({ ...jazzEngine.getInstrumentConfig() });
    setAmbience({ ...jazzEngine.getAmbience() });
    setHumanPlaysBass(jazzEngine.getHumanPlaysBass());
    setPresetState({ ...jazzEngine.getPresetState() });
    setSpotlightState({ ...jazzEngine.getSpotlightState() });
    setTradingState({ ...jazzEngine.getTradingState() });
  }, []);

  useEffect(() => {
    if (playing) jazzEngine.setBpm(effectiveBpm);
  }, [effectiveBpm, playing]);

  // Limpeza completa ao sair da tela + assinatura de mudanças do motor
  useEffect(() => {
    micRef.current = new MicTuner();
    camRef.current = new BandleaderCamera();
    jazzEngine.onStateChange = syncEngineSnapshot;
    return () => {
      clearTimeout(toastTimer.current);
      clearTimeout(camTimer.current);
      jazzEngine.onChorusComplete = null;
      jazzEngine.onStateChange = null;
      jazzEngine.stop();
      micRef.current?.stop();
      camRef.current?.stop();
    };
  }, [syncEngineSnapshot]);

  // Ao completar um chorus com o microfone ligado, fecha automaticamente o veredito da Prova Final!
  useEffect(() => {
    jazzEngine.onChorusComplete = finished => {
      const t = themeRef.current;
      const { done, rest } = splitChorusSamples(
        examSamplesRef.current,
        finished,
        t.bars * barTicks(t.meter),
        beatTicks(t.meter),
      );
      if (done.length >= 6) setVerdict(evaluateJazzExam(t, done));
      examSamplesRef.current = rest;
      setSampleCount(rest.length);
    };
    return () => {
      jazzEngine.onChorusComplete = null;
    };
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
        prev.spotlight.active === p.spotlight.active &&
        prev.spotlight.armed === p.spotlight.armed &&
        prev.spotlight.barInBlock === p.spotlight.barInBlock &&
        prev.spotlight.barsUntilChange === p.spotlight.barsUntilChange &&
        prev.spotlight.jazzParticipant === p.spotlight.jazzParticipant &&
        prev.spotlight.gospelTarget === p.spotlight.gospelTarget &&
        prev.spotlight.pendingGospelTarget === p.spotlight.pendingGospelTarget &&
        prev.presetState.activePresetId === p.presetState.activePresetId &&
        prev.presetState.pendingPresetId === p.presetState.pendingPresetId &&
        prev.lhFallback.active === p.lhFallback.active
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

  const triggerTradingSignal = useCallback(
    (armOnly = false) => {
      if (!jazzEngine.playing) {
        showToast('Inicie a banda primeiro para disparar o Passa a Bola!');
        return;
      }
      if (stageStyle === 'gospel') {
        jazzEngine.passGospelSpotlight();
        syncEngineSnapshot();
        showToast('⚡ Passa a Bola armado para a cabeça do próximo bloco de vamp!');
        return;
      }
      const next = armOnly ? jazzEngine.armTradingFoursNow() : jazzEngine.toggleTradingFours();
      syncEngineSnapshot();
      showToast(
        next.enabled && next.endBar === undefined
          ? '✊ Sinal recebido: Passa a Bola (Trading Fours 4×4) na cabeça do próximo compasso!'
          : 'Passa a Bola encerrado — voltando ao chorus da banda.',
      );
    },
    [showToast, stageStyle, syncEngineSnapshot],
  );

  // Atalho de teclado / pedal USB-Bluetooth: Espaço ou C dispara o sinal de Bandleader
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName ?? '')) return;
      if (e.code === 'KeyC' || (e.code === 'Space' && jazzEngine.playing)) {
        e.preventDefault();
        if (!e.repeat) triggerTradingSignal(false);
      }
    };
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

  function switchStyle(nextStyle: StageStyle) {
    if (nextStyle === stageStyle) return;
    jazzEngine.stop();
    setPlaying(false);
    setStageStyle(nextStyle);
    const list = nextStyle === 'gospel' ? GOSPEL_THEMES : JAZZ_THEMES;
    setThemeId(list[0].id);
    setCustomBpm(null);
    const defPreset: BandPresetId = nextStyle === 'gospel' ? 'gospel-groove' : 'jazz-tutti';
    jazzEngine.armPreset(defPreset);
    syncEngineSnapshot();
  }

  async function togglePlay() {
    if (playing) {
      jazzEngine.stop();
      setPlaying(false);
      syncEngineSnapshot();
      return;
    }
    examSamplesRef.current = [];
    setSampleCount(0);
    setVerdict(null);
    await jazzEngine.start(theme, effectiveBpm, true);
    setPlaying(jazzEngine.playing);
    syncEngineSnapshot();
    scrollScoreIntoView(stageRef.current);
  }

  function selectTheme(id: string) {
    jazzEngine.stop();
    setPlaying(false);
    setVerdict(null);
    examSamplesRef.current = [];
    setSampleCount(0);
    setCustomBpm(null);
    setThemeId(id);
    syncEngineSnapshot();
  }

  function handlePresetClick(presetId: BandPresetId) {
    const next = jazzEngine.armPreset(presetId);
    syncEngineSnapshot();
    if (playing && next.pendingPresetId) {
      showToast(`Preset armado → entra cravado na cabeça do compasso ${next.effectiveBar + 1}!`);
    }
  }

  function toggleParticipantInOrder(p: TradingParticipant) {
    const cur = spotlightState.jazz.order;
    const exists = cur.includes(p);
    let next: TradingParticipant[];
    if (exists) {
      if (cur.length <= 2) return; // mantém pelo menos 2 participantes
      next = cur.filter(x => x !== p);
    } else {
      next = DEFAULT_JAZZ_TRADING_ORDER.filter(x => cur.includes(x) || x === p);
    }
    jazzEngine.setJazzTradingOrder(next);
    syncEngineSnapshot();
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
    const total = theme.bars * barTicks(theme.meter);
    const beat = beatTicks(theme.meter);
    const last = examSamplesRef.current[examSamplesRef.current.length - 1];
    const chorus = Math.max(0, Math.floor(((last?.tick ?? 0) + beat * 0.5) / total));
    const { done } = splitChorusSamples(examSamplesRef.current, chorus, total, beat);
    if (done.length) setVerdict(evaluateJazzExam(theme, done));
    examSamplesRef.current = [];
    setSampleCount(0);
  }

  const currentSeg = segs.find(s => pos.tick >= s.start && pos.tick < s.end) ?? segs[0];
  const nextBarIdx = (pos.bar + 1) % theme.bars;
  const activeRootName = currentSeg ? spelledName(currentSeg.chord.root) : '';
  const activeChordTonesText = currentSeg
    ? currentSeg.chord.degrees.slice(0, 4).map(d => spelledName(chordTone(currentSeg.chord, d))).join(' · ')
    : '';
  const concertRootMidi = currentSeg ? 60 + pcOf(currentSeg.chord.root) : 60;
  const bassMuted = bandMixer.bass.mute;
  const spot = pos.spotlight;
  const jazzTradingOn = tradingState.enabled && tradingState.endBar === undefined;
  const gospelSpotOn = spotlightState.gospel.enabled && spotlightState.gospel.endBar === undefined;

  const pitchAnalysis = useMemo(() => {
    if (!livePitch || !currentSeg) return null;
    const rootPc = pcOf(currentSeg.chord.root);
    const targetMidi = 36 + ((rootPc + 12) % 12);
    return analyzePitch(livePitch.hz, { targetMidi, toleranceCents: 18 });
  }, [livePitch, currentSeg]);

  const bannerClass = spot.active
    ? spot.jazzParticipant === 'student'
      ? 'student-turn'
      : 'band-turn'
    : spot.armed
      ? 'armed-turn'
      : 'normal-turn';

  return (
    <div className="jazz-page">
      <div className="jazz-header">
        <div>
          <p className="kind">Palco Ao Vivo · 7 Canais Independentes</p>
          <h1>{stageStyle === 'gospel' ? 'Palco Gospel / Pentecostal' : 'Clube de Jazz'}</h1>
          <p className="hint">
            Banda independente com HPF por canal, trava anti-lama de tessitura, presets quantizados na cabeça do compasso e dinâmica "Passa a Bola".
          </p>
        </div>

        <div className="seg" role="group" aria-label="Estilo do palco">
          <button className={stageStyle === 'jazz' ? 'active' : ''} onClick={() => switchStyle('jazz')}>
            🎷 Jazz (Clube)
          </button>
          <button className={stageStyle === 'gospel' ? 'active' : ''} onClick={() => switchStyle('gospel')}>
            🔥 Gospel / Pentecostal
          </button>
        </div>
      </div>

      {/* REPERTÓRIO DO ESTILO ATIVO */}
      <div className="row wrap">
        {themes.map(t => (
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

      {/* BARRA DE CONTROLES DO PALCO */}
      <div className="transport jazz-transport">
        <button className={'primary' + (playing ? ' playing' : '')} onClick={() => void togglePlay()}>
          {playing ? '■ Parar banda' : `▶ Tocar no Palco (${effectiveBpm} BPM)`}
        </button>

        <label>
          BPM ({effectiveBpm})
          <input
            type="range"
            min={60}
            max={210}
            step={2}
            aria-label="BPM do palco"
            value={customBpm ?? theme.bpm}
            onChange={e => setCustomBpm(+e.target.value)}
            style={{ width: 110 }}
          />
        </label>

        <label>
          Velocidade
          <select aria-label="Andamento Clube de Jazz" value={speed} onChange={e => setSpeed(+e.target.value)}>
            {SPEEDS.map(s => <option key={s.f} value={s.f}>{s.label}</option>)}
          </select>
        </label>

        {stageStyle === 'jazz' && (
          <span className="tag" title="Curva dinâmica contínua de swing por andamento">
            Swing: {swingColon.toFixed(2)}:1
          </span>
        )}

        <button
          className={!bassMuted ? 'active' : ''}
          onClick={() => jazzEngine.setBandChannel('bass', { mute: !bassMuted, role: bassMuted ? 'COMP' : 'MUTED' })}
        >
          {bassMuted ? 'Ouvir baixo virtual (mudo)' : '✓ Baixo virtual ligado'}
        </button>

        <button
          className={(stageStyle === 'jazz' ? jazzTradingOn : gospelSpotOn) ? 'danger' : 'primary'}
          onClick={() => triggerTradingSignal(false)}
          title="Atalho de teclado / pedal: tecla C ou Barra de Espaço"
        >
          {stageStyle === 'gospel'
            ? '⚡ Passar a Bola (Gospel)'
            : jazzTradingOn
              ? '■ Encerrar Passa a Bola (4×4)'
              : '✊ Passa a Bola (Trading Fours 4×4)'}
        </button>
      </div>

      {signalToast && (
        <div className="jazz-toast" role="status">{signalToast}</div>
      )}

      {/* BOTÕES RÁPIDOS DE COMBINAÇÕES (PRESETS AO VIVO QUANTIZADOS) */}
      <section className="panel band-presets-panel">
        <div className="card-head">
          <div>
            <span className="deck-kicker">ArrangementEngine · Troca quantizada na cabeça do próximo compasso</span>
            <h3>Combinações Rápidas ({stageStyle === 'gospel' ? 'Gospel / Pentecostal' : 'Jazz'})</h3>
          </div>
          {presetState.pendingPresetId && (
            <span className="tag preset-armed-badge">
              ⏳ Armado → comp. {presetState.effectiveBar + 1}
            </span>
          )}
        </div>
        <div className="preset-grid">
          {stylePresets.map(p => {
            const isActive = presetState.activePresetId === p.id;
            const isPending = presetState.pendingPresetId === p.id;
            return (
              <button
                key={p.id}
                className={['preset-btn', isActive ? 'active' : '', isPending ? 'armed' : ''].join(' ')}
                onClick={() => handlePresetClick(p.id)}
              >
                <strong>{p.name}</strong>
                <small>{p.shortDesc}</small>
                {isPending && <em className="preset-pending-tag">entra no próx. compasso</em>}
              </button>
            );
          })}
        </div>
      </section>

      {/* PAINEL "PASSA A BOLA" (SPOTLIGHT ENGINE) */}
      <section className="panel spotlight-panel">
        <div className="card-head">
          <div>
            <span className="deck-kicker">SpotlightEngine · Exclusividade (máx. 1 solo) · Quantizado no comp. 1</span>
            <h3>
              {stageStyle === 'gospel'
                ? 'Passa a Bola — Gospel Spotlight (Vamp)'
                : 'Passa a Bola — Trading Fours Direcionado (4×4)'}
            </h3>
          </div>
          {stageStyle === 'gospel' ? (
            <div className="row" style={{ margin: 0 }}>
              <div className="seg" role="group" aria-label="Tamanho do vamp">
                {([2, 4] as const).map(v => (
                  <button
                    key={v}
                    className={spotlightState.gospel.vampBars === v ? 'active' : ''}
                    onClick={() => jazzEngine.setGospelVampBars(v)}
                  >
                    Vamp {v} comp.
                  </button>
                ))}
              </div>
              {gospelSpotOn && (
                <button className="danger" onClick={() => jazzEngine.stopGospelSpotlight()}>
                  ■ Encerrar Spotlight
                </button>
              )}
            </div>
          ) : (
            <div className="seg" role="group" aria-label="Modo de acompanhamento no solo">
              {ACCOMP_LABELS.map(m => (
                <button
                  key={m.id}
                  className={spotlightState.jazz.accompMode === m.id ? 'active' : ''}
                  title={m.desc}
                  onClick={() => jazzEngine.setJazzAccompMode(m.id)}
                >
                  {m.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {stageStyle === 'jazz' ? (
          <div className="spotlight-order-row">
            <span className="hint">Ordem do rodízio (4 compassos cada):</span>
            <div className="row wrap" style={{ margin: '6px 0 0' }}>
              {DEFAULT_JAZZ_TRADING_ORDER.map(p => {
                const enabled = spotlightState.jazz.order.includes(p);
                const isNow = spot.active && spot.jazzParticipant === p;
                return (
                  <button
                    key={p}
                    className={[enabled ? 'active' : '', isNow ? 'spotlight-now' : ''].join(' ')}
                    onClick={() => toggleParticipantInOrder(p)}
                    title="Clique para incluir ou remover do rodízio"
                  >
                    {isNow ? '★ ' : ''}{PARTICIPANT_LABEL[p]}
                  </button>
                );
              })}
            </div>
            <p className="hint" style={{ marginTop: 6 }}>
              No turno <b>Só Bateria</b>, piano e baixo calam nos compassos 1–3 e fazem chamada no <b>tempo 4 do compasso 4</b> para devolver a cabeça ao Aluno.
            </p>
          </div>
        ) : (
          <div className="gospel-spotlight-controls">
            <div className="row wrap" style={{ margin: '4px 0 8px' }}>
              <button
                className="primary"
                onClick={() => {
                  if (!playing) {
                    showToast('Dê Play primeiro para passar a bola no vamp!');
                    return;
                  }
                  jazzEngine.passGospelSpotlight();
                  syncEngineSnapshot();
                }}
              >
                ⚡ Passar a Bola (Próximo Bloco)
              </button>
              {DEFAULT_GOSPEL_SPOTLIGHT_ORDER.map(t => {
                const isNow = spot.active && spot.gospelTarget === t;
                const isNext = spot.pendingGospelTarget === t;
                return (
                  <button
                    key={t}
                    className={[isNow ? 'active spotlight-now' : '', isNext ? 'armed' : ''].join(' ')}
                    onClick={() => {
                      if (!playing) {
                        showToast('Dê Play primeiro para armar o alvo do Gospel Spotlight!');
                        return;
                      }
                      jazzEngine.passGospelSpotlight(t);
                      syncEngineSnapshot();
                    }}
                  >
                    {isNow ? '🔥 ' : isNext ? '⏳ ' : ''}
                    {GOSPEL_TARGET_LABEL[t]}
                  </button>
                );
              })}
            </div>
            <div className="row wrap" style={{ margin: 0 }}>
              <span className="tag">Energia: {'▮'.repeat(spot.energy)}{'▯'.repeat(5 - spot.energy)} ({spot.energy}/5)</span>
              <span className="tag">Leslie: {spot.leslieSpeed === 'fast' ? '⚡ Rápido' : '〰 Lento'}</span>
            </div>
          </div>
        )}
      </section>

      {/* PALCO AO VIVO (ENQUADRADO AUTOMATICAMENTE AO DAR PLAY) */}
      <section ref={stageRef} className="panel jazz-stage score-anchor">
        <div className={`jazz-banner ${bannerClass}`}>
          <div>
            <small>
              {spot.active || spot.armed
                ? spot.subline
                : `Chorus ${pos.chorus + 1} · ${stageStyle === 'gospel' ? 'Vamp Gospel' : `Soloista: ${pos.soloist === 'trumpet' ? ({ harmon: 'Trompete (Harmon)', cup: 'Trompete (Cup)', open: 'Trompete aberto' })[instConfig.trumpetTimbre] : 'Sax Tenor'}`}`}
            </small>
            <h2>
              {spot.active || spot.armed ? spot.headline : `${theme.title} (${theme.key})`}
            </h2>
          </div>
          <div className="call-beat-dots" aria-hidden="true">
            {[1, 2, 3, 4].map(b => (
              <i key={b} className={playing && pos.beat === b ? 'on' : ''} />
            ))}
          </div>
        </div>

        <div className="now-chords jazz-chords-now">
          <div>
            <small>acorde atual (comp. {pos.bar + 1}/{theme.bars})</small>
            <strong>{currentSeg?.symbol ?? '—'}</strong>
            <span className="hint">Som real (C): <b>{activeRootName}</b> · Acorde: {activeChordTonesText}</span>
          </div>
          <div>
            <small>próximo compasso</small>
            <strong>{barChords[nextBarIdx]}</strong>
          </div>
          <div>
            <small>leitura visual transposta (motor em C)</small>
            <span className="tag">
              Tpt B♭: {writtenPitchLabel(concertRootMidi, 'trumpet')} · Sax B♭: {writtenPitchLabel(concertRootMidi, 'sax')}
            </span>
          </div>
        </div>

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
          <b>Dica do Palco:</b> {theme.tip} · Atalho de pedal/teclado para <b>Passa a Bola</b>: <code>Espaço</code> ou <code>C</code>.
        </p>
      </section>

      {/* MIXER DE 7 CANAIS INDEPENDENTES (+ AMBIENTE DE CLUBE) */}
      <section className="panel">
        <div className="card-head">
          <div>
            <span className="deck-kicker">InstrumentEngine · 7 Canais Independentes · HPF Permanente · Rampas sem clique</span>
            <h3>Mesa de Som da Banda (7 Canais)</h3>
          </div>
          <label className="vocal-check">
            <input
              type="checkbox"
              checked={humanPlaysBass}
              onChange={e => jazzEngine.setHumanPlaysBass(e.target.checked)}
            />
            Estou tocando Baixo / Violoncelo
          </label>
        </div>

        {pos.lhFallback.active && (
          <div className="vocal-caution" role="status" style={{ marginBottom: 12 }}>
            <b>LH_BASS_FALLBACK ativo:</b> baixo virtual mudo sem baixista humano — mão esquerda do Teclado assumiu fundamentais (1) e quintas (3) e o HPF baixou para <b>40 Hz</b>.
          </div>
        )}

        <div className="mixer-7">
          {BAND_CHANNELS.map(id => {
            const spec = CHANNEL_SPECS[id];
            const ch = bandMixer[id];
            const liveRole = spot.active ? spot.roles[id] : ch.mute ? 'MUTED' : ch.role;
            return (
              <div className={'strip-7' + (ch.mute || liveRole === 'MUTED' ? ' muted' : '')} key={id}>
                <div className="strip-7-head">
                  <div>
                    <strong>{spec.name}</strong>
                    <small className="strip-meta">HPF {ch.hpfHz} Hz · {spec.transpositionLabel}</small>
                  </div>
                  <span className={`role-pill role-${liveRole.toLowerCase()}`}>{liveRole}</span>
                </div>

                <div className="strip-7-controls">
                  <label>
                    Vol {Math.round(ch.volume * 100)}%
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.02}
                      aria-label={`Volume ${spec.name}`}
                      value={ch.volume}
                      onChange={e => jazzEngine.setBandChannel(id, { volume: +e.target.value })}
                    />
                  </label>
                  <label>
                    Pan {ch.pan === 0 ? 'C' : ch.pan < 0 ? `L${Math.round(-ch.pan * 100)}` : `R${Math.round(ch.pan * 100)}`}
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.05}
                      aria-label={`Pan ${spec.name}`}
                      value={ch.pan}
                      onChange={e => jazzEngine.setBandChannel(id, { pan: +e.target.value })}
                    />
                  </label>
                </div>

                {/* Controles específicos de cada instrumento */}
                {id === 'trumpet' && (
                  <div className="strip-extra">
                    {(['harmon', 'cup', 'open'] as TrumpetTimbre[]).map(m => (
                      <button
                        key={m}
                        className={instConfig.trumpetTimbre === m ? 'active' : ''}
                        onClick={() => jazzEngine.setTrumpetTimbre(m)}
                      >
                        {m === 'harmon' ? 'Harmon' : m === 'cup' ? 'Cup' : 'Aberto'}
                      </button>
                    ))}
                  </div>
                )}

                {id === 'keys' && (
                  <div className="strip-extra">
                    {(['piano', 'organ', 'epiano'] as KeysTimbre[]).map(k => (
                      <button
                        key={k}
                        className={instConfig.keysTimbre === k ? 'active' : ''}
                        onClick={() => jazzEngine.setKeysTimbre(k)}
                      >
                        {k === 'piano' ? 'Piano' : k === 'organ' ? 'Órgão' : 'E-Piano'}
                      </button>
                    ))}
                    {instConfig.keysTimbre === 'organ' && (
                      <button
                        className={instConfig.leslieSpeed === 'fast' ? 'active' : ''}
                        onClick={() => jazzEngine.setLeslieSpeed((instConfig.leslieSpeed === 'fast' ? 'slow' : 'fast') as LeslieSpeed)}
                      >
                        Leslie: {instConfig.leslieSpeed === 'fast' ? 'Rápido' : 'Lento'}
                      </button>
                    )}
                  </div>
                )}

                {id === 'bass' && (
                  <div className="strip-extra">
                    {(['double-bass', 'cello'] as BassInstrumentMode[]).map(bm => (
                      <button
                        key={bm}
                        className={instConfig.bassMode === bm ? 'active' : ''}
                        onClick={() => jazzEngine.setBassMode(bm)}
                      >
                        {bm === 'double-bass' ? 'Contrabaixo (35 Hz)' : 'Violoncelo (50 Hz)'}
                      </button>
                    ))}
                  </div>
                )}

                <div className="strip-7-actions">
                  <button
                    className={ch.mute ? 'danger' : ''}
                    onClick={() =>
                      jazzEngine.setBandChannel(id, {
                        mute: !ch.mute,
                        role: ch.mute ? (ch.role === 'MUTED' ? 'COMP' : ch.role) : 'MUTED',
                      })
                    }
                  >
                    {ch.mute ? 'Mudo' : 'Ativo'}
                  </button>
                </div>
              </div>
            );
          })}

          {/* Barramento auxiliar: Ambiente de Clube */}
          <div className={'strip-7' + (ambience.mute ? ' muted' : '')}>
            <div className="strip-7-head">
              <div>
                <strong>Ambiente de Clube</strong>
                <small className="strip-meta">HPF 280 Hz · Clima de sala</small>
              </div>
              <span className="role-pill role-background">AUX</span>
            </div>
            <div className="strip-7-controls">
              <label>
                Vol {Math.round(ambience.volume * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  aria-label="Volume Ambiente de Clube"
                  value={ambience.volume}
                  onChange={e => jazzEngine.setAmbience({ volume: +e.target.value })}
                />
              </label>
            </div>
            <div className="strip-7-actions">
              <button
                className={ambience.mute ? 'danger' : ''}
                onClick={() => jazzEngine.setAmbience({ mute: !ambience.mute })}
              >
                {ambience.mute ? 'Mudo' : 'Ativo'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* PROVA FINAL COM MICROFONE (YIN) + GESTOS DE BANDLEADER (CÂMERA LOCAL) */}
      <div className="jazz-tools-grid">
        <section className="panel">
          <div className="card-head">
            <div>
              <span className="deck-kicker">Avaliação em tempo real</span>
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
          {!bassMuted && <p className="warn">Desligue o baixo virtual para a avaliação valer.</p>}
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
                <button disabled={sampleCount < 4} onClick={gradeNow}>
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

        <section className="panel">
          <div className="card-head">
            <div>
              <span className="deck-kicker">100% local no navegador</span>
              <h3>Gestos de Bandleader</h3>
            </div>
            <button className={camOn ? 'danger' : ''} onClick={() => void toggleCamera()}>
              {camOn ? '■ Desligar câmera' : '📷 Ativar Câmera (Sinais de Bandleader)'}
            </button>
          </div>
          <p className="hint">
            <b>Punho cerrado levantado:</b> agenda <b>Passa a Bola</b> na cabeça do próximo compasso/bloco. Com o instrumento nas mãos, use também <code>Espaço</code> ou <code>C</code> (compatível com pedal USB/Bluetooth).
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
    </div>
  );
}
