import { Loop, eventsFor } from "./loops";
import { KIT } from "./kit";
import { DrumKind, meterOf } from "./theory";
import { barSeconds } from "./grid";
import { MATCHED } from "./matched";
import { ownAudio } from "./ownstore";
import { stretchDrums } from "./stretch";

export const SAMPLE_RATE = 44100;
const TAIL = 2.5; // seconds of ring-out that gets folded back onto the start so loops join seamlessly

const assets = new Map<string, Promise<AudioBuffer>>();
function loadAsset(file: string): Promise<AudioBuffer> {
  let a = assets.get(file);
  if (!a) {
    a = (async () => { const res = await fetch(import.meta.env.BASE_URL + file); if (!res.ok) throw new Error("Sound file missing"); return new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await res.arrayBuffer()); })();
    a.catch(() => assets.delete(file)); assets.set(file, a);               // a failed download can be tried again
  }
  return a;
}
/** Same numbers every time, so a loop always sounds the same. */
function seeded(text: string) { let s = 7; for (const c of text) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 0x100000000; }

/** A small room, so separately recorded drums sound as if they were played in the same place. */
function room(ctx: BaseAudioContext): AudioBuffer {
  const n = Math.round(0.32 * SAMPLE_RATE), b = ctx.createBuffer(2, n, SAMPLE_RATE), rnd = seeded("room");
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let e = 0; for (let i = 265; i < n; i++) { d[i] = (rnd() + rnd() + rnd() - 1.5) * Math.exp(-i / (0.06 * SAMPLE_RATE)); e += d[i] * d[i]; } for (let i = 0; i < n; i++) d[i] /= Math.sqrt(e); }
  return b;
}

/** Brings every loop to the same loudness, rounding off only the very loudest peaks. */
function level(ch: Float32Array[], target: number, push = 2) {
  let sum = 0, peak = 1e-9; for (const d of ch) for (const v of d) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  const g = Math.min(target / Math.sqrt(sum / (ch.length * ch[0].length) + 1e-12), push / peak);
  for (const d of ch) for (let i = 0; i < d.length; i++) d[i] = 0.92 * Math.tanh(d[i] * g);
}

/** Applies a tone curve ([Hz, dB] points) to a loop, treated as circular so the join stays seamless. */
function toned(d: Float32Array, curve: [number, number][]): Float32Array {
  const size = 512, half = size / 2, h = new Float32Array(size), db = (f: number) => { let i = 0; while (i < curve.length - 2 && f > curve[i + 1][0]) i++; const [a, b] = [curve[i], curve[i + 1]], x = Math.log(Math.max(f, 20) / a[0]) / Math.log(b[0] / a[0]); return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, x)); };
  const gain = Array.from({ length: half + 1 }, (_, k) => 10 ** (db(k * SAMPLE_RATE / size) / 20));
  for (let n = -half; n < half; n++) { let s = gain[0] + gain[half] * Math.cos(Math.PI * n); for (let k = 1; k < half; k++) s += 2 * gain[k] * Math.cos(2 * Math.PI * k * n / size); h[n + half] = (s / size) * (0.5 + 0.5 * Math.cos(Math.PI * n / half)); }
  const N = d.length, pad = new Float32Array(N + size), o = new Float32Array(N); for (let i = 0; i < N + size; i++) pad[i] = d[(i - half + N) % N];
  for (let i = 0; i < N; i++) { let s = 0; for (let k = 0; k < size; k++) s += h[k] * pad[i + k]; o[i] = s; }
  return o;
}

/** Someone's own recording. At its own speed it plays exactly as recorded; only the volume is matched to the other loops, without squashing it. */
export function renderOwn(src: Float32Array[], N: number): AudioBuffer {
  const len = src[0].length, r = N / len; let sum = 0, peak = 1e-9; for (const d of src) for (const v of d) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  const g = Math.min(0.17 / Math.sqrt(sum / (src.length * len) + 1e-12), 0.95 / peak);
  // a few samples' difference (from rounding the speed) is spread evenly, which nobody can hear; anything more keeps every hit intact
  const ch = N === len ? src : Math.abs(r - 1) < 0.004 ? src.map(c => Float32Array.from({ length: N }, (_, i) => { const x = i / r, k = Math.floor(x); return c[k % len] * (1 - x + k) + c[(k + 1) % len] * (x - k); })) : stretchDrums(src, N, SAMPLE_RATE);
  const buf = new AudioBuffer({ length: N, numberOfChannels: ch.length, sampleRate: SAMPLE_RATE });
  ch.forEach((d, c) => buf.copyToChannel(d.map(v => Math.max(-1, Math.min(1, v * g))) as Float32Array<ArrayBuffer>, c)); return buf;
}

