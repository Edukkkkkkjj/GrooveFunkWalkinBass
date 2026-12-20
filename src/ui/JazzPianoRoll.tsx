// Nível 4 · Piano Roll Interativo (estilo FL Studio) no Clube de Jazz
// - 7 canais independentes (Trompete, Trombone, Sax Tenor, Teclado, Guitarra, Baixo, Bateria)
// - Pré-preenchimento automático musical (nunca abre vazio) + "Restaurar padrão do canal"
// - Snap em 2 (Mínima), 1 (Semínima), 0.5 (Colcheia) e 0.25 (Semicolcheia) + zoom até 64 compassos
// - Mouse & toque (Pointer Events): clicar cria com preview, arrastar move, borda direita redimensiona,
//   botão Slide (triângulo estilo FL Studio) desenha rampa diagonal e valida vara no Trombone,
//   clique direito / duplo clique / Excluir remove, cursor laranja ao vivo no relógio único.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PPQ, barTicks, mod, pitchName, spellPc } from '../core/music';
import { BAND_CHANNELS, BandMixerState, CHANNEL_SPECS, writtenPitchLabel } from '../core/instrumentEngine';
import {
  MAX_JAZZ_THEME_BARS,
  MIN_JAZZ_THEME_BARS,
  appendFourBarsWithHarmony,
  removeFourBars,
} from '../core/jazzCustomThemes';
import {
  BandChannel,
  PIANO_ROLL_ARTICULATIONS,
  PIANO_ROLL_BASE_SEED,
  PIANO_ROLL_SNAPS,
  PianoRollArticulation,
  PianoRollNote,
  PianoRollSnap,
  addPianoRollNote,
  clampPianoRollMidi,
  getEffectivePianoRollNotes,
  hasPianoRollOverride,
  movePianoRollNote,
  pianoRollDisplayRows,
  pianoRollRangeForChannel,
  removePianoRollNote,
  resizePianoRollNote,
  restoreThemePianoRollChannel,
  setThemePianoRollChannel,
  snapBeat,
  updatePianoRollNote,
  validateSlideTarget,
} from '../core/pianoRoll';
import { JazzTheme, themeSegments } from '../data/jazzClub';
import { jazzEngine } from '../audio/jazzEngine';
import {
  buildPianoRollChannelBundle,
  serializeExportBundle,
  suggestedExportFilename,
} from '../core/exportImport';
import { download } from './store';

export interface JazzPianoRollProps {
  theme: JazzTheme;
  onChangeTheme: (next: JazzTheme) => void;
  playing: boolean;
  bandMixer?: BandMixerState;
  onToggleChannelMute?: (channel: BandChannel) => void;
  onRequestSaveAs?: () => void;
  onOverwriteCustom?: () => void;
  onImportJsonFile?: (file: File) => void;
  dirtyEdit?: boolean;
}

const CHANNEL_COLORS: Record<BandChannel, string> = {
  trumpet: '#E07A3F',
  trombone: '#C89B3C',
  sax: '#4C9A70',
  keys: '#4A8BB2',
  guitar: '#8A6BC1',
  bass: '#B85A6C',
  drums: '#6D8C54',
};

const ROW_HEIGHT = 24;
const KEY_WIDTH = 72;
const HEADER_HEIGHT = 34;

const ZOOM_LEVELS = [
  { id: 'compact', label: 'Compacto', pxPerBeat: 32 },
  { id: 'normal', label: 'Normal', pxPerBeat: 52 },
  { id: 'detail', label: 'Zoom +', pxPerBeat: 84 },
] as const;

interface DragSession {
  mode: 'move' | 'resize';
  noteId: string;
  originClientX: number;
  originClientY: number;
  origStartBeat: number;
  origDurationBeats: number;
  origMidi: number;
  lastPreviewMidi: number;
  moved: boolean;
}

