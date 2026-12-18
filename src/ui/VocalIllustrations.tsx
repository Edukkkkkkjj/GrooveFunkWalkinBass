// Ilustrações vetoriais animadas em estilo outline editorial limpo (sem PNGs estáticos nem muros de texto).
// Mostra o PERCURSO e a CORREÇÃO com transições orgânicas:
// 1. Postura (curvado × → ajuste suave → alinhado ✓, Em Pé e Sentado)
// 2. Diafragma e Apoio / Appoggio (costelas, pulmões, cúpula diafragmática e fluxo de ar contínuo)
// 3. Garganta (tensão/queixo alto ! → relaxamento suave e abertura ✓)
// 4. Mini-guias extras: SOVT (canudo / pressão retrógrada) e Registros (M1 → Passaggio → M2)
import { useEffect, useRef, useState } from 'react';

export type BreathPhaseId = 'inspirar' | 'sustentar' | 'expirar';

export interface BreathPhase {
  id: BreathPhaseId;
  label: string;
  short: string;
  durationSec: number;
  cue: string;
  scale: number;
}

export const BREATH_CYCLE: BreathPhase[] = [
  {
    id: 'inspirar',
    label: 'Inspirar (~75%)',
    short: 'Inspirar',
    durationSec: 4,
    cue: 'Costelas abrem · diafragma baixa',
    scale: 1.12,
  },
  {
    id: 'sustentar',
    label: 'Apoio livre (Appoggio)',
    short: 'Apoio',
    durationSec: 2.5,
    cue: 'Costelas elásticas · glote livre',
    scale: 1.1,
  },
  {
    id: 'expirar',
    label: 'Expirar contínuo',
    short: 'Expirar',
    durationSec: 5.5,
    cue: 'Fluxo uniforme · ombros soltos',
    scale: 0.96,
  },
];

type GuideKey = 'core' | 'extras';

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

export function VocalIllustrations({ compact = false }: { compact?: boolean }) {
  const [view, setView] = useState<GuideKey>('core');

  return (
    <section className="panel outline-deck" aria-label="Guias visuais animados de técnica vocal">
      <div className="deck-head">
        <div>
          <span className="deck-kicker">Guias visuais · movimento ao vivo</span>
          <h3>Técnica Vocal em Movimento</h3>
        </div>
        <div className="seg" role="group" aria-label="Selecionar conjunto de animações">
          <button className={view === 'core' ? 'active' : ''} onClick={() => setView('core')}>
            Postura · Apoio · Garganta
          </button>
          <button className={view === 'extras' ? 'active' : ''} onClick={() => setView('extras')}>
            SOVT · Registros (M0–M2)
          </button>
        </div>
      </div>

      {view === 'core' ? (
        <div className={compact ? 'outline-grid compact' : 'outline-grid'}>
          <PostureOutlineCard />
          <DiaphragmOutlineCard />
          <ThroatOutlineCard />
        </div>
      ) : (
        <div className="outline-grid two-col">
          <SovtOutlineCard />
          <RegisterGlideCard />
        </div>
      )}
    </section>
  );
}

// =========================================================================
// 1. POSTURA: Transição viva Curvado (×) → Ajuste → Alinhado (✓) · Em Pé / Sentado
// =========================================================================

