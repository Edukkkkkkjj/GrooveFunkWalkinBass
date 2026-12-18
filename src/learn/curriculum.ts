// Ordem das aulas em todos os níveis prontos e regra de desbloqueio.
import { LEVEL1, Lesson } from './lessons';
import { LEVEL2 } from './level2';
import { LEVEL2_SOLFEJO } from './solfejo';
import { LEVEL3 } from './level3';
import { LEVEL4 } from './level4';
import { LEVEL5 } from './level5';
import { LEVEL6 } from './level6';
import { LEVEL7 } from './level7';
import { LEVEL8 } from './level8';
import { LEVEL8_BEBOP } from './bebop';
import { LEVEL9 } from './level9';
import { LEVEL9_RITMOS } from './ritmos';
import { LEVEL10 } from './level10';

export const LEVELS: { level: number; title: string; lessons: Lesson[] }[] = [
  { level: 1, title: 'Fundamentos da notação', lessons: LEVEL1 },
  { level: 2, title: 'Ritmo e figuras', lessons: [...LEVEL2, ...LEVEL2_SOLFEJO] },
  { level: 3, title: 'Fundamentos da harmonia', lessons: LEVEL3 },
  { level: 4, title: 'Arpejos e linhas de baixo', lessons: LEVEL4 },
  { level: 5, title: 'Groove e ritmo aplicado', lessons: LEVEL5 },
  { level: 6, title: 'Walking bass', lessons: LEVEL6 },
  { level: 7, title: 'Harmonia aplicada ao baixo', lessons: LEVEL7 },
  { level: 8, title: 'Vocabulário musical', lessons: [...LEVEL8, ...LEVEL8_BEBOP] },
  { level: 9, title: 'Estilos', lessons: [...LEVEL9, ...LEVEL9_RITMOS] },
  { level: 10, title: 'Criação e improvisação', lessons: LEVEL10 },
];
export const ALL = LEVELS.flatMap(l => l.lessons);

/** A primeira aula é livre; as demais exigem a anterior concluída. */
export const unlocked = (i: number, done: string[]) => i === 0 || done.includes(ALL[i].id) || done.includes(ALL[i - 1].id);
export const nextLesson = (done: string[]) => ALL.find(l => !done.includes(l.id)) ?? null;
