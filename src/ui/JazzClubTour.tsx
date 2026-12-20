// Tour Interativo com Spotlight para o Clube de Jazz:
// Escurece o fundo sem apagá-lo (rgba(0, 0, 0, 0.68)), destaca apenas o controle em foco
// com recorte luminoso (box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.68)) e exibe cartão explicativo ao lado.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  JAZZ_TOUR_STEPS,
  JAZZ_TOUR_STORAGE_KEY,
  JazzTourStep,
  RectLike,
  TourLayout,
  computeTourLayout,
  hasSeenJazzTour,
  markJazzTourSeen,
  needsScrollIntoView,
  shouldAutoOpenJazzTour,
  tourActionFromKey,
} from '../core/jazzTour';

export {
  JAZZ_TOUR_STEPS,
  JAZZ_TOUR_STORAGE_KEY,
  hasSeenJazzTour,
  markJazzTourSeen,
  shouldAutoOpenJazzTour,
};

export interface JazzClubTourProps {
  open: boolean;
  stepIndex: number;
  steps?: readonly JazzTourStep[];
  onStepChange: (nextIndex: number) => void;
  onFinish: () => void;
  onSkip: () => void;
}

function findStepTargetElement(step: JazzTourStep): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const primary = document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
  if (primary) return primary;
  if (step.fallbackTarget) {
    return document.querySelector<HTMLElement>(`[data-tour="${step.fallbackTarget}"]`);
  }
  return null;
}

function readViewport(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 1280, height: 800 };
  return {
    width: window.innerWidth || 1280,
    height: window.innerHeight || 800,
  };
}

