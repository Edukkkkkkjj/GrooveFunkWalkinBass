// Exibição visual de pausas de múltiplos compassos (multiMeasureRest) e seção ativa no Estúdio.
// Mostra barra musical numerada `[ N ] compassos de espera · cue` com contagem regressiva ao vivo.
import {
  MultiMeasureRest,
  PlaybackSection,
  getActiveMultiMeasureRest,
  getActivePlaybackSection,
} from '../core/playbackV2';

export interface MultiMeasureRestBannerProps {
  barIndex: number; // 0-indexado
  beat: number;     // 1-indexado
  beatsPerBar: number;
  playing: boolean;
  multiMeasureRest?: readonly MultiMeasureRest[];
  sections?: readonly PlaybackSection[];
}

export function MultiMeasureRestBanner({
  barIndex,
  beat,
  beatsPerBar,
  playing,
  multiMeasureRest,
  sections,
}: MultiMeasureRestBannerProps) {
  const activeRest = getActiveMultiMeasureRest(barIndex, beat, beatsPerBar, multiMeasureRest);
  const activeSection = getActivePlaybackSection(barIndex, sections);
  const introRest = !activeRest && multiMeasureRest && multiMeasureRest.length > 0 ? multiMeasureRest[0] : null;

  if (!activeRest && !introRest && !activeSection) return null;

  return (
    <div className="mmr-wrap">
      {activeRest && (
        <div
          className={'panel mmr-banner' + (playing ? ' mmr-live' : '')}
          role="status"
          aria-live="polite"
          data-mmr-active="true"
        >
          <div className="mmr-glyph" aria-hidden="true">
            <span className="mmr-cap" />
            <span className="mmr-bar-line" />
            <strong className="mmr-num">{activeRest.rest.bars}</strong>
            <span className="mmr-bar-line" />
            <span className="mmr-cap" />
          </div>

          <div className="mmr-info">
            <span className="deck-kicker">
              Pausa de múltiplos compassos · Compasso {activeRest.barInRest} de {activeRest.rest.bars}
            </span>
            <strong>
              [ {activeRest.rest.bars} ] {activeRest.rest.bars === 1 ? 'compasso de espera' : 'compassos de espera'} · {activeRest.rest.cue}
            </strong>
            <p className="hint" style={{ margin: '3px 0 0' }}>
              {playing
                ? `Contagem regressiva: faltam ${activeRest.barsRemaining} ${activeRest.barsRemaining === 1 ? 'compasso' : 'compassos'} (${activeRest.beatsUntilEntry} ${activeRest.beatsUntilEntry === 1 ? 'tempo' : 'tempos'}) — entre no compasso ${activeRest.entryBar}!`
                : `Prepare-se: o baixo/violoncelo entra no compasso ${activeRest.entryBar}.`}
            </p>
          </div>

          <div className="mmr-countdown" aria-label={`Faltam ${activeRest.beatsUntilEntry} tempos para entrar`}>
            <small>{playing ? 'Entra em' : 'Entrada'}</small>
            <strong>
              {playing
                ? `${activeRest.beatsUntilEntry} ${activeRest.beatsUntilEntry === 1 ? 'tempo' : 'tempos'}`
                : `Comp. ${activeRest.entryBar}`}
            </strong>
            <div className="call-beat-dots" aria-hidden="true">
              {Array.from({ length: Math.max(1, beatsPerBar) }, (_, idx) => (
                <i key={idx} className={playing && beat === idx + 1 ? 'on' : ''} />
              ))}
            </div>
          </div>
        </div>
      )}

      {!activeRest && introRest && (
        <div className="mmr-compact-note" data-mmr-upcoming="true">
          <span className="tag">
            [ {introRest.bars} ] {introRest.bars === 1 ? 'compasso de intro' : 'compassos de intro'} · {introRest.cue}
          </span>
        </div>
      )}

      {activeSection && (
        <div className="mmr-section-strip" data-playback-section={activeSection.id}>
          <span className="tag">
            Seção: <b>{activeSection.label}</b> (comp. {activeSection.startBar}–{activeSection.endBar})
          </span>
          {activeSection.bassRole === 'tacet' && (
            <span className="tag">Baixo em espera (tacet)</span>
          )}
        </div>
      )}
    </div>
  );
}
