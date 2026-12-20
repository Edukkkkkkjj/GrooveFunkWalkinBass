// Grade de Compassos Editável + Mapa de Solos do Clube de Jazz
// Reaproveita o mesmo padrão visual e cursor laranja (.cell.now) da Grade do Laboratório.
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
import {
  ALL_TRADING_PARTICIPANTS,
  PARTICIPANT_LABEL,
  PARTICIPANT_SHORT_LABEL,
  TradingParticipant,
} from '../core/spotlightEngine';
import {
  assignSoloToBars,
  chordEventsToChart,
  themeToChordEvents,
} from '../core/jazzCustomThemes';
import { jazzEngine } from '../audio/jazzEngine';

interface Props {
  theme: JazzTheme;
  onChangeTheme: (next: JazzTheme) => void;
  verdict: JazzExamVerdict | null;
  cursorTick: number | null;
  onCursorChange: (tick: number | null) => void;
  midiCaptureActive: boolean;
  lastMidiChord: string | null;
}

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

  const commitChords = (nextEvents: ChordEvent[], nextBars = theme.bars) => {
    const chart = chordEventsToChart(nextEvents, nextBars, theme.meter, events[0]?.symbol ?? 'C7');
    onChangeTheme({ ...theme, bars: nextBars, chart });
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

  function setSoloForBar(barIdx: number, participant: TradingParticipant | null) {
    const nextMap = assignSoloToBars(theme.soloMap, barIdx, barIdx, participant);
    onChangeTheme({ ...theme, soloMap: nextMap });
  }

  function setSoloForBlock4(barIdx: number, participant: TradingParticipant | null) {
    const blockStart = Math.floor(barIdx / 4) * 4;
    const blockEnd = Math.min(theme.bars - 1, blockStart + 3);
    const nextMap = assignSoloToBars(theme.soloMap, blockStart, blockEnd, participant);
    onChangeTheme({ ...theme, soloMap: nextMap });
  }

  function clearAllSolos() {
    onChangeTheme({ ...theme, soloMap: {} });
  }

  const current = cursorTick === null ? undefined : at(cursorTick);
  const parsedCurrent = current ? parseChord(current.symbol) : null;
  const cursorBar = cursorTick === null ? null : Math.floor(cursorTick / bar);
  const soloCount = Object.keys(theme.soloMap ?? {}).length;

  return (
    <div ref={root} className="jazz-editable-grid">
      <div className="row wrap between" style={{ marginBottom: 8 }}>
        <div className="row wrap" style={{ margin: 0 }}>
          <label>
            Grade por compasso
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
            onClick={() => {
              const nextBars = Math.min(32, theme.bars + 4);
              commitChords(events, nextBars);
            }}
          >
            + 4 compassos
          </button>
          <button
            disabled={theme.bars <= 4}
            onClick={() => {
              const nextBars = Math.max(4, theme.bars - 4);
              const trimmedMap: Record<number, TradingParticipant> = {};
              for (const [k, v] of Object.entries(theme.soloMap ?? {})) {
                if (+k < nextBars) trimmedMap[+k] = v;
              }
              const chart = chordEventsToChart(events, nextBars, theme.meter, events[0]?.symbol ?? 'C7');
              onChangeTheme({ ...theme, bars: nextBars, chart, soloMap: trimmedMap });
            }}
          >
            − 4 compassos
          </button>
          {soloCount > 0 && (
            <button onClick={clearAllSolos}>Limpar mapa de solos ({soloCount} comp.)</button>
          )}
        </div>
        {midiCaptureActive && (
          <span className="tag preset-armed-badge">
            🎹 Captura MIDI ativa {lastMidiChord ? `· último: ${lastMidiChord}` : '· toque um acorde na célula selecionada'}
          </span>
        )}
      </div>

      <p className="hint" style={{ marginBottom: 8 }}>
        Clique em qualquer quadradinho para editar o acorde (ou capturar do teclado MIDI). Use o seletor de solo em cada compasso para montar o <b>Mapa de Solos automático</b> — o cursor laranja acompanha e troca o solista ao vivo.
      </p>

      <div className="grid jazz-seq-grid">
        {Array.from({ length: theme.bars }, (_, b) => {
          const soloHere = theme.soloMap?.[b];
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
                  title={`Selecionar início do compasso ${b + 1}`}
                  onClick={() => pick(b * bar)}
                >
                  {b + 1}
                </button>
                <select
                  className="gsolo-select"
                  aria-label={`Solista compasso ${b + 1}`}
                  title="Marcar solista deste compasso (ou use o editor abaixo para aplicar no bloco de 4 compassos)"
                  value={soloHere ?? ''}
                  onChange={e =>
                    setSoloForBar(b, (e.target.value || null) as TradingParticipant | null)
                  }
                >
                  <option value="">Banda</option>
                  {ALL_TRADING_PARTICIPANTS.map(p => (
                    <option key={p} value={p}>
                      {PARTICIPANT_SHORT_LABEL[p]}
                    </option>
                  ))}
                </select>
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

      {/* EDITOR INLINE DA CÉLULA SELECIONADA + APLICAÇÃO DE SOLO POR BLOCO DE 4 COMPASSOS */}
      {cursorTick !== null && cursorBar !== null && (
        <div className="panel jazz-cell-editor">
          <div className="card-head">
            <b>{positionLabel(cursorTick, theme.meter)}</b>
            <div className="row" style={{ margin: 0 }}>
              <span className="hint">
                Bloco comp. {Math.floor(cursorBar / 4) * 4 + 1}–{Math.min(theme.bars, Math.floor(cursorBar / 4) * 4 + 4)}:
              </span>
              <select
                aria-label="Aplicar solista no bloco de 4 compassos"
                value={theme.soloMap?.[cursorBar] ?? ''}
                onChange={e =>
                  setSoloForBlock4(cursorBar, (e.target.value || null) as TradingParticipant | null)
                }
              >
                <option value="">Solo no bloco: Banda normal</option>
                {ALL_TRADING_PARTICIPANTS.map(p => (
                  <option key={p} value={p}>
                    Bloco de 4 comp.: {PARTICIPANT_LABEL[p]}
                  </option>
                ))}
              </select>
              <button onClick={() => onCursorChange(null)}>Fechar editor</button>
            </div>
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
