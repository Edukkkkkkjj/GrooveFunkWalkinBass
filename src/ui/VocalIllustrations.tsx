// Cards Ilustrados Interativos do módulo Canto:
// Carrega imagens de /assets/illustrations/*.png quando disponíveis e oferece fallback SVG fluido editorial.
// - Postura (vocal_posture.png): Em Pé vs. Sentado + checklist de alinhamento
// - Diafragma e Apoio (vocal_diaphragm.png): animação suave sincronizada ao ciclo respiratório Appoggio / Farinelli
// - Saúde da Garganta (vocal_throat_safety.png): indicador Verde (relaxada/aberta) vs. Vermelha (tensionada/apertada)
import { useEffect, useState } from 'react';

type PostureMode = 'em-pe' | 'sentado';
type ThroatMode = 'verde' | 'vermelha';
export type BreathPhaseId = 'inspirar' | 'sustentar' | 'expirar';

export interface BreathPhase {
  id: BreathPhaseId;
  label: string;
  durationSec: number;
  cue: string;
  scale: number;
}

export const BREATH_CYCLE: BreathPhase[] = [
  {
    id: 'inspirar',
    label: '1. Inspirar (~75%)',
    durationSec: 4,
    cue: 'Costelas abrem lateralmente e o diafragma desce suave; ombros continuam soltos e sem barulho na garganta.',
    scale: 1.14,
  },
  {
    id: 'sustentar',
    label: '2. Sustentar livre (Appoggio)',
    durationSec: 3,
    cue: 'Mantenha a expansão elástica das costelas SEM travar a glote (garganta aberta como num leve suspiro).',
    scale: 1.12,
  },
  {
    id: 'expirar',
    label: '3. Expirar em fluxo contínuo',
    durationSec: 6,
    cue: 'Solte o ar uniforme em “ssss” ou canudo SOVT; o abdômen recolhe devagar sem empurrar nem colapsar o peito.',
    scale: 0.94,
  },
];

