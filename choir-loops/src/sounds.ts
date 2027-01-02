// The app's recorded sounds, and playing them one hit at a time: live on the pads, and when a pad loop is made into sound.
import { KIT } from "./kit";
import { beatsOf, due, isMine, MySlot, Pattern, SoundId } from "./pattern";

export const SAMPLE_RATE = 44100;
const assets = new Map<string, Promise<AudioBuffer>>();
export function loadAsset(file: string): Promise<AudioBuffer> {
  let a = assets.get(file);
  if (!a) {
    a = (async () => { const res = await fetch(import.meta.env.BASE_URL + file); if (!res.ok) throw new Error("Sound file missing"); return new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await res.arrayBuffer()); })();
    a.catch(() => assets.delete(file)); assets.set(file, a);               // a failed download can be tried again
  }
  return a;
}
/** Same numbers every time, so a loop always sounds the same. */
export function seeded(text: string) { let s = 7; for (const c of text) s = (s * 31 + c.charCodeAt(0)) >>> 0; return () => (s = (s * 1664525 + 1013904223) >>> 0) / 0x100000000; }

/** A small room, so separately recorded drums sound as if they were played in the same place. */
export function room(ctx: BaseAudioContext): AudioBuffer {
  // must be at the device's own rate (often 48,000 on tablets): a room made at another rate is refused
  const rate = ctx.sampleRate, n = Math.round(0.32 * rate), b = ctx.createBuffer(2, n, rate), rnd = seeded("room");
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let e = 0; for (let i = Math.round(0.006 * rate); i < n; i++) { d[i] = (rnd() + rnd() + rnd() - 1.5) * Math.exp(-i / (0.06 * rate)); e += d[i] * d[i]; } for (let i = 0; i < n; i++) d[i] /= Math.sqrt(e); }
  return b;
}


export type MySounds = Map<MySlot, AudioBuffer>;
export const KIT_FILE = "sounds/percussion.flac";
/** Plays single hits into `to`, with each instrument in its place in the room. The same code makes the live sound and the saved loop, so they match. */
export class Hitter {
  private places = new Map<string, AudioNode>(); private takes = new Map<string, number>(); private wet: GainNode;
  constructor(private ctx: BaseAudioContext, private to: AudioNode, private kit: AudioBuffer, private mine: MySounds, private rnd: () => number = Math.random) {
    this.wet = ctx.createGain(); const verb = ctx.createConvolver(); verb.normalize = false; verb.buffer = room(ctx); this.wet.gain.value = 0.16; this.wet.connect(verb).connect(to);
  }
  private place(pan: number): AudioNode { const k = String(pan); let p = this.places.get(k); if (!p) { const s = this.ctx.createStereoPanner(); s.pan.value = pan; s.connect(this.to); s.connect(this.wet); this.places.set(k, p = s); } return p; }
  private one(buf: AudioBuffer, t: number, gain: number, pan: number, at = 0, size = buf.length) {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = buf; g.gain.value = gain; s.connect(g).connect(this.place(pan)); s.start(t, at / buf.sampleRate, size / buf.sampleRate); s.onended = () => g.disconnect();
  }
  hit(s: SoundId, t: number, v: number, level = 1) {
    const loud = level * (0.12 + 0.88 * Math.pow(v, 1.3));
    if (isMine(s)) { const b = this.mine.get(s); if (b) this.one(b, t, loud * 0.6, 0); return; }
    const k = KIT[s], layers: number[][][] = k.layers, layer = layers[Math.min(layers.length - 1, Math.floor(v * layers.length))], gain = k.gain * loud;
    const play = (at: number, g: number, pan: number) => { const n = (this.takes.get(s) ?? 0) + 1; this.takes.set(s, n); const [from, size] = layer[n % layer.length]; this.one(this.kit, at, g, pan, from, size); };
    if (s !== "clap") { play(t, gain, k.pan); return; }
    play(t, gain, 0); play(t + 0.004 + this.rnd() * 0.008, gain * 0.8, -0.7); play(t + 0.006 + this.rnd() * 0.012, gain * 0.8, 0.7);   // a crowd of three groups
  }
}
/** Turns a pad loop into sound that goes round without a gap. */
export async function renderPattern(p: Pattern, mine: MySounds): Promise<AudioBuffer> {
  const beat = 60 / p.bpm, N = Math.round(beatsOf(p) * beat * SAMPLE_RATE), ctx = new OfflineAudioContext(2, N + Math.round(2.5 * SAMPLE_RATE), SAMPLE_RATE);
  const h = new Hitter(ctx, ctx.destination, await loadAsset(KIT_FILE), mine, seeded("pads"));
  for (const d of due({ ...p, hits: p.hits.map(x => ({ ...x, from: undefined })) }, 0, beatsOf(p)).sort((a, b) => a.beat - b.beat)) h.hit(d.s, d.beat * beat, d.v, p.level[d.s]);
  const raw = await ctx.startRendering(), out = new AudioBuffer({ length: N, numberOfChannels: 2, sampleRate: SAMPLE_RATE });
  let sum = 0, peak = 1e-9; const ch = [0, 1].map(c => { const src = raw.getChannelData(c), d = new Float32Array(N); for (let i = 0; i < src.length; i++) d[i % N] += src[i]; for (const v of d) { sum += v * v; peak = Math.max(peak, Math.abs(v)); } return d; });
  // only ever turned up or down as a whole, never squeezed, so the soft and loud hits stay as they were played
  const g = Math.min(0.95 / peak, 0.17 / Math.sqrt(sum / (2 * N) + 1e-12)); ch.forEach((d, c) => out.copyToChannel(d.map(v => v * g), c)); return out;
}
