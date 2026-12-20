// Clube de Jazz — Palco Ao Vivo organizado em 4 Níveis de Controle exclusivos:
//   Nível 1 · Passa a Bola (Automático) — SpotlightEngine (4 ou 8 comp., Tempo Aberto / Stop-Time / Break Total)
//   Nível 2 · Combinações Rápidas — ArrangementEngine (5 presets quantizados) + Mesa de Som
//   Nível 3 · Grade de Compassos & Solos (Manual) — até 64 compassos, autopreenchimento, pop-up de solo e Web MIDI
//   Nível 4 · Piano Roll (Notas Individuais) — preparado para a próxima etapa dedicada
// Barra superior fixa (Play/Tom/BPM/Velocidade) + Mesa de Som recolhível.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { JAZZ_THEMES, JazzTheme, themeSegments } from '../data/jazzClub';
import {
  JazzExamVerdict,
  LivePitchSample,
  TRADING_OFF,
  TradingFoursState,
  evaluateJazzExam,
  splitChorusSamples,
} from '../core/jazzValidator';
import { PitchDetection, analyzePitch } from '../core/pitch';
import { barTicks, beatTicks, chordTone, parseKey, pcOf, prefersFlats, spelledName } from '../core/music';
import {
  BAND_CHANNELS,
  BandMixerState,
  BassInstrumentMode,
  CHANNEL_SPECS,
  InstrumentEngineConfig,
  KeysTimbre,
  LeslieSpeed,
  dynamicSwingColonRatio,
  writtenPitchLabel,
} from '../core/instrumentEngine';
import {
  BandPresetId,
  HumanInstrument,
  QuantizedPresetState,
  presetsForStyle,
} from '../core/arrangementEngine';
import { ConsentStatus, getInstrumentProfile } from '../core/userProfile';
import {
  ALL_TRADING_PARTICIPANTS,
  PARTICIPANT_LABEL,
  SpotlightState,
  TradingAccompMode,
  TradingParticipant,
  moveParticipantInOrder,
} from '../core/spotlightEngine';
import {
  ALL_KEY_ROOTS,
  CONTROL_LEVELS,
  ControlLevel,
  chordEventsToChart,
  cloneAsCustomTheme,
  createBlankCustomTheme,
  deleteCustomJazzTheme,
  formatThemeBannerTitle,
  keyOptionsForTheme,
  loadCustomJazzThemes,
  saveCustomJazzTheme,
  themeToChordEvents,
  transposeJazzTheme,
} from '../core/jazzCustomThemes';
import { detectChordFromMidiNotes } from '../core/midiChordDetect';
import {
  JazzChannelState,
  JazzClubPosition,
  TrumpetTimbre,
  jazzEngine,
} from '../audio/jazzEngine';
import { MidiDeviceInfo, MidiKeyboardInput, isWebMidiSupported } from '../audio/midiInput';
import { MicTuner } from '../audio/tuner';
import { BandleaderCamera } from '../audio/handGesture';
import { JazzClubGrid } from './JazzClubGrid';
import { JazzPianoRoll } from './JazzPianoRoll';
import { JazzRecorder } from './JazzRecorder';
import { JazzClubTour } from './JazzClubTour';
import {
  JAZZ_TOUR_STEPS,
  createInitialTourState,
  markJazzTourSeen,
  reduceJazzTour,
  shouldAutoOpenJazzTour,
  syncJazzTourSeenOnConsentGrant,
} from '../core/jazzTour';
import { clonePianoRollTrackMap, setThemePianoRollChannel } from '../core/pianoRoll';
import {
  applyExportBundleToStorage,
  applyExportMixerToBandMixer,
  buildMixerProfileBundle,
  buildSpotlightExportBundle,
  buildThemeExportBundle,
  loadLatencyOffsetMs,
  loadSavedMixerState,
  loadSavedSpotlightConfig,
  mixerStateToExport,
  parseExportBundle,
  saveSpotlightConfig,
  serializeExportBundle,
  suggestedExportFilename,
} from '../core/exportImport';
import { download } from './store';
import { scrollScoreIntoView } from './scrollToScore';

const SPEEDS = [
  { f: 1, label: '100%' },
  { f: 0.75, label: '75%' },
  { f: 0.5, label: '50%' },
];

const ACCOMP_LABELS: { id: TradingAccompMode; label: string; desc: string }[] = [
  { id: 'open', label: 'Tempo Aberto', desc: 'Cozinha -3 a -6 dB, densidade ≤ 50%' },
  { id: 'stop-time', label: 'Stop-Time', desc: 'Hits curtos no tempo 1' },
  { id: 'break', label: 'Break Total', desc: 'Banda cala na primeira parte do bloco' },
];

const JAZZ_PRESETS = presetsForStyle('jazz');
const LEVEL_KEYS: readonly ControlLevel[] = [1, 2, 3, 4] as const;

export interface JazzClubProps {
  humanInstrument?: HumanInstrument;
  onChangeInstrument?: (inst: HumanInstrument) => void;
  freePractice?: boolean;
  onToggleFreePractice?: (enabled: boolean) => void;
  consentStatus?: ConsentStatus;
  onRequestConsent?: () => void;
}