function PostureOutlineCard() {
  const [stance, setStance] = useState<'em-pe' | 'sentado'>('em-pe');
  const [aligned, setAligned] = useState(true);
  const [auto, setAuto] = useState(() => !prefersReducedMotion());

  // Ciclo suave: mostra postura curvada (2.1 s) → corrige suavemente para alinhada (3.5 s)
  useEffect(() => {
    if (!auto) return;
    let alive = true;
    let timer = 0;
    const cycle = (nextAligned: boolean) => {
      if (!alive) return;
      setAligned(nextAligned);
      timer = window.setTimeout(() => cycle(!nextAligned), nextAligned ? 3400 : 2100);
    };
    timer = window.setTimeout(() => cycle(false), 1800);
    return () => { alive = false; clearTimeout(timer); };
  }, [auto, stance]);

  const good = aligned;

  return (
    <article className="outline-card">
      <div className="outline-card-top">
        <b>Postura</b>
        <div className="outline-controls">
          <button
            className={stance === 'em-pe' ? 'chip-btn on' : 'chip-btn'}
            onClick={() => { setStance('em-pe'); setAligned(false); window.setTimeout(() => setAligned(true), 220); }}
          >
            Em pé
          </button>
          <button
            className={stance === 'sentado' ? 'chip-btn on' : 'chip-btn'}
            onClick={() => { setStance('sentado'); setAligned(false); window.setTimeout(() => setAligned(true), 220); }}
          >
            Sentado
          </button>
          <button
            className="chip-btn"
            title={auto ? 'Pausar ciclo e alternar manualmente' : 'Retomar animação contínua'}
            onClick={() => {
              if (auto) { setAuto(false); setAligned(a => !a); }
              else setAuto(true);
            }}
          >
            {auto ? '⏸' : '▶'}
          </button>
        </div>
      </div>

      <div
        className={'outline-stage posture-stage ' + (good ? 'is-good' : 'is-bad')}
        onClick={() => { setAuto(false); setAligned(a => !a); }}
        role="button"
        tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAuto(false); setAligned(a => !a); } }}
        aria-label={`Animação de postura ${stance === 'em-pe' ? 'em pé' : 'sentado'}: ${good ? 'alinhada' : 'curvada'}. Clique para alternar.`}
      >
        <svg viewBox="0 0 260 220" className="outline-svg">
          {/* Eixo de prumo editorial (orelha → ombro → quadril → tornozelo) */}
          <line
            x1="126" y1="16" x2="126" y2="202"
            className={'plum-axis ' + (good ? 'ok' : 'off')}
            strokeDasharray="5 5"
          />

          {/* Rastro sutil (motion trail) durante a correção da postura */}
          <g className={'motion-ghost ' + (good ? 'fade-in' : 'fade-out')}>
            {stance === 'em-pe' ? (
              <path d="M126 118 C129 94, 134 78, 141 64" className="ghost-stroke" />
            ) : (
              <path d="M122 126 C126 102, 132 86, 139 72" className="ghost-stroke" />
            )}
          </g>

          {/* Chão leve */}
          <line x1="68" y1="200" x2="192" y2="200" className="floor-line" />

          {stance === 'em-pe' ? (
            <g className="figure-root">
              {/* Pernas e pés (base firme, joelhos destravados) */}
              <path d="M118 122 L114 192 M134 122 L139 192" className="ink-main" />
              <path d="M107 195 C113 192, 121 193, 124 198 L106 198 Z" className="ink-thin" />
              <path d="M135 195 C141 192, 151 193, 154 198 L135 198 Z" className="ink-thin" />
              <path d="M114 120 Q126 125 138 120" className="ink-thin" />

              {/* Tronco superior + ombros + cabeça: anima suavemente de curvado → alinhado */}
              <g className={'posture-torso ' + (good ? 'aligned' : 'slouched')}>
                {/* Camiseta / tronco outline */}
                <path d="M113 120 C110 100, 110 82, 114 68 C119 63, 133 63, 138 68 C142 82, 142 100, 139 120 Z" className="ink-fill-soft" />
                <path d="M113 120 C110 100, 110 82, 114 68 M139 120 C142 100, 142 82, 138 68" className="ink-main" />
                <path d="M118 66 Q126 72 134 66" className="ink-thin" />

                {/* Ombros e braços (encolhidos para cima no erro → soltos e abertos no acerto) */}
                <g className={'posture-shoulders ' + (good ? 'relaxed' : 'hunched')}>
                  <path d="M114 68 C104 72, 98 84, 92 106 C90 112, 87 116, 84 119" className="ink-main" />
                  <path d="M138 68 C148 72, 154 84, 160 106 C162 112, 165 116, 168 119" className="ink-main" />
                </g>

                {/* Pescoço e cabeça editorial (inclina para frente no erro → equilibra no eixo) */}
                <g className={'posture-head ' + (good ? 'balanced' : 'forward')}>
                  <path d="M122 65 L122 54 M130 65 L130 54" className="ink-main" />
                  {/* Contorno da cabeça */}
                  <path d="M116 38 C116 25, 136 24, 138 38 C139 48, 134 56, 126 56 C119 56, 116 49, 116 38 Z" className="ink-fill-paper" />
                  {/* Cabelo outline editorial */}
                  <path d="M115 37 C114 27, 122 21, 132 23 C138 24, 141 29, 139 34 C134 29, 124 29, 118 35" className="ink-main" />
                  {/* Orelha + expressão calma */}
                  <path d="M115 41 C112 41, 112 47, 116 47" className="ink-thin" />
                  <circle cx="131" cy="40" r="1.2" className="ink-dot" />
                  <path d="M134 45 L137 46" className="ink-thin" />
                  <path d={good ? 'M129 49 Q133 51 136 49' : 'M130 50 Q133 49 135 50'} className="ink-thin" />
                </g>
              </g>
            </g>
          ) : (
            <g className="figure-root">
              {/* Banquinho de estudo editorial */}
              <rect x="95" y="132" width="54" height="6" rx="3" className="ink-fill-soft" />
              <line x1="103" y1="138" x2="98" y2="198" className="ink-thin" />
              <line x1="141" y1="138" x2="146" y2="198" className="ink-thin" />
              <line x1="101" y1="176" x2="143" y2="176" className="ink-thin" />

              {/* Coxas a 90° e pés inteiros apoiados no chão */}
              <path d="M120 128 L156 130 C163 130, 166 135, 166 142 L166 193" className="ink-main" />
              <path d="M116 132 L149 136 C155 137, 157 142, 157 148 L157 193" className="ink-thin" />
              <path d="M153 195 C160 192, 173 193, 177 198 L153 198 Z" className="ink-thin" />

              {/* Tronco sentado: anima de desabado/curvado → coluna longa sobre os ísquios */}
              <g className={'posture-torso seated ' + (good ? 'aligned' : 'slouched')}>
                <path d="M112 128 C110 108, 111 90, 115 76 C121 71, 132 71, 137 76 C140 90, 140 108, 137 128 Z" className="ink-fill-soft" />
                <path d="M112 128 C110 108, 111 90, 115 76 M137 128 C140 108, 140 90, 137 76" className="ink-main" />

                <g className={'posture-shoulders ' + (good ? 'relaxed' : 'hunched')}>
                  <path d="M129 80 C138 92, 144 108, 152 126" className="ink-main" />
                </g>

                <g className={'posture-head ' + (good ? 'balanced' : 'forward')}>
                  <path d="M121 73 L121 62 M129 73 L129 62" className="ink-main" />
                  <path d="M115 46 C115 33, 135 32, 137 46 C138 56, 133 64, 125 64 C118 64, 115 57, 115 46 Z" className="ink-fill-paper" />
                  <path d="M114 45 C113 35, 121 29, 131 31 C137 32, 140 37, 138 42 C133 37, 123 37, 117 43" className="ink-main" />
                  <path d="M114 49 C111 49, 111 55, 115 55" className="ink-thin" />
                  <circle cx="130" cy="48" r="1.2" className="ink-dot" />
                  <path d={good ? 'M128 57 Q132 59 135 57' : 'M129 58 Q132 57 134 58'} className="ink-thin" />
                </g>
              </g>
            </g>
          )}

          {/* Selo limpo de estado (× vermelho discreto ↔ ✓ verde limpo) */}
          <g className={'status-stamp ' + (good ? 'ok' : 'err')} transform="translate(216, 42)">
            <circle cx="0" cy="0" r="16" className="stamp-ring" />
            {good ? (
              <path d="M-6 0.5 L-1.5 5 L7 -5" className="stamp-mark" />
            ) : (
              <path d="M-5 -5 L5 5 M5 -5 L-5 5" className="stamp-mark" />
            )}
          </g>

          {/* Rótulos curtos contextuais (aparecem apenas no momento certo) */}
          <g className={'callout ' + (good ? 'show' : 'hide')}>
            <line x1="88" y1="42" x2="108" y2="42" className="callout-line" />
            <text x="84" y="45" textAnchor="end" className="callout-text">Eixo neutro</text>
            <line x1="78" y1="74" x2="100" y2="74" className="callout-line" />
            <text x="74" y="77" textAnchor="end" className="callout-text">Ombros soltos</text>
          </g>
          <g className={'callout warn-callout ' + (!good ? 'show' : 'hide')}>
            <text x="84" y="54" textAnchor="end" className="callout-text warn">Curvado</text>
          </g>
        </svg>
      </div>

      <p className="outline-caption">
        {good
          ? stance === 'em-pe'
            ? 'Alinhado: orelha, ombro e quadril no mesmo eixo.'
            : 'Sentado na frente do banco, pés inteiros no chão.'
          : 'Coluna caída e ombros altos comprimem o ar.'}
      </p>
    </article>
  );
}