export function JazzClubTour({
  open,
  stepIndex,
  steps = JAZZ_TOUR_STEPS,
  onStepChange,
  onFinish,
  onSkip,
}: JazzClubTourProps) {
  const safeIndex = Math.max(0, Math.min(steps.length - 1, stepIndex));
  const step = steps[safeIndex];
  const cardRef = useRef<HTMLDivElement | null>(null);

  const [layout, setLayout] = useState<TourLayout>(() =>
    computeTourLayout(null, readViewport()),
  );

  const measure = useCallback(() => {
    if (!open || !step) return;
    const viewport = readViewport();
    const targetEl = findStepTargetElement(step);
    let targetRect: RectLike | null = null;
    if (targetEl) {
      const r = targetEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        targetRect = {
          top: r.top,
          left: r.left,
          width: r.width,
          height: r.height,
        };
      }
    }
    const cardRect = cardRef.current?.getBoundingClientRect();
    const cardSize =
      cardRect && cardRect.height > 0
        ? { width: Math.min(368, viewport.width - 20), height: cardRect.height }
        : { width: Math.min(368, viewport.width - 20), height: 270 };

    setLayout(computeTourLayout(targetRect, viewport, cardSize));
  }, [open, step]);

  // Ao abrir ou trocar de passo: rola suavemente até o elemento se estiver fora da tela e reposiciona
  useLayoutEffect(() => {
    if (!open || !step) return;
    const targetEl = findStepTargetElement(step);
    const viewport = readViewport();

    if (targetEl) {
      const r = targetEl.getBoundingClientRect();
      if (
        r.width > 0 &&
        r.height > 0 &&
        needsScrollIntoView(r, viewport) &&
        typeof targetEl.scrollIntoView === 'function'
      ) {
        targetEl.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    }

    measure();
    // Re-mede após renderização do cartão e conclusão do smooth scroll
    const t1 = window.setTimeout(measure, 120);
    const t2 = window.setTimeout(measure, 320);
    const t3 = window.setTimeout(measure, 560);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [open, step, safeIndex, measure]);

  // Reposicionamento automático em resize e scroll (desktop e mobile)
  useEffect(() => {
    if (!open) return;
    let raf = 0;
    const scheduleMeasure = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        measure();
      });
    };

    window.addEventListener('resize', scheduleMeasure);
    window.addEventListener('scroll', scheduleMeasure, true);

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(scheduleMeasure);
      if (cardRef.current) ro.observe(cardRef.current);
      const targetEl = step ? findStepTargetElement(step) : null;
      if (targetEl) ro.observe(targetEl);
    }

    return () => {
      if (raf) window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', scheduleMeasure);
      window.removeEventListener('scroll', scheduleMeasure, true);
      ro?.disconnect();
    };
  }, [open, step, measure]);

  // Suporte a teclado: Esc para fechar, ← / → para navegar
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const action = tourActionFromKey(e.key);
      if (!action) return;
      e.preventDefault();
      e.stopPropagation();
      if (action.type === 'skip') {
        onSkip();
      } else if (action.type === 'next' && safeIndex < steps.length - 1) {
        onStepChange(safeIndex + 1);
      } else if (action.type === 'prev' && safeIndex > 0) {
        onStepChange(safeIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, safeIndex, steps.length, onStepChange, onSkip]);

  if (!open || !step) return null;

  const isFirst = safeIndex === 0;
  const isLast = safeIndex === steps.length - 1;

  return (
    <div className="jazz-tour-layer" data-tour-step={step.id}>
      {/* Camada que bloqueia cliques fora do cartão; quando não há recorte visível, escurece a tela inteira */}
      <div
        className={layout.spotlight ? 'jazz-tour-blocker' : 'jazz-tour-backdrop'}
        aria-hidden="true"
        onClick={e => e.stopPropagation()}
      />

      {/* Recorte luminoso do Spotlight (box-shadow: 0 0 0 9999px rgba(0, 0, 0, 0.68)) */}
      {layout.spotlight && (
        <div
          className="jazz-tour-spotlight"
          aria-hidden="true"
          style={{
            top: layout.spotlight.top,
            left: layout.spotlight.left,
            width: layout.spotlight.width,
            height: layout.spotlight.height,
          }}
        />
      )}

      {/* Cartão flutuante explicativo */}
      <div
        ref={cardRef}
        className={`jazz-tour-card placement-${layout.placement}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="jazz-tour-title"
        style={{
          top: layout.card.top,
          left: layout.card.left,
          width: layout.card.width,
        }}
      >
        <div className="jazz-tour-head">
          <span className="jazz-tour-kicker">Tour · Clube de Jazz</span>
          <span className="jazz-tour-counter" aria-live="polite">
            {safeIndex + 1} / {steps.length}
          </span>
        </div>

        <h3 id="jazz-tour-title" className="jazz-tour-title">
          {step.title}
        </h3>

        <p className="jazz-tour-desc">{step.description}</p>

        <div className="jazz-tour-when">
          <strong>Quando usar:</strong> {step.whenToUse}
        </div>

        <div className="jazz-tour-dots" role="tablist" aria-label="Progresso do tour">
          {steps.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={idx === safeIndex}
              aria-label={`Ir para passo ${idx + 1}: ${s.title}`}
              className={'jazz-tour-dot' + (idx === safeIndex ? ' active' : idx < safeIndex ? ' done' : '')}
              onClick={() => onStepChange(idx)}
            />
          ))}
        </div>

        <div className="jazz-tour-actions">
          <button
            type="button"
            className="jazz-tour-skip"
            onClick={onSkip}
          >
            Pular tour
          </button>

          <div className="jazz-tour-nav-btns">
            <button
              type="button"
              disabled={isFirst}
              onClick={() => onStepChange(Math.max(0, safeIndex - 1))}
            >
              Anterior
            </button>
            <button
              type="button"
              className="primary"
              onClick={() => (isLast ? onFinish() : onStepChange(safeIndex + 1))}
            >
              {isLast ? 'Concluir' : 'Próximo'}
            </button>
          </div>
        </div>

        <p className="jazz-tour-kbd-hint" aria-hidden="true">
          Teclado: <code>←</code> / <code>→</code> para navegar · <code>Esc</code> para fechar
        </p>
      </div>
    </div>
  );
}
