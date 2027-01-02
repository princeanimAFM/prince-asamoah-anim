import { Loop, eventsFor } from "./loops";
import { KIT } from "./kit";
import { DrumKind, meterOf } from "./theory";
import { barSeconds } from "./grid";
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
function level(ch: Float32Array[], target: number) {
  let sum = 0, peak = 1e-9; for (const d of ch) for (const v of d) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  const g = Math.min(target / Math.sqrt(sum / (ch.length * ch[0].length) + 1e-12), 2 / peak);
  for (const d of ch) for (let i = 0; i < d.length; i++) d[i] = 0.92 * Math.tanh(d[i] * g);
}

/** Renders one loop at a tempo into a seamlessly looping stereo buffer. */
export async function renderLoop(loop: Loop, bpm: number): Promise<AudioBuffer> {
  const len = barSeconds(bpm, meterOf(loop.meter).beatsPerBar) * loop.bars, beat = 60 / bpm, N = Math.round(len * SAMPLE_RATE);
  const buf = new AudioBuffer({ length: N, numberOfChannels: 2, sampleRate: SAMPLE_RATE }); let ch: Float32Array[];
  if (loop.kind === "audio") {
    const src = await loadAsset(loop.file!); ch = stretchDrums(Array.from({ length: src.numberOfChannels }, (_, c) => src.getChannelData(c).slice()), N, SAMPLE_RATE);
    if (ch.length === 1) ch.push(ch[0].slice());
  } else {
    const kit = await loadAsset("sounds/percussion.flac"), ctx = new OfflineAudioContext(2, Math.ceil((len + TAIL) * SAMPLE_RATE), SAMPLE_RATE), rnd = seeded(loop.id);
    const wet = ctx.createGain(), verb = ctx.createConvolver(); verb.normalize = false; verb.buffer = room(ctx); wet.gain.value = 0.16; wet.connect(verb).connect(ctx.destination);
    const pans = new Map<string, AudioNode>(), takes = new Map<DrumKind, number>();
    const out = (k: DrumKind, pan: number) => { const key = k + pan; let p = pans.get(key); if (!p) { const s = ctx.createStereoPanner(); s.pan.value = pan; s.connect(ctx.destination); s.connect(wet); pans.set(key, p = s); } return p; };
    // Players are never perfectly even: each instrument sits a little early or late of the beat, hits wander by a few milliseconds and the
    // strength drifts gently up and down over the bars.
    const lean = new Map<DrumKind, number>(), leanOf = (k: DrumKind) => { let x = lean.get(k); if (x === undefined) lean.set(k, x = rnd() * 0.006); return x; }, phase = rnd() * 6.28;
    const human = loop.kind === "drums";
    for (const h of eventsFor(loop).hits) {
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
    // fold the ring-out back onto the start so the loop has no gap or click at the join
    ch = [0, 1].map(c => { const src = raw.getChannelData(c), d = new Float32Array(N); for (let i = 0; i < src.length; i++) d[i % N] += src[i]; return d; });
  }
  level(ch, loop.category === "Extra" ? 0.07 : 0.17);
  ch.forEach((d, c) => buf.copyToChannel(d as Float32Array<ArrayBuffer>, c));
  return buf;
}