export function JazzClub({
  humanInstrument = 'cello',
  onChangeInstrument,
  freePractice = false,
  onToggleFreePractice,
  consentStatus = 'undecided',
  onRequestConsent,
}: JazzClubProps = {}) {
  const instrumentProfile = useMemo(() => getInstrumentProfile(humanInstrument), [humanInstrument]);
  const [pulseCount, setPulseCount] = useState(0);
  // Nível de controle ativo (1..4) + Mesa de Som recolhível + Tour Interativo com Spotlight
  const [controlLevel, setControlLevelState] = useState<ControlLevel>(() => jazzEngine.getControlLevel());
  const [mixerOpen, setMixerOpen] = useState(false);
  const [tourState, setTourState] = useState(() =>
    createInitialTourState(shouldAutoOpenJazzTour(consentStatus), JAZZ_TOUR_STEPS.length),
  );
  const tourOpenRef = useRef(tourState.open);
  tourOpenRef.current = tourState.open;

  // Caso o usuário aceite o consentimento local após já ter fechado o tour nesta sessão, persiste a flag
  useEffect(() => {
    syncJazzTourSeenOnConsentGrant(consentStatus);
  }, [consentStatus]);

  const handleOpenTour = useCallback(() => {
    setTourState(prev => reduceJazzTour(prev, { type: 'open', stepIndex: 0 }));
  }, []);

  const handleTourStepChange = useCallback((nextIndex: number) => {
    setTourState(prev => reduceJazzTour(prev, { type: 'goTo', stepIndex: nextIndex }));
  }, []);

  const handleTourFinish = useCallback(() => {
    markJazzTourSeen(consentStatus);
    setTourState(prev => reduceJazzTour(prev, { type: 'finish' }));
  }, [consentStatus]);

  const handleTourSkip = useCallback(() => {
    markJazzTourSeen(consentStatus);
    setTourState(prev => reduceJazzTour(prev, { type: 'skip' }));
  }, [consentStatus]);

  // Temas originais (imutáveis) + Temas personalizados salvos em localStorage
  const [customThemes, setCustomThemes] = useState<JazzTheme[]>(() => loadCustomJazzThemes());
  const [activeTheme, setActiveTheme] = useState<JazzTheme>(() => ({ ...JAZZ_THEMES[0] }));
  const [originalThemeKey, setOriginalThemeKey] = useState<string>(JAZZ_THEMES[0].key);
  const [dirtyEdit, setDirtyEdit] = useState(false);

  // Painéis de Salvar como Personalizado e + Novo Tema
  const [showSaveAs, setShowSaveAs] = useState(false);
  const [saveAsName, setSaveAsName] = useState('');
  const [showNewTheme, setShowNewTheme] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newKey, setNewKey] = useState('C');
  const [newBpm, setNewBpm] = useState(118);
  const [newBars, setNewBars] = useState(12);

  // Grade editável & cursor
  const [cursorTick, setCursorTick] = useState<number | null>(null);

  const segs = useMemo(() => themeSegments(activeTheme), [activeTheme]);
  const barChords = useMemo(() => {
    const barLen = barTicks(activeTheme.meter);
    return Array.from({ length: activeTheme.bars }, (_, b) => {
      const t0 = b * barLen;
      const inBar = segs.filter(s => s.start >= t0 && s.start < t0 + barLen);
      return inBar.length ? inBar.map(s => s.symbol).join(' · ') : (segs[0]?.symbol ?? '');
    });
  }, [activeTheme, segs]);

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

  // Web MIDI API (opcional, fallback silencioso)
  const midiSupported = useMemo(() => isWebMidiSupported(), []);
  const [midiOn, setMidiOn] = useState(false);
  const [midiDevices, setMidiDevices] = useState<MidiDeviceInfo[]>([]);
  const [midiStatus, setMidiStatus] = useState('');
  const [midiCaptureToGrid, setMidiCaptureToGrid] = useState(true);
  const [midiAutoAdvance, setMidiAutoAdvance] = useState(true);
  const [lastMidiChord, setLastMidiChord] = useState<string | null>(null);
  const midiRef = useRef<MidiKeyboardInput | null>(null);
  const midiChordTimer = useRef(0);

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
  const importFileRef = useRef<HTMLInputElement>(null);
  const toastTimer = useRef(0);
  const themeRef = useRef(activeTheme);
  themeRef.current = activeTheme;
  const cursorTickRef = useRef(cursorTick);
  cursorTickRef.current = cursorTick;
  const midiCaptureRef = useRef(midiCaptureToGrid);
  midiCaptureRef.current = midiCaptureToGrid;
  const midiAutoAdvanceRef = useRef(midiAutoAdvance);
  midiAutoAdvanceRef.current = midiAutoAdvance;

  const effectiveBpm = Math.max(52, Math.min(220, Math.round((customBpm ?? activeTheme.bpm) * speed)));
  const swingColon = dynamicSwingColonRatio(effectiveBpm);
  const keyChoices = useMemo(() => keyOptionsForTheme(activeTheme), [activeTheme]);

  const syncEngineSnapshot = useCallback(() => {
    setBandMixer({ ...jazzEngine.getBandMixer() });
    setInstConfig({ ...jazzEngine.getInstrumentConfig() });
    setAmbience({ ...jazzEngine.getAmbience() });
    setHumanPlaysBass(jazzEngine.getHumanPlaysBass());
    setPresetState({ ...jazzEngine.getPresetState() });
    setSpotlightState({ ...jazzEngine.getSpotlightState() });
    setTradingState({ ...jazzEngine.getTradingState() });
    setControlLevelState(jazzEngine.getControlLevel());
  }, []);

  useEffect(() => {
    if (playing) jazzEngine.setBpm(effectiveBpm);
  }, [effectiveBpm, playing]);

  // Aplica HUMAN_TAKEOVER automaticamente quando o perfil de instrumento muda
  useEffect(() => {
    jazzEngine.applyHumanInstrument(humanInstrument);
    syncEngineSnapshot();
  }, [humanInstrument, syncEngineSnapshot]);

  // Carrega fila Passa a Bola e Mixer salvos localmente ao abrir o Clube de Jazz (se houver)
  useEffect(() => {
    const savedSpot = loadSavedSpotlightConfig();
    if (savedSpot) {
      jazzEngine.setJazzTradingOrder(savedSpot.order);
      jazzEngine.setJazzBlockBars(savedSpot.barsPerTurn);
      jazzEngine.setJazzAccompMode(savedSpot.accompMode);
    }
    const savedMix = loadSavedMixerState();
    if (savedMix) {
      const applied = applyExportMixerToBandMixer(jazzEngine.getBandMixer(), savedMix);
      jazzEngine.setBandMixer(applied.mixer);
      if (applied.ambience) jazzEngine.setAmbience(applied.ambience);
    }
    syncEngineSnapshot();
  }, [syncEngineSnapshot]);

  // Limpeza completa ao sair da tela
  useEffect(() => {
    micRef.current = new MicTuner();
    camRef.current = new BandleaderCamera();
    midiRef.current = new MidiKeyboardInput();
    jazzEngine.onStateChange = syncEngineSnapshot;
    return () => {
      clearTimeout(toastTimer.current);
      clearTimeout(camTimer.current);
      clearTimeout(midiChordTimer.current);
      jazzEngine.onChorusComplete = null;
      jazzEngine.onStateChange = null;
      jazzEngine.stop();
      micRef.current?.stop();
      camRef.current?.stop();
      midiRef.current?.disconnect();
    };
  }, [syncEngineSnapshot]);

  // Prova Final YIN ao fechar chorus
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

  // Leitura contínua do relógio único via requestAnimationFrame (zero setInterval paralelo)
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
        prev.spotlight.source === p.spotlight.source &&
        prev.spotlight.barInBlock === p.spotlight.barInBlock &&
        prev.spotlight.barsUntilChange === p.spotlight.barsUntilChange &&
        prev.spotlight.jazzParticipant === p.spotlight.jazzParticipant &&
        prev.spotlight.secondHalfSupport === p.spotlight.secondHalfSupport &&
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

  const selectControlLevel = useCallback(
    (level: ControlLevel) => {
      jazzEngine.setControlLevel(level);
      setControlLevelState(level);
      if (level === 2) setMixerOpen(true);
      syncEngineSnapshot();
    },
    [syncEngineSnapshot],
  );

  const updateActiveTheme = useCallback((next: JazzTheme, markDirty = true) => {
    setActiveTheme(next);
    if (markDirty) setDirtyEdit(true);
    jazzEngine.updateThemeLive(next);
  }, []);

  const triggerTradingSignal = useCallback(
    (armOnly = false) => {
      if (!jazzEngine.playing) {
        showToast('Inicie a banda primeiro para disparar o Passa a Bola!');
        return;
      }
      if (jazzEngine.getControlLevel() !== 1) {
        jazzEngine.setControlLevel(1);
        setControlLevelState(1);
      }
      const next = armOnly ? jazzEngine.armTradingFoursNow() : jazzEngine.toggleTradingFours();
      syncEngineSnapshot();
      const blk = jazzEngine.getSpotlightState().jazz.blockBars;
      showToast(
        next.enabled && next.endBar === undefined
          ? `✊ Sinal recebido: Passa a Bola (${blk} comp.) na cabeça do próximo compasso!`
          : 'Passa a Bola encerrado — voltando ao chorus da banda.',
      );
    },
    [showToast, syncEngineSnapshot],
  );

  // Atalho de teclado / pedal USB-Bluetooth: Espaço ou C dispara Passa a Bola
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (tourOpenRef.current) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName ?? '')) return;
      if (e.code === 'KeyC' || (e.code === 'Space' && jazzEngine.playing)) {
        e.preventDefault();
        if (!e.repeat) triggerTradingSignal(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (tourOpenRef.current) return;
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
      syncEngineSnapshot();
      return;
    }
    examSamplesRef.current = [];
    setSampleCount(0);
    setVerdict(null);
    await jazzEngine.start(activeTheme, effectiveBpm, true);
    setPlaying(jazzEngine.playing);
    syncEngineSnapshot();
    scrollScoreIntoView(stageRef.current);
  }

  function selectTheme(source: JazzTheme) {
    jazzEngine.stop();
    setPlaying(false);
    setVerdict(null);
    examSamplesRef.current = [];
    setSampleCount(0);
    setCustomBpm(null);
    setCursorTick(null);
    setDirtyEdit(false);
    setShowSaveAs(false);
    setOriginalThemeKey(source.key);
    setActiveTheme({
      ...source,
      soloMap: source.soloMap ? { ...source.soloMap } : undefined,
      soloAccompMap: source.soloAccompMap
        ? Object.fromEntries(Object.entries(source.soloAccompMap).map(([k, v]) => [+k, [...v]]))
        : undefined,
      pianoRollNotes: clonePianoRollTrackMap(source.pianoRollNotes),
    });
    syncEngineSnapshot();
  }

  function handleTranspose(targetKey: string) {
    const transposed = transposeJazzTheme(activeTheme, targetKey);
    updateActiveTheme(transposed, true);
    showToast(`Tema transposto para ${transposed.key}!`);
  }

  function handleSaveAsCustom() {
    const saved = cloneAsCustomTheme(activeTheme, saveAsName || `${activeTheme.title} (${activeTheme.key})`, {
      bpm: effectiveBpm,
    });
    const nextList = saveCustomJazzTheme(saved);
    setCustomThemes(nextList);
    setActiveTheme(saved);
    setDirtyEdit(false);
    setShowSaveAs(false);
    setSaveAsName('');
    showToast(`✓ Tema personalizado "${saved.title}" salvo no dispositivo!`);
  }

  function handleOverwriteCustom() {
    if (!activeTheme.custom) return;
    const updated: JazzTheme = { ...activeTheme, bpm: effectiveBpm };
    const nextList = saveCustomJazzTheme(updated);
    setCustomThemes(nextList);
    setActiveTheme(updated);
    setDirtyEdit(false);
    showToast(`✓ Alterações salvas em "${updated.title}".`);
  }

  function handleDeleteCustom(id: string) {
    const nextList = deleteCustomJazzTheme(id);
    setCustomThemes(nextList);
    if (activeTheme.id === id) {
      selectTheme(JAZZ_THEMES[0]);
    }
    showToast('Tema personalizado removido.');
  }

  function handleCreateNewTheme() {
    const blank = createBlankCustomTheme({
      title: newTitle || `Meu Tema em ${newKey}`,
      key: newKey,
      bpm: newBpm,
      bars: newBars,
    });
    const nextList = saveCustomJazzTheme(blank);
    setCustomThemes(nextList);
    selectTheme(blank);
    selectControlLevel(3);
    setCursorTick(0);
    setShowNewTheme(false);
    setNewTitle('');
    showToast(`+ Novo tema "${blank.title}" criado! Clique na grade ou toque no MIDI para preencher.`);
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
      if (cur.length <= 2) return;
      next = cur.filter(x => x !== p);
    } else {
      next = [...cur, p];
    }
    jazzEngine.setJazzTradingOrder(next);
    if (consentStatus !== 'denied') {
      saveSpotlightConfig({
        order: next,
        barsPerTurn: spotlightState.jazz.blockBars,
        accompMode: spotlightState.jazz.accompMode,
      });
    }
    syncEngineSnapshot();
  }

  function reorderParticipant(index: number, delta: -1 | 1) {
    const next = moveParticipantInOrder(spotlightState.jazz.order, index, delta);
    jazzEngine.setJazzTradingOrder(next);
    if (consentStatus !== 'denied') {
      saveSpotlightConfig({
        order: next,
        barsPerTurn: spotlightState.jazz.blockBars,
        accompMode: spotlightState.jazz.accompMode,
      });
    }
    syncEngineSnapshot();
  }

  function handleExportActiveTheme() {
    const bundle = buildThemeExportBundle({ ...activeTheme, bpm: effectiveBpm });
    download(suggestedExportFilename(bundle), serializeExportBundle(bundle), 'application/json');
    showToast(`⬇ Tema "${activeTheme.title}" exportado em .json!`);
  }

  function handleExportSpotlight() {
    const bundle = buildSpotlightExportBundle({
      order: spotlightState.jazz.order,
      barsPerTurn: spotlightState.jazz.blockBars,
      accompMode: spotlightState.jazz.accompMode,
    });
    download(suggestedExportFilename(bundle), serializeExportBundle(bundle), 'application/json');
    showToast('⬇ Fila do Passa a Bola exportada em .json!');
  }

  function handleExportMixerProfile() {
    const bundle = buildMixerProfileBundle(
      mixerStateToExport(bandMixer, ambience),
      {
        instrumentProfile: humanInstrument,
        freePracticeMode: freePractice,
        latencyOffsetMs: loadLatencyOffsetMs(),
      },
    );
    download(suggestedExportFilename(bundle), serializeExportBundle(bundle), 'application/json');
    showToast('⬇ Mixer & Perfil exportados em .json!');
  }

  async function handleImportJsonFile(file: File) {
    try {
      const text = await file.text();
      const parsed = parseExportBundle(text);
      if (!parsed.ok) {
        showToast(`⚠ ${parsed.error}`);
        return;
      }
      const summary = applyExportBundleToStorage(parsed.bundle, {
        consentStatus,
        persistPianoRollToTheme: false,
      });
      setCustomThemes(summary.allCustomThemes);

      if (summary.importedThemes.length > 0) {
        const first = summary.importedThemes[0];
        setOriginalThemeKey(first.key);
        setActiveTheme(first);
        setDirtyEdit(false);
        jazzEngine.updateThemeLive(first);
      }

      if (summary.pianoRollChannel) {
        const pr = summary.pianoRollChannel;
        const nextTheme = setThemePianoRollChannel(themeRef.current, pr.channel, pr.notes);
        updateActiveTheme(nextTheme, true);
      }

      if (summary.spotlightConfig) {
        jazzEngine.setJazzTradingOrder(summary.spotlightConfig.order);
        jazzEngine.setJazzBlockBars(summary.spotlightConfig.barsPerTurn);
        jazzEngine.setJazzAccompMode(summary.spotlightConfig.accompMode);
      }

      if (summary.mixerState) {
        const applied = applyExportMixerToBandMixer(jazzEngine.getBandMixer(), summary.mixerState);
        jazzEngine.setBandMixer(applied.mixer);
        if (applied.ambience) jazzEngine.setAmbience(applied.ambience);
      }

      if (summary.preferences) {
        if (summary.preferences.instrumentProfile) onChangeInstrument?.(summary.preferences.instrumentProfile);
        if (summary.preferences.freePracticeMode !== undefined) onToggleFreePractice?.(summary.preferences.freePracticeMode);
      }

      syncEngineSnapshot();
      const warnSuffix = parsed.warnings.length ? ` (${parsed.warnings[0]})` : '';
      showToast(`${summary.message}${warnSuffix}`);
    } catch {
      showToast('⚠ Não foi possível ler o arquivo .json selecionado.');
    }
  }

  async function toggleMidi() {
    if (!midiRef.current) return;
    if (midiOn) {
      midiRef.current.disconnect();
      setMidiOn(false);
      setMidiDevices([]);
      setMidiStatus('');
      return;
    }
    const res = await midiRef.current.connect({
      onNoteOn: (midi, vel, activeNotes) => {
        void jazzEngine.playLiveMidiNote(midi, vel);
        if (midiCaptureRef.current && cursorTickRef.current !== null && activeNotes.length >= 2) {
          clearTimeout(midiChordTimer.current);
          midiChordTimer.current = window.setTimeout(() => {
            const curTheme = themeRef.current;
            const targetTick = cursorTickRef.current;
            if (targetTick === null) return;
            const detected = detectChordFromMidiNotes(activeNotes, prefersFlats(parseKey(curTheme.key)));
            if (!detected) return;
            setLastMidiChord(detected);
            const evs = themeToChordEvents(curTheme);
            const filtered = evs.filter(e => e.tick !== targetTick);
            const nextChart = chordEventsToChart(
              [...filtered, { tick: targetTick, symbol: detected }],
              curTheme.bars,
              curTheme.meter,
              detected,
            );
            const nextTheme = { ...curTheme, chart: nextChart };
            setActiveTheme(nextTheme);
            setDirtyEdit(true);
            jazzEngine.updateThemeLive(nextTheme);
            if (midiAutoAdvanceRef.current) {
              const barLen = barTicks(curTheme.meter);
              const nextTick = targetTick + barLen;
              setCursorTick(nextTick < curTheme.bars * barLen ? nextTick : 0);
            }
          }, 95);
        }
      },
      onDevicesChange: setMidiDevices,
      onStatus: setMidiStatus,
    });
    setMidiOn(res.ok);
    if (!res.ok) setMidiStatus(res.message);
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
    setPulseCount(0);
    setVerdict(null);
    const ok = await micRef.current.start({
      minHz: instrumentProfile.yinMinHz,
      maxHz: instrumentProfile.yinMaxHz,
      pulseOnly: instrumentProfile.pulseOnly,
      onPulse: info => {
        if (info.onset && jazzEngine.playing) {
          setPulseCount(c => c + 1);
          examSamplesRef.current.push({
            tick: jazzEngine.unrolledTickAt(info.latencySec),
            midi: 36,
            cents: 0,
            onset: true,
            probability: 1,
          });
          setSampleCount(examSamplesRef.current.length);
        }
      },
      onPitch: det => {
        setLivePitch(det);
        if (det && jazzEngine.playing && (!guideOnRef.current || !instrumentProfile.isCelloMode)) {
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
    const total = activeTheme.bars * barTicks(activeTheme.meter);
    const beat = beatTicks(activeTheme.meter);
    const last = examSamplesRef.current[examSamplesRef.current.length - 1];
    const chorus = Math.max(0, Math.floor(((last?.tick ?? 0) + beat * 0.5) / total));
    const { done } = splitChorusSamples(examSamplesRef.current, chorus, total, beat);
    if (done.length) setVerdict(evaluateJazzExam(activeTheme, done));
    examSamplesRef.current = [];
    setSampleCount(0);
  }

  const currentSeg = segs.find(s => pos.tick >= s.start && pos.tick < s.end) ?? segs[0];
  const nextBarIdx = (pos.bar + 1) % activeTheme.bars;
  const activeRootName = currentSeg ? spelledName(currentSeg.chord.root) : '';
  const activeChordTonesText = currentSeg
    ? currentSeg.chord.degrees.slice(0, 4).map(d => spelledName(chordTone(currentSeg.chord, d))).join(' · ')
    : '';
  const concertRootMidi = currentSeg ? 60 + pcOf(currentSeg.chord.root) : 60;
  const bassMuted = bandMixer.bass.mute;
  const spot = pos.spotlight;
  const jazzTradingOn = tradingState.enabled && tradingState.endBar === undefined;
  const levelInfo = CONTROL_LEVELS[controlLevel];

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
      {/* CABEÇALHO + REPERTÓRIO */}
      <div className="jazz-header">
        <div>
          <p className="kind">
            Palco Ao Vivo · 7 Canais Independentes · Perfil: <b>{instrumentProfile.label}</b>
          </p>
          <h1>Clube de Jazz</h1>
          <p className="hint" style={{ margin: '4px 0 0' }}>{instrumentProfile.stageHint}</p>
        </div>
        <div className="row wrap" style={{ margin: 0 }}>
          {JAZZ_THEMES.map(t => (
            <button
              key={t.id}
              className={!activeTheme.custom && t.id === activeTheme.id ? 'active' : ''}
              onClick={() => selectTheme(t)}
            >
              {t.title}
              <small>{t.bars} comp. · {t.key} · {t.bpm} BPM</small>
            </button>
          ))}
          {customThemes.map(t => (
            <span key={t.id} className="custom-theme-chip">
              <button
                className={activeTheme.id === t.id ? 'active' : ''}
                onClick={() => selectTheme(t)}
              >
                ★ {t.title}
                <small>{t.bars} comp. · {t.key} · {t.bpm} BPM</small>
              </button>
              <button
                className="chip-del"
                title={`Apagar "${t.title}"`}
                aria-label={`Apagar tema ${t.title}`}
                onClick={() => handleDeleteCustom(t.id)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      </div>

      {/* BARRA SUPERIOR FIXA E LIMPA (PLAY, TOM, BPM, VELOCIDADE, SWING, BAIXO, DICA/TOUR) */}
      <div className="transport jazz-transport jazz-sticky-bar" data-tour="transport">
        <button className={'primary' + (playing ? ' playing' : '')} onClick={() => void togglePlay()}>
          {playing ? '■ Parar' : `▶ Tocar (${effectiveBpm} BPM)`}
        </button>

        <label>
          Tom
          <select
            aria-label="Mudar tom do tema"
            value={activeTheme.key}
            onChange={e => handleTranspose(e.target.value)}
          >
            {keyChoices.map(k => <option key={k} value={k}>{k}</option>)}
          </select>
        </label>

        <label>
          BPM ({effectiveBpm})
          <input
            type="range"
            min={60}
            max={210}
            step={2}
            aria-label="BPM do palco"
            value={customBpm ?? activeTheme.bpm}
            onChange={e => setCustomBpm(+e.target.value)}
            style={{ width: 105 }}
          />
        </label>

        <label>
          Velocidade
          <select aria-label="Andamento Clube de Jazz" value={speed} onChange={e => setSpeed(+e.target.value)}>
            {SPEEDS.map(s => <option key={s.f} value={s.f}>{s.label}</option>)}
          </select>
        </label>

        <span className="tag" title="Curva dinâmica contínua de swing por andamento">
          Swing {swingColon.toFixed(2)}:1
        </span>

        <button
          className={!bassMuted ? 'active' : ''}
          onClick={() => jazzEngine.setBandChannel('bass', { mute: !bassMuted, role: bassMuted ? 'COMP' : 'MUTED' })}
        >
          {bassMuted ? 'Baixo: mudo' : '✓ Baixo ligado'}
        </button>

        {controlLevel === 1 && (
          <button
            className={jazzTradingOn ? 'danger' : 'primary'}
            onClick={() => triggerTradingSignal(false)}
            title="Atalho de teclado / pedal: tecla C ou Barra de Espaço"
          >
            {jazzTradingOn
              ? `■ Encerrar Passa a Bola (${spotlightState.jazz.blockBars}c)`
              : `✊ Passa a Bola (${spotlightState.jazz.blockBars}c)`}
          </button>
        )}

        <button
          type="button"
          className="jazz-tour-trigger"
          onClick={handleOpenTour}
          title="Abrir guia interativo passo a passo do Clube de Jazz"
          aria-label="Abrir dica e tour interativo do Clube de Jazz"
        >
          ? Dica / Tour
        </button>
      </div>

      {signalToast && (
        <div className="jazz-toast" role="status">{signalToast}</div>
      )}
      <input
        ref={importFileRef}
        type="file"
        accept=".json,application/json"
        style={{ display: 'none' }}
        onChange={e => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void handleImportJsonFile(f);
        }}
      />

      {/* SELETOR DE 4 NÍVEIS DE CONTROLE (EXCLUSIVOS, SEM CONFLITO VISUAL) */}
      <div className="level-tabs" role="tablist" aria-label="Níveis de Controle do Clube de Jazz">
        {LEVEL_KEYS.map(lvl => {
          const info = CONTROL_LEVELS[lvl];
          const isSelected = controlLevel === lvl;
          return (
            <button
              key={lvl}
              role="tab"
              aria-selected={isSelected}
              data-tour={`level-${lvl}`}
              className={'level-tab' + (isSelected ? ' active' : '')}
              onClick={() => selectControlLevel(lvl)}
            >
              <strong>{info.shortTitle}</strong>
              <small>{lvl === 4 ? 'Notas' : info.authority === 'trading' ? 'Automático' : info.authority === 'preset' ? 'Presets' : 'Manual'}</small>
            </button>
          );
        })}
      </div>

      {/* PALCO AO VIVO (BANNER + ACORDES ATUAIS + PAINEL DO NÍVEL SELECIONADO) */}
      <section ref={stageRef} className="panel jazz-stage score-anchor">
        <div className={`jazz-banner ${bannerClass}`}>
          <div>
            <small>
              {spot.active || spot.armed
                ? spot.subline
                : controlLevel === 2
                  ? `Nível 2 · Combinações Rápidas · Só você sola (banda 100% em acompanhamento) · Chorus ${pos.chorus + 1}`
                  : `${levelInfo.title} · Chorus ${pos.chorus + 1} · Soloista: ${pos.soloist === 'trumpet' ? ({ harmon: 'Trompete (Harmon)', cup: 'Trompete (Cup)', open: 'Trompete aberto' })[instConfig.trumpetTimbre] : 'Sax Tenor'}`}
            </small>
            <h2>
              {spot.active || spot.armed ? spot.headline : formatThemeBannerTitle(activeTheme, originalThemeKey)}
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
            <small>acorde atual (comp. {pos.bar + 1}/{activeTheme.bars})</small>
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

        {/* ============================================================== */}
        {/* NÍVEL 1 · PASSA A BOLA (AUTOMÁTICO)                            */}
        {/* ============================================================== */}
        {controlLevel === 1 && (
          <div className="level-panel">
            <div className="card-head">
              <div>
                <span className="deck-kicker">Nível 1 · SpotlightEngine Automático</span>
                <h3>Passa a Bola — Revezamento da Banda</h3>
              </div>
              <div className="row wrap" style={{ margin: 0 }}>
                <div className="seg" role="group" aria-label="Duração do turno">
                  {([4, 8] as const).map(n => (
                    <button
                      key={n}
                      className={spotlightState.jazz.blockBars === n ? 'active' : ''}
                      onClick={() => {
                        jazzEngine.setJazzBlockBars(n);
                        if (consentStatus !== 'denied') {
                          saveSpotlightConfig({
                            order: spotlightState.jazz.order,
                            barsPerTurn: n,
                            accompMode: spotlightState.jazz.accompMode,
                          });
                        }
                      }}
                    >
                      {n} compassos
                    </button>
                  ))}
                </div>
                <div className="seg" role="group" aria-label="Modo de acompanhamento no solo">
                  {ACCOMP_LABELS.map(m => (
                    <button
                      key={m.id}
                      className={spotlightState.jazz.accompMode === m.id ? 'active' : ''}
                      title={m.desc}
                      onClick={() => {
                        jazzEngine.setJazzAccompMode(m.id);
                        if (consentStatus !== 'denied') {
                          saveSpotlightConfig({
                            order: spotlightState.jazz.order,
                            barsPerTurn: spotlightState.jazz.blockBars,
                            accompMode: m.id,
                          });
                        }
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <button title="Exportar fila e configuração do Passa a Bola em .json" onClick={handleExportSpotlight}>
                  ⬇ Exportar fila (.json)
                </button>
                <button title="Importar arquivo .json do Groove Lab" onClick={() => importFileRef.current?.click()}>
                  ⬆ Importar (.json)
                </button>
              </div>
            </div>

            <p className="hint accomp-legend">
              <b>Tempo Aberto:</b> cozinha suave (-3 a -6 dB) · <b>Stop-Time:</b> hits curtos só no tempo 1 · <b>Break Total:</b> banda cala na primeira parte do solo.
            </p>

            <div className="spotlight-queue">
              <span className="hint">Fila do rodízio ({spotlightState.jazz.blockBars} comp. cada):</span>
              <div className="row wrap" style={{ margin: '6px 0 10px' }}>
                {spotlightState.jazz.order.map((p, idx) => {
                  const isNow = spot.active && spot.source === 'trading' && spot.jazzParticipant === p;
                  return (
                    <span key={`${p}-${idx}`} className={'queue-pill' + (isNow ? ' spotlight-now' : '')}>
                      <button
                        className="queue-move"
                        disabled={idx === 0}
                        title="Mover para antes"
                        aria-label={`Mover ${PARTICIPANT_LABEL[p]} para esquerda`}
                        onClick={() => reorderParticipant(idx, -1)}
                      >
                        ←
                      </button>
                      <b>{idx + 1}. {PARTICIPANT_LABEL[p]}</b>
                      <button
                        className="queue-move"
                        disabled={idx === spotlightState.jazz.order.length - 1}
                        title="Mover para depois"
                        aria-label={`Mover ${PARTICIPANT_LABEL[p]} para direita`}
                        onClick={() => reorderParticipant(idx, 1)}
                      >
                        →
                      </button>
                      <button
                        className="queue-move"
                        disabled={spotlightState.jazz.order.length <= 2}
                        title="Remover da fila"
                        aria-label={`Remover ${PARTICIPANT_LABEL[p]} da fila`}
                        onClick={() => toggleParticipantInOrder(p)}
                      >
                        ×
                      </button>
                    </span>
                  );
                })}
              </div>

              <div className="row wrap" style={{ margin: 0 }}>
                <span className="hint">Incluir na fila:</span>
                {ALL_TRADING_PARTICIPANTS.filter(p => !spotlightState.jazz.order.includes(p)).map(p => (
                  <button key={p} onClick={() => toggleParticipantInOrder(p)}>
                    + {PARTICIPANT_LABEL[p]}
                  </button>
                ))}
              </div>
            </div>

            {/* Grade compacta só de leitura no Nível 1 para acompanhar a forma */}
            <div className="jazz-chart-grid" style={{ marginTop: 12 }}>
              {barChords.map((sym, b) => (
                <div key={b} className={'jazz-bar-cell' + (playing && pos.bar === b ? ' now' : '')}>
                  <span className="jazz-bar-num">{b + 1}</span>
                  <b>{sym}</b>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ============================================================== */}
        {/* NÍVEL 2 · COMBINAÇÕES RÁPIDAS (SÓ O USUÁRIO SOLA)              */}
        {/* ============================================================== */}
        {controlLevel === 2 && (
          <div className="level-panel">
            <div className="card-head">
              <div>
                <span className="deck-kicker">Nível 2 · Só você sola · SpotlightEngine desligado · Sem auto-mute forçado</span>
                <h3>Combinações Rápidas (Acompanhamento Gradativo)</h3>
              </div>
              {presetState.pendingPresetId && (
                <span className="tag preset-armed-badge">
                  ⏳ Armado → comp. {presetState.effectiveBar + 1}
                </span>
              )}
            </div>
            <p className="hint" style={{ marginBottom: 10 }}>
              Todos os instrumentos ativos tocam exclusivamente como acompanhamento (<code>COMP</code> / <code>BACKGROUND</code>). Escolha a formação gradativa abaixo e ajuste qualquer canal livremente na Mesa de Som.
            </p>
            <div className="preset-grid">
              {JAZZ_PRESETS.map(p => {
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
          </div>
        )}

        {/* ============================================================== */}
        {/* NÍVEL 3 · GRADE DE COMPASSOS & SOLOS (MANUAL, ATÉ 64 COMP.)    */}
        {/* ============================================================== */}
        {controlLevel === 3 && (
          <div className="level-panel">
            <div className="card-head">
              <div>
                <span className="deck-kicker">Nível 3 · Edição Manual (até 64 compassos)</span>
                <h3>Grade de Compassos &amp; Mapa de Solos</h3>
              </div>
              <div className="row wrap" style={{ margin: 0 }}>
                <button
                  className={showNewTheme ? 'active' : 'primary'}
                  onClick={() => {
                    setShowNewTheme(v => !v);
                    setShowSaveAs(false);
                  }}
                >
                  + Novo Tema
                </button>
                <button
                  className={showSaveAs ? 'active' : ''}
                  onClick={() => {
                    setSaveAsName(`${activeTheme.title} (${activeTheme.key})`);
                    setShowSaveAs(v => !v);
                    setShowNewTheme(false);
                  }}
                >
                  Salvar como personalizado
                </button>
                {activeTheme.custom && dirtyEdit && (
                  <button className="primary" onClick={handleOverwriteCustom}>
                    ✓ Atualizar salvo
                  </button>
                )}
                <button title="Exportar este tema (acordes, mapa de solos e Piano Roll) em .json" onClick={handleExportActiveTheme}>
                  ⬇ Exportar tema (.json)
                </button>
                <button title="Importar tema ou pacote .json do Groove Lab" onClick={() => importFileRef.current?.click()}>
                  ⬆ Importar (.json)
                </button>
                {midiSupported && (
                  <button className={midiOn ? 'active' : ''} onClick={() => void toggleMidi()}>
                    {midiOn ? `🎹 MIDI (${midiDevices.length})` : '🎹 Conectar Teclado MIDI'}
                  </button>
                )}
              </div>
            </div>

            {showNewTheme && (
              <div className="panel" style={{ marginBottom: 10 }}>
                <div className="card-head">
                  <h4>+ Novo Tema Personalizado</h4>
                  <button onClick={() => setShowNewTheme(false)}>Cancelar</button>
                </div>
                <div className="row wrap">
                  <label>
                    Nome do tema
                    <input
                      value={newTitle}
                      onChange={e => setNewTitle(e.target.value)}
                      placeholder="Ex.: Blues em Bb com solo de Baixo"
                    />
                  </label>
                  <label>
                    Tom
                    <select value={newKey} onChange={e => setNewKey(e.target.value)}>
                      {ALL_KEY_ROOTS.map(r => <option key={r} value={r}>{r}</option>)}
                      {ALL_KEY_ROOTS.map(r => <option key={`${r}m`} value={`${r}m`}>{r}m</option>)}
                    </select>
                  </label>
                  <label>
                    BPM
                    <input
                      type="number"
                      min={52}
                      max={220}
                      value={newBpm}
                      onChange={e => setNewBpm(+e.target.value || 116)}
                      style={{ width: 82 }}
                    />
                  </label>
                  <label>
                    Compassos
                    <select value={newBars} onChange={e => setNewBars(+e.target.value)}>
                      {[8, 12, 16, 24, 32, 48, 64].map(n => <option key={n} value={n}>{n} compassos</option>)}
                    </select>
                  </label>
                  <button className="primary" onClick={handleCreateNewTheme}>Criar Tema</button>
                </div>
              </div>
            )}

            {showSaveAs && (
              <div className="panel" style={{ marginBottom: 10 }}>
                <div className="card-head">
                  <h4>Salvar Cópia Personalizada (preserva o tema original)</h4>
                  <button onClick={() => setShowSaveAs(false)}>Cancelar</button>
                </div>
                <div className="row wrap">
                  <input
                    value={saveAsName}
                    onChange={e => setSaveAsName(e.target.value)}
                    placeholder="Nome do tema personalizado"
                    style={{ minWidth: 260 }}
                  />
                  <button className="primary" onClick={handleSaveAsCustom}>Salvar no dispositivo</button>
                </div>
              </div>
            )}

            {(midiOn || midiStatus) && (
              <div className="panel midi-strip" style={{ marginBottom: 10 }}>
                <div className="row wrap between" style={{ margin: 0 }}>
                  <div>
                    <strong>🎹 Teclado MIDI USB</strong>
                    <span className="hint" style={{ marginLeft: 10 }}>{midiStatus}</span>
                  </div>
                  {midiOn && (
                    <div className="row wrap" style={{ margin: 0 }}>
                      <label className="vocal-check">
                        <input
                          type="checkbox"
                          checked={midiCaptureToGrid}
                          onChange={e => setMidiCaptureToGrid(e.target.checked)}
                        />
                        Capturar acordes na célula selecionada
                      </label>
                      <label className="vocal-check">
                        <input
                          type="checkbox"
                          checked={midiAutoAdvance}
                          onChange={e => setMidiAutoAdvance(e.target.checked)}
                        />
                        Avançar compasso
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}

            <JazzClubGrid
              theme={activeTheme}
              onChangeTheme={next => updateActiveTheme(next, true)}
              verdict={verdict}
              cursorTick={cursorTick}
              onCursorChange={setCursorTick}
              midiCaptureActive={midiOn && midiCaptureToGrid}
              lastMidiChord={lastMidiChord}
            />
          </div>
        )}

        {/* ============================================================== */}
        {/* NÍVEL 4 · PIANO ROLL INTERATIVO (ESTILO FL STUDIO)             */}
        {/* ============================================================== */}
        {controlLevel === 4 && (
          <>
            {showSaveAs && (
              <div className="panel" style={{ marginBottom: 10 }}>
                <div className="card-head">
                  <h4>Salvar Cópia Personalizada (preserva o tema original e salva suas notas do Piano Roll)</h4>
                  <button onClick={() => setShowSaveAs(false)}>Cancelar</button>
                </div>
                <div className="row wrap">
                  <input
                    value={saveAsName}
                    onChange={e => setSaveAsName(e.target.value)}
                    placeholder="Nome do tema personalizado"
                    style={{ minWidth: 260 }}
                  />
                  <button className="primary" onClick={handleSaveAsCustom}>Salvar no dispositivo</button>
                </div>
              </div>
            )}
            <JazzPianoRoll
              theme={activeTheme}
              onChangeTheme={next => updateActiveTheme(next, true)}
              playing={playing}
              bandMixer={bandMixer}
              onToggleChannelMute={ch => {
                const cur = bandMixer[ch];
                jazzEngine.setBandChannel(ch, {
                  mute: !cur.mute,
                  role: cur.mute ? (cur.role === 'MUTED' ? 'COMP' : cur.role) : 'MUTED',
                });
              }}
              dirtyEdit={dirtyEdit}
              onOverwriteCustom={handleOverwriteCustom}
              onImportJsonFile={file => void handleImportJsonFile(file)}
              onRequestSaveAs={() => {
                setSaveAsName(`${activeTheme.title} (${activeTheme.key})`);
                setShowSaveAs(v => !v);
                setShowNewTheme(false);
              }}
            />
          </>
        )}

        <p className="hint" style={{ marginTop: 12 }}>
          <b>Dica do Clube:</b> {activeTheme.tip} · Atalho de pedal ou teclado para <b>Passa a Bola</b>: <code>Espaço</code> ou <code>C</code>.
        </p>
      </section>

      {/* MESA DE SOM RECOLHÍVEL (7 CANAIS INDEPENDENTES + AMBIENTE) */}
      <section className="panel mixer-collapsible" data-tour="mixer">
        <div className="card-head">
          <div>
            <span className="deck-kicker">InstrumentEngine · 7 Canais Independentes · HPF Permanente · Rampas sem clique</span>
            <h3>Mesa de Som da Banda (7 Canais)</h3>
          </div>
          <div className="row wrap" style={{ margin: 0 }}>
            <label className="vocal-check">
              <input
                type="checkbox"
                checked={humanPlaysBass}
                onChange={e => jazzEngine.setHumanPlaysBass(e.target.checked)}
              />
              Estou tocando Baixo / Violoncelo
            </label>
            <button title="Exportar volumes, mute, pan e perfil atual em .json" onClick={handleExportMixerProfile}>
              ⬇ Exportar Mixer (.json)
            </button>
            <button onClick={() => setMixerOpen(v => !v)}>
              {mixerOpen ? '▲ Recolher Mesa' : '▼ Abrir Mesa de Som'}
            </button>
          </div>
        </div>

        {pos.lhFallback.active && (
          <div className="vocal-caution" role="status" style={{ marginTop: 8 }}>
            <b>LH_BASS_FALLBACK ativo:</b> baixo virtual mudo sem baixista humano — mão esquerda do Teclado assumiu fundamentais (1) e quintas (3) e o HPF baixou para <b>40 Hz</b>.
          </div>
        )}

        {mixerOpen && (
          <div className="mixer-7" style={{ marginTop: 12 }}>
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
                          onClick={() =>
                            jazzEngine.setLeslieSpeed((instConfig.leslieSpeed === 'fast' ? 'slow' : 'fast') as LeslieSpeed)
                          }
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
        )}
      </section>

      {/* GRAVADOR SINCRONIZADO + EXPORTAÇÃO WAV MIX & STEMS (MARCO 2) */}
      <JazzRecorder
        themeTitle={activeTheme.title}
        themeKey={activeTheme.key}
        bpm={effectiveBpm}
        bandPlaying={playing}
        humanInstrument={humanInstrument}
        consentStatus={consentStatus}
        onRequestConsent={onRequestConsent}
      />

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
                  <small>
                    {instrumentProfile.pulseOnly
                      ? 'Detector de Pulso (Bateria)'
                      : `Nota ouvida pelo YIN (${instrumentProfile.label}: ${instrumentProfile.yinMinHz}–${instrumentProfile.yinMaxHz} Hz)`}
                  </small>
                  <strong className="tuner-note">
                    {instrumentProfile.pulseOnly
                      ? `${pulseCount} ataques detectados`
                      : pitchAnalysis
                        ? `${pitchAnalysis.sciName} · ${pitchAnalysis.brName}`
                        : `Toque ${instrumentProfile.shortLabel}…`}
                  </strong>
                </div>
                {!instrumentProfile.pulseOnly && pitchAnalysis && (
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
            <b>Punho cerrado levantado:</b> agenda <b>Passa a Bola</b> na cabeça do próximo compasso. Com o instrumento nas mãos, use também <code>Espaço</code> ou <code>C</code> (compatível com pedal USB/Bluetooth).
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

      {/* TOUR INTERATIVO COM SPOTLIGHT (PRIMEIRA VISITA + BOTÃO ? DICA / TOUR) */}
      <JazzClubTour
        open={tourState.open}
        stepIndex={tourState.stepIndex}
        onStepChange={handleTourStepChange}
        onFinish={handleTourFinish}
        onSkip={handleTourSkip}
      />
    </div>
  );
}
