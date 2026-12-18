// Enquadramento automático suave da partitura ao dar Play,
// descontando dinamicamente a altura da barra superior (<nav>) e da barra fixa (.transport)
// para que os controles fixos nunca escondam o início da partitura.

export function stickyHeaderOffsetPx(): number {
  if (typeof document === 'undefined') return 120;
  let total = 14; // respiro visual
  const nav = document.querySelector('nav');
  if (nav) total += nav.getBoundingClientRect().height;
  const transport = document.querySelector('.transport');
  if (transport) total += transport.getBoundingClientRect().height;
  return Math.round(total);
}

export function syncStickyOffsetVar(): number {
  const px = stickyHeaderOffsetPx();
  if (typeof document !== 'undefined') {
    document.documentElement.style.setProperty('--sticky-offset', `${px}px`);
  }
  return px;
}

/**
 * Rola suavemente a página para enquadrar o elemento da partitura abaixo das barras fixas.
 * Só rola se o elemento estiver parcialmente escondido sob a barra fixa ou abaixo da dobra.
 */
export function scrollScoreIntoView(el: HTMLElement | null, force = false) {
  if (!el || typeof window === 'undefined') return;
  const offset = syncStickyOffsetVar();
  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || 800;
  const alreadyFramed = rect.top >= offset - 8 && rect.top <= vh * 0.45;
  if (!force && alreadyFramed) return;

  const targetY = Math.max(0, window.scrollY + rect.top - offset);
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  window.scrollTo({ top: targetY, behavior: reduced ? 'auto' : 'smooth' });
}
