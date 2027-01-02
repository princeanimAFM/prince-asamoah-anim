// Loops people add themselves: working out the speed, the repeat and a clean cut from a recording. Pure maths, no browser features, so it can be tested.
import type { MeterId } from "./theory";
import { meterOf } from "./theory";

export interface Cut { start: number; length: number; bars: number; meter: MeterId; turn?: number }   // in samples; turn = how far into the cut beat 1 is
export interface Found extends Cut { phrase: number; sure: boolean }                   // phrase = bars until the music repeats; sure = a clear repeat was heard

export const MAX_FILE_BYTES = 30 * 1024 * 1024, MAX_FILE_SECONDS = 600, MAX_LOOP_SECONDS = 40;
const EXT = ["mp3", "wav", "wave", "ogg", "oga", "m4a", "aac", "flac", "webm", "opus", "mp4", "aif", "aiff", "caf"];

/** Files handed over by other apps don't always have an ending, so the type counts too. */
export const isMp3 = (f: { name: string; type: string }): boolean => /\.mp3$/i.test(f.name) || f.type === "audio/mpeg" || f.type === "audio/mp3";
/** "One hour loop" mp3s are fine: only a piece near the start is read (see mp3Piece). */
export const MAX_MP3_BYTES = 500 * 1024 * 1024;
const RATES1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], RATES2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
/** Reads the 4-byte label at the start of each small block of an mp3. Null if there isn't one at `i`. */
function mp3Frame(d: Uint8Array, i: number): { size: number; bytesPerSecond: number } | null {
  if (i + 4 > d.length || d[i] !== 0xff || (d[i + 1] & 0xe6) !== 0xe2) return null;                                     // layer 3 only
  const v = (d[i + 1] >> 3) & 3, r = d[i + 2] >> 4, h = (d[i + 2] >> 2) & 3; if (v === 1 || r === 0 || r === 15 || h === 3) return null;
  const kbps = (v === 3 ? RATES1 : RATES2)[r], hz = [44100, 48000, 32000][h] / (v === 3 ? 1 : v === 2 ? 2 : 4);
  return { size: Math.floor((v === 3 ? 144000 : 72000) * kbps / hz) + ((d[i + 2] >> 1) & 1), bytesPerSecond: kbps * 125 };
}
/** The first place from `i` where several blocks follow each other exactly, or -1. */
function mp3Sync(d: Uint8Array, i = 0): number {
  for (; i < d.length - 4; i++) { let at = i, n = 0; for (let f; n < 4 && (f = mp3Frame(d, at)); n++) at += f.size; if (n === 4) return i; }
  return -1;
}
/** Cuts a piece out of a long mp3 without opening all of it: from `from` seconds, `length` seconds long. Null if it isn't a normal mp3. */
export async function mp3Piece(file: Blob, duration: number, from = 20, length = 80): Promise<Uint8Array<ArrayBuffer> | null> {
  const read = async (a: number, b: number) => new Uint8Array(await file.slice(a, b).arrayBuffer()), top = await read(0, 10);
  const tag = top[0] === 0x49 && top[1] === 0x44 && top[2] === 0x33 ? 10 + ((top[6] & 127) << 21 | (top[7] & 127) << 14 | (top[8] & 127) << 7 | (top[9] & 127)) : 0;   // title and cover picture come first
  const head = await read(tag, tag + 65536), at = mp3Sync(head); if (at < 0) return null;
  const perSecond = duration > 0 ? (file.size - tag) / duration : mp3Frame(head, at)!.bytesPerSecond, start = Math.round(tag + from * perSecond), piece = await read(start, start + Math.round(length * perSecond)), ok = mp3Sync(piece);
  return ok < 0 ? null : piece.slice(ok);
}

