// Mini-animação outline editorial para violoncelo (C2–G2–D3–A3):
// Mostra a transição suave da mão esquerda entre Forma Fechada (1–2–3–4) e Extensão (1–2–4, polegar junto).
import { useEffect, useState } from 'react';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function CelloHandOutline() {
  const [extended, setExtended] = useState(false);
  const [auto, setAuto] = useState(() => !prefersReducedMotion());

  useEffect(() => {
    if (!auto) return;
    const id = window.setInterval(() => setExtended(e => !e), 2800);
    return () => clearInterval(id);
  }, [auto]);

  // Posições Y dos 4 dedos sobre a corda (em px):
  // Fechada: 1(46), 2(72), 3(98), 4(124) — semitons iguais
  // Extensão 1-2-4: 1(46), 2(98 -> 1 tom abaixo!), 3(124), 4(150) — abertura entre 1 e 2, polegar acompanha o 2
  const y1 = 46;
  const y2 = extended ? 94 : 72;
  const y3 = extended ? 120 : 98;
  const y4 = extended ? 146 : 124;
  const thumbY = extended ? 92 : 70;

  return (
    <article className="outline-card cello-hand-card">
      <div className="outline-card-top">
        <b>Mão Esquerda no Violoncelo</b>
        <div className="outline-controls">
          <button
            className={!extended ? 'chip-btn on' : 'chip-btn'}
            onClick={() => { setAuto(false); setExtended(false); }}
          >
            Fechada (1-2-3-4)
          </button>
          <button
            className={extended ? 'chip-btn on' : 'chip-btn'}
            onClick={() => { setAuto(false); setExtended(true); }}
          >
            Extensão (1-2-4)
          </button>
        </div>
      </div>

      <div
        className="outline-stage cello-stage"
        onClick={() => { setAuto(false); setExtended(e => !e); }}
        role="button"
        tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAuto(false); setExtended(x => !x); } }}
        aria-label={`Forma da mão no violoncelo: ${extended ? 'extensão 1-2-4' : 'fechada 1-2-3-4'}. Clique para alternar.`}
      >
        <svg viewBox="0 0 300 176" className="outline-svg">
          {/* Espelho do violoncelo em traço limpo */}
          <rect x="96" y="14" width="68" height="150" rx="6" className="ink-fill-soft" />
          {[108, 123, 138, 153].map((x, idx) => (
            <line key={x} x1={x} y1="16" x2={x} y2="162" className={idx === 0 ? 'cello-str active' : 'cello-str'} />
          ))}
          <text x="108" y="10" textAnchor="middle" className="callout-text">C</text>
          <text x="123" y="10" textAnchor="middle" className="callout-text">G</text>
          <text x="138" y="10" textAnchor="middle" className="callout-text">D</text>
          <text x="153" y="10" textAnchor="middle" className="callout-text">A</text>

          {/* Arco de abertura entre dedo 1 e dedo 2 quando em extensão */}
          <path
            d={`M90 ${y1} Q74 ${(y1 + y2) / 2} 90 ${y2}`}
            className={'ext-span ' + (extended ? 'show' : 'hide')}
          />
          <text x="64" y={(y1 + y2) / 2 + 4} textAnchor="end" className={'callout-text ' + (extended ? 'show' : 'hide')}>
            1 tom
          </text>

          {/* Polegar atrás do braço acompanhando o 2º dedo */}
          <g className="finger-node" style={{ transform: `translate(0px, ${thumbY}px)` }}>
            <ellipse cx="184" cy="0" rx="14" ry="8" className="thumb-pill" />
            <text x="206" y="4" className="callout-text">Polegar</text>
          </g>

          {/* Dedos 1, 2, 3, 4 deslizando suavemente na corda */}
          {[
            { n: '1', y: y1, active: true },
            { n: '2', y: y2, active: true },
            { n: '3', y: y3, active: !extended },
            { n: '4', y: y4, active: true },
          ].map(f => (
            <g key={f.n} className="finger-node" style={{ transform: `translate(0px, ${f.y}px)` }}>
              <circle cx="108" cy="0" r={f.active ? 9 : 6.5} className={f.active ? 'finger-dot on' : 'finger-dot rest'} />
              <text x="108" y="3.5" textAnchor="middle" className="finger-num">{f.n}</text>
            </g>
          ))}

          <text x="234" y="148" textAnchor="middle" className="callout-text">
            {extended ? 'D2 · E2 · F♯2' : 'D2 · E♭2 · E2 · F2'}
          </text>
        </svg>
      </div>
      <p className="outline-caption">
        {extended
          ? 'Abra entre 1 e 2 levando o polegar junto — sem forçar.'
          : 'Um semitom por dedo, mão relaxada e arredondada.'}
      </p>
    </article>
  );
}
