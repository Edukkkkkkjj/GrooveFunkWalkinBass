// Grade de Compassos Editável + Mapa de Solos (Nível 3) do Clube de Jazz
// - Até 64 compassos com autopreenchimento harmônico ao clicar em "+ 4 compassos"
// - Seletor claro "Aplicar ao Bloco (4 comp.)" vs "Compasso Único" (sem dropdowns duplicados)
// - Pop-up rápido de solo com escolha "Manter o básico" vs "Personalizar acompanhamento"
// - Cursor laranja (.cell.now) sincronizado ao relógio único de áudio
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChordEvent,
  analyzeBass,
  barTicks,
  beatTicks,
  chordTones,
  DEGREE_NAME,
  parseChord,
  parseKey,
  positionLabel,
  romanToChord,
  spelledName,
} from '../core/music';
import type { JazzTheme } from '../data/jazzClub';
import type { JazzExamVerdict } from '../core/jazzValidator';
import { BAND_CHANNELS, BandChannelId, CHANNEL_SPECS } from '../core/instrumentEngine';
import {
  ALL_TRADING_PARTICIPANTS,
  PARTICIPANT_LABEL,
  PARTICIPANT_SHORT_LABEL,
  TradingParticipant,
} from '../core/spotlightEngine';
import {
  MAX_JAZZ_THEME_BARS,
  MIN_JAZZ_THEME_BARS,
  appendFourBarsWithHarmony,
  assignSoloWithAccomp,
  chordEventsToChart,
  removeFourBars,
  themeToChordEvents,
} from '../core/jazzCustomThemes';
import { jazzEngine } from '../audio/jazzEngine';

type SoloScopeMode = 'block4' | 'single';
type AccompChoiceMode = 'basic' | 'custom';

interface SoloPopoverState {
  startBar: number;
  endBar: number;
  participant: TradingParticipant | null;
  accompMode: AccompChoiceMode;
  selectedChannels: BandChannelId[];
}

interface Props {
  theme: JazzTheme;
  onChangeTheme: (next: JazzTheme) => void;
  verdict: JazzExamVerdict | null;
  cursorTick: number | null;
  onCursorChange: (tick: number | null) => void;
  midiCaptureActive: boolean;
  lastMidiChord: string | null;
}

const DEFAULT_BASIC_ACCOMP: BandChannelId[] = ['drums', 'keys', 'bass'];