/** A first look before opening the file. What really decides is whether the browser can read it as sound. */
export function checkFile(f: { name: string; size: number; type: string }): string | null {
  const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
  if (!EXT.includes(ext) && !f.type.startsWith("audio/")) return "That isn't a sound file. Choose an mp3, m4a or wav.";
  if (f.size === 0) return "That file is empty.";
  if (f.size > (isMp3(f) ? MAX_MP3_BYTES : MAX_FILE_BYTES)) return `That file is too big. The limit is ${MAX_FILE_BYTES / 1048576} MB, or ${MAX_MP3_BYTES / 1048576} MB for an mp3.`;
  return null;
}
/** A friendly name from the file name, and the speed if the file name says it ("Praise 120bpm.wav"). */
export function nameFrom(file: string): { name: string; bpm: number | null } {
  const base = file.replace(/\.[^.]+$/, "").replace(/[_]+/g, " ").replace(/\s+/g, " ").trim(), m = /(\d{2,3}(?:\.\d+)?)\s*-?\s*bpm/i.exec(base), bpm = m ? Number(m[1]) : null;
  return { name: base.slice(0, 40).trim() || "My loop", bpm: bpm && bpm >= 40 && bpm <= 200 ? bpm : null };
}
export const bpmOf = (c: Cut, rate: number): number => (c.bars * meterOf(c.meter).beatsPerBar * 60 * rate) / c.length;
const stepsPerBar = (m: MeterId) => meterOf(m).beatsPerBar * meterOf(m).sub;

/** Bell and clap patterns this music is usually built on; the best match says where beat 1 is. */
const BEAT_PULL = 0.6;
const TIMELINES: Record<MeterId, number[][]> = { "44": [[0, 3, 6, 10, 12], [0, 3, 7, 10, 12], [0, 3, 6, 8, 11, 14], [0, 4, 8, 12], [4, 12]], "128": [[0, 2, 4, 7, 9], [0, 2, 4, 5, 7, 9, 11], [0, 3, 6, 9]] };

/** How suddenly the sound gets louder, every 5 ms, in low, middle and high sounds. */
function onsets(x: Float32Array, rate: number): { flux: Float32Array; low: Float32Array; hop: number } {
  const hop = Math.round(rate / 200), n = Math.floor(x.length / hop), bands = [0, 1, 2].map(() => new Float32Array(n)), a = 1 - Math.exp(-2 * Math.PI * 300 / rate), b = 1 - Math.exp(-2 * Math.PI * 2500 / rate);
  let l = 0, m = 0;
  for (let i = 0; i < n; i++) { const e = [0, 0, 0]; for (let k = 0; k < hop; k++) { const v = x[i * hop + k]; l += a * (v - l); m += b * (v - m); e[0] += l * l; e[1] += (m - l) ** 2; e[2] += (v - m) ** 2; } for (let c = 0; c < 3; c++) bands[c][i] = Math.sqrt(e[c] / hop); }
  const flux = new Float32Array(n), low = new Float32Array(n);
  bands.forEach((e, c) => { let mean = 1e-9; for (const v of e) mean += v / n; for (let i = 2; i < n; i++) { const d = Math.max(0, Math.log(1 + 4 * e[i] / mean) - Math.log(1 + 4 * Math.min(e[i - 1], e[i - 2]) / mean)); flux[i] += d; if (c === 0) low[i] = d; } });
  return { flux, low, hop };
}
/** How alike the sound is to itself `lag` frames later: 1 = the same, 0 = unrelated. */
function likeness(f: Float32Array, mean: number, lag: number): number {
  let ab = 0, aa = 1e-9, bb = 1e-9; for (let i = 0; i + lag < f.length; i++) { const a = f[i] - mean, b = f[i + lag] - mean; ab += a * b; aa += a * a; bb += b * b; } return ab / Math.sqrt(aa * bb);
}

