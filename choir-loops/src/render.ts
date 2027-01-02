import { Loop, eventsFor } from "./loops";
import { DrumKind, meterOf } from "./theory";
import { barSeconds } from "./grid";
import { stretchLoop } from "./stretch";

const audioCache = new Map<string, Float32Array[]>();
async function loadAsset(file: string): Promise<Float32Array[]> {
  let a = audioCache.get(file); if (a) return a;
  const res = await fetch(import.meta.env.BASE_URL + file); if (!res.ok) throw new Error("Recording not found on this computer");
  const ctx = new OfflineAudioContext(1, 1, SAMPLE_RATE), buf = await ctx.decodeAudioData(await res.arrayBuffer());
  a = Array.from({ length: buf.numberOfChannels }, (_, c) => buf.getChannelData(c).slice()); audioCache.set(file, a); return a;
}
/** Whether a recorded loop's file is present (it is kept out of git, so it may be missing). */
export async function assetExists(file: string): Promise<boolean> { try { const r = await fetch(import.meta.env.BASE_URL + file, { method: "HEAD" }); return r.ok && /^audio\//.test(r.headers.get("content-type") ?? ""); } catch { return false; } }


export const SAMPLE_RATE = 44100;
const TAIL = 3; // seconds of ring-out that gets folded back onto the start so loops join seamlessly

function adsr(g: GainNode, t: number, peak: number, a: number, hold: number, r: number) {
  const p = Math.max(peak, 0.0002);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(p, t + a);
  g.gain.setValueAtTime(p, t + a + Math.max(0, hold)); g.gain.exponentialRampToValueAtTime(0.0001, t + a + Math.max(0, hold) + r);
}
function osc(ctx: BaseAudioContext, dest: AudioNode, type: OscillatorType, f: number, t: number, peak: number, a: number, hold: number, r: number, detune = 0, vib?: { rate: number; depth: number }) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = detune;
  const g = ctx.createGain(); adsr(g, t, peak, a, hold, r); o.connect(g).connect(dest);
  const end = t + a + Math.max(0, hold) + r + 0.05;
  if (vib) { const l = ctx.createOscillator(); l.frequency.value = vib.rate; const lg = ctx.createGain(); lg.gain.value = vib.depth; l.connect(lg).connect(o.detune); l.start(t); l.stop(end); }
  o.start(t); o.stop(end);
}
function noiseBuf(ctx: BaseAudioContext, secs: number): AudioBuffer {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * secs), ctx.sampleRate), d = b.getChannelData(0); let s = 987654321;
  for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = (s / 0xffffffff) * 2 - 1; }
  return b;
}

function handDrum(ctx: BaseAudioContext, out: AudioNode, t: number, from: number, to: number, drop: number, ring: number, vol: number) {
  for (const [mult, level, len] of [[1, 1, ring], [1.59, 0.25, ring * 0.45]]) {
    const o = ctx.createOscillator(); o.frequency.setValueAtTime(from * mult, t); o.frequency.exponentialRampToValueAtTime(to * mult, t + drop);
    const g = ctx.createGain(); adsr(g, t, vol * level, 0.002, 0.01, len); o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.1);
  }
}