// =========================================================================
// 2. DIAFRAGMA E APOIO (APPOGGIO): Animação orgânica contínua sincronizada ao ar
// =========================================================================

function DiaphragmOutlineCard() {
  const [running, setRunning] = useState(() => !prefersReducedMotion());
  const [anim, setAnim] = useState({ phase: 'inspirar' as BreathPhaseId, expansion: 0.65, phaseProgress: 0.5 });
  const rafRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const total = BREATH_CYCLE.reduce((a, p) => a + p.durationSec, 0);
    const t0 = performance.now();

    const frame = (now: number) => {
      const sec = ((now - t0) / 1000) % total;
      let acc = 0;
      let phase: BreathPhaseId = 'inspirar';
      let p = 0;
      for (const step of BREATH_CYCLE) {
        if (sec < acc + step.durationSec) {
          phase = step.id;
          p = (sec - acc) / step.durationSec;
          break;
        }
        acc += step.durationSec;
      }
      // Curva senoidal orgânica para expansão das costelas / descida do diafragma (0..1)
      let expansion = 0;
      if (phase === 'inspirar') expansion = 0.5 - 0.5 * Math.cos(Math.PI * p);
      else if (phase === 'sustentar') expansion = 1 - 0.04 * Math.sin(Math.PI * p);
      else expansion = 0.5 + 0.5 * Math.cos(Math.PI * p);

      setAnim({ phase, expansion, phaseProgress: p });
      rafRef.current = requestAnimationFrame(frame);
    };
    rafRef.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafRef.current);
  }, [running]);

  const e = anim.expansion; // 0 (vazio) .. 1 (cheio 75%)
  const ribSpread = e * 7.5; // expansão lateral das costelas
  const diaphragmY = 148 + e * 14; // cúpula desce no apoio (148 -> 162)
  const domeArch = 132 + e * 18;   // cúpula achata suavemente ao inspirar
  const phaseSpec = BREATH_CYCLE.find(b => b.id === anim.phase)!;

  return (
    <article className="outline-card">
      <div className="outline-card-top">
        <b>Diafragma · Appoggio</b>
        <div className="outline-controls">
          <span className={`phase-badge phase-${anim.phase}`}>{phaseSpec.short}</span>
          <button
            className="chip-btn"
            onClick={() => setRunning(r => !r)}
            aria-label={running ? 'Pausar ciclo respiratório' : 'Iniciar ciclo respiratório'}
          >
            {running ? '⏸' : '▶'}
          </button>
        </div>
      </div>

      <div className="outline-stage breath-stage">
        <svg viewBox="0 0 260 220" className="outline-svg" role="img" aria-label="Animação do diafragma e expansão costal">
          {/* Silhueta editorial do busto e cabeça em perfil leve */}
          <path
            d="M72 208 C72 162, 74 114, 86 98 C96 86, 111 84, 117 77 L117 61
               C107 58, 102 47, 104 34 C107 20, 122 14, 136 18 C146 21, 151 30, 150 40
               L155 47 L150 51 C150 56, 148 61, 143 63 L140 77
               C148 84, 164 86, 174 98 C186 114, 188 162, 188 208"
            className="ink-main"
            fill="none"
          />
          {/* Traço fino de cabelo e orelha */}
          <path d="M104 35 C106 23, 119 16, 134 19 C143 21, 148 26, 147 32" className="ink-thin" />
          <path d="M111 45 C108 45, 108 53, 112 54" className="ink-thin" />

          {/* Traqueia + Laringe livre (brilho discreto em verde no apoio) */}
          <path d="M126 65 L126 104 M133 65 L133 104" className="ink-thin" />
          <path
            d="M124 74 Q129.5 78 135 74 L134 84 Q129.5 87 125 84 Z"
            className={'larynx-wash ' + (anim.phase === 'sustentar' ? 'open-glow' : '')}
          />

          {/* Pulmões em wash translúcido suave que expandem com a inspiração */}
          <g style={{ transform: `scale(${0.95 + e * 0.08}, ${0.96 + e * 0.06})`, transformOrigin: '130px 128px' }}>
            <path
              d="M124 102 C106 105, 96 125, 98 148 C106 144, 116 142, 125 144 Z"
              className="lung-wash"
            />
            <path
              d="M135 102 C153 105, 163 125, 161 148 C153 144, 143 142, 134 144 Z"
              className="lung-wash"
            />
          </g>

          {/* Costelas em traço fino expandindo lateralmente */}
          <g className="ribs-group">
            {[0, 1, 2, 3].map(i => {
              const y = 112 + i * 11;
              const w = 31 + i * 3 + ribSpread * (0.45 + i * 0.2);
              return (
                <g key={i}>
                  <path d={`M124 ${y} C${124 - w * 0.7} ${y - 2}, ${124 - w} ${y + 6}, ${124 - w + 4} ${y + 11}`} className="ink-rib" />
                  <path d={`M135 ${y} C${135 + w * 0.7} ${y - 2}, ${135 + w} ${y + 6}, ${135 + w - 4} ${y + 11}`} className="ink-rib" />
                </g>
              );
            })}
          </g>

          {/* Cúpula do Diafragma (wash ocre editorial quente, baixa suavemente na inspiração) */}
          <path
            d={`M${96 - ribSpread * 0.6} ${diaphragmY} Q130 ${domeArch} ${164 + ribSpread * 0.6} ${diaphragmY}
                Q130 ${domeArch + 13} ${96 - ribSpread * 0.6} ${diaphragmY} Z`}
            className="diaphragm-wash"
          />

          {/* Linhas sutis de fluxo de ar — apenas a fase atual fica visível (zero poluição visual) */}
          {anim.phase === 'inspirar' && (
            <g className="air-stream in">
              <path d="M180 44 Q162 45 146 49 Q132 53 130 68 L130 98" className="air-path in" />
              <path d={`M${86 - ribSpread} 152 L${74 - ribSpread} 152`} className="expand-tick" />
              <path d={`M${174 + ribSpread} 152 L${186 + ribSpread} 152`} className="expand-tick" />
            </g>
          )}
          {anim.phase === 'sustentar' && (
            <g className="air-stream hold">
              <circle cx="130" cy="144" r={16 + e * 6} className="appoggio-ring" />
            </g>
          )}
          {anim.phase === 'expirar' && (
            <g className="air-stream out">
              <path d="M130 100 L130 68 Q132 53 146 51 Q166 49 194 46" className="air-path out" />
            </g>
          )}

          {/* Rótulo mínimo contextual */}
          <text x="130" y="210" textAnchor="middle" className="callout-text">
            {phaseSpec.cue}
          </text>
        </svg>
      </div>

      {/* Barra de progresso contínua da fase respiratória */}
      <div className="breath-track" aria-hidden="true">
        {BREATH_CYCLE.map(step => (
          <div key={step.id} className={'breath-seg' + (anim.phase === step.id ? ' on' : '')}>
            <span
              style={{
                width: anim.phase === step.id ? `${Math.round(anim.phaseProgress * 100)}%` : '0%',
              }}
            />
          </div>
        ))}
      </div>
    </article>
  );
}

