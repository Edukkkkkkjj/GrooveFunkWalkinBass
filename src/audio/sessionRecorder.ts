// Gravador de Sessão Sincronizado ao Relógio Único (AudioContext.currentTime)
// Captura 2 stems separados (Banda + Microfone do Usuário) no mesmo AudioContext,
// estima latência automática (outputLatency/baseLatency), analisa afinação/pulso do take
// e oferece reprodução pós-gravação com volumes independentes e compensação de latência (-150..+150 ms).
import { PPQ } from '../core/music';
import { analyzePitch, detectPitchYIN } from '../core/pitch';
import { getInstrumentProfile } from '../core/userProfile';
import type { HumanInstrument } from '../core/arrangementEngine';
import {
  alignUserStemToBand,
  clampLatencyMs,
  concatFloat32,
  estimateAutoLatencyMs,
  evaluatePulseFromOnsets,
} from '../core/recordingMath';
import { rampGainSmooth } from '../core/instrumentEngine';
import type { RecordedTake } from './recordingsDb';

export interface StartRecordingParams {
  ctx: AudioContext;
  bandMaster: AudioNode;
  themeTitle: string;
  key: string;
  bpm: number;
  instrument: HumanInstrument;
}

export class SyncSessionRecorder {
  private recording = false;
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private bandNode: ScriptProcessorNode | null = null;
  private micNode: ScriptProcessorNode | null = null;
  private silentSink: GainNode | null = null;
  private bandMasterRef: AudioNode | null = null;

  private bandChunks: Float32Array[] = [];
  private micChunks: Float32Array[] = [];
  private onsetTicks: number[] = [];
  private tunedCount = 0;
  private pitchedCount = 0;
  private prevRms = 0;
  private samplesRecorded = 0;
  private params: StartRecordingParams | null = null;
  private autoLatencyMs = 0;
  private token = 0;

  get isRecording(): boolean {
    return this.recording;
  }