/** Works out the repeat, feel, speed and a clean cut. Always returns something usable; the screen lets people correct it. */
export function analyse(ch: Float32Array[], rate: number, hintBpm: number | null = null): Found {
  const len = ch[0].length, mono = new Float32Array(len); let peak = 1e-9; for (const c of ch) for (let i = 0; i < len; i++) mono[i] += c[i] / ch.length; for (const v of mono) peak = Math.max(peak, Math.abs(v));
  let first = 0, last = len; while (first < len && Math.abs(mono[first]) < peak * 0.02) first++; while (last > first && Math.abs(mono[last - 1]) < peak * 0.02) last--; // silence at either end
  let from = Math.max(0, first - Math.round(rate * 0.005)); const body = mono.subarray(from, Math.min(last, from + 90 * rate)), { flux, low, hop } = onsets(body, rate), fps = rate / hop, n = flux.length;
  const soft = new Float32Array(n); for (let i = 2; i < n - 2; i++) soft[i] = (flux[i - 2] + 2 * flux[i - 1] + 3 * flux[i] + 2 * flux[i + 1] + flux[i + 2]) / 9;
  let mean = 0; for (const v of soft) mean += v / Math.max(1, n);
  // ---- the repeat: the shortest stretch after which the sound is nearly as alike as it ever gets ----
  const lo = Math.round(1.33 * fps), hi = Math.min(Math.round(16 * fps), Math.floor(n * 0.52)), acf = new Float32Array(Math.max(hi + 2, 1)); let top = 0;
  const allowed = (k: number) => { if (!hintBpm) return true; const q = k / fps / (240 / hintBpm); return Math.round(q) >= 1 && Math.abs(q / Math.round(q) - 1) < 0.02; }; // a speed in the file name only allows whole bars
  for (let k = lo; k <= hi; k++) if (allowed(k)) { acf[k] = likeness(soft, mean, k); top = Math.max(top, acf[k]); }
  let lag = 0; for (let k = lo + 1; k < hi; k++) if (acf[k] >= 0.9 * top && acf[k] >= acf[k - 1] && acf[k] >= acf[k + 1]) { lag = k; break; }
  const sure = lag > 0 && top > 0.45;
  let P = lag * hop;
  if (!sure) {                                                                 // no repeat heard: the file is probably already one loop, so keep its own length, quiet ending included
    if (first < 0.08 * rate) from = 0; P = Math.max(1, Math.min(MAX_LOOP_SECONDS * rate, (len - last > rate ? last : len) - from));
    if (hintBpm) { const bar = 240 * rate / hintBpm, k = Math.round(P / bar); if (k >= 1 && from + k * bar <= len + 0.01 * rate && Math.abs(P - k * bar) < 0.2 * bar) P = Math.min(len - from, k * bar); }
  }
  if (sure) P = refine(body, P, rate);
  // ---- bars and feel: which even grid of steps do the hits land on? ----
  const on = (steps: number, period: number) => { let re = 0, im = 0, s = 1e-9; for (let i = 0; i < n; i++) { const p = 2 * Math.PI * i * hop * steps / period; re += flux[i] * Math.cos(p); im += flux[i] * Math.sin(p); s += flux[i]; } return Math.hypot(re, im) / s; };
  /** Average strength of the hits on each of N even steps across one repeat, and where the first step sits. */
  const fold = (N: number) => {
    const st = P / N, w = new Float32Array(N), cnt = new Float32Array(N); let re = 0, im = 0; for (let i = 0; i < n; i++) { const p = 2 * Math.PI * i * hop / st; re += flux[i] * Math.cos(p); im += flux[i] * Math.sin(p); }
    const shift = (((Math.atan2(im, re) / (2 * Math.PI)) % 1) + 1) % 1 * st;
    for (let i = 0; i < n; i++) { const q = (i * hop - shift) / st, k = Math.round(q); if (Math.abs(q - k) < 0.3 && k >= 0) { w[k % N] += flux[i] + 1.5 * low[i]; cnt[k % N]++; } }
    for (let k = 0; k < N; k++) w[k] /= cnt[k] || 1; return { w, shift };
  };
  /** Is every other step all but silent? Then the music is really counted at half this speed. */
  const sparse = (N: number) => { const { w } = fold(N), t = [0, 0]; w.forEach((v, i) => { t[i % 2] += v; }); return Math.min(...t) < 0.5 * Math.max(...t); };
  let best = { score: -1, bars: 1, meter: "44" as MeterId };
  for (const meter of ["44", "128"] as MeterId[]) for (let bars = 1; bars <= 16; bars++) {
    const bpm = bars * 4 * 60 * rate / P; if (bpm < 55 || bpm > 180) continue;
    const S = stepsPerBar(meter), beat = on(bars * 4, P), step = on(bars * S, P);
    const near = hintBpm ? Math.exp(-((Math.log2(bpm / hintBpm) / 0.05) ** 2)) * 3 : Math.exp(-((Math.log2(bpm / 112) / 1.06) ** 2));
    const score = (step + 0.35 * beat) * (hintBpm ? 0.3 + near : near) * (bars === 1 || bars % 2 === 0 ? 1 : 0.9) * (!hintBpm && meter === "44" && bpm > 110 && sparse(bars * S) ? 0.4 : 1);
    if (score > best.score) best = { score, bars, meter };
  }
  const N = best.bars * stepsPerBar(best.meter), st = P / N;
  // ---- beat 1: the step with the strongest pull, preferring low sounds and strong beats after it ----
  const { w, shift } = fold(N);
  const sub = meterOf(best.meter).sub, bar = sub * 4; let one = 0, pull = -Infinity;
  const mw = w.reduce((t, v) => t + v, 0) / N, dev = Math.sqrt(w.reduce((t, v) => t + (v - mw) ** 2, 0) / N) + 1e-9, bells = TIMELINES[best.meter];
  for (let k = 0; k < N; k++) { let beat = 0; for (let b = 0; b < N; b += sub) beat += (w[(k + b) % N] - mw) / dev / (N / sub);
    const s = BEAT_PULL * beat + Math.max(...bells.map(t => { let v = 0; for (let b = 0; b < N; b++) v += ((w[(k + b) % N] - mw) / dev) * ((t.includes(b % bar) ? 1 : 0) - t.length / bar); return v / N / Math.sqrt((t.length / bar) * (1 - t.length / bar)); })); if (s > pull) { pull = s; one = k; } }
  // ---- the cut: several repeats in a row if there are any (real players vary), at the place where the end runs best into the start ----
  const avail = last - from, most = Math.max(1, Math.floor(Math.min(avail - 0.02 * rate, 24 * rate) / P)), pick = sure ? [8, 4, 2, 1].find(k => k <= most && k * best.bars <= 16) ?? 1 : 1;
  if (!sure) return { start: from, length: Math.round(P), bars: best.bars, meter: best.meter, phrase: best.bars, sure };
  const copies = Math.round(len / P);                                          // the file is already cut to whole repeats: use all of it, as its maker meant
  if (first < 0.08 * rate && Math.abs(len - copies * P) < 0.015 * rate && len <= MAX_LOOP_SECONDS * rate && copies * best.bars <= 32) return { start: 0, length: len, bars: copies * best.bars, meter: best.meter, phrase: best.bars, sure };
  const length = Math.round(pick * P), lead = Math.round(0.006 * rate); let start = -1, seam = -2;
  for (let s = Math.round(shift + one * st) - lead; s + length <= avail; s += Math.round(P)) { if (s < 0) continue; const v = joinScore(body, s, length, rate); if (v > seam + 0.02) { seam = v; start = s; } }
  if (start < 0) start = Math.max(0, Math.min(avail - length, Math.round(shift) - lead));
  return { start: from + start, length, bars: best.bars * pick, meter: best.meter, phrase: best.bars, sure };
}