// =========================================================================
// 3. GARGANTA: Transição suave Tensão (vermelho !) → Relaxamento (verde ✓)
// =========================================================================

function ThroatOutlineCard() {
  const [relaxed, setRelaxed] = useState(true);
  const [auto, setAuto] = useState(() => !prefersReducedMotion());

  useEffect(() => {
    if (!auto) return;
    let alive = true;
    let timer = 0;
    const cycle = (nextRelaxed: boolean) => {
      if (!alive) return;
      setRelaxed(nextRelaxed);
      timer = window.setTimeout(() => cycle(!nextRelaxed), nextRelaxed ? 3500 : 2200);
    };
    timer = window.setTimeout(() => cycle(false), 2000);
    return () => { alive = false; clearTimeout(timer); };
  }, [auto]);

  return (
    <article className="outline-card">
      <div className="outline-card-top">
        <b>Garganta · Laringe</b>
        <div className="outline-controls">
          <button
            className={!relaxed ? 'chip-btn warn-on' : 'chip-btn'}
            onClick={() => { setAuto(false); setRelaxed(false); }}
          >
            Tensa
          </button>
          <button
            className={relaxed ? 'chip-btn ok-on' : 'chip-btn'}
            onClick={() => { setAuto(false); setRelaxed(true); }}
          >
            Livre
          </button>
          <button
            className="chip-btn"
            onClick={() => { if (auto) { setAuto(false); setRelaxed(r => !r); } else setAuto(true); }}
            aria-label={auto ? 'Pausar transição da garganta' : 'Retomar transição da garganta'}
          >
            {auto ? '⏸' : '▶'}
          </button>
        </div>
      </div>

      <div
        className={'outline-stage throat-stage ' + (relaxed ? 'is-good' : 'is-bad')}
        onClick={() => { setAuto(false); setRelaxed(r => !r); }}
        role="button"
        tabIndex={0}
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAuto(false); setRelaxed(r => !r); } }}
        aria-label={`Transição da garganta: ${relaxed ? 'relaxada e aberta' : 'tensionada'}. Clique para alternar.`}
      >
        <svg viewBox="0 0 260 220" className="outline-svg">
          {/* Gola e ombros fixos (referência estável enquanto a cabeça/queixo relaxa) */}
          <path d="M58 206 C74 188, 92 182, 106 176 M202 206 C186 188, 168 182, 154 176" className="ink-main" />
          <path d="M104 178 Q130 194 156 178" className="ink-thin" />

          {/* Pescoço e trato vocal interno: transita de constrição vermelha → canal aberto verde */}
          <path d="M106 177 L108 124 M154 177 L150 124" className="ink-main" />

          {/* Linhas sutis de tensão no pescoço (aparecem só no estado tensionado) */}
          <g className={'neck-strain ' + (!relaxed ? 'show' : 'hide')}>
            <path d="M114 134 C117 150, 114 164, 110 174" className="strain-line" />
            <path d="M144 136 C142 150, 145 164, 149 174" className="strain-line" />
          </g>

          {/* Trato vocal + Laringe animada (escala horizontal + posição vertical suave) */}
          <g className={'throat-tract ' + (relaxed ? 'open' : 'constricted')}>
            {/* Canal faríngeo */}
            <path
              d="M119 88 C117 110, 119 136, 120 172 L140 172 C141 136, 143 110, 141 88 Z"
              className="tract-wash"
            />
            {/* Cartilagem laríngea em traço editorial fino */}
            <path
              d="M120 138 Q130 133 140 138 L138 154 Q130 158 122 154 Z"
              className="larynx-cartilage"
            />
            <line x1="123" y1="160" x2="137" y2="160" className="ink-rib" />
            <line x1="123" y1="166" x2="137" y2="166" className="ink-rib" />
          </g>

          {/* Fluxo sonoro livre passando (visível apenas quando relaxado) */}
          <g className={'free-waves ' + (relaxed ? 'show' : 'hide')}>
            <path d="M130 164 L130 116" className="sound-flow" />
            <path d="M158 96 Q164 102 158 108" className="wave-arc" />
            <path d="M165 92 Q173 102 165 112" className="wave-arc delay" />
          </g>

          {/* Cabeça em retrato 3/4 editorial: inclina o queixo para cima na tensão → nivela ao relaxar */}
          <g className={'throat-head ' + (relaxed ? 'level' : 'tilted')}>
            {/* Contorno facial 3/4 */}
            <path
              d="M96 76 C92 48, 108 26, 134 26 C158 26, 168 44, 166 66
                 L171 76 L165 81 C165 96, 160 112, 148 118 C134 124, 112 120, 102 104"
              className="ink-fill-paper"
            />
            {/* Cabelo outline adulto */}
            <path
              d="M95 76 C90 54, 100 30, 124 24 C144 20, 164 30, 167 48 C156 36, 134 36, 116 48 C108 54, 104 64, 102 74"
              className="ink-main"
            />
            <path d="M114 34 Q134 28 154 38" className="ink-thin" />
            {/* Orelha */}
            <path d="M100 76 C92 75, 92 94, 102 95" className="ink-main" />
            {/* Sobrancelhas e olhos (franzidos na tensão → tranquilos no relaxamento) */}
            <path d={relaxed ? 'M126 60 Q134 57 141 60' : 'M126 62 Q134 56 141 57'} className="ink-main" />
            <path d={relaxed ? 'M152 60 Q158 58 163 60' : 'M152 57 Q158 58 163 62'} className="ink-main" />
            <circle cx="134" cy="68" r="1.8" className="ink-dot" />
            <circle cx="157" cy="68" r="1.8" className="ink-dot" />
            {/* Boca: cerrada tensa → aberta macia */}
            {relaxed ? (
              <path d="M140 96 Q151 94 160 96 Q154 106 140 96 Z" className="mouth-open" />
            ) : (
              <path d="M141 98 Q151 94 160 99 Q151 101 141 98 Z" className="mouth-tense" />
            )}
          </g>

          {/* Selo de estado: triângulo alerta ! ↔ ✓ verde */}
          <g className={'status-stamp ' + (relaxed ? 'ok' : 'err')} transform="translate(216, 42)">
            <circle cx="0" cy="0" r="16" className="stamp-ring" />
            {relaxed ? (
              <path d="M-6 0.5 L-1.5 5 L7 -5" className="stamp-mark" />
            ) : (
              <g>
                <line x1="0" y1="-6" x2="0" y2="2" className="stamp-mark" />
                <circle cx="0" cy="6.5" r="1.4" fill="currentColor" stroke="none" />
              </g>
            )}
          </g>

          {/* Rótulo mínimo no momento certo */}
          <text x="130" y="212" textAnchor="middle" className={'callout-text ' + (relaxed ? '' : 'warn')}>
            {relaxed ? 'Laringe neutra · passagem aberta' : 'Queixo alto · constrição na garganta'}
          </text>
        </svg>
      </div>

      <p className="outline-caption">
        {relaxed
          ? 'Solto no SOVT, no passaggio (G3–D4) e nos graves.'
          : 'Sentiu aperto? Pare, hidrate e volte ao canudo / humming.'}
      </p>
    </article>
  );
}

