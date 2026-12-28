// Songs the choir adds are kept in this browser only (IndexedDB). Nothing is uploaded anywhere.
export interface UserStem { name: string; part?: "S" | "A" | "T" | "B"; blob: Blob }
export interface UserSection { name: string; start: number; end: number }
export interface UserSong {
  id: string; title: string; bpm: number; beatsPerBar: number; lyrics: string;
  stems: UserStem[]; sections: UserSection[]; createdAt: number;
}

const DB = "choir-studio", STORE = "songs";
function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error ?? new Error("Could not open storage"));
  });
}
function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(db => new Promise<T>((res, rej) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error ?? new Error("Storage error"));
  }));
}
export const listUserSongs = (): Promise<UserSong[]> => tx("readonly", s => s.getAll() as IDBRequest<UserSong[]>).then(a => a.sort((x, y) => y.createdAt - x.createdAt));
export const saveUserSong = (s: UserSong): Promise<IDBValidKey> => tx("readwrite", st => st.put(s));
export const deleteUserSong = (id: string): Promise<undefined> => tx("readwrite", st => st.delete(id));

// small settings (setlist, last mode) in localStorage, tolerant of it being blocked
export function loadJson<T>(key: string, fallback: T): T {
  try { const v = localStorage.getItem("choirstudio." + key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
export function saveJson(key: string, value: unknown): void {
  try { localStorage.setItem("choirstudio." + key, JSON.stringify(value)); } catch { /* storage blocked: carry on */ }
}

// ---- upload checks ----
export const MAX_FILE_BYTES = 60 * 1024 * 1024;
export const MAX_STEMS = 12;
const OK_EXT = ["mp3", "wav", "ogg", "oga", "m4a", "aac", "flac", "webm", "opus"];
export function checkAudioFile(f: { name: string; size: number; type: string }): string | null {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  if (!OK_EXT.includes(ext) || (f.type && !f.type.startsWith("audio/") && f.type !== "video/webm" && f.type !== "application/ogg")) return `${f.name}: not an audio file (use mp3, wav, ogg, m4a, flac).`;
  if (f.size > MAX_FILE_BYTES) return `${f.name}: too big (limit ${MAX_FILE_BYTES / 1048576} MB).`;
  if (f.size === 0) return `${f.name}: the file is empty.`;
  return null;
}
export const newId = (): string => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
