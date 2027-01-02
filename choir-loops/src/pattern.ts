// A loop played on the pads: which sound, when (in beats from the start) and how hard. No audio and no DOM here, so it can be unit tested.
import { KIT } from "./kit";
import { DrumKind, MeterId, METERS, meterOf } from "./theory";

export const MY_SLOTS = ["my1", "my2", "my3", "my4"] as const;
export type MySlot = typeof MY_SLOTS[number];
export type SoundId = DrumKind | MySlot;
export const isMine = (s: string): s is MySlot => (MY_SLOTS as readonly string[]).includes(s);

/** `from` is only used while playing: the beat (counted from Play) from which a hit just played may be heard again. */
export interface PadHit { s: SoundId; t: number; v: number; from?: number }
export type Tidy = 0 | 0.5 | 1;
export interface Pattern { meter: MeterId; bars: number; bpm: number; tidy: Tidy; hits: PadHit[]; mute: SoundId[]; level: Partial<Record<SoundId, number>> }

export const BAR_CHOICES = [1, 2, 4, 8];
const MAX_HITS = 3000;
export const blank = (): Pattern => ({ meter: "44", bars: 2, bpm: 110, tidy: 0.5, hits: [], mute: [], level: {} });
export const beatsOf = (p: Pick<Pattern, "bars" | "meter">): number => p.bars * meterOf(p.meter).beatsPerBar;
const wrap = (x: number, n: number) => { const r = ((x % n) + n) % n; return n - r < 1e-9 ? 0 : r; };

/** Where a hit is played: as tapped, or pulled part or all of the way to the nearest step. What was tapped is always kept, so this can be changed later. */
export function placed(p: Pick<Pattern, "bars" | "meter" | "tidy">, t: number): number {
  const sub = meterOf(p.meter).sub, near = Math.round(t * sub) / sub; return wrap(t + (near - t) * p.tidy, beatsOf(p));
}
/** Adds a tap at `beat` (any number, wrapped into the loop). A second tap on top of the same hit replaces it instead of doubling it. */
export function addHit(p: Pattern, s: SoundId, beat: number, v: number): Pattern {
  const n = beatsOf(p), t = wrap(beat, n), at = placed(p, t), same = (h: PadHit) => { if (h.s !== s) return false; const d = Math.abs(placed(p, h.t) - at); return Math.min(d, n - d) < 0.07; };
  const hits = p.hits.filter(h => !same(h)); if (hits.length >= MAX_HITS) return p;
  return { ...p, hits: [...hits, { s, t, v: Math.min(1, Math.max(0.05, v)), from: beat + n / 2 }] };
}
/** Longer repeats what is there; shorter keeps the beginning. */
export function setBars(p: Pattern, bars: number): Pattern {
  const old = beatsOf(p), n = beatsOf({ bars, meter: p.meter }); let hits: PadHit[] = [];
  for (let k = 0; k * old < n; k++) hits = hits.concat(p.hits.map(h => ({ ...h, t: h.t + k * old })));
  // a hit tapped just before the end belongs to beat 1, so it stays when the loop gets shorter
  const sub = meterOf(p.meter).sub; if (n < old) for (const h of p.hits) if (h.t > old - 0.5 / sub) hits.push({ ...h, t: n - (old - h.t) });
  return { ...p, bars, hits: hits.filter(h => h.t >= 0 && h.t < n && (n >= old || h.t <= n - 0.5 / sub || hits.indexOf(h) >= p.hits.length)).slice(0, MAX_HITS) };
}
export function dropSound(p: Pattern, s: SoundId): Pattern { const level = { ...p.level }; delete level[s]; return { ...p, hits: p.hits.filter(h => h.s !== s), mute: p.mute.filter(m => m !== s), level }; }
/** The sounds used, in the order they were first played. */
export const soundsIn = (p: Pattern): SoundId[] => [...new Set(p.hits.map(h => h.s))];
/** True if only the app's own sounds are heard, so it can be played again cleanly at any speed. */
export const allBuiltIn = (p: Pattern): boolean => p.hits.every(h => !isMine(h.s) || p.mute.includes(h.s));

