// Anima o que mudou na cena, lendo só o relógio de áudio (sem timers paralelos).
import { RefObject, useLayoutEffect, useRef } from 'react';
import { engine } from '../audio/engine';
import { Cue, Item, Layer, cues, diffScene, pose } from './motion';

const NS = 'http://www.w3.org/2000/svg';
type Positions = Map<string, { x: number; y: number }>;

/**
 * @param scene identifica o passo; @param replay repete a entrada do mesmo passo
 * @param soundNotes recebe as notas novas (na ordem da tela) e toca: devolve quando cada uma soa
 */
export function useStage(box: RefObject<HTMLElement | null>, scene: string, replay: number, soundNotes: (notes: { note: string; index: number }[]) => Promise<number[]>, soundColumns?: () => Promise<number[]>) {
  const memory = useRef<{ scene: string; before: Positions; now: Positions }>({ scene: '', before: new Map(), now: new Map() });

  useLayoutEffect(() => {
    const svg = box.current?.querySelector('svg.lstaff');
    if (!svg) return;
    const nodes = new Map<string, SVGGElement>();
    const items: Item[] = [...svg.querySelectorAll<SVGGElement>('[data-id]')].map(g => {
      nodes.set(g.dataset.id!, g);
      return { id: g.dataset.id!, layer: g.dataset.layer as Layer, x: +g.dataset.x!, y: +g.dataset.y!, col: g.dataset.col !== undefined ? +g.dataset.col : undefined };
    });
    const mem = memory.current;
    if (mem.scene !== scene) { mem.before = mem.now; mem.scene = scene; }
    mem.now = new Map(items.map(i => [i.id, i]));
    const diff = diffScene(mem.before, items);
    const newNotes = diff.fresh.filter(i => i.layer === 'note').map(i => ({ note: nodes.get(i.id)!.dataset.note!, index: +nodes.get(i.id)!.dataset.index! }));

    let raf = 0, dead = false;
    const filters: Element[] = [];
    const reset = (g: SVGGElement) => { g.removeAttribute('transform'); g.removeAttribute('filter'); g.style.opacity = ''; };
    const showAll = () => { nodes.forEach(reset); filters.forEach(f => f.remove()); };
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const byColumn = !!soundColumns && items.some(i => i.col !== undefined);
    // na pauta de harmonia a 1ª coluna já nasce montada; o resto espera o seu instante
    if (!still) diff.fresh.forEach(i => { if (!(byColumn && i.col === 0)) nodes.get(i.id)!.style.opacity = '0'; });

    const run = async () => {
      await engine.init();
      if (dead) return; // o passo já mudou: nada de som atrasado
      const starts = newNotes.length ? await soundNotes(newNotes) : [];
      const colStarts = byColumn ? await soundColumns!() : undefined;
      if (dead || still) return showAll();
      const ctx = engine.ctx!;
      const latency = ctx.outputLatency || ctx.baseLatency || 0;
      const list: (Cue & { g: SVGGElement; blur: SVGFEGaussianBlurElement })[] = cues(diff, ctx.currentTime - latency + 0.05, starts, colStarts?.length ? colStarts.map(t => t) : undefined).map((c, i) => {
        const filter = document.createElementNS(NS, 'filter');
        const id = `mb-${scene}-${replay}-${i}`.replace(/[^\w-]/g, '_');
        // área em coordenadas da pauta: linhas retas têm altura zero e sumiriam com a área padrão
        Object.entries({ id, filterUnits: 'userSpaceOnUse', x: '-200', y: '-200', width: '1600', height: '700' }).forEach(([k, v]) => filter.setAttribute(k, v));
        const blur = document.createElementNS(NS, 'feGaussianBlur') as SVGFEGaussianBlurElement;
        filter.appendChild(blur);
        svg.querySelector('defs')!.appendChild(filter);
        filters.push(filter);
        const g = nodes.get(c.id)!;
        g.setAttribute('filter', `url(#${id})`);
        return { ...c, g, blur };
      });
      const frame = () => {
        const now = ctx.currentTime - latency;
        let pending = false;
        for (const c of list) {
          const p = pose(c, now);
          if (p.done) { reset(c.g); continue; }
          pending = true;
          c.g.setAttribute('transform', `translate(${p.dx.toFixed(2)} ${p.dy.toFixed(2)})`);
          c.g.style.opacity = String(p.opacity);
          c.blur.setAttribute('stdDeviation', `${p.blurX.toFixed(2)} ${p.blurY.toFixed(2)}`);
        }
        if (pending) raf = requestAnimationFrame(frame);
        else filters.forEach(f => f.remove());
      };
      frame();
    };
    // sem um clique prévio o navegador não libera o relógio de áudio: mostrar parado
    if (navigator.userActivation?.hasBeenActive === false) showAll();
    else run().catch(showAll);
    return () => { dead = true; cancelAnimationFrame(raf); showAll(); };
  }, [scene, replay]);
}
