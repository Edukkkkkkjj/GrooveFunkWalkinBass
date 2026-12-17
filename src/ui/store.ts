// Persistência local: projetos e progresso (localStorage), áudios importados (IndexedDB).
import type { Project } from '../core/project';

export interface Progress {
  started: string; lastBpm: number; maxBpm: number; reps: number; phase: number; done: number[]; notes: string;
  log: { date: string; phase: number; bpm: number; clean: boolean }[];
}
export const emptyProgress = (): Progress => ({ started: new Date().toISOString().slice(0, 10), lastBpm: 0, maxBpm: 0, reps: 0, phase: 1, done: [], notes: '', log: [] });

export const read = <T,>(k: string, fallback: T): T => {
  try { return JSON.parse(localStorage.getItem('groovelab.' + k) ?? '') as T; } catch { return fallback; }
};
export const write = (k: string, v: unknown) => localStorage.setItem('groovelab.' + k, JSON.stringify(v));

export const loadProjects = () => read<Record<string, Project>>('projects', {});
export const saveProject = (p: Project) => write('projects', { ...loadProjects(), [p.id]: p });
export const deleteProject = (id: string) => { const all = loadProjects(); delete all[id]; write('projects', all); };
export const loadProgress = () => read<Record<string, Progress>>('progress', {});
export const saveProgress = (id: string, p: Progress) => write('progress', { ...loadProgress(), [id]: p });

export function backup(): string {
  return JSON.stringify({ app: 'groove-lab', projects: loadProjects(), progress: loadProgress(), lessons: read('lessons', { done: [] }) }, null, 1);
}
export function restore(text: string) {
  const data = JSON.parse(text);
  if (data.app !== 'groove-lab') throw new Error('Arquivo não é um backup do Groove Lab');
  write('projects', data.projects);
  write('progress', data.progress);
  if (data.lessons) write('lessons', data.lessons);
}

function db(): Promise<IDBDatabase> {
  return new Promise((ok, fail) => {
    const req = indexedDB.open('groovelab', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('audio');
    req.onsuccess = () => ok(req.result);
    req.onerror = () => fail(req.error);
  });
}
export async function putAudio(key: string, blob: Blob) {
  const d = await db();
  await new Promise((ok, fail) => {
    const tx = d.transaction('audio', 'readwrite');
    tx.objectStore('audio').put(blob, key);
    tx.oncomplete = ok;
    tx.onerror = () => fail(tx.error);
  });
}
export async function getAudio(key: string): Promise<Blob | undefined> {
  const d = await db();
  return new Promise(ok => {
    const req = d.transaction('audio').objectStore('audio').get(key);
    req.onsuccess = () => ok(req.result as Blob | undefined);
  });
}
export async function deleteAudio(key: string) {
  const d = await db();
  await new Promise((ok, fail) => {
    const tx = d.transaction('audio', 'readwrite');
    tx.objectStore('audio').delete(key);
    tx.oncomplete = ok;
    tx.onerror = () => fail(tx.error);
  });
}
export function resetLearningProgress() {
  write('lessons', { done: [] });
}

export function download(name: string, data: BlobPart, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
