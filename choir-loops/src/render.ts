import { Loop, eventsFor } from "./loops";
import { DrumKind, Hit, Note, meterOf } from "./theory";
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
const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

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

type NotePlayer = (ctx: BaseAudioContext, dest: AudioNode, n: Note, t: number, len: number) => void;
const voices: Record<string, NotePlayer> = {
  piano: (c, d, n, t, len) => { const f = freq(n.midi); osc(c, d, "triangle", f, t, 0.2 * n.vel, 0.005, 0.02, Math.min(2.2, Math.max(0.4, len * 1.4))); osc(c, d, "sine", f * 2, t, 0.05 * n.vel, 0.004, 0.01, 0.6); osc(c, d, "sine", f * 3, t, 0.02 * n.vel, 0.003, 0.005, 0.3); },
  epiano: (c, d, n, t, len) => { const f = freq(n.midi); osc(c, d, "sine", f, t, 0.22 * n.vel, 0.004, 0.03, Math.min(1.8, len + 0.6)); osc(c, d, "sine", f * 4, t, 0.05 * n.vel, 0.002, 0.005, 0.22); osc(c, d, "triangle", f * 2, t, 0.05 * n.vel, 0.004, 0.02, 0.5); },
  organ: (c, d, n, t, len) => { const f = freq(n.midi); const v = { rate: 6, depth: 7 }; osc(c, d, "sine", f, t, 0.1 * n.vel, 0.02, len, 0.12, 0, v); osc(c, d, "sine", f * 2, t, 0.08 * n.vel, 0.02, len, 0.12, 0, v); osc(c, d, "sine", f * 3, t, 0.04 * n.vel, 0.02, len, 0.12, 0, v); osc(c, d, "sine", f * 4, t, 0.025 * n.vel, 0.02, len, 0.12, 0, v); },
  pad: (c, d, n, t, len) => { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1300; lp.connect(d); for (const dt of [-8, 8]) osc(c, lp, "sawtooth", freq(n.midi), t, 0.04 * n.vel, 0.5, Math.max(0, len - 0.6), 1.1, dt, { rate: 0.4, depth: 4 }); },
  voices: (c, d, n, t, len) => { const bp = c.createBiquadFilter(); bp.type = "lowpass"; bp.frequency.value = 900; bp.Q.value = 2; bp.connect(d); const f2 = c.createBiquadFilter(); f2.type = "peaking"; f2.frequency.value = 650; f2.gain.value = 8; bp.connect(f2); f2.connect(d); for (const dt of [-6, 6]) osc(c, bp, "sawtooth", freq(n.midi), t, 0.05 * n.vel, 0.28, Math.max(0, len - 0.4), 0.7, dt, { rate: 5.3, depth: 9 }); },
  guitar: (c, d, n, t) => { const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + 0.5); lp.connect(d); osc(c, lp, "sawtooth", freq(n.midi), t, 0.12 * n.vel, 0.003, 0.02, 0.7); osc(c, lp, "square", freq(n.midi) * 2, t, 0.02 * n.vel, 0.003, 0.01, 0.3); },
  bass: (c, d, n, t, len) => { const f = freq(n.midi); osc(c, d, "sine", f, t, 0.55 * n.vel, 0.01, Math.max(0.05, len * 0.6), 0.22); osc(c, d, "triangle", f * 2, t, 0.1 * n.vel, 0.01, 0.04, 0.2); },
  warmup: (c, d, n, t, len) => { const f = freq(n.midi); osc(c, d, "triangle", f, t, 0.28 * n.vel, 0.006, 0.02, Math.min(1.5, len + 0.4)); osc(c, d, "sine", f * 2, t, 0.06 * n.vel, 0.004, 0.01, 0.5); },
};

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
    case "snare": noise(0.4, "bandpass", 1900, 0.17, 0.8); osc(ctx, out, "triangle", 190, t, 0.25 * v, 0.002, 0.01, 0.09); break;
    case "clap": for (const dt of [0, 0.011, 0.022]) { const s = ctx.createBufferSource(); s.buffer = nb; const fl = ctx.createBiquadFilter(); fl.type = "bandpass"; fl.frequency.value = 1500; const g = ctx.createGain(); adsr(g, t + dt, 0.3 * v, 0.001, 0.003, dt === 0.022 ? 0.2 : 0.03); s.connect(fl).connect(g).connect(out); s.start(t + dt); s.stop(t + dt + 0.3); } break;
    case "hat": noise(0.13, "highpass", 7500, 0.05); break;
    case "openhat": noise(0.13, "highpass", 7000, 0.28); break;
    case "shaker": noise(0.16, "bandpass", 6500, 0.07, 0.6); break;
    case "tamb": noise(0.16, "highpass", 6000, 0.13); noise(0.08, "bandpass", 3500, 0.2, 3); break;
    case "conga": { const o = ctx.createOscillator(); o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(230, t + 0.09); const g = ctx.createGain(); adsr(g, t, 0.4 * v, 0.002, 0.01, 0.16); o.connect(g).connect(out); o.start(t); o.stop(t + 0.25); break; }
    // hand drums: a short pitch drop onto the measured note, a second overtone for the skin, and a soft slap
    case "deep": handDrum(ctx, out, t, 200, 52, 0.05, 0.32, 0.8 * v); noise(0.06, "lowpass", 900, 0.03); break;
    case "drumLo": handDrum(ctx, out, t, 165, 130, 0.03, 0.3, 0.62 * v); noise(0.07, "bandpass", 1100, 0.03); break;
    case "drumMid": handDrum(ctx, out, t, 270, 226, 0.03, 0.24, 0.55 * v); noise(0.08, "bandpass", 1500, 0.03); break;
    case "drumHi": handDrum(ctx, out, t, 400, 337, 0.025, 0.18, 0.48 * v); noise(0.1, "bandpass", 2000, 0.03); break;
    case "bell": osc(ctx, out, "sine", 1128, t, 0.26 * v, 0.001, 0.01, 0.13); osc(ctx, out, "sine", 1289, t, 0.15 * v, 0.001, 0.008, 0.1); osc(ctx, out, "triangle", 2700, t, 0.06 * v, 0.001, 0.004, 0.06); break;
    case "rim": osc(ctx, out, "square", 1700, t, 0.12 * v, 0.001, 0.003, 0.03); noise(0.15, "bandpass", 2500, 0.04); break;
    case "cowbell": osc(ctx, out, "square", 587, t, 0.09 * v, 0.001, 0.02, 0.22); osc(ctx, out, "square", 845, t, 0.09 * v, 0.001, 0.02, 0.22); break;
  }
}