/** Sharpen the length of the repeat from 5 ms to under 1 ms, by lining up loudness shapes across every repeat. */
function refine(x: Float32Array, P: number, rate: number): number {
  const d = Math.max(1, Math.round(rate / 2000)), n = Math.floor(x.length / d), e = new Float32Array(n); for (let i = 0; i < n; i++) { let a = 0; for (let k = 0; k < d; k++) a += Math.abs(x[i * d + k]); e[i] = Math.log(1e-4 + a / d); }
  const f = new Float32Array(n); for (let i = 3; i < n; i++) f[i] = Math.max(0, e[i] - e[i - 3]); let mean = 0; for (const v of f) mean += v / n;
  // compare the recording with itself one repeat later, two repeats later and so on; the right length fits all of them at once
  const est = P / d, reach = 0.006 * rate / d, far = Math.min(8, Math.max(1, Math.floor(f.length * 0.7 / est))), rows = Array.from({ length: far }, (_, i) => { const m = i + 1, base = Math.floor(m * (est - reach)), v: number[] = []; for (let k = base; k <= Math.ceil(m * (est + reach)) + 1; k++) v.push(likeness(f, mean, k)); return { m, base, v }; });
  let best = est, top = -Infinity;
  for (let q = est - reach; q <= est + reach; q += 0.05) { let t = 0; for (const { m, base, v } of rows) { const x0 = m * q - base, i = Math.floor(x0); t += (v[i] ?? 0) * (1 - x0 + i) + (v[i + 1] ?? 0) * (x0 - i); } if (t > top) { top = t; best = q; } }
  return best * d;
}
/** How well the sound just before the start matches the sound just before the end (1 = no audible join). */
function joinScore(x: Float32Array, s: number, length: number, rate: number): number {
  const h = Math.round(0.004 * rate), N = 60, a: number[] = [], b: number[] = [];
  for (let k = -N; k < N; k++) { let p = 0, q = 0; for (let i = 0; i < h; i += 2) { p += Math.abs(x[s + k * h + i] ?? 0); q += Math.abs(x[s + length + k * h + i] ?? 0); } a.push(Math.log(1e-4 + p / h)); b.push(Math.log(1e-4 + q / h)); }
  const ma = a.reduce((t, v) => t + v, 0) / a.length, mb = b.reduce((t, v) => t + v, 0) / b.length; let ab = 0, aa = 1e-9, bb = 1e-9; for (let i = 0; i < a.length; i++) { ab += (a[i] - ma) * (b[i] - mb); aa += (a[i] - ma) ** 2; bb += (b[i] - mb) ** 2; } return ab / Math.sqrt(aa * bb);
}

