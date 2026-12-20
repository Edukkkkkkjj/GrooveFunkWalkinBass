// Marco 2: Gravador Sincronizado do Clube de Jazz + Painel Pós-Gravação + IndexedDB + Exportação WAV (Mix e Stems)
import { useEffect, useRef, useState } from 'react';
import type { HumanInstrument } from '../core/arrangementEngine';
import { ConsentStatus, canAutoSaveLocally, getInstrumentProfile } from '../core/userProfile';
import {
  LATENCY_MAX_MS,
  LATENCY_MIN_MS,
  alignUserStemToBand,
  clampLatencyMs,
  encodeWav16,
  mixBandAndUserStems,
} from '../core/recordingMath';
import {
  RecordedTake,
  deleteRecordedTake,
  listRecordedTakes,
  renameRecordedTake,
  saveRecordedTake,
} from '../audio/recordingsDb';
import { SyncSessionRecorder, TakePlaybackPlayer } from '../audio/sessionRecorder';
import { jazzEngine } from '../audio/jazzEngine';
import { loadLatencyOffsetMs, saveLatencyOffsetMs } from '../core/exportImport';
import { download } from './store';

interface Props {
  themeTitle: string;
  themeKey: string;
  bpm: number;
  bandPlaying: boolean;
  humanInstrument: HumanInstrument;
  consentStatus: ConsentStatus;
  onRequestConsent?: () => void;
}

function safeFilename(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'sessao-groove-lab';
}

