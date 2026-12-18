// Detector de Afinação em Tempo Real (Microfone — Voz e Violoncelo) com algoritmo YIN (G1 49 Hz até E5).
// Pede permissão apenas ao clicar e desliga automaticamente ao sair da tela.
import { useEffect, useMemo, useRef, useState } from 'react';
import { PitchDetection, analyzePitch } from '../core/pitch';
import { formatVocalPitch, midiToHz12TET } from '../core/vocal';
import { MicTuner } from '../audio/tuner';

export interface PitchTunerProps {
  /** Nota-alvo esperada em MIDI (opcional; se fornecida, valida acertos e mostra desvio em relação ao alvo). */
  targetMidi?: number;
  /** Frequência exata alvo em Hz (ex.: 7-Limit JI ou A2 110 Hz). */
  targetHz?: number;
  /** Rótulo amigável do alvo (ex.: "Lá de Referência A2 · 110 Hz"). */
  targetLabel?: string;
  /** Contexto visual (voz ou violoncelo). */
  mode?: 'voz' | 'cello';
  /** Tolerância em cents para considerar "cravado" (padrão ±12 cents). */
  toleranceCents?: number;
  compact?: boolean;
}

export function PitchTuner({
  targetMidi,
  targetHz,
  targetLabel,
  mode = 'voz',
  toleranceCents = 12,
  compact = false,
}: PitchTunerProps) {
  const [on, setOn] = useState(false);
  const [raw, setRaw] = useState<PitchDetection | null>(null);
  const [error, setError] = useState('');
  const tuner = useRef<MicTuner | null>(null);

  useEffect(() => {
    tuner.current = new MicTuner();
    return () => {
      tuner.current?.stop();
    };
  }, []);

  async function toggle() {
    if (!tuner.current) return;
    if (on) {
      tuner.current.stop();
      setOn(false);
      setRaw(null);
      return;
    }
    setError('');
    const ok = await tuner.current.start({
      onPitch: d => setRaw(d),
      onError: msg => {
        setError(msg);
        setOn(false);
      },
    });
    if (ok) setOn(true);
  }

  const analysis = useMemo(
    () => (raw ? analyzePitch(raw.hz, { targetMidi, targetHz, toleranceCents }) : null),
    [raw, targetMidi, targetHz, toleranceCents],
  );

  // Barra luminosa de -50 a +50 cents (usa targetCents se próximo do alvo, senão cents da nota detectada)
  const displayCents = analysis
    ? (analysis.targetCents !== undefined && Math.abs(analysis.targetCents) <= 50 ? analysis.targetCents : analysis.cents)
    : 0;
  const clamped = Math.max(-50, Math.min(50, displayCents));
  const needlePct = 50 + clamped; // 0% = -50c, 50% = 0c, 100% = +50c
  const activeStatus = analysis
    ? (analysis.targetStatus && analysis.targetCents !== undefined && Math.abs(analysis.targetCents) <= 50
        ? analysis.targetStatus
        : analysis.status)
    : null;

  const targetSummary =
    targetLabel ??
    (targetMidi !== undefined
      ? `${formatVocalPitch(targetMidi)} (${(targetHz ?? midiToHz12TET(targetMidi)).toFixed(1)} Hz)`
      : null);

  return (
    <div className={'tuner-box' + (compact ? ' compact' : '') + (analysis?.matchesTarget ? ' locked' : '')}>
      <div className="row between wrap" style={{ margin: 0 }}>
        <div className="row" style={{ margin: 0 }}>
          <button
            className={on ? 'danger' : 'primary'}
            onClick={() => void toggle()}
          >
            {on ? '■ Desligar microfone' : '🎤 Ativar Microfone / Ouvir minha afinação'}
          </button>
          <span className="tag">YIN · G1 (49 Hz) – E5</span>
        </div>
        {targetSummary && (
          <span className="hint">
            <b>Alvo:</b> {targetSummary}
          </span>
        )}
      </div>

      {error && <p className="warn" style={{ margin: '8px 0 0' }}>{error}</p>}

      {on && (
        <div className="tuner-live" role="status" aria-live="polite">
          <div className="tuner-readout">
            <div>
              <small>Nota detectada</small>
              <strong className="tuner-note">
                {analysis ? `${analysis.sciName} · ${analysis.brName}` : mode === 'voz' ? 'Cante uma nota sustentada…' : 'Toque uma nota longa…'}
              </strong>
            </div>
            {analysis && (
              <div className="tuner-metrics">
                <span className={`tuner-pill status-${activeStatus}`}>
                  {activeStatus === 'cravado'
                    ? '✓ Cravado'
                    : activeStatus === 'abaixo'
                      ? '↓ Abaixo (suba um pouco)'
                      : '↑ Acima (relaxe/desça)'}
                </span>
                <span className="mono">
                  {displayCents > 0 ? `+${displayCents}` : displayCents} cents · {analysis.hz.toFixed(1)} Hz
                </span>
              </div>
            )}
          </div>

          {/* Barra luminosa de afinação (-50c ... 0 ... +50c) */}
          <div className="tuner-meter" aria-hidden="true">
            <div className="tuner-zone-center" />
            <div className="tuner-tick left">−50c</div>
            <div className="tuner-tick mid">0</div>
            <div className="tuner-tick right">+50c</div>
            {analysis && (
              <div
                className={`tuner-needle status-${activeStatus}`}
                style={{ left: `${needlePct}%` }}
              />
            )}
          </div>

          {/* Validação explícita da nota-alvo */}
          {analysis && targetSummary && analysis.targetCents !== undefined && (
            <p className={'tuner-target-msg ' + (analysis.matchesTarget ? 'ok' : 'adjust')}>
              {analysis.matchesTarget
                ? `✓ Afinação validada no alvo (${targetSummary})! Erro: ${analysis.targetCents > 0 ? '+' : ''}${analysis.targetCents} cents.`
                : Math.abs(analysis.targetCents) > 50
                  ? `Você está em ${analysis.sciName} (${analysis.targetCents > 0 ? '+' : ''}${(analysis.targetCents / 100).toFixed(1)} semitons do alvo ${targetSummary}).`
                  : `Quase lá no alvo (${targetSummary}): ajuste ${analysis.targetCents > 0 ? 'para baixo' : 'para cima'} (${analysis.targetCents > 0 ? '+' : ''}${analysis.targetCents} cents).`}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
