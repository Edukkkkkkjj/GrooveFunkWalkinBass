// Ordem das aulas em todos os níveis prontos e regra de desbloqueio.
import { LEVEL1, Lesson } from './lessons';
import { LEVEL2 } from './level2';
import { LEVEL3 } from './level3';
import { LEVEL4 } from './level4';

export const LEVELS: { level: number; title: string; lessons: Lesson[] }[] = [
  { level: 1, title: 'Fundamentos da notação', lessons: LEVEL1 },
  { level: 2, title: 'Ritmo e figuras', lessons: LEVEL2 },
  { level: 3, title: 'Fundamentos da harmonia', lessons: LEVEL3 },
  { level: 4, title: 'Arpejos e linhas de baixo', lessons: LEVEL4 },
];
export const ALL = LEVELS.flatMap(l => l.lessons);

/** A primeira aula é livre; as demais exigem a anterior concluída. */
export const unlocked = (i: number, done: string[]) => i === 0 || done.includes(ALL[i].id) || done.includes(ALL[i - 1].id);
export const nextLesson = (done: string[]) => ALL.find(l => !done.includes(l.id)) ?? null;
