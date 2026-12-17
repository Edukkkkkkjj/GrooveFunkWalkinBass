import { useCallback, useRef, useState } from 'react';
import { Project } from './core/project';
import { MODULE_1 } from './data/bases';
import { Studio } from './ui/Studio';
import { Agents, Import, Learn, Library, Settings, Technique, openBase } from './ui/pages';
import { saveProject, loadProjects } from './ui/store';
import { Activity, Home, Practice, Trail } from './learn/pages';

const MAIN = ['Início', 'Aprender', 'Praticar', 'Laboratório'];
const MORE = ['Fases e conceitos', 'Técnica', 'Biblioteca', 'Importar', 'Agentes', 'Configurações'];

export function App() {
  const [tab, setTab] = useState('Início');
  const [project, setProject] = useState<Project>(() => openBase(MODULE_1));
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
    if (p.id.startsWith('imp-')) saveProject(p);
    setActivity(null);
    setTab('Laboratório');
  };
  const go = (t: string) => { setActivity(null); setLesson(null); setTab(t); scrollTo(0, 0); };
  const saved = tab === 'Laboratório' ? Object.values(loadProjects()) : [];

  return (
    <>
      <nav>
        <b>GROOVE LAB</b>
        {MAIN.map(t => <button key={t} className={t === tab ? 'active' : ''} onClick={() => go(t)}>{t}</button>)}
        <select className="more" aria-label="Mais telas" value={MORE.includes(tab) ? tab : ''} onChange={e => e.target.value && go(e.target.value)}>
          <option value="">Mais…</option>
          {MORE.map(t => <option key={t}>{t}</option>)}
        </select>
        {tab === 'Laboratório' && <label><input type="checkbox" checked={advanced} onChange={e => setAdvanced(e.target.checked)} /> visão avançada</label>}
      </nav>
      <main>
        {tab === 'Início' && <Home go={go} start={id => { setLesson(id); setTab('Aprender'); }} />}
        {tab === 'Aprender' && <Trail initial={lesson} clearInitial={() => setLesson(null)} go={go} />}
        {tab === 'Praticar' && (activity
          ? <Studio key={activity.id} project={project} change={change} undo={undo} redo={redo} advanced={false}
              focus={{ title: activity.title, todo: activity.todo, versions: activity.versions, back: () => setActivity(null), toLab: () => open(project) }} />
          : <Practice go={go} openLab={open} start={(a, p) => { load(p); setActivity(a); }} />)}
        {tab === 'Laboratório' && (
          <>
            {saved.length > 0 && <div className="row wrap"><span className="hint">Projetos salvos:</span>{saved.map(p => <button key={p.id} onClick={() => load(p)}>{p.title}</button>)}</div>}
            <Studio key={project.id} project={project} change={change} undo={undo} redo={redo} advanced={advanced} />
          </>
        )}
        {tab === 'Fases e conceitos' && <Learn project={project} open={open} />}
        {tab === 'Técnica' && <Technique />}
        {tab === 'Biblioteca' && <Library open={open} />}
        {tab === 'Importar' && <Import open={open} />}
        {tab === 'Agentes' && <Agents />}
        {tab === 'Configurações' && <Settings />}
      </main>
    </>
  );
}
