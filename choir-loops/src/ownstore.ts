// Loops people add themselves live in this browser only (IndexedDB). Nothing is ever sent anywhere.
import type { MeterId } from "./theory";
import { METERS } from "./theory";
import { MY_SLOTS, MySlot, Pattern, readPattern } from "./pattern";

export interface OwnLoop { id: string; name: string; meter: MeterId; bars: number; bpm: number; createdAt: number; pattern?: Pattern }   // pattern: only for loops made on the pads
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
/** The taps behind a loop made on the pads, or null for a recording. */
export const ownPattern = (id: string): Pattern | null => { const l = known.find(x => x.id === id); return l?.pattern ? readPattern(l.pattern) : null; };
export const ownLoops = (): readonly OwnLoop[] => known;
export async function loadOwn(): Promise<void> { const all = await tx<OwnLoop[]>("readonly", t => t.objectStore("loops").getAll() as IDBRequest<OwnLoop[]>); known = [...known, ...all.filter(valid).sort((a, b) => b.createdAt - a.createdAt)]; }
/** Resolves to false if it could not be kept on this device (it still works until the page is closed). */
export async function addOwn(loop: OwnLoop, ch: Float32Array[]): Promise<boolean> {
  loop = { ...loop, createdAt: known.find(l => l.id === loop.id)?.createdAt ?? loop.createdAt }; let peak = 1; for (const c of ch) for (const v of c) peak = Math.max(peak, Math.abs(v));   // loud mp3s can go a touch over the top: scale, never clip
  const audio: OwnAudio = { id: loop.id, ch: ch.map(c => Int16Array.from(c, v => Math.round(v / peak * 32767))) }; let kept = true;
  try { await tx<void>("readwrite", t => { t.objectStore("loops").put(loop); t.objectStore("audio").put(audio); }); void navigator.storage?.persist?.().catch(() => false); memory.delete(loop.id); } catch { kept = false; memory.set(loop.id, audio); }
  known = known.some(l => l.id === loop.id) ? known.map(l => l.id === loop.id ? loop : l) : [loop, ...known]; return kept;   // saving again keeps its place
}
export async function removeOwn(id: string): Promise<void> {
  const parts = [id, ...MY_SLOTS.map(s => padKey(s, id))], temporary = memory.has(id);
  try { await tx<void>("readwrite", t => { t.objectStore("loops").delete(id); for (const k of parts) t.objectStore("audio").delete(k); }); } catch (e) { if (!temporary) throw e; }
  for (const k of parts) memory.delete(k);
  known = known.filter(l => l.id !== id);
}
export async function ownAudio(id: string): Promise<Float32Array[]> {
  const a = memory.get(id) ?? await tx<OwnAudio | undefined>("readonly", t => t.objectStore("audio").get(id) as IDBRequest<OwnAudio | undefined>);
  if (!a?.ch?.length) throw new Error("Loop sound missing"); return a.ch.map(c => Float32Array.from(c, v => v / 32767));
}

// Sounds people put on their own four pads. They share the store with the loops' sound, under the pad's name. A loop made with them keeps its own copies,
// so putting a different sound on a pad later never changes an older loop.
const padKey = (slot: MySlot, loop = "pad") => `${loop}-${slot}`;
/** Resolves to false if it could not be kept on this device (it still works until the page is closed). */
export async function keepSound(slot: MySlot, ch: Float32Array[], loop?: string): Promise<boolean> {
  const audio: OwnAudio = { id: padKey(slot, loop), ch: ch.map(c => Int16Array.from(c, v => Math.round(Math.max(-1, Math.min(1, v)) * 32767))) };
  try { await tx<void>("readwrite", t => { t.objectStore("audio").put(audio); }); void navigator.storage?.persist?.().catch(() => false); memory.delete(audio.id); return true; } catch { memory.set(audio.id, audio); return false; }
}
export async function mySound(slot: MySlot, loop?: string): Promise<Float32Array[] | null> {
  const id = padKey(slot, loop); let a = memory.get(id); try { a ??= await tx<OwnAudio | undefined>("readonly", t => t.objectStore("audio").get(id) as IDBRequest<OwnAudio | undefined>); } catch { /* storage blocked */ }
  return a?.ch?.[0]?.length ? a.ch.map(c => Float32Array.from(c, v => v / 32767)) : null;
}
