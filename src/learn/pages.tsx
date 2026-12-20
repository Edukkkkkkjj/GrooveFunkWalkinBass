// Início, Aprender e Praticar: o ambiente do aluno. O Laboratório continua sendo o Estúdio completo.
import { useEffect, useState } from 'react';
import { Project } from '../core/project';
import { VersionId } from '../core/generator';
import { MODULE_1 } from '../data/bases';
import { read, write } from '../ui/store';
import { openBase } from '../ui/pages';
import { LEVEL1, PLACEMENT_PASS, PLANNED, placement, rng } from './lessons';
import { ALL, LEVELS, nextLesson, unlocked } from './curriculum';
import { LessonPlayer, Quiz } from './Lesson';

export interface LearnState { done: string[]; last?: { id: string; date: string }; placed?: boolean }
export const loadLearn = () => read<LearnState>('lessons', { done: [] });
export const saveLearn = (s: LearnState) => write('lessons', s);
const today = () => new Date().toLocaleDateString('pt-BR');

export interface Activity { id: string; title: string; after: string; versions: VersionId[]; bpm: number; todo: string[] }
export const ACTIVITIES: Activity[] = [
  { id: 'fundamental', title: 'Fundamental na troca de acorde', after: 'Nível 1 + leitura de ritmo', versions: ['raiz'], bpm: 60, todo: ['Ouça uma volta inteira olhando o braço.', 'Silencie a linha e toque sozinho(a): uma nota em cada troca.'] },
  { id: 'dois', title: 'Fundamental e quinta', after: 'Nível 4', versions: ['two'], bpm: 60, todo: ['Ouça e diga em voz alta: fundamental, quinta.', 'Silencie a linha e toque sozinho(a).'] },
  { id: 'arpejo', title: 'Arpejos sobre a progressão', after: 'Nível 4', versions: ['arpejo'], bpm: 60, todo: ['Toque devagar, uma nota por tempo.', 'Antes de cada compasso, diga o nome do acorde.'] },
  { id: 'walking', title: 'Primeiro walking bass', after: 'Nível 6', versions: ['walking'], bpm: 70, todo: ['Ouça a nota do 4º tempo: ela leva ao próximo acorde.', 'Toque junto e depois sozinho(a).'] },
  { id: 'comparar', title: 'Ouvir a diferença entre três linhas', after: 'Nível 4', versions: ['raiz', 'two', 'walking'], bpm: 70, todo: ['Alterne as três linhas sobre a mesma base. O andamento não muda.', 'Diga qual delas "anda" mais e por quê.'] },
];

export function Home({ go, start }: { go: (tab: string) => void; start: (lessonId: string) => void }) {
  const state = loadLearn(), next = nextLesson(state.done);
  const level = LEVELS.find(v => v.lessons.some(l => l.id === next?.id)) ?? LEVELS[LEVELS.length - 1];
  const done = level.lessons.filter(l => state.done.includes(l.id)).length;
  const last = ALL.find(l => l.id === state.last?.id);
  return (
    <div className="narrow">
      <p className="kind">Nível {level.level} · {level.title}</p>
      <progress max={level.lessons.length} value={done} aria-label="Progresso do nível" />
      <p className="hint">{done} de {level.lessons.length} aulas concluídas</p>
      <div className="next">
        {next ? (
          <>
            <small>Próxima aula</small>
            <h2>{next.id} {next.title}</h2>
            <p>Você vai {next.goal}</p>
            <button className="primary big" onClick={() => start(next.id)}>Começar</button>
          </>
        ) : (
          <>
            <small>Trilha concluída</small>
            <h2>Hora de tocar</h2>
            <p>Você terminou as aulas dos Níveis 1 a 10. Aplique tudo nas músicas da Biblioteca e no Laboratório, e volte à trilha quando quiser revisar.</p>
            <button className="primary big" onClick={() => go('Praticar')}>Praticar</button>
          </>
        )}
      </div>
      {last && <p className="hint">Última atividade: {last.id} {last.title}, em {state.last!.date}.</p>}
      <button onClick={() => go('Aprender')}>Ver a trilha completa</button>
    </div>
  );
}