/** Renders one loop at a tempo into a seamlessly looping stereo buffer. */
export async function renderLoop(loop: Loop, bpm: number): Promise<AudioBuffer> {
  const len = barSeconds(bpm, meterOf(loop.meter).beatsPerBar) * loop.bars, beat = 60 / bpm, N = Math.round(len * SAMPLE_RATE);
  if (loop.kind === "own") return renderOwn(await ownAudio(loop.id), N);
  const buf = new AudioBuffer({ length: N, numberOfChannels: 2, sampleRate: SAMPLE_RATE });
  const kit = await loadAsset("sounds/percussion.flac"), ctx = new OfflineAudioContext(2, Math.ceil((len + TAIL) * SAMPLE_RATE), SAMPLE_RATE), rnd = seeded(loop.id);
  const wet = ctx.createGain(), verb = ctx.createConvolver(); verb.normalize = false; verb.buffer = room(ctx); wet.gain.value = 0.16; wet.connect(verb).connect(ctx.destination);
  const pans = new Map<string, AudioNode>(), takes = new Map<DrumKind, number>();
  const out = (k: DrumKind, pan: number) => { const key = k + pan; let p = pans.get(key); if (!p) { const s = ctx.createStereoPanner(); s.pan.value = pan; s.connect(ctx.destination); s.connect(wet); pans.set(key, p = s); } return p; };
  // Players are never perfectly even: each instrument sits a little early or late of the beat, hits wander by a few milliseconds and the
  // strength drifts gently up and down over the bars.
  const lean = new Map<DrumKind, number>(), leanOf = (k: DrumKind) => { let x = lean.get(k); if (x === undefined) lean.set(k, x = rnd() * 0.006); return x; }, phase = rnd() * 6.28;
  const human = loop.kind === "drums", matched = MATCHED.find(g => g.id === loop.id);
  for (const h of eventsFor(loop).hits) {
    if (matched) {                                                             // strength, pitch and timing all come from the measurements
      const loud = KIT[h.kind].layers.at(-1)!, take = (takes.get(h.kind) ?? 0) + 1; takes.set(h.kind, take);
      const [at, size] = loud[take % loud.length], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = kit; s.playbackRate.value = 2 ** (h.semis! / 12);
      g.gain.value = h.gain! * h.vel * (0.92 + rnd() * 0.16); s.connect(g).connect(out(h.kind, KIT[h.kind].pan * 0.6));
      s.start(Math.max(0, h.start * beat + 0.02 + h.late! + rnd() * 0.002), at / SAMPLE_RATE, size / SAMPLE_RATE); continue;
    }
    const k = KIT[h.kind], v = Math.min(1, h.vel * (human ? 0.84 + rnd() * 0.12 + 0.04 * Math.sin(phase + h.start * 0.55) : 1)), layer = k.layers[Math.min(k.layers.length - 1, Math.floor(v * k.layers.length))];
    const at0 = h.start * beat + (human ? leanOf(h.kind) + rnd() * 0.004 : 0), gain = k.gain * (0.12 + 0.88 * Math.pow(v, 1.3));
    const play = (t: number, level: number, pan: number) => {
      const take = (takes.get(h.kind) ?? 0) + 1; takes.set(h.kind, take);    // a different take each time, so repeated hits are never identical
      const [at, size] = layer[take % layer.length], s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = kit; g.gain.value = level; s.connect(g).connect(out(h.kind, pan)); s.start(t, at / SAMPLE_RATE, size / SAMPLE_RATE);
    };
    if (h.kind !== "clap") { play(at0, gain, k.pan); continue; }
    // claps come from a crowd: three groups across the room, never quite together
    play(at0, gain, 0); play(at0 + 0.004 + rnd() * 0.008, gain * 0.8, -0.7); play(at0 + 0.006 + rnd() * 0.012, gain * 0.8, 0.7);
  }
  const raw = await ctx.startRendering();
  const early = matched ? Math.round(0.02 * SAMPLE_RATE) : 0;                 // room for hits that come just before the beat
  // fold the ring-out back onto the start so the loop has no gap or click at the join
  const ch = [0, 1].map(c => { const src = raw.getChannelData(c), d = new Float32Array(N); for (let i = 0; i < src.length; i++) d[(i + N - early) % N] += src[i]; return matched ? toned(d, matched.tone) : d; });
  level(ch, loop.category === "Extra" ? 0.07 : 0.17, matched ? 6 : 2);
  ch.forEach((d, c) => buf.copyToChannel(d as Float32Array<ArrayBuffer>, c));
  return buf;
}
