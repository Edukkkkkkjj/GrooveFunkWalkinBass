// Tela "Início" — Hub Inteligente por Instrumento ("O que você toca?").
// Exibe seletor visual dos 9 instrumentos sincronizado ao perfil e à barra superior,
// renderizando apenas os módulos relevantes ao instrumento e o atalho "Continuar de onde parei".
import type { HumanInstrument } from '../core/arrangementEngine';
import {
  INSTRUMENT_PROFILES,
  getInstrumentProfile,
  hubModulesForProfile,
  resolveResumeLessonId,
} from '../core/userProfile';
import { ALL, LEVELS, nextLesson } from '../learn/curriculum';
import { loadLearn } from '../learn/pages';

export interface HomeHubProps {
  humanInstrument: HumanInstrument;
  onChangeInstrument: (inst: HumanInstrument) => void;
  onNavigate: (tab: string) => void;
  onResumeLesson: (lessonId: string) => void;
  onOpenTrailOverview?: () => void;
  lastLessonId: string | null;
  doneLessonIds?: readonly string[];
}

export function HomeHub({
  humanInstrument,
  onChangeInstrument,
  onNavigate,
  onResumeLesson,
  onOpenTrailOverview,
  lastLessonId,
  doneLessonIds,
}: HomeHubProps) {
  const profile = getInstrumentProfile(humanInstrument);
  const modules = hubModulesForProfile(humanInstrument);

  const done = doneLessonIds ?? loadLearn().done;
  const next = nextLesson([...done]);
  const allLessonIds = ALL.map(l => l.id);
  const resumeId = resolveResumeLessonId({
    lastLessonId,
    allLessonIds,
    fallbackNextId: next?.id ?? null,
  });
  const resumeLesson = resumeId ? ALL.find(l => l.id === resumeId) ?? null : null;
  const resumeLevel = resumeLesson
    ? LEVELS.find(lv => lv.lessons.some(l => l.id === resumeLesson.id)) ?? LEVELS[0]
    : LEVELS[0];
  const hasSavedProgress = Boolean(lastLessonId && ALL.some(l => l.id === lastLessonId));

  return (
    <div className="home-hub">
      <header className="hub-hero">
        <p className="kind">Groove Lab · Hub Inteligente por Instrumento</p>
        <h1>Início</h1>
        <p className="hub-subtitle">
          Escolha seu instrumento abaixo para adaptar a barra superior, o palco do Clube de Jazz e os módulos de estudo ao seu jeito de tocar.
        </p>
      </header>

      {/* SELETOR VISUAL DE INSTRUMENTO ("O que você toca?") */}
      <section className="panel hub-instrument-panel" aria-labelledby="hub-inst-heading">
        <div className="hub-section-head">
          <div>
            <span className="deck-kicker">Perfil ativo: {profile.label}</span>
            <h2 id="hub-inst-heading">O que você toca?</h2>
          </div>
          <span className="tag hub-active-tag">✓ {profile.label}</span>
        </div>

        <div className="hub-inst-grid" role="group" aria-label="O que você toca?">
          {INSTRUMENT_PROFILES.map(inst => {
            const active = inst.id === humanInstrument;
            return (
              <button
                key={inst.id}
                type="button"
                data-instrument={inst.id}
                aria-pressed={active}
                className={'hub-inst-chip' + (active ? ' active' : '')}
                onClick={() => onChangeInstrument(inst.id)}
              >
                <span className="hub-inst-check" aria-hidden="true">
                  {active ? '✓' : '○'}
                </span>
                <span className="hub-inst-name">{inst.label}</span>
              </button>
            );
          })}
        </div>

        <p className="hint hub-stage-hint">{profile.stageHint}</p>
      </section>

      {/* CARTÕES DE MÓDULOS DISPONÍVEIS PARA O INSTRUMENTO SELECIONADO */}
      <section className="hub-modules-section" aria-labelledby="hub-modules-heading">
        <div className="hub-section-head">
          <div>
            <span className="deck-kicker">
              {modules.length} {modules.length === 1 ? 'módulo disponível' : 'módulos disponíveis'}
            </span>
            <h2 id="hub-modules-heading">Módulos para {profile.label}</h2>
          </div>
        </div>

        <div className="hub-modules-grid">
          {modules.map(mod => {
            const isLearnCard = Boolean(mod.supportsResumeLesson);
            return (
              <article
                key={mod.tab}
                data-hub-module={mod.tab}
                className={'panel hub-module-card' + (mod.featured ? ' featured' : '')}
              >
                <div className="hub-module-top">
                  <span className={'tag' + (mod.featured ? ' hub-featured-tag' : '')}>
                    {mod.badge}
                  </span>
                  <h3>{mod.title}</h3>
                  <p className="hub-module-desc">{mod.subtitle}</p>
                </div>

                {isLearnCard && resumeLesson && (
                  <div className="hub-resume-box">
                    <small>
                      {hasSavedProgress ? 'Continuar de onde parei' : 'Próxima aula sugerida'} · Nível {resumeLevel.level}
                    </small>
                    <strong>
                      {resumeLesson.id} · {resumeLesson.title}
                    </strong>
                    <span className="hint">
                      {done.length} de {ALL.length} aulas concluídas
                    </span>
                  </div>
                )}

                <div className="hub-module-actions">
                  {isLearnCard && resumeLesson ? (
                    <>
                      <button
                        type="button"
                        className="primary"
                        data-hub-resume={resumeLesson.id}
                        onClick={() => onResumeLesson(resumeLesson.id)}
                      >
                        {hasSavedProgress ? 'Continuar lição' : 'Continuar de onde parei'}
                      </button>
                      <button
                        type="button"
                        onClick={() => (onOpenTrailOverview ? onOpenTrailOverview() : onNavigate('Aprender'))}
                      >
                        Ver trilha completa
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className={mod.featured ? 'primary' : ''}
                      onClick={() => onNavigate(mod.tab)}
                    >
                      Abrir {mod.title}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