// =========================================================================
// 4. EXTRA: SOVT / CANUDO (Fluxo + Pressão Retrógrada Protetora)
// =========================================================================

function SovtOutlineCard() {
  return (
    <article className="outline-card">
      <div className="outline-card-top">
        <b>SOVT · Canudo (Pressão Retrógrada)</b>
        <span className="phase-badge phase-inspirar">Proteção vocal</span>
      </div>

      <div className="outline-stage sovt-stage">
        <svg viewBox="0 0 320 170" className="outline-svg" role="img" aria-label="Animação do fluxo de ar e pressão retrógrada no canudo SOVT">
          {/* Perfil lateral limpo */}
          <path
            d="M42 158 L46 116 C38 110, 34 94, 38 74 C44 46, 70 28, 102 32
               C126 35, 138 52, 136 72 L144 84 L134 90 C134 96, 132 104, 126 108
               C116 114, 104 114, 96 122 L94 158"
            className="ink-main"
            fill="none"
          />
          <path d="M74 114 L74 156 M88 114 L88 156" className="ink-thin" />
          {/* Pregas vocais acolchoadas (wash verde suave) */}
          <ellipse cx="81" cy="132" rx="11" ry="6" className="tract-wash-ok" />

          {/* Canudo fino nos lábios */}
          <line x1="132" y1="98" x2="262" y2="98" className="straw-outline" />
          <line x1="132" y1="104" x2="262" y2="104" className="straw-outline" />

          {/* Fluxo de ar saindo pelo canudo */}
          <path d="M81 130 L81 101 L268 101" className="sovt-out-flow" />
          {/* Pressão retrógrada suave retornando para amortecer as pregas */}
          <path d="M210 92 Q150 92 92 106 Q84 110 84 124" className="sovt-back-flow" />

          {/* Ondas leves na ponta do canudo */}
          <path d="M274 93 Q282 101 274 109" className="wave-arc" />
          <path d="M284 88 Q295 101 284 114" className="wave-arc delay" />

          <text x="196" y="78" textAnchor="middle" className="callout-text">← pressão retrógrada</text>
          <text x="200" y="124" textAnchor="middle" className="callout-text">fluxo contínuo →</text>
        </svg>
      </div>
      <p className="outline-caption">Volume de fala · o retorno suave do ar reduz o impacto nas pregas.</p>
    </article>
  );
}