/** Every hit falling in [from, to), with the loop going round for ever. Beats are counted from Play. */
export function due(p: Pattern, from: number, to: number): { s: SoundId; beat: number; v: number }[] {
  const n = beatsOf(p), out: { s: SoundId; beat: number; v: number }[] = []; if (to <= 0) return out;
  for (const h of p.hits) {
    if (p.mute.includes(h.s)) continue; const at = placed(p, h.t);
    for (let b = at + Math.max(0, Math.ceil((from - at) / n - 1e-9)) * n; b < to - 1e-9; b += n) if (b >= (h.from ?? -Infinity)) out.push({ s: h.s, beat: b, v: h.v });
  }
  return out;
}
/** Checks something read back from storage, and returns a clean copy or null. */
export function readPattern(x: unknown): Pattern | null {
  const p = x as Pattern; if (!p || typeof p !== "object" || !METERS.some(m => m.id === p.meter) || !BAR_CHOICES.includes(p.bars) || !(p.bpm >= 40 && p.bpm <= 180) || !Array.isArray(p.hits)) return null;
  const known = (s: unknown): s is SoundId => typeof s === "string" && (Object.hasOwn(KIT, s) || isMine(s)), n = beatsOf(p), level: Pattern["level"] = {};
  for (const [k, v] of Object.entries(p.level ?? {})) if (known(k) && typeof v === "number" && v >= 0 && v <= 1.5) level[k] = v;
  return { meter: p.meter, bars: p.bars, bpm: p.bpm, tidy: p.tidy === 0 || p.tidy === 1 ? p.tidy : 0.5, level, mute: Array.isArray(p.mute) ? p.mute.filter(known) : [],
    hits: p.hits.filter(h => h && known(h.s) && h.t >= 0 && h.t < n && h.v > 0 && h.v <= 1).slice(0, MAX_HITS).map(h => ({ s: h.s, t: h.t, v: h.v })) };
}

/** The delay between a click leaving the app and the person's tap reaching it, from taps along to clicks `gap` seconds apart. Null if the taps were too uneven. */
export function tapDelay(taps: number[], gap: number): number | null {
  if (taps.length < 6) return null;
  // the average direction round the clock face, so taps either side of a click don't cancel out
  let x = 0, y = 0; for (const t of taps) { const a = 2 * Math.PI * t / gap; x += Math.cos(a); y += Math.sin(a); }
  if (Math.hypot(x, y) / taps.length < 0.8) return null;
  const d = wrap(Math.atan2(y, x) / (2 * Math.PI) * gap, gap); return d > gap - 0.1 ? d - gap : d;
}
/** Finds the one sound in a recording: from just before it starts, up to 1.5 seconds, without the silence after it. */
export function oneHit(ch: Float32Array[], rate: number): Float32Array[] | null {
  const n = ch[0]?.length ?? 0; let peak = 0; for (const c of ch) for (const v of c) peak = Math.max(peak, Math.abs(v)); if (peak < 0.003) return null;
  let a = 0; while (a < n && !ch.some(c => Math.abs(c[a]) > peak * 0.12)) a++;
  let b = Math.min(n, a + Math.round(1.5 * rate)); while (b > a + 1 && !ch.some(c => Math.abs(c[b - 1]) > peak * 0.01)) b--;
  a = Math.max(0, a - Math.round(0.003 * rate)); b = Math.min(n, Math.max(b, a + Math.round(0.03 * rate)));
  const len = b - a, up = Math.min(len, Math.round(0.002 * rate)), down = Math.min(len, Math.round(0.03 * rate));
  return ch.map(c => Float32Array.from({ length: len }, (_, i) => c[a + i] * 0.85 / peak * Math.min(1, i / up, (len - 1 - i) / down)));
}