function drum(ctx: BaseAudioContext, out: AudioNode, nb: AudioBuffer, kind: DrumKind, t: number, v: number) {
  const noise = (vol: number, type: BiquadFilterType, f: number, dur: number, q = 1) => {
    const s = ctx.createBufferSource(); s.buffer = nb; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    const g = ctx.createGain(); adsr(g, t, vol * v, 0.002, 0.004, dur); s.connect(fl).connect(g).connect(out); s.start(t); s.stop(t + dur + 0.05);
  };
  switch (kind) {
    case "kick": { const o = ctx.createOscillator(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.13); const g = ctx.createGain(); adsr(g, t, 0.85 * v, 0.003, 0.03, 0.26); o.connect(g).connect(out); o.start(t); o.stop(t + 0.4); break; }
    case "snare": noise(0.85, "bandpass", 1900, 0.17, 0.8); osc(ctx, out, "triangle", 190, t, 0.25 * v, 0.002, 0.01, 0.09); break;
    case "clap": for (const dt of [0, 0.011, 0.022]) { const s = ctx.createBufferSource(); s.buffer = nb; const fl = ctx.createBiquadFilter(); fl.type = "bandpass"; fl.frequency.value = 1500; const g = ctx.createGain(); adsr(g, t + dt, 0.95 * v, 0.001, 0.003, dt === 0.022 ? 0.2 : 0.03); s.connect(fl).connect(g).connect(out); s.start(t + dt); s.stop(t + dt + 0.3); } break;
    case "hat": noise(0.34, "highpass", 7500, 0.05); break;
    case "openhat": noise(0.3, "highpass", 7000, 0.28); break;
    case "shaker": noise(0.62, "bandpass", 6500, 0.07, 0.6); break;
    case "tamb": noise(0.4, "highpass", 6000, 0.13); noise(0.22, "bandpass", 3500, 0.2, 3); break;
    case "conga": { const o = ctx.createOscillator(); o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(230, t + 0.09); const g = ctx.createGain(); adsr(g, t, 0.4 * v, 0.002, 0.01, 0.16); o.connect(g).connect(out); o.start(t); o.stop(t + 0.25); break; }
    // hand drums: a short pitch drop onto the measured note, a second overtone for the skin, and a soft slap
    case "deep": handDrum(ctx, out, t, 200, 52, 0.05, 0.32, 0.72 * v); noise(0.06, "lowpass", 900, 0.03); break;
    case "drumLo": handDrum(ctx, out, t, 165, 130, 0.03, 0.3, 0.62 * v); noise(0.07, "bandpass", 1100, 0.03); break;
    case "drumMid": handDrum(ctx, out, t, 270, 226, 0.03, 0.24, 0.55 * v); noise(0.08, "bandpass", 1500, 0.03); break;
    case "drumHi": handDrum(ctx, out, t, 400, 337, 0.025, 0.18, 0.48 * v); noise(0.1, "bandpass", 2000, 0.03); break;
    case "bell": osc(ctx, out, "sine", 1128, t, 0.46 * v, 0.001, 0.01, 0.13); osc(ctx, out, "sine", 1289, t, 0.27 * v, 0.001, 0.008, 0.1); osc(ctx, out, "triangle", 2700, t, 0.12 * v, 0.001, 0.004, 0.06); break;
    case "rim": osc(ctx, out, "square", 1700, t, 0.24 * v, 0.001, 0.003, 0.03); noise(0.35, "bandpass", 2500, 0.04); break;
    case "cowbell": osc(ctx, out, "square", 587, t, 0.17 * v, 0.001, 0.02, 0.22); osc(ctx, out, "square", 845, t, 0.17 * v, 0.001, 0.02, 0.22); break;
  }
}

/** Where each sound sits from left (-1) to right (1), like players spread across a stage. */
const PAN: Record<DrumKind, number> = { kick: 0, snare: 0.05, hat: 0.3, openhat: 0.3, clap: -0.15, shaker: 0.45, tamb: -0.45, conga: -0.3, rim: 0.2, cowbell: 0.25, bell: 0.3, deep: 0, drumLo: -0.25, drumMid: -0.1, drumHi: 0.2 };

/** Renders one loop at a tempo into a seamlessly looping stereo buffer. */
export async function renderLoop(loop: Loop, bpm: number): Promise<AudioBuffer> {
  const len = barSeconds(bpm, meterOf(loop.meter).beatsPerBar) * loop.bars, beat = 60 / bpm, N = Math.round(len * SAMPLE_RATE);
  if (loop.kind === "audio" && loop.file) {
    const ch = stretchLoop(await loadAsset(loop.file), N, SAMPLE_RATE);
    const buf = new AudioBuffer({ length: N, numberOfChannels: ch.length, sampleRate: SAMPLE_RATE }); ch.forEach((d, i) => buf.copyToChannel(d as Float32Array<ArrayBuffer>, i)); return buf;
  }
  const ctx = new OfflineAudioContext(2, Math.ceil((len + TAIL) * SAMPLE_RATE), SAMPLE_RATE), nb = noiseBuf(ctx, 0.5);
  const pans = new Map<DrumKind, AudioNode>();
  const out = (k: DrumKind) => { let p = pans.get(k); if (!p) { const s = ctx.createStereoPanner(); s.pan.value = PAN[k]; s.connect(ctx.destination); pans.set(k, p = s); } return p; };
  // A player is never perfectly even: hits land up to 5 ms late and vary a little in strength. Seeded, so a loop always sounds the same.
  let seed = 7; for (const c of loop.id) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 0x100000000;
  const human = loop.kind === "drums";
  for (const h of eventsFor(loop).hits) drum(ctx, out(h.kind), nb, h.kind, h.start * beat + (human ? rnd() * 0.005 : 0), h.vel * (human ? 0.86 + rnd() * 0.14 : 1));
  const raw = await ctx.startRendering();
  // fold the ring-out back onto the start so the loop has no gap or click at the join
  const buf = new AudioBuffer({ length: N, numberOfChannels: 2, sampleRate: SAMPLE_RATE }); let peak = 0;
  for (let c = 0; c < 2; c++) { const src = raw.getChannelData(c), dst = buf.getChannelData(c); for (let i = 0; i < src.length; i++) dst[i % N] += src[i]; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(dst[i])); }
  // Grooves are pushed into gentle saturation, like a desk running warm, so they sound full and equally loud. Extras sit just under them.
  if (peak > 0) { const extra = loop.category === "Extra", k = extra ? 0.8 : 1.9, drive = k / peak, top = Math.tanh(k) / (extra ? 0.7 : 1); for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < N; i++) d[i] = 0.85 * Math.tanh(d[i] * drive) / top; } }
  return buf;
}