function IllustratedFigure({
  src,
  alt,
  className,
  fallback,
}: {
  src: string;
  alt: string;
  className?: string;
  fallback: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  if (failed) return <div className={`illus-svg-wrap ${className ?? ''}`}>{fallback}</div>;
  return (
    <div className={`illus-img-wrap ${className ?? ''}`}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </div>
  );
}

export function VocalIllustrations({ compact = false }: { compact?: boolean }) {
  const [posture, setPosture] = useState<PostureMode>('em-pe');
  const [breathing, setBreathing] = useState(false);
  const [phaseIdx, setPhaseIdx] = useState(0);
  const [secLeft, setSecLeft] = useState(BREATH_CYCLE[0].durationSec);
  const [throat, setThroat] = useState<ThroatMode>('verde');

  useEffect(() => {
    if (!breathing) return;
    let currentPhase = phaseIdx;
    let remaining = secLeft;
    const id = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        currentPhase = (currentPhase + 1) % BREATH_CYCLE.length;
        remaining = BREATH_CYCLE[currentPhase].durationSec;
        setPhaseIdx(currentPhase);
      }
      setSecLeft(remaining);
    }, 1000);
    return () => clearInterval(id);
  }, [breathing]);

  const phase = BREATH_CYCLE[phaseIdx];

  const postureChecklist =
    posture === 'em-pe'
      ? [
          'Pés paralelos na largura dos ombros, joelhos destravados (nunca hiperestendidos).',
          'Pelve neutra, esterno maciamente elevado e ombros pesados e soltos.',
          'Cabeça flutuando sobre a coluna, queixo paralelo ao chão (não erguer nos agudos nem afundar nos graves).',
        ]
      : [
          'Sente-se na metade dianteira da cadeira, peso equilibrado sobre os dois ísquios.',
          'Pés inteiros apoiados no chão formando ~90° nos joelhos (sem cruzar as pernas).',
          'Tronco longo e livre do encosto para que costelas e diafragma expandam 360°.',
        ];

  return (
    <section className="panel vocal-illus-section" aria-label="Ilustrações interativas de técnica vocal">
      <div className="card-head">
        <div>
          <p className="kind" style={{ marginTop: 0 }}>Guias visuais interativos · Técnica vocal</p>
          <h3>Postura, Diafragma (Appoggio) e Saúde da Garganta</h3>
        </div>
        <span className="tag">Fisiologia aplicada ao Baixo</span>
      </div>

      <div className={compact ? 'cards illus-grid compact' : 'cards illus-grid'}>
        {/* 1. POSTURA: EM PÉ vs SENTADO */}
        <article className="card illus-card">
          <div className="card-head">
            <b>1. Postura Vocal</b>
            <div className="seg" role="group" aria-label="Comparativo de postura">
              <button className={posture === 'em-pe' ? 'active' : ''} onClick={() => setPosture('em-pe')}>Em Pé</button>
              <button className={posture === 'sentado' ? 'active' : ''} onClick={() => setPosture('sentado')}>Sentado</button>
            </div>
          </div>

          <IllustratedFigure
            src="/assets/illustrations/vocal_posture.png"
            alt={`Ilustração de postura vocal: ${posture === 'em-pe' ? 'em pé' : 'sentado'}`}
            fallback={
              <svg viewBox="0 0 260 155" className="illus-svg" role="img" aria-label="Comparativo de postura em pé e sentado">
                {/* Linha vertical de alinhamento (orelha-ombro-quadril) */}
                <line x1="78" y1="14" x2="78" y2="142" className={posture === 'em-pe' ? 'illus-axis on' : 'illus-axis'} strokeDasharray="4 4" />
                <line x1="186" y1="18" x2="186" y2="142" className={posture === 'sentado' ? 'illus-axis on' : 'illus-axis'} strokeDasharray="4 4" />

                {/* Em Pé */}
                <g className={posture === 'em-pe' ? 'illus-fig active' : 'illus-fig'}>
                  <circle cx="78" cy="30" r="11" />
                  <path d="M78 41 L78 88 M63 54 L93 54 M78 88 L67 136 M78 88 L89 136" />
                  <circle cx="78" cy="54" r="3.5" className="illus-dot" />
                  <circle cx="78" cy="88" r="3.5" className="illus-dot" />
                  <text x="78" y="150" textAnchor="middle" className="illus-label">Em Pé</text>
                </g>

                {/* Sentado */}
                <g className={posture === 'sentado' ? 'illus-fig active' : 'illus-fig'}>
                  <rect x="166" y="92" width="38" height="5" rx="2" className="illus-chair" />
                  <line x1="170" y1="97" x2="170" y2="136" className="illus-chair" />
                  <line x1="200" y1="97" x2="200" y2="136" className="illus-chair" />
                  <circle cx="186" cy="34" r="11" />
                  <path d="M186 45 L186 90 M172 58 L200 58 M186 90 L210 92 L212 136" />
                  <circle cx="186" cy="58" r="3.5" className="illus-dot" />
                  <circle cx="186" cy="90" r="3.5" className="illus-dot" />
                  <text x="186" y="150" textAnchor="middle" className="illus-label">Sentado</text>
                </g>
              </svg>
            }
          />

          <ul className="illus-list">
            {postureChecklist.map(item => <li key={item}>{item}</li>)}
          </ul>
        </article>

        {/* 2. DIAFRAGMA E APOIO (APPOGGIO / FARINELLI) */}
        <article className="card illus-card">
          <div className="card-head">
            <b>2. Diafragma e Apoio (Appoggio)</b>
            <button
              className={breathing ? 'primary playing' : ''}
              onClick={() => {
                if (breathing) {
                  setBreathing(false);
                } else {
                  setPhaseIdx(0);
                  setSecLeft(BREATH_CYCLE[0].durationSec);
                  setBreathing(true);
                }
              }}
            >
              {breathing ? `■ Pausar (${secLeft}s)` : '▶ Ciclo Farinelli'}
            </button>
          </div>

          <IllustratedFigure
            src="/assets/illustrations/vocal_diaphragm.png"
            alt="Ilustração do diafragma e apoio respiratório Appoggio"
            className={`breath-box phase-${phase.id}${breathing ? ' running' : ''}`}
            fallback={
              <svg viewBox="0 0 260 155" className="illus-svg" role="img" aria-label="Animação do ciclo respiratório diafragmático">
                <circle
                  cx="130"
                  cy="78"
                  r="48"
                  className="breath-halo"
                  style={{ transform: `scale(${breathing ? phase.scale : 1})`, transformOrigin: '130px 78px' }}
                />
                {/* Caixa torácica */}
                <path
                  d="M94 42 C82 62, 82 94, 96 108 L164 108 C178 94, 178 62, 166 42 C152 30, 108 30, 94 42 Z"
                  className="breath-ribs"
                  style={{ transform: `scale(${breathing ? phase.scale : 1})`, transformOrigin: '130px 76px' }}
                />
                {/* Cúpula do diafragma */}
                <path
                  d={breathing && phase.id !== 'expirar' ? 'M98 104 Q130 98 162 104' : 'M98 104 Q130 82 162 104'}
                  className="breath-dome"
                />
                {/* Setas de fluxo */}
                <path d="M130 18 L130 46" className="breath-flow" />
                <text x="130" y="138" textAnchor="middle" className="illus-label">
                  {breathing ? `${phase.label} · ${secLeft}s` : 'Clique em “Ciclo Farinelli” para guiar o ar'}
                </text>
              </svg>
            }
          />

          <div className="breath-pills">
            {BREATH_CYCLE.map((p, idx) => (
              <span key={p.id} className={'tag' + (breathing && phaseIdx === idx ? ' active-pill' : '')}>
                {p.label.split(' ')[1]} ({p.durationSec}s)
              </span>
            ))}
          </div>
          <p className="hint" style={{ margin: '6px 0 0' }}>{phase.cue}</p>
        </article>

        {/* 3. SAÚDE DA GARGANTA: VERDE (RELAXADA) vs VERMELHA (TENSIONADA) */}
        <article className="card illus-card">
          <div className="card-head">
            <b>3. Saúde da Garganta</b>
            <div className="seg" role="group" aria-label="Estado da garganta">
              <button className={throat === 'verde' ? 'active good-btn' : ''} onClick={() => setThroat('verde')}>
                Verde (Livre)
              </button>
              <button className={throat === 'vermelha' ? 'danger' : ''} onClick={() => setThroat('vermelha')}>
                Vermelha (Tensa)
              </button>
            </div>
          </div>

          <IllustratedFigure
            src="/assets/illustrations/vocal_throat_safety.png"
            alt={`Saúde da garganta: estado ${throat === 'verde' ? 'relaxado e aberto' : 'tensionado e apertado'}`}
            className={`throat-box throat-${throat}`}
            fallback={
              <svg viewBox="0 0 260 155" className="illus-svg" role="img" aria-label="Indicador visual de garganta relaxada versus tensionada">
                {/* Perfil da faringe e trato vocal */}
                <path
                  d="M72 26 C115 24, 150 38, 156 64 L156 126"
                  className="throat-outline"
                />
                <path
                  d={throat === 'verde' ? 'M102 68 C118 68, 122 86, 122 126' : 'M102 68 C134 72, 142 86, 142 126'}
                  className="throat-outline"
                />
                {/* Canal aéreo (aberto em verde vs estreitado em vermelho) */}
                <ellipse
                  cx="139"
                  cy="92"
                  rx={throat === 'verde' ? 16 : 6}
                  ry="28"
                  className={throat === 'verde' ? 'throat-zone safe' : 'throat-zone tense'}
                />
                <circle cx="139" cy="92" r={throat === 'verde' ? 7 : 4} className={throat === 'verde' ? 'throat-core safe' : 'throat-core tense'} />
                <text x="130" y="146" textAnchor="middle" className="illus-label">
                  {throat === 'verde' ? '● Verde: trato aberto, laringe neutra (SOVT / Passaggio)' : '▲ Vermelha: constrição / língua pressionando a garganta'}
                </text>
              </svg>
            }
          />

          {throat === 'verde' ? (
            <p className="hint" style={{ margin: '6px 0 0' }}>
              <b style={{ color: 'var(--good)' }}>Garganta relaxada e aberta:</b> base da língua macia, mandíbula solta, fluxo leve em SOVT, passagem suave em <code>/u/</code> no <i>passaggio</i> (G3–A3 / C4–D4) e zero aperto nos graves extremos (C2–G1).
            </p>
          ) : (
            <p className="hint" style={{ margin: '6px 0 0' }}>
              <b style={{ color: 'var(--bad)' }}>Sinal de alerta (tensionada):</b> queixo afundado ou erguido, base da língua empurrando para trás ou esforço para ganhar volume no grave. <b>Pare, hidrate-se e faça 30 s de canudo/humming (SOVT) ou falsete leve.</b>
            </p>
          )}
        </article>
      </div>
    </section>
  );
}