  async start(params: StartRecordingParams): Promise<{ ok: boolean; error?: string; autoLatencyMs: number }> {
    this.abort();
    const my = this.token;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      return { ok: false, error: 'Captura de microfone indisponível neste navegador.', autoLatencyMs: 0 };
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
        },
      });
      if (my !== this.token) {
        stream.getTracks().forEach(t => t.stop());
        return { ok: false, error: 'Gravação cancelada.', autoLatencyMs: 0 };
      }

      const ctx = params.ctx;
      if (ctx.state === 'suspended') await ctx.resume();

      const profile = getInstrumentProfile(params.instrument);
      const autoLatencyMs = estimateAutoLatencyMs(ctx);

      this.ctx = ctx;
      this.stream = stream;
      this.params = params;
      this.autoLatencyMs = autoLatencyMs;
      this.bandMasterRef = params.bandMaster;
      this.bandChunks = [];
      this.micChunks = [];
      this.onsetTicks = [];
      this.tunedCount = 0;
      this.pitchedCount = 0;
      this.prevRms = 0;
      this.samplesRecorded = 0;

      // Nó silencioso para drenar os ScriptProcessorNodes sem realimentar o microfone nas caixas
      const silentSink = ctx.createGain();
      silentSink.gain.setValueAtTime(0.00001, ctx.currentTime);
      silentSink.connect(ctx.destination);
      this.silentSink = silentSink;

      const bufSize = 4096;
      const bandNode = ctx.createScriptProcessor(bufSize, 1, 1);
      bandNode.onaudioprocess = ev => {
        if (!this.recording) return;
        const ch = ev.inputBuffer.getChannelData(0);
        this.bandChunks.push(new Float32Array(ch));
      };
      params.bandMaster.connect(bandNode);
      bandNode.connect(silentSink);
      this.bandNode = bandNode;

      const micSource = ctx.createMediaStreamSource(stream);
      const micNode = ctx.createScriptProcessor(bufSize, 1, 1);
      const spt = 60 / (Math.max(40, params.bpm) * PPQ);
      micNode.onaudioprocess = ev => {
        if (!this.recording) return;
        const ch = ev.inputBuffer.getChannelData(0);
        const copy = new Float32Array(ch);
        this.micChunks.push(copy);

        // Análise leve de pulso e afinação durante o take (calibrada ao perfil de instrumento)
        let sum = 0;
        for (let i = 0; i < copy.length; i++) sum += copy[i] * copy[i];
        const rms = Math.sqrt(sum / copy.length);
        const nowSec = this.samplesRecorded / ctx.sampleRate;
        const nowTick = nowSec / spt;
        if (rms > 0.015 && rms > this.prevRms * 1.45) {
          this.onsetTicks.push(nowTick);
        }
        this.prevRms = rms;
        this.samplesRecorded += copy.length;

        if (!profile.pulseOnly && rms > 0.012) {
          const det = detectPitchYIN(copy, ctx.sampleRate, {
            minHz: profile.yinMinHz,
            maxHz: profile.yinMaxHz,
            threshold: 0.16,
            minRms: 0.01,
          });
          if (det) {
            this.pitchedCount++;
            const a = analyzePitch(det.hz, { toleranceCents: 22 });
            if (Math.abs(a.cents) <= 22) this.tunedCount++;
          }
        }
      };
      micSource.connect(micNode);
      micNode.connect(silentSink);
      this.micSource = micSource;
      this.micNode = micNode;

      this.recording = true;
      return { ok: true, autoLatencyMs };
    } catch {
      if (my !== this.token) return { ok: false, autoLatencyMs: 0 };
      this.abort();
      return { ok: false, error: 'Permissão do microfone negada ou dispositivo indisponível.', autoLatencyMs: 0 };
    }
  }

  stop(): RecordedTake | null {
    if (!this.recording || !this.ctx || !this.params) {
      this.abort();
      return null;
    }
    this.recording = false;
    const ctx = this.ctx;
    const p = this.params;
    const bandPcm = concatFloat32(this.bandChunks);
    const userPcm = concatFloat32(this.micChunks);
    const sampleRate = ctx.sampleRate;
    const durationSec = Math.max(bandPcm.length, userPcm.length) / sampleRate;
    const totalBeats = Math.max(1, Math.round((durationSec * p.bpm) / 60));
    const pulse = evaluatePulseFromOnsets(this.onsetTicks, totalBeats, PPQ);
    const profile = getInstrumentProfile(p.instrument);

    let feedbackSummary: string;
    if (profile.pulseOnly) {
      feedbackSummary = `Pulso (Bateria): ${pulse.summary}`;
    } else if (this.pitchedCount >= 4) {
      const tunePct = Math.round((this.tunedCount / this.pitchedCount) * 100);
      feedbackSummary = `Afinação (${profile.shortLabel}): ${tunePct}% das notas dentro de ±22 cents · Pulso: ${pulse.pulseConsistencyPct}% (${pulse.activeBeats}/${pulse.totalBeats} tempos).`;
    } else {
      feedbackSummary = `Take captado (${durationSec.toFixed(1)} s) · Pulso: ${pulse.pulseConsistencyPct}% (${pulse.activeBeats}/${pulse.totalBeats} tempos).`;
    }

    const now = new Date();
    const stamp = `${now.toLocaleDateString('pt-BR')} ${now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    const take: RecordedTake = {
      id: `take-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: `${p.themeTitle} (${p.key}) · ${stamp}`,
      createdAt: now.toISOString(),
      themeTitle: p.themeTitle,
      key: p.key,
      bpm: p.bpm,
      instrument: p.instrument,
      sampleRate,
      durationSec,
      autoLatencyMs: this.autoLatencyMs,
      manualLatencyMs: 0,
      bandVolume: 0.8,
      userVolume: 0.95,
      feedbackSummary,
      bandPcm,
      userPcm,
      savedLocally: false,
    };

    this.cleanupNodes();
    return take;
  }

  abort(): void {
    this.token++;
    this.recording = false;
    this.cleanupNodes();
  }

  private cleanupNodes() {
    try {
      if (this.bandMasterRef && this.bandNode) this.bandMasterRef.disconnect(this.bandNode);
    } catch { /* já desconectado */ }
    try { this.bandNode?.disconnect(); } catch { /* ok */ }
    try { this.micSource?.disconnect(); } catch { /* ok */ }
    try { this.micNode?.disconnect(); } catch { /* ok */ }
    try { this.silentSink?.disconnect(); } catch { /* ok */ }
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
    }
    this.bandMasterRef = null;
    this.bandNode = null;
    this.micSource = null;
    this.micNode = null;
    this.silentSink = null;
    this.stream = null;
    this.bandChunks = [];
    this.micChunks = [];
  }
}

