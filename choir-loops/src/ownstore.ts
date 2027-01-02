// Loops people add themselves live in this browser only (IndexedDB). Nothing is ever sent anywhere.
import type { MeterId } from "./theory";
import { METERS } from "./theory";

export interface OwnLoop { id: string; name: string; meter: MeterId; bars: number; bpm: number; createdAt: number }
export interface OwnAudio { id: string; ch: Int16Array[] }   // the cut loop, 44.1 kHz

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open("choir-loops", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("loops", { keyPath: "id" }); r.result.createObjectStore("audio", { keyPath: "id" }); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error ?? new Error("Storage blocked")); r.onblocked = () => rej(new Error("Storage busy"));
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  try { return await new Promise<T>((res, rej) => { const t = db.transaction(["loops", "audio"], mode), r = fn(t); t.oncomplete = () => res(r ? r.result : undefined as T); t.onerror = t.onabort = () => rej(t.error ?? new Error("Storage error")); }); } finally { db.close(); }
}
const valid = (l: OwnLoop) => !!l && typeof l.id === "string" && typeof l.name === "string" && METERS.some(m => m.id === l.meter) && l.bars >= 1 && l.bpm >= 40 && l.bpm <= 180;

const memory = new Map<string, OwnAudio>();                  // used when the browser won't store anything: the loop then lasts until the page is closed
let known: OwnLoop[] = [];
export const ownLoops = (): readonly OwnLoop[] => known;
export async function loadOwn(): Promise<void> { const all = await tx<OwnLoop[]>("readonly", t => t.objectStore("loops").getAll() as IDBRequest<OwnLoop[]>); known = [...known, ...all.filter(valid).sort((a, b) => b.createdAt - a.createdAt)]; }
/** Resolves to false if it could not be kept on this device (it still works until the page is closed). */
export async function addOwn(loop: OwnLoop, ch: Float32Array[]): Promise<boolean> {
  let peak = 1; for (const c of ch) for (const v of c) peak = Math.max(peak, Math.abs(v));   // loud mp3s can go a touch over the top: scale, never clip
  const audio: OwnAudio = { id: loop.id, ch: ch.map(c => Int16Array.from(c, v => Math.round(v / peak * 32767))) }; let kept = true;
  try { await tx<void>("readwrite", t => { t.objectStore("loops").put(loop); t.objectStore("audio").put(audio); }); void navigator.storage?.persist?.().catch(() => false); } catch { kept = false; memory.set(loop.id, audio); }
  known = [loop, ...known]; return kept;
}
export async function removeOwn(id: string): Promise<void> {
  if (!memory.delete(id)) await tx<void>("readwrite", t => { t.objectStore("loops").delete(id); t.objectStore("audio").delete(id); });
  known = known.filter(l => l.id !== id);
}
export async function ownAudio(id: string): Promise<Float32Array[]> {
  const a = memory.get(id) ?? await tx<OwnAudio | undefined>("readonly", t => t.objectStore("audio").get(id) as IDBRequest<OwnAudio | undefined>);
  if (!a?.ch?.length) throw new Error("Loop sound missing"); return a.ch.map(c => Float32Array.from(c, v => v / 32767));
}