// =========================================================================
// 5. EXTRA: MAPA VIVO DOS REGISTROS DO BAIXO (M0 → M1 → Mix/Passaggio → M2)
// =========================================================================

const REG_STOPS = [
  { id: 'M0', label: 'M0 · Fry', note: 'G1–B1', x: 42, y: 128, cue: 'Ar mínimo · zero esforço' },
  { id: 'M1', label: 'M1 · Peito', note: 'C2–F♯3', x: 118, y: 98, cue: 'Centro cheio · âncora A2' },
  { id: 'mix', label: 'Passaggio', note: 'G3–D4', x: 204, y: 64, cue: 'Arredonde /u/ · alivie peso' },
  { id: 'M2', label: 'M2 · Falsete', note: 'E4+', x: 278, y: 38, cue: 'Leve · ótimo para reset' },
] as const;

function RegisterGlideCard() {
  const [idx, setIdx] = useState(1);
  const [auto, setAuto] = useState(() => !prefersReducedMotion());

  useEffect(() => {
    if (!auto) return;
    const id = window.setInterval(() => setIdx(i => (i + 1) % REG_STOPS.length), 2400);
    return () => clearInterval(id);
  }, [auto]);

  const cur = REG_STOPS[idx];

  return (
    <article className="outline-card">
      <div className="outline-card-top">
        <b>Registros do Baixo (M0 → M2)</b>
        <div className="outline-controls">
          {REG_STOPS.map((s, i) => (
            <button
              key={s.id}
              className={idx === i ? 'chip-btn on' : 'chip-btn'}
              onClick={() => { setAuto(false); setIdx(i); }}
            >
              {s.id === 'mix' ? 'Mix' : s.id}
            </button>
          ))}
        </div>
      </div>

      <div className="outline-stage reg-stage">
        <svg viewBox="0 0 320 170" className="outline-svg" role="img" aria-label="Curva animada de transição entre registros vocais">
          {/* Curva contínua dos registros */}
          <path d="M32 132 C95 112, 165 78, 290 34" className="reg-curve" />
          {/* Zona sombreada do Passaggio */}
          <rect x="172" y="22" width="64" height="122" rx="8" className="passaggio-zone" />
          <text x="204" y="156" textAnchor="middle" className="callout-text">Passaggio</text>

          {/* Pontos clicáveis */}
          {REG_STOPS.map((s, i) => (
            <g key={s.id} style={{ cursor: 'pointer' }} onClick={() => { setAuto(false); setIdx(i); }}>
              <circle cx={s.x} cy={s.y} r={idx === i ? 6 : 4} className={idx === i ? 'reg-node on' : 'reg-node'} />
              <text x={s.x} y={s.y - 12} textAnchor="middle" className="callout-text">{s.note}</text>
            </g>
          ))}

          {/* Esfera deslizante com rastro luminoso */}
          <circle cx={cur.x} cy={cur.y} r="13" className="reg-glow" />
        </svg>
      </div>
      <p className="outline-caption">
        <b>{cur.label} ({cur.note}):</b> {cur.cue}.
      </p>
    </article>
  );
}
