import { Ritmos } from './ui/Ritmos';
import { Canto } from './ui/Canto';
import { JazzClub } from './ui/JazzClub';
import { HomeHub } from './ui/HomeHub';
import { ConsentBanner } from './ui/ConsentBanner';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Project } from './core/project';
import { MODULE_1 } from './data/bases';
import { Studio } from './ui/Studio';
import { Agents, Import, Learn, Library, Settings, Technique, openBase } from './ui/pages';
import { read, saveProject, write } from './ui/store';
import { Activity, Practice, Trail } from './learn/pages';
import { loadFreePracticeMode, saveFreePracticeMode } from './core/jazzCustomThemes';
import type { HumanInstrument } from './core/arrangementEngine';
import {
  ConsentStatus,
  INSTRUMENT_PROFILES,
  canPersistUiPreference,
  loadConsentStatus,
  loadHumanInstrument,
  loadLastLessonId,
  saveConsentStatus,
  saveHumanInstrument,
  saveLastLessonId,
  syncLastLessonOnConsentGrant,
  visibleMoreTabsForProfile,
  visibleTabsForProfile,
} from './core/userProfile';

export function App() {
  const [consent, setConsent] = useState<ConsentStatus>(() => loadConsentStatus());
  const [humanInstrument, setHumanInstrument] = useState<HumanInstrument>(() => loadHumanInstrument());
  const [freePractice, setFreePractice] = useState<boolean>(() => loadFreePracticeMode());
  const [tab, setTab] = useState<string>(() =>
    loadFreePracticeMode() ? 'Clube de Jazz' : 'Início',
  );
  const [theme, setTheme] = useState<'dark' | 'light'>(() => read<'dark' | 'light'>('theme', 'dark'));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [project, setProject] = useState<Project>(() => openBase(MODULE_1));
  const [lastLessonId, setLastLessonId] = useState<string | null>(() =>
    loadLastLessonId(loadConsentStatus()),
  );
  const [skipTrailAutoResume, setSkipTrailAutoResume] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    // Só persiste tema claro/escuro no localStorage após decisão positiva (`granted`)
    if (canPersistUiPreference(consent)) write('theme', theme);
  }, [theme, consent]);

  const handleConsentDecision = (decision: 'granted' | 'denied') => {
    setConsent(decision);
    saveConsentStatus(decision);
    if (decision === 'granted') {
      saveHumanInstrument(humanInstrument, decision);
      saveFreePracticeMode(freePractice);
      syncLastLessonOnConsentGrant(decision);
    }
  };

  const handleOpenLesson = useCallback(
    (lessonId: string) => {
      setLastLessonId(lessonId);
      saveLastLessonId(lessonId, consent);
    },
    [consent],
  );

  const handleChangeInstrument = (next: HumanInstrument) => {
    setHumanInstrument(next);
    saveHumanInstrument(next, consent);
    const allowedMain = visibleTabsForProfile(next, freePractice);
    const allowedMore = visibleMoreTabsForProfile(next);
    if (!allowedMain.includes(tab) && !allowedMore.includes(tab)) {
      setActivity(null);
      setLesson(null);
      setTab(freePractice ? 'Clube de Jazz' : 'Início');
    }
  };

  const toggleFreePractice = (enabled: boolean) => {
    setFreePractice(enabled);
    if (canPersistUiPreference(consent)) saveFreePracticeMode(enabled);
    if (enabled) {
      setActivity(null);
      setLesson(null);
      setTab('Clube de Jazz');
    }
  };

  const visibleTabs = visibleTabsForProfile(humanInstrument, freePractice);
  const visibleMore = visibleMoreTabsForProfile(humanInstrument);

  const [advanced, setAdvanced] = useState(false);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [lesson, setLesson] = useState<string | null>(null);
  const history = useRef<{ past: Project[]; future: Project[] }>({ past: [], future: [] });
  const current = useRef(project);
  current.current = project;

  const change = useCallback((p: Project) => {
    history.current = { past: [...history.current.past.slice(-99), current.current], future: [] };
    current.current = p;
    setProject(p);
  }, []);
  const undo = useCallback(() => {
    const prev = history.current.past.pop();
    if (prev) { history.current.future.push(current.current); current.current = prev; setProject(prev); }
  }, []);
  const redo = useCallback(() => {
    const next = history.current.future.pop();
    if (next) { history.current.past.push(current.current); current.current = next; setProject(next); }
  }, []);
  const load = (p: Project) => {
    history.current = { past: [], future: [] };
    current.current = p;
    setProject(p);
  };
  const open = (p: Project) => {
    load(p);
    if (p.id.startsWith('imp-')) saveProject({ ...p, mine: true });
    setActivity(null);
    setTab('Laboratório');
  };
  const go = (t: string) => {
    setActivity(null);
    setLesson(null);
    setSkipTrailAutoResume(false);
    setTab(t);
    setMobileMenuOpen(false);
    scrollTo(0, 0);
  };
  const resumeLesson = (lessonId: string) => {
    handleOpenLesson(lessonId);
    setSkipTrailAutoResume(false);
    setLesson(lessonId);
    setTab('Aprender');
    setMobileMenuOpen(false);
    scrollTo(0, 0);
  };
  const openTrailOverview = () => {
    setLesson(null);
    setSkipTrailAutoResume(true);
    setTab('Aprender');
    setMobileMenuOpen(false);
    scrollTo(0, 0);
  };

  return (
    <>
      <nav className={mobileMenuOpen ? 'mobile-open' : ''}>
        <div className="nav-brand-row">
          <b>GROOVE LAB</b>
          <span className="nav-mobile-tab" aria-live="polite">{tab}</span>
          <button
            type="button"
            className="nav-menu-toggle"
            aria-expanded={mobileMenuOpen}
            aria-label="Abrir ou fechar menu de navegação"
            onClick={() => setMobileMenuOpen(v => !v)}
          >
            {mobileMenuOpen ? '✕ Fechar' : '☰ Menu'}
          </button>
        </div>
        <div className="nav-items">
          <label className="nav-profile" title="Escolha o instrumento que você toca (ativa HUMAN_TAKEOVER no Clube de Jazz)">
            <span className="nav-profile-label">Toco:</span>
            <select
              aria-label="O que você toca?"
              value={humanInstrument}
              onChange={e => handleChangeInstrument(e.target.value as HumanInstrument)}
            >
              {INSTRUMENT_PROFILES.map(p => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          </label>
          <label
            className="nav-check"
            title="Oculta as abas didáticas e mantém apenas o Clube de Jazz"
          >
            <input
              type="checkbox"
              checked={freePractice}
              onChange={e => toggleFreePractice(e.target.checked)}
            />{' '}
            Treino Livre
          </label>
          {visibleTabs.map(t => <button key={t} className={t === tab ? 'active' : ''} onClick={() => go(t)}>{t}</button>)}
          {!freePractice && visibleMore.length > 0 && (
            <select className="more" aria-label="Mais telas" value={visibleMore.includes(tab) ? tab : ''} onChange={e => e.target.value && go(e.target.value)}>
              <option value="">Mais…</option>
              {visibleMore.map(t => <option key={t}>{t}</option>)}
            </select>
          )}
          {!freePractice && tab === 'Laboratório' && <label className="nav-check"><input type="checkbox" checked={advanced} onChange={e => setAdvanced(e.target.checked)} /> visão avançada</label>}
          <button className="theme-toggle" title={theme === 'dark' ? 'Mudar para variação clara (edição crítica)' : 'Mudar para modo noturno (carvão)'} onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}>
            {theme === 'dark' ? 'Edição clara' : 'Noturno'}
          </button>
        </div>
      </nav>
      <main>
        <div key={tab} className="page-view">
        {tab === 'Início' && (
          <HomeHub
            humanInstrument={humanInstrument}
            onChangeInstrument={handleChangeInstrument}
            onNavigate={go}
            onResumeLesson={resumeLesson}
            onOpenTrailOverview={openTrailOverview}
            lastLessonId={lastLessonId}
          />
        )}
        {tab === 'Aprender' && (
          <Trail
            initial={lesson}
            lastLessonId={lastLessonId}
            skipAutoResume={skipTrailAutoResume}
            onOpenLesson={handleOpenLesson}
            clearInitial={() => setLesson(null)}
            go={go}
          />
        )}
        {tab === 'Canto' && <Canto />}
        {tab === 'Praticar' && (activity
          ? <Studio key={activity.id} project={project} change={change} undo={undo} redo={redo} advanced={false}
              focus={{ title: activity.title, todo: activity.todo, versions: activity.versions, back: () => setActivity(null), toLab: () => open(project) }} />
          : <Practice go={go} openLab={open} start={(a, p) => { load(p); setActivity(a); }} />)}
        {tab === 'Laboratório' && (
          <>
            <Studio key={project.id} project={project} change={change} undo={undo} redo={redo} advanced={advanced} />
          </>
        )}
        {tab === 'Clube de Jazz' && (
          <JazzClub
            humanInstrument={humanInstrument}
            onChangeInstrument={handleChangeInstrument}
            freePractice={freePractice}
            onToggleFreePractice={toggleFreePractice}
            consentStatus={consent}
            onRequestConsent={() => handleConsentDecision('granted')}
          />
        )}
        {tab === 'Fases e conceitos' && <Learn project={project} open={open} />}
        {tab === 'Técnica' && <Technique />}
        {tab === 'Ritmos' && <Ritmos />}
        {tab === 'Biblioteca' && <Library open={open} />}
        {tab === 'Importar' && <Import open={open} />}
        {tab === 'Agentes' && <Agents />}
        {tab === 'Configurações' && (
          <Settings
            humanInstrument={humanInstrument}
            onChangeInstrument={handleChangeInstrument}
            freePractice={freePractice}
            onToggleFreePractice={toggleFreePractice}
            consentStatus={consent}
            onChangeConsent={handleConsentDecision}
          />
        )}
        </div>
      </main>
      <ConsentBanner status={consent} onDecide={handleConsentDecision} />
    </>
  );
}