/** Renders one loop at a tempo and key into a seamlessly looping buffer. */
export async function renderLoop(loop: Loop, rootPc: number, bpm: number): Promise<AudioBuffer> {
  const m = meterOf(loop.meter), bar = barSeconds(bpm, m.beatsPerBar), len = bar * loop.bars, beat = 60 / bpm;
  if (loop.kind === "audio" && loop.asset) {
    const src = await loadAsset(loop.asset.file), N = Math.round(len * SAMPLE_RATE), ch = stretchLoop(src, N, SAMPLE_RATE);
    const buf = new AudioBuffer({ length: N, numberOfChannels: ch.length, sampleRate: SAMPLE_RATE }); ch.forEach((d, i) => buf.copyToChannel(d as Float32Array<ArrayBuffer>, i)); return buf;
  }
  const ev = eventsFor(loop, rootPc);
  const ctx = new OfflineAudioContext(1, Math.ceil((len + TAIL) * SAMPLE_RATE), SAMPLE_RATE);
  const out = ctx.createGain(); out.gain.value = 0.85; out.connect(ctx.destination);
  const player = loop.kind === "warmup" ? voices.warmup : voices[loop.inst ?? "piano"];
  for (const n of ev.notes) player(ctx, out, n, n.start * beat, n.dur * beat);
  if (ev.hits.length) { const nb = noiseBuf(ctx, 0.5); for (const h of ev.hits as Hit[]) drum(ctx, out, nb, h.kind, h.start * beat, h.vel); }
  const raw = await ctx.startRendering();
  // fold the ring-out back onto the start so the loop has no gap or click at the join
  const N = Math.round(len * SAMPLE_RATE), buf = new AudioBuffer({ length: N, numberOfChannels: 1, sampleRate: SAMPLE_RATE });
  const src = raw.getChannelData(0), dst = buf.getChannelData(0);
  for (let i = 0; i < src.length; i++) dst[i % N] += src[i];
  let peak = 0; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(dst[i]));
  if (peak > 0.95) { const k = 0.95 / peak; for (let i = 0; i < N; i++) dst[i] *= k; }
  return buf;
}