/** Copies the loop out of the recording. The last few thousandths of a second fade into the sound from just before the start, so the join is smooth. */
export function cutLoop(ch: Float32Array[], c: Cut, rate: number): Float32Array[] {
  const fade = Math.min(Math.round(0.008 * rate), c.start, c.length >> 2);
  return ch.map(src => {
    const o = new Float32Array(c.length); o.set(src.subarray(c.start, c.start + c.length));
    for (let i = 0; i < fade; i++) { const t = (i + 0.5) / fade, k = c.length - fade + i; o[k] = o[k] * Math.cos(t * Math.PI / 2) + src[c.start - fade + i] * Math.sin(t * Math.PI / 2); }
    if (!fade) { const f = Math.min(Math.round(0.0005 * rate), c.length >> 2); for (let i = 0; i < f; i++) { const t = (i + 0.5) / f; o[i] *= t; o[c.length - 1 - i] *= t; } }
    const t = (((c.turn ?? 0) % c.length) + c.length) % c.length; if (!t) return o;
    const w = new Float32Array(c.length); w.set(o.subarray(t)); w.set(o.subarray(0, t), c.length - t); return w; // beat 1 moves, the smooth join stays where it is
  });
}
/** A very short loop (under one bar at the fastest speed) is repeated until it fills a bar, so the app can count it. */
export function fillBar(ch: Float32Array[], f: Found, rate: number): { ch: Float32Array[]; found: Found } {
  if (bpmOf(f, rate) <= 180) return { ch, found: f };
  const k = Math.ceil(bpmOf(f, rate) / 180), one = cutLoop(ch, f, rate);
  return { ch: one.map(c => { const o = new Float32Array(c.length * k); for (let i = 0; i < k; i++) o.set(c, i * c.length); return o; }), found: { ...f, start: 0, length: f.length * k, turn: 0 } };
}
/** Keep a cut inside the recording and within sensible limits. */
export function tidy(c: Cut, total: number, rate: number): Cut {
  const length = Math.round(Math.min(Math.max(c.length, rate * 0.5), total, MAX_LOOP_SECONDS * rate));
  return { ...c, bars: Math.max(1, Math.min(32, Math.round(c.bars))), length, start: Math.round(Math.min(Math.max(0, c.start), total - length)) };
}