/** Player pós-gravação com volumes independentes (Seu Instrumento vs Banda) e compensação de latência. */
export class TakePlaybackPlayer {
  private ctx: AudioContext | null = null;
  private bandSrc: AudioBufferSourceNode | null = null;
  private userSrc: AudioBufferSourceNode | null = null;
  private bandGain: GainNode | null = null;
  private userGain: GainNode | null = null;
  private playing = false;

  get isPlaying(): boolean {
    return this.playing;
  }

  async play(
    take: RecordedTake,
    opts: { bandVolume: number; userVolume: number; manualLatencyMs: number; onEnded?: () => void },
  ): Promise<void> {
    this.stop();
    const ctx = this.ctx ?? new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    if (ctx.state === 'suspended') await ctx.resume();

    const len = Math.max(take.bandPcm.length, take.userPcm.length);
    if (len === 0) return;

    const totalLatencyMs = take.autoLatencyMs + clampLatencyMs(opts.manualLatencyMs);
    const alignedUser = alignUserStemToBand(take.userPcm, len, take.sampleRate, totalLatencyMs);

    const bandBuf = ctx.createBuffer(1, len, take.sampleRate);
    bandBuf.getChannelData(0).set(take.bandPcm.subarray(0, len));

    const userBuf = ctx.createBuffer(1, len, take.sampleRate);
    userBuf.getChannelData(0).set(alignedUser);

    const bandSrc = ctx.createBufferSource();
    bandSrc.buffer = bandBuf;
    const userSrc = ctx.createBufferSource();
    userSrc.buffer = userBuf;

    const bandGain = ctx.createGain();
    const userGain = ctx.createGain();
    const now = ctx.currentTime + 0.03;
    bandGain.gain.setValueAtTime(opts.bandVolume, now);
    userGain.gain.setValueAtTime(opts.userVolume, now);

    bandSrc.connect(bandGain).connect(ctx.destination);
    userSrc.connect(userGain).connect(ctx.destination);

    this.bandSrc = bandSrc;
    this.userSrc = userSrc;
    this.bandGain = bandGain;
    this.userGain = userGain;
    this.playing = true;

    bandSrc.onended = () => {
      if (this.bandSrc === bandSrc) {
        this.playing = false;
        opts.onEnded?.();
      }
    };

    bandSrc.start(now);
    userSrc.start(now);
  }

  setVolumes(bandVolume: number, userVolume: number) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.bandGain) rampGainSmooth(this.bandGain.gain, bandVolume, now, 0.03, 'linear');
    if (this.userGain) rampGainSmooth(this.userGain.gain, userVolume, now, 0.03, 'linear');
  }

  stop() {
    this.playing = false;
    const ctx = this.ctx;
    const now = ctx ? ctx.currentTime : 0;
    if (ctx && this.bandGain) rampGainSmooth(this.bandGain.gain, 0, now, 0.025, 'linear');
    if (ctx && this.userGain) rampGainSmooth(this.userGain.gain, 0, now, 0.025, 'linear');
    try { this.bandSrc?.stop(now + 0.03); } catch { /* ok */ }
    try { this.userSrc?.stop(now + 0.03); } catch { /* ok */ }
    this.bandSrc = null;
    this.userSrc = null;
    this.bandGain = null;
    this.userGain = null;
  }

  dispose() {
    this.stop();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