export function JazzClubGrid({
  theme,
  onChangeTheme,
  verdict,
  cursorTick,
  onCursorChange,
  midiCaptureActive,
  lastMidiChord,
}: Props) {
  const bar = barTicks(theme.meter);
  const beat = beatTicks(theme.meter);
  const beats = Math.max(1, Math.round(bar / beat));
  const [cells, setCells] = useState<4 | 8>(4);
  const [soloScope, setSoloScope] = useState<SoloScopeMode>('block4');
  const [popover, setPopover] = useState<SoloPopoverState | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const root = useRef<HTMLDivElement>(null);

  const step = bar / cells;
  const key = useMemo(() => parseKey(theme.key), [theme.key]);
  const events = useMemo(() => themeToChordEvents(theme), [theme]);

  // Cursor laranja ao vivo no mesmo relógio único da banda (zero setInterval)
  useEffect(() => {
    let raf = 0;
    let lastEl: Element | null = null;
    const frame = () => {
      const pos = jazzEngine.position();
      const el = pos.playing
        ? root.current?.querySelector(`[data-t="${Math.floor(pos.tick / step) * step}"]`) ?? null
        : null;
      if (el !== lastEl) {
        lastEl?.classList.remove('now');
        el?.classList.add('now');
        lastEl = el;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      lastEl?.classList.remove('now');
    };
  }, [step]);

  const at = (tick: number) => events.find(c => c.tick >= tick && c.tick < tick + step);

  const commitChords = (nextEvents: ChordEvent[]) => {
    const chart = chordEventsToChart(nextEvents, theme.bars, theme.meter, events[0]?.symbol ?? 'C7');
    onChangeTheme({ ...theme, chart });
  };

  const pick = (tick: number) => {
    onCursorChange(tick);
    setText(at(tick)?.symbol ?? '');
    setError('');
  };

  function applyChord(value: string, targetTick = cursorTick) {
    if (targetTick === null) return;
    const symbol = parseChord(value) ? value.trim() : romanToChord(value.trim(), key);
    if (!symbol) {
      setError(`"${value}" não foi reconhecida. Exemplos: Dm7, G7, Cmaj7, F#m7(b5) ou graus: ii, V7, I.`);
      return;
    }
    setError('');
    setText(symbol);
    const existing = at(targetTick);
    const filtered = events.filter(c => c !== existing);
    commitChords([...filtered, { tick: existing?.tick ?? targetTick, symbol }]);
  }

  function eraseChord() {
    if (cursorTick === null) return;
    const existing = at(cursorTick);
    if (!existing) return;
    commitChords(events.filter(c => c !== existing));
    setText('');
  }

  function openSoloPopover(barIdx: number) {
    const startBar = soloScope === 'block4' ? Math.floor(barIdx / 4) * 4 : barIdx;
    const endBar = soloScope === 'block4' ? Math.min(theme.bars - 1, startBar + 3) : barIdx;
    const existingSolo = theme.soloMap?.[barIdx] ?? null;
    const existingAccomp = theme.soloAccompMap?.[barIdx];
    setPopover({
      startBar,
      endBar,
      participant: existingSolo,
      accompMode: existingAccomp ? 'custom' : 'basic',
      selectedChannels: existingAccomp ? [...existingAccomp] : [...DEFAULT_BASIC_ACCOMP],
    });
  }

  function togglePopoverChannel(ch: BandChannelId) {
    setPopover(prev => {
      if (!prev) return prev;
      const has = prev.selectedChannels.includes(ch);
      return {
        ...prev,
        selectedChannels: has
          ? prev.selectedChannels.filter(x => x !== ch)
          : [...prev.selectedChannels, ch],
      };
    });
  }

  function confirmSoloPopover() {
    if (!popover) return;
    const customAccomp =
      popover.participant === null || popover.accompMode === 'basic'
        ? null
        : popover.selectedChannels.filter(ch => ch !== popover.participant);
    const nextTheme = assignSoloWithAccomp(
      theme,
      popover.startBar,
      popover.endBar,
      popover.participant,
      customAccomp,
    );
    onChangeTheme(nextTheme);
    setPopover(null);
  }

  function clearAllSolos() {
    onChangeTheme({ ...theme, soloMap: {}, soloAccompMap: {} });
  }

  const current = cursorTick === null ? undefined : at(cursorTick);
  const parsedCurrent = current ? parseChord(current.symbol) : null;
  const soloCount = Object.keys(theme.soloMap ?? {}).length;

  return (
    <div ref={root} className="jazz-editable-grid">
      <div className="row wrap between" style={{ marginBottom: 8 }}>
        <div className="row wrap" style={{ margin: 0 }}>
          <div className="seg" role="group" aria-label="Modo de marcação de solo">
            <button
              className={soloScope === 'block4' ? 'active' : ''}
              onClick={() => setSoloScope('block4')}
            >
              Aplicar ao Bloco (4 comp.)
            </button>
            <button
              className={soloScope === 'single' ? 'active' : ''}
              onClick={() => setSoloScope('single')}
            >
              Compasso Único
            </button>
          </div>

          <label>
            Grade
            <select
              aria-label="Células por compasso no Clube de Jazz"
              value={cells}
              onChange={e => setCells(+e.target.value as 4 | 8)}
            >
              <option value={4}>4 (semínima)</option>
              <option value={8}>8 (colcheia)</option>
            </select>
          </label>

          <button
            disabled={theme.bars >= MAX_JAZZ_THEME_BARS}
            title="Adiciona 4 compassos copiando automaticamente o padrão harmônico (máx. 64)"
            onClick={() => onChangeTheme(appendFourBarsWithHarmony(theme))}
          >
            + 4 compassos ({theme.bars}/{MAX_JAZZ_THEME_BARS})
          </button>
          <button
            disabled={theme.bars <= MIN_JAZZ_THEME_BARS}
            onClick={() => onChangeTheme(removeFourBars(theme))}
          >
            − 4 compassos
          </button>
          {soloCount > 0 && (
            <button onClick={clearAllSolos}>Limpar solos ({soloCount} comp.)</button>
          )}
        </div>

        {midiCaptureActive && (
          <span className="tag preset-armed-badge">
            🎹 Captura MIDI ativa {lastMidiChord ? `· último: ${lastMidiChord}` : '· toque um acorde na célula selecionada'}
          </span>
        )}
      </div>

      <p className="hint" style={{ marginBottom: 8 }}>
        Clique num quadradinho para editar o acorde ou clique na etiqueta de solo à esquerda do compasso para definir o solista e o acompanhamento (<b>{soloScope === 'block4' ? 'Bloco de 4 comp.' : 'Compasso Único'}</b>).
      </p>

      <div className="grid jazz-seq-grid">
        {Array.from({ length: theme.bars }, (_, b) => {
          const soloHere = theme.soloMap?.[b];
          const hasCustomAccomp = !!theme.soloAccompMap?.[b];
          const barVerdict = verdict?.bars[b];
          return (
            <div
              key={b}
              className={[
                'gbar jazz-gbar',
                soloHere ? `solo-mapped solo-${soloHere}` : '',
                barVerdict ? `hit-${barVerdict.hit}` : '',
              ].join(' ')}
            >
              <div className="gnum-col">
                <button
                  className="gnum"
                  title={`Editar acorde no início do compasso ${b + 1}`}
                  onClick={() => pick(b * bar)}
                >
                  {b + 1}
                </button>
                <button
                  className={'gsolo-btn' + (soloHere ? ' on' : '')}
                  title={`Definir solista (${soloScope === 'block4' ? `bloco comp. ${Math.floor(b / 4) * 4 + 1}–${Math.min(theme.bars, Math.floor(b / 4) * 4 + 4)}` : `compasso ${b + 1}`})`}
                  onClick={() => openSoloPopover(b)}
                >
                  {soloHere ? PARTICIPANT_SHORT_LABEL[soloHere] : 'Banda'}
                  {hasCustomAccomp ? ' ⚙' : ''}
                </button>
              </div>
              <div className="gcells" style={{ gridTemplateColumns: `repeat(${cells}, 1fr)` }}>
                {Array.from({ length: cells }, (_, i) => {
                  const tick = b * bar + i * step;
                  const c = at(tick);
                  return (
                    <div
                      key={i}
                      data-t={tick}
                      className={[
                        'cell',
                        i % (cells / beats) === 0 ? 'beat' : '',
                        cursorTick === tick ? 'cur' : '',
                        c ? 'has' : '',
                      ].join(' ')}
                      onClick={() => pick(tick)}
                      title={positionLabel(tick, theme.meter)}
                    >
                      {c && <span>{c.symbol}</span>}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* POP-UP RÁPIDO DE SOLO & ACOMPANHAMENTO (MANTER O BÁSICO vs PERSONALIZAR) */}
      {popover && (
        <div
          className="modal-bg"
          role="dialog"
          aria-modal="true"
          aria-label="Configurar solo e acompanhamento"
          onClick={e => {
            if (e.target === e.currentTarget) setPopover(null);
          }}
        >
          <div className="modal solo-popover">
            <div className="card-head">
              <div>
                <span className="deck-kicker">Mapa de Solos · Nível 3</span>
                <h3>
                  {popover.startBar === popover.endBar
                    ? `Compasso ${popover.startBar + 1}`
                    : `Bloco · Compassos ${popover.startBar + 1}–${popover.endBar + 1}`}
                </h3>
              </div>
              <button onClick={() => setPopover(null)} aria-label="Fechar pop-up">×</button>
            </div>

            <p className="hint" style={{ marginBottom: 6 }}>1. Quem faz o solo neste trecho?</p>
            <div className="row wrap" style={{ margin: '0 0 12px' }}>
              <button
                className={popover.participant === null ? 'active' : ''}
                onClick={() => setPopover(p => (p ? { ...p, participant: null } : p))}
              >
                Banda normal
              </button>
              {ALL_TRADING_PARTICIPANTS.map(part => (
                <button
                  key={part}
                  className={popover.participant === part ? 'active' : ''}
                  onClick={() => setPopover(p => (p ? { ...p, participant: part } : p))}
                >
                  {PARTICIPANT_LABEL[part]}
                </button>
              ))}
            </div>

            {popover.participant !== null && (
              <>
                <p className="hint" style={{ marginBottom: 6 }}>2. Quem acompanha durante este solo?</p>
                <div className="seg" role="group" aria-label="Tipo de acompanhamento" style={{ marginBottom: 10 }}>
                  <button
                    className={popover.accompMode === 'basic' ? 'active' : ''}
                    onClick={() => setPopover(p => (p ? { ...p, accompMode: 'basic' } : p))}
                  >
                    Manter o básico
                  </button>
                  <button
                    className={popover.accompMode === 'custom' ? 'active' : ''}
                    onClick={() => setPopover(p => (p ? { ...p, accompMode: 'custom' } : p))}
                  >
                    Personalizar acompanhamento
                  </button>
                </div>

                {popover.accompMode === 'basic' ? (
                  <p className="hint" style={{ margin: '0 0 8px' }}>
                    Bateria + Piano/Baixo acompanham normalmente conforme o groove da banda.
                  </p>
                ) : (
                  <div className="solo-accomp-checks">
                    {BAND_CHANNELS.filter(ch => ch !== popover.participant).map(ch => (
                      <label key={ch} className="vocal-check">
                        <input
                          type="checkbox"
                          checked={popover.selectedChannels.includes(ch)}
                          onChange={() => togglePopoverChannel(ch)}
                        />
                        {CHANNEL_SPECS[ch].shortName}
                      </label>
                    ))}
                  </div>
                )}
              </>
            )}

            <div className="row">
              <button onClick={() => setPopover(null)}>Cancelar</button>
              <button className="primary" onClick={confirmSoloPopover}>Aplicar no trecho</button>
            </div>
          </div>
        </div>
      )}

      {/* EDITOR INLINE DE ACORDE DA CÉLULA SELECIONADA (SEM DROPDOWN DE SOLO DUPLICADO) */}
      {cursorTick !== null && (
        <div className="panel jazz-cell-editor">
          <div className="card-head">
            <b>{positionLabel(cursorTick, theme.meter)}</b>
            <button onClick={() => onCursorChange(null)}>Fechar editor</button>
          </div>

          <form
            className="row"
            onSubmit={e => {
              e.preventDefault();
              applyChord(text);
            }}
          >
            <input
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="Cifra ou grau (ex.: Dm7, G7, Bbmaj7 ou ii, V7)"
            />
            <button type="submit" className="primary">Aplicar acorde</button>
            <button type="button" onClick={eraseChord} disabled={!current}>Apagar</button>
          </form>

          <div className="row wrap">
            {(key.mode === 'menor'
              ? ['i', 'ii°', 'III', 'iv', 'v', 'V7', 'VI', 'VII']
              : ['I', 'ii', 'iii', 'IV', 'V7', 'vi', 'vii°']
            ).map(r => {
              const s = romanToChord(r, key);
              return s && (
                <button key={r} type="button" onClick={() => applyChord(r)}>
                  {r} <small>{s}</small>
                </button>
              );
            })}
          </div>
          <div className="row wrap">
            {['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'].map(n => (
              <button key={n} type="button" onClick={() => setText(n)}>{n}</button>
            ))}
          </div>
          <div className="row wrap">
            {['', 'm', '7', 'maj7', 'm7', 'm7(b5)', 'dim7', '6', '9', 'm9'].map(q => (
              <button
                key={q}
                type="button"
                onClick={() =>
                  applyChord((/^[A-G](#|b)?/.exec(text)?.[0] ?? spelledName(key.tonic)) + q)
                }
              >
                {q || 'maior'}
              </button>
            ))}
          </div>
          {parsedCurrent && (
            <p className="hint" style={{ margin: '6px 0 0' }}>
              {chordTones(parsedCurrent).map(t => `${spelledName(t.note)} (${DEGREE_NAME[t.degree]})`).join(' · ')}
              {' · '}
              {analyzeBass(parsedCurrent).explanation}
            </p>
          )}
          {error && <p className="warn">{error}</p>}
        </div>
      )}
    </div>
  );
}