export function JazzPianoRoll({
  theme,
  onChangeTheme,
  playing,
  bandMixer,
  onToggleChannelMute,
  onRequestSaveAs,
  onOverwriteCustom,
  onImportJsonFile,
  dirtyEdit = false,
}: JazzPianoRollProps) {
  const [channel, setChannel] = useState<BandChannel>('trumpet');
  const [snap, setSnap] = useState<PianoRollSnap>(0.5);
  const [pxPerBeat, setPxPerBeat] = useState<number>(52);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [slideMode, setSlideMode] = useState<boolean>(false);
  const [followPlayhead, setFollowPlayhead] = useState<boolean>(true);
  const [hoverMidi, setHoverMidi] = useState<number | null>(null);
  const [playheadBeat, setPlayheadBeat] = useState<number | null>(null);

  const gridRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);
  const pendingTapRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    cell: { snappedBeat: number; midi: number };
    cancelled: boolean;
  } | null>(null);
  const programmaticScrollRef = useRef<boolean>(false);
  const notesRef = useRef<PianoRollNote[]>([]);
  const themeRef = useRef<JazzTheme>(theme);
  themeRef.current = theme;

  const barLen = barTicks(theme.meter);
  const beatsPerBar = Math.max(1, Math.round(barLen / PPQ));
  const totalBeats = theme.bars * beatsPerBar;
  const totalWidth = Math.max(480, totalBeats * pxPerBeat);

  const segs = useMemo(() => themeSegments(theme), [theme]);
  const barChords = useMemo(() => {
    return Array.from({ length: theme.bars }, (_, b) => {
      const t0 = b * barLen;
      const inBar = segs.filter(s => s.start >= t0 && s.start < t0 + barLen);
      return inBar.length ? inBar.map(s => s.symbol).join(' ') : (segs[0]?.symbol ?? '');
    });
  }, [theme.bars, barLen, segs]);

  const rows = useMemo(() => pianoRollDisplayRows(channel), [channel]);
  const range = useMemo(() => pianoRollRangeForChannel(channel), [channel]);
  const isEdited = hasPianoRollOverride(theme, channel);

  const notes = useMemo(() => getEffectivePianoRollNotes(theme, channel, PIANO_ROLL_BASE_SEED), [theme, channel]);
  notesRef.current = notes;

  const selectedNote = useMemo(
    () => notes.find(n => n.id === selectedId) ?? null,
    [notes, selectedId],
  );

  // Ao trocar de canal ou tema, desliga modo slide e limpa seleção se o ID não existir mais
  useEffect(() => {
    if (selectedId && !notes.some(n => n.id === selectedId)) {
      setSelectedId(null);
    }
  }, [notes, selectedId]);

  useEffect(() => {
    setSlideMode(false);
    setSelectedId(null);
  }, [channel, theme.id]);

  // Cursor laranja suave sincronizado ao AudioContext.currentTime durante o playback
  useEffect(() => {
    if (!playing) {
      setPlayheadBeat(null);
      return;
    }
    let raf = 0;
    const tick = () => {
      const p = jazzEngine.position();
      if (p.playing) {
        setPlayheadBeat(p.tick / PPQ);
      } else {
        setPlayheadBeat(null);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  // Acompanhamento automático do cursor (`Follow Playhead`) durante o playback
  useEffect(() => {
    if (!followPlayhead || playheadBeat === null) return;
    const scroller = scrollRef.current;
    if (!scroller) return;
    const cursorX = playheadBeat * pxPerBeat;
    const visibleWidth = Math.max(120, scroller.clientWidth - KEY_WIDTH);
    const leftEdge = scroller.scrollLeft;
    const rightEdge = leftEdge + visibleWidth;
    if (cursorX < leftEdge + 24 || cursorX > rightEdge - Math.min(120, visibleWidth * 0.25)) {
      const target = Math.max(0, cursorX - visibleWidth * 0.2);
      programmaticScrollRef.current = true;
      scroller.scrollLeft = target;
      requestAnimationFrame(() => {
        programmaticScrollRef.current = false;
      });
    }
  }, [followPlayhead, playheadBeat, pxPerBeat]);

  const commitChannelNotes = useCallback(
    (nextNotes: PianoRollNote[]) => {
      const nextTheme = setThemePianoRollChannel(themeRef.current, channel, nextNotes);
      themeRef.current = nextTheme;
      onChangeTheme(nextTheme);
    },
    [channel, onChangeTheme],
  );

  const rowIndexForMidi = useCallback(
    (midi: number) => {
      const idx = rows.findIndex(r => r.midi === midi);
      if (idx >= 0) return idx;
      let best = 0;
      let bestDist = Infinity;
      rows.forEach((r, i) => {
        const d = Math.abs(r.midi - midi);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
      return best;
    },
    [rows],
  );

  const pointerToCell = useCallback(
    (clientX: number, clientY: number) => {
      const el = gridRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      const x = Math.max(0, Math.min(totalWidth - 1, clientX - rect.left));
      const y = Math.max(0, Math.min(rows.length * ROW_HEIGHT - 1, clientY - rect.top));
      const beatRaw = x / pxPerBeat;
      const rowIdx = Math.max(0, Math.min(rows.length - 1, Math.floor(y / ROW_HEIGHT)));
      const row = rows[rowIdx];
      return {
        beatRaw,
        snappedBeat: Math.min(Math.max(0, totalBeats - 0.25), snapBeat(beatRaw, snap)),
        midi: clampPianoRollMidi(channel, row.midi),
        rawMidi: row.midi,
      };
    },
    [totalWidth, rows, pxPerBeat, totalBeats, snap, channel],
  );

  // Listeners globais para arrastar / redimensionar notas com mouse ou toque
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.originClientX;
      const dy = e.clientY - drag.originClientY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;

      if (drag.mode === 'move') {
        const deltaBeats = dx / pxPerBeat;
        const nextStart = drag.origStartBeat + deltaBeats;
        const deltaRows = Math.round(dy / ROW_HEIGHT);
        const origIdx = rowIndexForMidi(drag.origMidi);
        const nextIdx = Math.max(0, Math.min(rows.length - 1, origIdx + deltaRows));
        const nextMidi = clampPianoRollMidi(channel, rows[nextIdx].midi);
        setHoverMidi(nextMidi);

        const nextNotes = movePianoRollNote(notesRef.current, drag.noteId, nextStart, nextMidi, totalBeats, snap);
        commitChannelNotes(nextNotes);

        if (nextMidi !== drag.lastPreviewMidi) {
          drag.lastPreviewMidi = nextMidi;
          const updated = nextNotes.find(n => n.id === drag.noteId);
          if (updated) void jazzEngine.previewPianoRollNote(updated);
        }
      } else {
        const deltaBeats = dx / pxPerBeat;
        const nextDur = Math.max(0.25, drag.origDurationBeats + deltaBeats);
        const nextNotes = resizePianoRollNote(notesRef.current, drag.noteId, nextDur, totalBeats, snap);
        commitChannelNotes(nextNotes);
      }
    };

    const onPointerUp = () => {
      if (dragRef.current) {
        dragRef.current = null;
        setHoverMidi(null);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [pxPerBeat, rows, rowIndexForMidi, channel, totalBeats, snap, commitChannelNotes]);

  function handleGridPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.pr-note')) return;
    const cell = pointerToCell(e.clientX, e.clientY);
    if (!cell) return;

    // Aguarda pointerup com deslocamento < 8 px para distinguir toque curto de rolagem touch na grade!
    pendingTapRef.current = {
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      cell: { snappedBeat: cell.snappedBeat, midi: cell.midi },
      cancelled: false,
    };
  }

  function handleGridPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const tap = pendingTapRef.current;
    if (!tap || tap.pointerId !== e.pointerId || tap.cancelled) return;
    if (Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) >= 8) {
      tap.cancelled = true;
    }
  }

  function handleGridPointerUp(e: React.PointerEvent<HTMLDivElement>) {
    const tap = pendingTapRef.current;
    pendingTapRef.current = null;
    if (!tap || tap.pointerId !== e.pointerId || tap.cancelled) return;
    if (Math.hypot(e.clientX - tap.clientX, e.clientY - tap.clientY) >= 8) return;

    const { cell } = tap;
    // Se o Modo Slide estiver ativo com uma nota selecionada, define o alvo `slideToMidi`!
    if (slideMode && selectedNote && channel !== 'drums') {
      const nextNotes = updatePianoRollNote(notes, selectedNote.id, { slideToMidi: cell.midi }, totalBeats);
      commitChannelNotes(nextNotes);
      const updated = nextNotes.find(n => n.id === selectedNote.id);
      if (updated) void jazzEngine.previewPianoRollNote(updated);
      setSlideMode(false);
      return;
    }

    // Cria nova nota na célula vazia clicada/tocada com preview sonoro imediato
    const defaultVel = channel === 'drums' ? 92 : 96;
    const { notes: nextNotes, created } = addPianoRollNote(
      notes,
      {
        channel,
        midi: cell.midi,
        startBeat: cell.snappedBeat,
        durationBeats: channel === 'drums' ? 0.25 : Math.max(snap, 0.5),
        velocity: defaultVel,
        articulation: 'normal',
      },
      totalBeats,
      snap,
    );
    commitChannelNotes(nextNotes);
    setSelectedId(created.id);
    setHoverMidi(created.midi);
    void jazzEngine.previewPianoRollNote(created);
  }

  function startNoteDrag(e: React.PointerEvent, note: PianoRollNote, mode: 'move' | 'resize') {
    if (e.button !== 0) return;
    e.stopPropagation();
    setSelectedId(note.id);
    setHoverMidi(note.midi);
    dragRef.current = {
      mode,
      noteId: note.id,
      originClientX: e.clientX,
      originClientY: e.clientY,
      origStartBeat: note.startBeat,
      origDurationBeats: note.durationBeats,
      origMidi: note.midi,
      lastPreviewMidi: note.midi,
      moved: false,
    };
    if (mode === 'move') {
      void jazzEngine.previewPianoRollNote(note);
    }
  }

  function handleDeleteNote(noteId: string) {
    const nextNotes = removePianoRollNote(notes, noteId);
    commitChannelNotes(nextNotes);
    if (selectedId === noteId) setSelectedId(null);
  }

  function handleRestoreChannel() {
    onChangeTheme(restoreThemePianoRollChannel(theme, channel));
    setSelectedId(null);
    setSlideMode(false);
  }

  function handleClearChannel() {
    commitChannelNotes([]);
    setSelectedId(null);
    setSlideMode(false);
  }

  const selectedSlideValidation = useMemo(() => {
    if (!selectedNote || selectedNote.slideToMidi === undefined) return null;
    return validateSlideTarget(channel, selectedNote.midi, selectedNote.slideToMidi);
  }, [selectedNote, channel]);

  const gridHeight = rows.length * ROW_HEIGHT;
  const noteColor = CHANNEL_COLORS[channel];

  const currentChannelMuted = !!bandMixer?.[channel]?.mute;

  return (
    <div className="level-panel pr-root">
      {/* CABEÇALHO + COMPASSOS DINÂMICOS (ATÉ 64) + AÇÕES DE SALVAMENTO / RESTAURAÇÃO */}
      <div className="card-head">
        <div>
          <span className="deck-kicker">
            Nível 4 · Piano Roll (Fonte Única de Verdade no Áudio) · Som real (C4 = 60) · {theme.bars}/{MAX_JAZZ_THEME_BARS} compassos
          </span>
          <h3>Editor Nota por Nota — {CHANNEL_SPECS[channel].name}</h3>
        </div>
        <div className="row wrap" style={{ margin: 0 }}>
          <button
            disabled={theme.bars >= MAX_JAZZ_THEME_BARS}
            title={`Adicionar 4 compassos (até ${MAX_JAZZ_THEME_BARS})`}
            onClick={() => onChangeTheme(appendFourBarsWithHarmony(theme))}
          >
            + 4 compassos
          </button>
          <button
            disabled={theme.bars <= MIN_JAZZ_THEME_BARS}
            title={`Remover 4 compassos (mínimo ${MIN_JAZZ_THEME_BARS})`}
            onClick={() => onChangeTheme(removeFourBars(theme))}
          >
            − 4 compassos
          </button>
          {isEdited && (
            <button onClick={handleRestoreChannel} title="Voltar às notas geradas automaticamente para este canal">
              ↺ Restaurar padrão do canal
            </button>
          )}
          <button onClick={handleClearChannel} title="Apagar todas as notas deste canal">
            Limpar canal
          </button>
          <button
            title="Exportar somente as notas deste canal do Piano Roll em .json"
            onClick={() => {
              const bundle = buildPianoRollChannelBundle(theme.id, channel, notes);
              download(suggestedExportFilename(bundle), serializeExportBundle(bundle), 'application/json');
            }}
          >
            ⬇ Exportar canal (.json)
          </button>
          {onImportJsonFile && (
            <>
              <button
                title="Importar arquivo .json de Piano Roll, tema ou backup do Groove Lab"
                onClick={() => importInputRef.current?.click()}
              >
                ⬆ Importar (.json)
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json,application/json"
                style={{ display: 'none' }}
                onChange={e => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onImportJsonFile(file);
                }}
              />
            </>
          )}
          {onRequestSaveAs && (
            <button onClick={onRequestSaveAs}>Salvar como personalizado</button>
          )}
          {theme.custom && dirtyEdit && onOverwriteCustom && (
            <button className="primary" onClick={onOverwriteCustom}>✓ Atualizar salvo</button>
          )}
        </div>
      </div>

      {/* SELETOR DE 7 CANAIS */}
      <div className="pr-channel-tabs" role="tablist" aria-label="Canais do Piano Roll">
        {BAND_CHANNELS.map(ch => {
          const edited = hasPianoRollOverride(theme, ch);
          const muted = !!bandMixer?.[ch]?.mute;
          const isActive = ch === channel;
          return (
            <button
              key={ch}
              role="tab"
              aria-selected={isActive}
              className={'pr-ch-tab' + (isActive ? ' active' : '') + (edited ? ' edited' : '') + (muted ? ' muted' : '')}
              style={{ '--ch-color': CHANNEL_COLORS[ch] } as React.CSSProperties}
              onClick={() => setChannel(ch)}
            >
              <i className="pr-ch-dot" aria-hidden="true" />
              <span>{CHANNEL_SPECS[ch].shortName}</span>
              {muted && <span title="Mudo na Mesa de Som">🔇</span>}
              {edited && <em className="pr-edited-badge" title="Canal editado no Piano Roll">Editado</em>}
            </button>
          );
        })}
      </div>

      {currentChannelMuted && (
        <div className="vocal-caution" role="status" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span>
            <b>🔇 {CHANNEL_SPECS[channel].shortName} está mudo na Mesa de Som:</b> as notas desenhadas abaixo só vão soar quando o canal estiver ativo.
          </span>
          {onToggleChannelMute && (
            <button className="primary" onClick={() => onToggleChannelMute(channel)}>
              🔊 Ativar {CHANNEL_SPECS[channel].shortName} agora
            </button>
          )}
        </div>
      )}

      {/* BARRA DE FERRAMENTAS: SNAP, ZOOM, MODO SLIDE (TRIÂNGULO FL STUDIO) */}
      <div className="pr-toolbar">
        <div className="row wrap" style={{ margin: 0 }}>
          <span className="hint">Grade (Snap):</span>
          <div className="seg" role="group" aria-label="Subdivisão da grade">
            {PIANO_ROLL_SNAPS.map(s => (
              <button
                key={s.value}
                className={snap === s.value ? 'active' : ''}
                onClick={() => setSnap(s.value)}
              >
                {s.label}
              </button>
            ))}
          </div>

          <span className="hint" style={{ marginLeft: 4 }}>Zoom:</span>
          <div className="seg" role="group" aria-label="Zoom horizontal">
            {ZOOM_LEVELS.map(z => (
              <button
                key={z.id}
                className={pxPerBeat === z.pxPerBeat ? 'active' : ''}
                onClick={() => setPxPerBeat(z.pxPerBeat)}
              >
                {z.label}
              </button>
            ))}
          </div>

          {channel !== 'drums' && (
            <button
              className={slideMode ? 'primary' : ''}
              disabled={!selectedNote}
              title="Modo Slide (FL Studio): selecione uma nota e clique na altura de destino na grade"
              onClick={() => setSlideMode(v => !v)}
            >
              ◢ {slideMode ? 'Clique no destino do Slide…' : 'Slide'}
            </button>
          )}

          <button
            className={followPlayhead ? 'active' : ''}
            title="Rolar automaticamente acompanhando o cursor laranja durante o playback"
            onClick={() => setFollowPlayhead(v => !v)}
          >
            {followPlayhead ? '✓ Seguir cursor' : 'Seguir cursor'}
          </button>
        </div>

        <span className="tag">
          {notes.length} notas · Tessitura: {channel === 'drums' ? '9 peças' : `${pitchName(range.min, spellPc(mod(range.min, 12), true))}–${pitchName(range.max, spellPc(mod(range.max, 12), true))}`}
          {isEdited ? ' · Prioridade ativa no áudio' : ' · Pré-preenchido do tema'}
        </span>
      </div>

      {/* BARRA DA NOTA SELECIONADA: VELOCITY, ARTICULAÇÃO, SLIDE E EXCLUIR */}
      <div className="pr-inspector">
        {selectedNote ? (
          <>
            <div className="pr-insp-info">
              <strong>
                {channel === 'drums'
                  ? rows.find(r => r.midi === selectedNote.midi)?.label ?? `MIDI ${selectedNote.midi}`
                  : pitchName(selectedNote.midi, spellPc(mod(selectedNote.midi, 12), true))}
              </strong>
              {(channel === 'trumpet' || channel === 'sax') && (
                <small className="hint">
                  (escrito {writtenPitchLabel(selectedNote.midi, channel, true)})
                </small>
              )}
              <span className="hint">
                Comp. {Math.floor(selectedNote.startBeat / beatsPerBar) + 1} · Tempo {(selectedNote.startBeat % beatsPerBar) + 1} · Dur. {selectedNote.durationBeats}t
              </span>
            </div>

            <label className="pr-insp-ctrl">
              Vel <b>{selectedNote.velocity}</b>
              <input
                type="range"
                min={1}
                max={127}
                aria-label="Velocity da nota selecionada"
                value={selectedNote.velocity}
                onChange={e => {
                  const nextNotes = updatePianoRollNote(notes, selectedNote.id, { velocity: +e.target.value }, totalBeats);
                  commitChannelNotes(nextNotes);
                }}
              />
            </label>

            <label className="pr-insp-ctrl">
              Articulação
              <select
                aria-label="Articulação da nota selecionada"
                value={selectedNote.articulation ?? 'normal'}
                onChange={e => {
                  const nextNotes = updatePianoRollNote(
                    notes,
                    selectedNote.id,
                    { articulation: e.target.value as PianoRollArticulation },
                    totalBeats,
                  );
                  commitChannelNotes(nextNotes);
                  const updated = nextNotes.find(n => n.id === selectedNote.id);
                  if (updated) void jazzEngine.previewPianoRollNote(updated);
                }}
              >
                {PIANO_ROLL_ARTICULATIONS.map(a => (
                  <option key={a.id} value={a.id}>{a.label}</option>
                ))}
              </select>
            </label>

            {channel !== 'drums' && (
              <div className="pr-insp-ctrl">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                  ◢ Slide para
                  <select
                    aria-label="Alvo de Slide da nota selecionada"
                    value={selectedNote.slideToMidi ?? ''}
                    onChange={e => {
                      const val = e.target.value === '' ? undefined : +e.target.value;
                      const nextNotes = updatePianoRollNote(notes, selectedNote.id, { slideToMidi: val }, totalBeats);
                      commitChannelNotes(nextNotes);
                      const updated = nextNotes.find(n => n.id === selectedNote.id);
                      if (updated) void jazzEngine.previewPianoRollNote(updated);
                    }}
                  >
                    <option value="">Sem slide</option>
                    {rows
                      .filter(r => r.inRange && r.midi !== selectedNote.midi)
                      .map(r => (
                        <option key={r.midi} value={r.midi}>
                          {r.label} ({r.midi > selectedNote.midi ? `+${r.midi - selectedNote.midi}` : `${r.midi - selectedNote.midi}`} st)
                        </option>
                      ))}
                  </select>
                </label>
              </div>
            )}

            <button className="danger" onClick={() => handleDeleteNote(selectedNote.id)}>
              × Excluir
            </button>
          </>
        ) : (
          <span className="hint">
            Clique em qualquer célula vazia para criar nota · Arraste para mover · Arraste a borda direita para redimensionar · Duplo clique ou botão direito para apagar.
          </span>
        )}
      </div>

      {selectedSlideValidation?.warning && (
        <div className="vocal-caution" role="status" style={{ marginBottom: 8 }}>
          <b>Aviso físico do Trombone:</b> {selectedSlideValidation.warning}
        </div>
      )}

      {/* ÁREA ROLÁVEL DO PIANO ROLL (TECLAS LATERAIS + GRADE + NOTAS + SLIDES SVG + CURSOR) */}
      <div
        className="pr-viewport"
        ref={scrollRef}
        onScroll={() => {
          if (!programmaticScrollRef.current && playing && followPlayhead) {
            setFollowPlayhead(false);
          }
        }}
      >
        <div className="pr-canvas-wrap" style={{ width: KEY_WIDTH + totalWidth }}>
          {/* CABEÇALHO DE COMPASSOS E ACORDES */}
          <div className="pr-header-row" style={{ height: HEADER_HEIGHT }}>
            <div className="pr-corner" style={{ width: KEY_WIDTH }}>
              {channel === 'drums' ? 'Peças' : 'Notas'}
            </div>
            <div className="pr-timeline-head" style={{ width: totalWidth }}>
              {Array.from({ length: theme.bars }, (_, b) => (
                <div
                  key={b}
                  className="pr-bar-header"
                  style={{ left: b * beatsPerBar * pxPerBeat, width: beatsPerBar * pxPerBeat }}
                >
                  <span className="pr-bar-num">{b + 1}</span>
                  <strong className="pr-bar-chord">{barChords[b]}</strong>
                </div>
              ))}
            </div>
          </div>

          {/* CORPO: BARRA LATERAL DE TECLAS + GRADE INTERATIVA */}
          <div className="pr-body-row" style={{ height: gridHeight }}>
            {/* TECLADO LATERAL */}
            <div className="pr-keys-col" style={{ width: KEY_WIDTH, height: gridHeight }}>
              {rows.map(r => {
                const isHover = hoverMidi === r.midi || selectedNote?.midi === r.midi;
                return (
                  <button
                    key={r.midi}
                    type="button"
                    className={[
                      'pr-key',
                      r.isBlack ? 'black' : 'white',
                      r.inRange ? 'in-range' : 'out-range',
                      isHover ? 'active-key' : '',
                    ].join(' ')}
                    style={{ height: ROW_HEIGHT }}
                    title={`${r.label} (MIDI ${r.midi})${r.inRange ? ' · Tessitura recomendada' : ' · Fora da tessitura'}`}
                    onClick={() => {
                      const previewNote: PianoRollNote = {
                        id: 'preview',
                        channel,
                        midi: clampPianoRollMidi(channel, r.midi),
                        startBeat: 0,
                        durationBeats: 0.5,
                        velocity: 92,
                        articulation: 'normal',
                      };
                      void jazzEngine.previewPianoRollNote(previewNote);
                    }}
                  >
                    <span>{r.label}</span>
                  </button>
                );
              })}
            </div>

            {/* GRADE DE CÉLULAS + NOTAS */}
            <div
              ref={gridRef}
              className={'pr-grid' + (slideMode ? ' slide-mode' : '')}
              style={{
                width: totalWidth,
                height: gridHeight,
                '--beat-px': `${pxPerBeat}px`,
                '--bar-px': `${beatsPerBar * pxPerBeat}px`,
                '--snap-px': `${Math.max(8, snap * pxPerBeat)}px`,
              } as React.CSSProperties}
              onPointerDown={handleGridPointerDown}
              onPointerMove={handleGridPointerMove}
              onPointerUp={handleGridPointerUp}
              onPointerCancel={() => { pendingTapRef.current = null; }}
            >
              {/* FAIXAS HORIZONTAIS (TECLAS PRETAS / FORA DE TESSITURA) */}
              {rows.map((r, idx) => (
                <div
                  key={r.midi}
                  className={[
                    'pr-row-bg',
                    r.isBlack ? 'black' : '',
                    !r.inRange ? 'out-range' : '',
                    hoverMidi === r.midi ? 'hover-row' : '',
                  ].join(' ')}
                  style={{ top: idx * ROW_HEIGHT, height: ROW_HEIGHT }}
                />
              ))}

              {/* OVERLAY SVG DE RAMPAS DE SLIDE / PORTAMENTO */}
              <svg
                className="pr-slides-svg"
                width={totalWidth}
                height={gridHeight}
                aria-hidden="true"
              >
                {notes
                  .filter(n => n.slideToMidi !== undefined && channel !== 'drums')
                  .map(n => {
                    const y1 = rowIndexForMidi(n.midi) * ROW_HEIGHT + ROW_HEIGHT / 2;
                    const y2 = rowIndexForMidi(n.slideToMidi!) * ROW_HEIGHT + ROW_HEIGHT / 2;
                    const x1 = n.startBeat * pxPerBeat + Math.max(8, n.durationBeats * pxPerBeat * 0.45);
                    const x2 = (n.startBeat + n.durationBeats) * pxPerBeat;
                    const val = validateSlideTarget(channel, n.midi, n.slideToMidi!);
                    return (
                      <g key={`slide-${n.id}`}>
                        <line
                          x1={x1}
                          y1={y1}
                          x2={x2}
                          y2={y2}
                          stroke={val.valid ? '#F5A64A' : '#E05B47'}
                          strokeWidth={2.2}
                          strokeDasharray={val.valid ? undefined : '4 3'}
                        />
                        <circle
                          cx={x2}
                          cy={y2}
                          r={4}
                          fill={val.valid ? '#F5A64A' : '#E05B47'}
                        />
                      </g>
                    );
                  })}
              </svg>

              {/* BLOCOS DE NOTAS */}
              {notes.map(n => {
                const top = rowIndexForMidi(n.midi) * ROW_HEIGHT + 2;
                const left = n.startBeat * pxPerBeat;
                const width = Math.max(14, n.durationBeats * pxPerBeat - 2);
                const isSelected = n.id === selectedId;
                const articShort =
                  PIANO_ROLL_ARTICULATIONS.find(a => a.id === (n.articulation ?? 'normal'))?.short ?? '';
                const velOpacity = 0.55 + (n.velocity / 127) * 0.45;
                const label =
                  channel === 'drums'
                    ? rows.find(r => r.midi === n.midi)?.label ?? ''
                    : pitchName(n.midi, spellPc(mod(n.midi, 12), true));

                return (
                  <div
                    key={n.id}
                    className={'pr-note' + (isSelected ? ' selected' : '') + (n.articulation === 'ghost' ? ' ghost' : '')}
                    style={{
                      top,
                      left,
                      width,
                      height: ROW_HEIGHT - 4,
                      backgroundColor: noteColor,
                      opacity: velOpacity,
                    }}
                    title={`${label} · Vel ${n.velocity} · ${n.articulation ?? 'normal'}${n.slideToMidi !== undefined ? ` · Slide → ${pitchName(n.slideToMidi, spellPc(mod(n.slideToMidi, 12), true))}` : ''}`}
                    onPointerDown={e => startNoteDrag(e, n, 'move')}
                    onDoubleClick={e => {
                      e.stopPropagation();
                      handleDeleteNote(n.id);
                    }}
                    onContextMenu={e => {
                      e.preventDefault();
                      e.stopPropagation();
                      handleDeleteNote(n.id);
                    }}
                  >
                    <span className="pr-note-label">
                      {width >= 30 ? label : ''}
                      {articShort ? ` ${articShort}` : ''}
                      {n.slideToMidi !== undefined ? ' ◢' : ''}
                    </span>
                    <div
                      className="pr-note-resize"
                      title="Arraste para redimensionar duração"
                      onPointerDown={e => startNoteDrag(e, n, 'resize')}
                    />
                  </div>
                );
              })}

              {/* CURSOR LARANJA AO VIVO SINCRONIZADO AO AudioContext.currentTime */}
              {playheadBeat !== null && (
                <div
                  className="pr-playhead"
                  style={{ left: Math.max(0, Math.min(totalWidth, playheadBeat * pxPerBeat)) }}
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
