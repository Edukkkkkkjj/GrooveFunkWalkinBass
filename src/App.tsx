import { Ritmos } from './ui/Ritmos';
import { Canto } from './ui/Canto';
import { JazzClub } from './ui/JazzClub';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Project } from './core/project';
import { MODULE_1 } from './data/bases';
import { Studio } from './ui/Studio';
import { Agents, Import, Learn, Library, Settings, Technique, openBase } from './ui/pages';
import { read, saveProject, write } from './ui/store';
import { Activity, Home, Practice, Trail } from './learn/pages';
import { loadFreePracticeMode, saveFreePracticeMode, visibleMainTabs } from './core/jazzCustomThemes';

const MORE = ['Fases e conceitos', 'Técnica', 'Ritmos', 'Biblioteca', 'Importar', 'Agentes', 'Configurações'];

export function App() {
  const [freePractice, setFreePractice] = useState<boolean>(() => loadFreePracticeMode());
  const [tab, setTab] = useState<string>(() => (loadFreePracticeMode() ? 'Clube de Jazz' : 'Início'));
  const [theme, setTheme] = useState<'dark' | 'light'>(() => read<'dark' | 'light'>('theme', 'dark'));
  const [project, setProject] = useState<Project>(() => openBase(MODULE_1));
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    write('theme', theme);
  }, [theme]);
  const toggleFreePractice = (enabled: boolean) => {
    setFreePractice(enabled);
    saveFreePracticeMode(enabled);
    if (enabled) {
      setActivity(null);
      setLesson(null);
      setTab('Clube de Jazz');
    }
  };
  const visibleTabs = visibleMainTabs(freePractice);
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
  const go = (t: string) => { setActivity(null); setLesson(null); setTab(t); scrollTo(0, 0); };

  return (
    <>
      <nav>
        <b>GROOVE LAB</b>
        <label
          className="nav-check"
          title="Oculta as abas didáticas (Aprender, Canto, Praticar) e mantém apenas o Clube de Jazz"
        >
          <input
            type="checkbox"
            checked={freePractice}
            onChange={e => toggleFreePractice(e.target.checked)}
          />{' '}
          Treino Livre
        </label>
        {visibleTabs.map(t => <button key={t} className={t === tab ? 'active' : ''} onClick={() => go(t)}>{t}</button>)}
        {!freePractice && (
          <select className="more" aria-label="Mais telas" value={MORE.includes(tab) ? tab : ''} onChange={e => e.target.value && go(e.target.value)}>
            <option value="">Mais…</option>
            {MORE.map(t => <option key={t}>{t}</option>)}
          </select>
        )}
        {!freePractice && tab === 'Laboratório' && <label className="nav-check"><input type="checkbox" checked={advanced} onChange={e => setAdvanced(e.target.checked)} /> visão avançada</label>}
        <button className="theme-toggle" title={theme === 'dark' ? 'Mudar para variação clara (edição crítica)' : 'Mudar para modo noturno (carvão)'} onClick={() => setTheme(t => (t === 'dark' ? 'light' : 'dark'))}>
          {theme === 'dark' ? 'Edição clara' : 'Noturno'}
        </button>
      </nav>
      <main>
        <div key={tab} className="page-view">
        {tab === 'Início' && <Home go={go} start={id => { setLesson(id); setTab('Aprender'); }} />}
        {tab === 'Aprender' && <Trail initial={lesson} clearInitial={() => setLesson(null)} go={go} />}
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
        {tab === 'Clube de Jazz' && <JazzClub />}
        {tab === 'Fases e conceitos' && <Learn project={project} open={open} />}
        {tab === 'Técnica' && <Technique />}
        {tab === 'Ritmos' && <Ritmos />}
        {tab === 'Biblioteca' && <Library open={open} />}
        {tab === 'Importar' && <Import open={open} />}
        {tab === 'Agentes' && <Agents />}
        {tab === 'Configurações' && <Settings />}
        </div>
      </main>
    </>
  );
}