export function JazzRecorder({
  themeTitle,
  themeKey,
  bpm,
  bandPlaying,
  humanInstrument,
  consentStatus,
  onRequestConsent,
}: Props) {
  const [recording, setRecording] = useState(false);
  const [recError, setRecError] = useState('');
  const [autoLatencyInfo, setAutoLatencyInfo] = useState(0);
  const [activeTake, setActiveTake] = useState<RecordedTake | null>(null);
  const [savedTakes, setSavedTakes] = useState<RecordedTake[]>([]);
  const [takePlaying, setTakePlaying] = useState(false);

  // Controles do painel pós-gravação
  const [bandVol, setBandVol] = useState(0.8);
  const [userVol, setUserVol] = useState(0.95);
  const [manualLatencyMs, setManualLatencyMs] = useState(() => loadLatencyOffsetMs());
  const [renameText, setRenameText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const recorderRef = useRef<SyncSessionRecorder | null>(null);
  const playerRef = useRef<TakePlaybackPlayer | null>(null);

  useEffect(() => {
    recorderRef.current = new SyncSessionRecorder();
    playerRef.current = new TakePlaybackPlayer();
    void listRecordedTakes().then(setSavedTakes);
    return () => {
      recorderRef.current?.abort();
      playerRef.current?.dispose();
    };
  }, []);

  useEffect(() => {
    playerRef.current?.setVolumes(bandVol, userVol);
  }, [bandVol, userVol]);

  async function toggleRecord() {
    if (!recorderRef.current) return;
    setRecError('');
    setStatusMsg('');

    if (recording) {
      const take = recorderRef.current.stop();
      setRecording(false);
      if (!take) return;

      setActiveTake(take);
      setBandVol(take.bandVolume);
      setUserVol(take.userVolume);
      setManualLatencyMs(take.manualLatencyMs);
      setRenameText(take.name);

      if (canAutoSaveLocally(consentStatus)) {
        try {
          await saveRecordedTake(take);
          const updated = await listRecordedTakes();
          setSavedTakes(updated);
          setActiveTake({ ...take, savedLocally: true });
          setStatusMsg('✓ Take salvo automaticamente no IndexedDB deste dispositivo.');
        } catch {
          setStatusMsg('Take gravado na sessão (IndexedDB indisponível).');
        }
      } else {
        setStatusMsg('Take gravado na sessão (salvamento automático desativado — clique em "Salvar no dispositivo" se quiser guardar).');
      }
      return;
    }

    playerRef.current?.stop();
    setTakePlaying(false);
    try {
      const { ctx, bandMaster } = await jazzEngine.getRecordingTap();
      const res = await recorderRef.current.start({
        ctx,
        bandMaster,
        themeTitle,
        key: themeKey,
        bpm,
        instrument: humanInstrument,
      });
      if (!res.ok) {
        setRecError(res.error ?? 'Não foi possível iniciar a gravação.');
        return;
      }
      setAutoLatencyInfo(res.autoLatencyMs);
      setRecording(true);
    } catch {
      setRecError('Falha ao inicializar o áudio para gravação.');
    }
  }

  async function togglePlayback() {
    if (!activeTake || !playerRef.current) return;
    if (takePlaying) {
      playerRef.current.stop();
      setTakePlaying(false);
      return;
    }
    setTakePlaying(true);
    await playerRef.current.play(activeTake, {
      bandVolume: bandVol,
      userVolume: userVol,
      manualLatencyMs,
      onEnded: () => setTakePlaying(false),
    });
  }

  async function handleSaveOrRename() {
    if (!activeTake) return;
    const updatedTake: RecordedTake = {
      ...activeTake,
      name: renameText.trim() || activeTake.name,
      bandVolume: bandVol,
      userVolume: userVol,
      manualLatencyMs: clampLatencyMs(manualLatencyMs),
      savedLocally: true,
    };
    // Salvar manualmente UM take específico NÃO altera o consentimento global (se estiver `denied`, continua `denied`!)
    void onRequestConsent;
    try {
      if (activeTake.savedLocally) {
        await renameRecordedTake(activeTake.id, updatedTake.name);
      }
      await saveRecordedTake(updatedTake);
      setActiveTake(updatedTake);
      setSavedTakes(await listRecordedTakes());
      setStatusMsg(
        canAutoSaveLocally(consentStatus)
          ? `✓ "${updatedTake.name}" salvo localmente no IndexedDB.`
          : `✓ Somente "${updatedTake.name}" foi salvo localmente no IndexedDB (salvamento automático continua desativado).`,
      );
    } catch {
      setRecError('Não foi possível salvar no IndexedDB deste navegador.');
    }
  }

  async function handleDeleteTake(id: string) {
    playerRef.current?.stop();
    setTakePlaying(false);
    try {
      await deleteRecordedTake(id);
      setSavedTakes(await listRecordedTakes());
    } catch { /* ok */ }
    if (activeTake?.id === id) {
      setActiveTake(null);
    }
    setStatusMsg('Gravação removida do dispositivo.');
  }

  function loadTakeIntoDeck(take: RecordedTake) {
    playerRef.current?.stop();
    setTakePlaying(false);
    setActiveTake(take);
    setBandVol(take.bandVolume);
    setUserVol(take.userVolume);
    setManualLatencyMs(take.manualLatencyMs);
    setRenameText(take.name);
    setStatusMsg('');
  }

  function exportWav(kind: 'mix' | 'user' | 'band') {
    if (!activeTake) return;
    const baseName = safeFilename(renameText || activeTake.name);
    const totalLatency = activeTake.autoLatencyMs + clampLatencyMs(manualLatencyMs);

    if (kind === 'mix') {
      const mixed = mixBandAndUserStems(activeTake.bandPcm, activeTake.userPcm, {
        bandGain: bandVol,
        userGain: userVol,
        latencyMs: totalLatency,
        sampleRate: activeTake.sampleRate,
      });
      download(`${baseName}-mix.wav`, encodeWav16(mixed, activeTake.sampleRate), 'audio/wav');
      setStatusMsg('✓ Mix Completo (WAV) exportado!');
    } else if (kind === 'user') {
      const len = Math.max(activeTake.bandPcm.length, activeTake.userPcm.length);
      const aligned = alignUserStemToBand(activeTake.userPcm, len, activeTake.sampleRate, totalLatency);
      download(`${baseName}-seu-instrumento.wav`, encodeWav16(aligned, activeTake.sampleRate), 'audio/wav');
      setStatusMsg('✓ Stem do Seu Instrumento (WAV) exportado!');
    } else {
      download(`${baseName}-banda.wav`, encodeWav16(activeTake.bandPcm, activeTake.sampleRate), 'audio/wav');
      setStatusMsg('✓ Stem da Banda (WAV) exportado!');
    }
  }

  const profile = getInstrumentProfile(humanInstrument);

  return (
    <section className="panel recorder-panel" data-tour="recorder">
      <div className="card-head">
        <div>
          <span className="deck-kicker">Marco 2 · Relógio Único · 100% Local (IndexedDB + WAV)</span>
          <h3>Gravador de Sessão &amp; Exportação (Mix + Stems)</h3>
        </div>
        <button
          className={recording ? 'danger playing' : 'primary'}
          onClick={() => void toggleRecord()}
        >
          {recording ? '■ Parar Gravação' : '● Gravar Sessão'}
        </button>
      </div>

      <p className="hint">
        Grava <b>2 faixas separadas (Seu Instrumento: {profile.label} + Banda)</b> no mesmo relógio de áudio com compensação de latência. Use <b>fones de ouvido</b> para manter seu stem limpo.
      </p>
      {!bandPlaying && !recording && (
        <p className="hint">Dica: dê <b>Play</b> na banda antes (ou logo depois) de iniciar a gravação.</p>
      )}
      {recording && (
        <div className="rec-live-badge" role="status">
          ● Gravando sessão sincronizada… · Latência automática estimada: <b>{autoLatencyInfo} ms</b>
        </div>
      )}
      {recError && <p className="warn">{recError}</p>}
      {statusMsg && <p className="hint"><b>{statusMsg}</b></p>}

      {/* PAINEL PÓS-GRAVAÇÃO */}
      {activeTake && (
        <div className="post-take-box">
          <div className="card-head">
            <div>
              <span className="deck-kicker">Painel Pós-Gravação · {activeTake.durationSec.toFixed(1)} s · {activeTake.bpm} BPM</span>
              <input
                aria-label="Nome da gravação"
                value={renameText}
                onChange={e => setRenameText(e.target.value)}
                style={{ minWidth: 260, fontWeight: 600 }}
              />
            </div>
            <div className="row wrap" style={{ margin: 0 }}>
              <button className={takePlaying ? 'danger' : 'primary'} onClick={() => void togglePlayback()}>
                {takePlaying ? '■ Parar Take' : '▶ Ouvir Take'}
              </button>
              <button onClick={() => void handleSaveOrRename()}>
                {activeTake.savedLocally ? '✓ Atualizar nome/mix' : '💾 Salvar no IndexedDB'}
              </button>
              <button className="danger" onClick={() => void handleDeleteTake(activeTake.id)}>
                Apagar
              </button>
            </div>
          </div>

          <p className="hint" style={{ margin: '6px 0 10px' }}>
            <b>Feedback do Take:</b> {activeTake.feedbackSummary}
          </p>

          <div className="post-take-sliders">
            <label>
              Seu Instrumento ({Math.round(userVol * 100)}%)
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.02}
                aria-label="Volume do seu instrumento no take"
                value={userVol}
                onChange={e => setUserVol(+e.target.value)}
              />
            </label>
            <label>
              Banda ({Math.round(bandVol * 100)}%)
              <input
                type="range"
                min={0}
                max={1.5}
                step={0.02}
                aria-label="Volume da banda no take"
                value={bandVol}
                onChange={e => setBandVol(+e.target.value)}
              />
            </label>
            <label>
              Compensação de Latência: auto {activeTake.autoLatencyMs} ms {manualLatencyMs >= 0 ? `+ ${manualLatencyMs}` : `− ${Math.abs(manualLatencyMs)}`} ms = <b>{activeTake.autoLatencyMs + manualLatencyMs} ms</b>
              <div className="row" style={{ margin: '2px 0 0' }}>
                <input
                  type="range"
                  min={LATENCY_MIN_MS}
                  max={LATENCY_MAX_MS}
                  step={2}
                  aria-label="Ajuste fino de latência em milissegundos"
                  value={manualLatencyMs}
                  onChange={e => {
                    const next = clampLatencyMs(+e.target.value);
                    setManualLatencyMs(next);
                    if (consentStatus !== 'denied') saveLatencyOffsetMs(next);
                  }}
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setManualLatencyMs(0);
                    if (consentStatus !== 'denied') saveLatencyOffsetMs(0);
                  }}
                >
                  0 ms
                </button>
              </div>
            </label>
          </div>

          <div className="row wrap" style={{ marginTop: 10 }}>
            <button className="primary" onClick={() => exportWav('mix')}>
              ⬇ Baixar Mix Completo (WAV)
            </button>
            <button onClick={() => exportWav('user')}>
              ⬇ Stem: Só Seu Instrumento (WAV)
            </button>
            <button onClick={() => exportWav('band')}>
              ⬇ Stem: Só a Banda (WAV)
            </button>
          </div>
        </div>
      )}

      {/* BIBLIOTECA LOCAL DE GRAVAÇÕES (INDEXEDDB) */}
      {savedTakes.length > 0 && (
        <div className="saved-takes-list">
          <h4>Gravações salvas neste dispositivo ({savedTakes.length})</h4>
          <div className="takes-grid">
            {savedTakes.map(t => (
              <div key={t.id} className={'take-row' + (activeTake?.id === t.id ? ' active' : '')}>
                <div>
                  <strong>{t.name}</strong>
                  <small className="strip-meta">
                    {t.durationSec.toFixed(1)} s · {t.bpm} BPM · {getInstrumentProfile(t.instrument).shortLabel}
                  </small>
                </div>
                <div className="row" style={{ margin: 0 }}>
                  <button onClick={() => loadTakeIntoDeck(t)}>Abrir</button>
                  <button className="danger" onClick={() => void handleDeleteTake(t.id)}>×</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