export function Trail({
  initial,
  lastLessonId,
  skipAutoResume = false,
  onOpenLesson,
  clearInitial,
  go,
}: {
  initial: string | null;
  lastLessonId?: string | null;
  skipAutoResume?: boolean;
  onOpenLesson?: (lessonId: string) => void;
  clearInitial: () => void;
  go: (tab: string) => void;
}) {
  const [state, setState] = useState(loadLearn);
  const [open, setOpen] = useState<string | null>(() => initial ?? (skipAutoResume ? null : lastLessonId ?? null));
  const [test, setTest] = useState<{ seed: number; result?: number } | null>(null);
  const update = (s: LearnState) => { setState(s); saveLearn(s); };
  const openLesson = (id: string) => {
    setOpen(id);
    onOpenLesson?.(id);
  };
  const leave = () => { setOpen(null); clearInitial(); };

  useEffect(() => {
    if (initial) {
      setOpen(initial);
      onOpenLesson?.(initial);
    }
  }, [initial, onOpenLesson]);

  const index = ALL.findIndex(l => l.id === open);

  if (index >= 0) {
    const lesson = ALL[index];
    const r = rng(index * 101 + state.done.length + 1);
    // revisão: uma pergunta de cada uma das duas aulas anteriores
    const review = ALL.slice(Math.max(0, index - 2), index).map(l => l.quiz(r));
    const pass = () => {
      const nextDone = [...new Set([...state.done, lesson.id])];
      update({ ...state, done: nextDone, last: { id: lesson.id, date: today() } });
      const upcoming = nextLesson(nextDone);
      onOpenLesson?.(upcoming?.id ?? lesson.id);
    };
    // leitura no braço → técnica (drone e metrônomo); o resto → Praticar
    return <LessonPlayer key={lesson.id} lesson={lesson} review={review} onExit={leave}
      onPass={() => { pass(); leave(); }}
      onPractice={() => { pass(); go(['1.4', '1.5', '1.6'].includes(lesson.id) ? 'Técnica' : 'Praticar'); }} />;
  }

  if (test) {
    const questions = placement(test.seed);
    return (
      <div className="lesson">
        <div className="row"><button onClick={() => setTest(null)}>← Trilha</button><b>Teste de nivelamento do Nível 1</b></div>
        {test.result === undefined
          ? <Quiz questions={questions} graded={questions.length} onFinish={n => {
              setTest({ ...test, result: n });
              if (n >= PLACEMENT_PASS) update({ ...state, placed: true, done: [...new Set([...state.done, ...LEVEL1.slice(0, -1).map(l => l.id)])] });
            }} />
          : <div className="step">
              <h2>{test.result} de {questions.length}</h2>
              <p className="lead">{test.result >= PLACEMENT_PASS ? 'Você já lê. As aulas 1.1 a 1.7 foram marcadas como concluídas; falta a 1.8 (pulso), que precisa ser feita tocando.' : `Para pular é preciso acertar ${PLACEMENT_PASS}. Comece pela primeira aula ainda não concluída: elas são curtas.`}</p>
              <button className="primary" onClick={() => setTest(null)}>Voltar à trilha</button>
            </div>}
      </div>
    );
  }

  return (
    <div className="narrow">
      <h2>Trilha</h2>
      <p className="hint">Já lê clave de fá? <button onClick={() => setTest({ seed: Date.now() % 1e6 })}>Fazer o teste de nivelamento</button></p>
      {LEVELS.map(v => (
        <section key={v.level}>
          <h3>Nível {v.level} · {v.title}</h3>
          <ol className="trail">
            {v.lessons.map(l => {
              const done = state.done.includes(l.id), open_ = unlocked(ALL.indexOf(l), state.done);
              return (
                <li key={l.id} className={done ? 'done' : open_ ? 'current' : 'locked'}>
                  <button disabled={!open_} onClick={() => openLesson(l.id)}>
                    <span className="num">{done ? '✓' : l.id}</span>
                    <span><b>{l.title}</b><small>{open_ ? l.goal : 'Conclua a aula anterior'}</small></span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {PLANNED.length > 0 ? (
        <>
          <h3>O que ainda falta</h3>
          <p className="hint">Os níveis 1 a 10 têm aula. Ainda sem aula:</p>
          <ul className="planned">{PLANNED.flatMap(p => p.units).map(u => <li key={u}>{u}</li>)}</ul>
        </>
      ) : <p className="hint">Trilha completa: os níveis 1 a 10 têm aula. Volte a qualquer aula quando quiser revisar.</p>}
    </div>
  );
}

export function Practice({ start, openLab, go }: { start: (a: Activity, p: Project) => void; openLab: (p: Project) => void; go: (tab: string) => void }) {
  return (
    <div className="narrow">
      <h2>Praticar · {MODULE_1.title}</h2>
      <p className="hint">Tudo aqui usa a mesma base em Ré maior. Cada atividade mostra só o que ela precisa.</p>
      <ol className="trail">
        {ACTIVITIES.map((a, i) => (
          <li key={a.id}>
            <button onClick={() => start(a, { ...structuredClone(base()), version: a.versions[0], bpm: a.bpm })}>
              <span className="num">{i + 1}</span>
              <span><b>{a.title}</b><small>{a.bpm} BPM · indicado depois de: {a.after}</small></span>
            </button>
          </li>
        ))}
      </ol>
      <h3>Mais</h3>
      <div className="row wrap">
        <button onClick={() => go('Fases e conceitos')}>Estudo de uma música em 12 fases</button>
        <button onClick={() => go('Biblioteca')}>Playbacks</button>
        <button onClick={() => go('Técnica')}>Técnica e metrônomo</button>
        <button onClick={() => openLab(base())}>Abrir no Laboratório</button>
      </div>
    </div>
  );
}

const base = () => openBase(MODULE_1);
