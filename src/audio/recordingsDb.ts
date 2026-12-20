// Biblioteca local de gravações do Clube de Jazz 100% no dispositivo (IndexedDB).
// Nenhum áudio jamais sai do navegador do usuário.
import type { HumanInstrument } from '../core/arrangementEngine';

export interface RecordedTake {
  id: string;
  name: string;
  createdAt: string;
  themeTitle: string;
  key: string;
  bpm: number;
  instrument: HumanInstrument;
  sampleRate: number;
  durationSec: number;
  /** Latência automática estimada na gravação (ms). */
  autoLatencyMs: number;
  /** Ajuste fino manual do usuário (-150..+150 ms). */
  manualLatencyMs: number;
  bandVolume: number;
  userVolume: number;
  feedbackSummary: string;
  /** Stem limpo da banda (Float32Array PCM mono). */
  bandPcm: Float32Array;
  /** Stem limpo do microfone/instrumento do usuário (Float32Array PCM mono). */
  userPcm: Float32Array;
  /** Verdadeiro se já foi persistido no IndexedDB. */
  savedLocally?: boolean;
}

const DB_NAME = 'groovelab-recordings';
const DB_VERSION = 1;
const STORE = 'takes';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB indisponível neste navegador.'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Falha ao abrir IndexedDB.'));
  });
}

export async function listRecordedTakes(): Promise<RecordedTake[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).getAll();
      req.onsuccess = () => {
        const list = ((req.result as RecordedTake[]) ?? []).map(t => ({ ...t, savedLocally: true }));
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveRecordedTake(take: RecordedTake): Promise<void> {
  const db = await openDb();
  const record: RecordedTake = { ...take, savedLocally: true };
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Falha ao salvar gravação.'));
  });
}

export async function renameRecordedTake(id: string, newName: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const existing = getReq.result as RecordedTake | undefined;
      if (!existing) {
        resolve();
        return;
      }
      store.put({ ...existing, name: newName.trim() || existing.name, savedLocally: true });
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Falha ao renomear gravação.'));
  });
}

export async function deleteRecordedTake(id: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Falha ao apagar gravação.'));
  });
}
