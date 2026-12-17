// Coreografia do palco (puro): quando cada elemento entra e com que pose, em função do relógio de áudio.

/** Cor fixa por nome de nota (Dó…Si), igual na pauta, na legenda e no braço. */
export const NOTE_COLORS = ['#e03131', '#e8590c', '#b08900', '#2b8a3e', '#1971c2', '#7048e8', '#c2255c'];

export type Layer = 'space' | 'line' | 'clef' | 'ref' | 'note' | 'fig';
export const ENTER = 0.45; // segundos que dura uma entrada

export interface Item { id: string; layer: Layer; x: number; y: number; col?: number }
export interface Cue { id: string; kind: 'enter' | 'move'; layer: Layer; start: number; dx: number; dy: number }

const ORDER: Layer[] = ['line', 'space', 'clef', 'ref', 'note', 'fig'];
const STEP: Record<Layer, number> = { line: 0.09, space: 0.22, clef: 0.3, ref: 0.2, note: 0.5, fig: 0.12 };

/** O que é novo (entra) e o que mudou de lugar (desliza), em relação à cena anterior. */
export function diffScene(before: Map<string, { x: number; y: number }>, items: Item[]) {
  const fresh: Item[] = [], moved: (Item & { dx: number; dy: number })[] = [];
  for (const it of items) {
    const old = before.get(it.id);
    if (!old) fresh.push(it);
    else if (Math.abs(old.x - it.x) > 0.5 || Math.abs(old.y - it.y) > 0.5) moved.push({ ...it, dx: old.x - it.x, dy: old.y - it.y });
  }
  fresh.sort((a, b) => ORDER.indexOf(a.layer) - ORDER.indexOf(b.layer) || a.x - b.x || b.y - a.y);
  return { fresh, moved };
}

/**
 * Agenda as entradas a partir de `t0` (relógio de áudio). `noteStarts` são os instantes em que
 * cada nota nova soa: a animação começa antes, para a nota "pousar" junto com o som.
 */
export function cues(diff: ReturnType<typeof diffScene>, t0: number, noteStarts: number[] = [], colStarts?: number[]): Cue[] {
  let t = t0, n = 0;
  const out: Cue[] = diff.moved.map(m => ({ id: m.id, kind: 'move', layer: m.layer, start: t0, dx: m.dx, dy: m.dy }));
  for (const it of diff.fresh) {
    // pauta de harmonia: a estrutura entra junta e cada coluna pousa no instante em que soa (a 1ª já está montada)
    if (colStarts) {
      if (it.col === undefined) { out.push({ id: it.id, kind: 'enter', layer: it.layer, start: t0, dx: 0, dy: 0 }); continue; }
      if (it.col > 0 && colStarts[it.col] !== undefined) out.push({ id: it.id, kind: 'enter', layer: it.layer, start: colStarts[it.col] - ENTER, dx: 0, dy: -36 });
      continue;
    }
    const sounded = it.layer === 'note' ? noteStarts[n++] : undefined;
    const start = sounded !== undefined ? sounded - ENTER : t;
    out.push({ id: it.id, kind: 'enter', layer: it.layer, start, dx: it.layer === 'note' || it.layer === 'fig' ? 0 : -90, dy: it.layer === 'note' || it.layer === 'fig' ? -90 : 0 });
    if (sounded === undefined) t += STEP[it.layer];
  }
  return out;
}

const ease = (p: number) => 1 - (1 - p) ** 3;

/** Pose no instante `now`: deslocamento, opacidade e desfoque na direção do movimento. */
export function pose(cue: Cue, now: number) {
  const raw = (now - cue.start) / ENTER;
  const p = raw > 0.999 ? 1 : Math.max(0, raw); // tolera o arredondamento do relógio
  const left = 1 - ease(p);
  const speed = (1 - p) ** 2; // velocidade da curva: é ela que borra
  return {
    done: p >= 1,
    dx: cue.dx * left || 0,
    dy: cue.dy * left || 0,
    opacity: cue.kind === 'move' ? 1 : Math.min(1, p * 2.5),
    blurX: Math.min(18, Math.abs(cue.dx) * speed * 0.2),
    blurY: Math.min(18, Math.abs(cue.dy) * speed * 0.2),
  };
}
