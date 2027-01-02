import { Loop, loopById } from "./loops";
import { MeterId, meterOf } from "./theory";
import { barSeconds, loopOffset, nextBar, regridStart } from "./grid";
import { renderLoop } from "./render";
import { SAMPLE_RATE } from "./sounds";

export interface Layer { loop: Loop; volume: number; gain: GainNode; analyser: AnalyserNode; buffer: AudioBuffer | null; source: AudioBufferSourceNode | null }

function impulse(ctx: AudioContext, secs: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  return b;
}

export class LoopPlayer {
  ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
  layers: Layer[] = [];
  meter: MeterId = "44"; bpm = 80; countIn = false;
  private master = this.ctx.createGain(); private dry = this.ctx.createGain(); private wet = this.ctx.createGain(); private own = this.ctx.createGain(); private verb = this.ctx.createConvolver();
  private cache = new Map<string, AudioBuffer>();
  private playing = false; private t0 = 0; private gridBar = 1; // bar length the current grid was started with
  private version = 0;

  constructor() {
    this.verb.buffer = impulse(this.ctx, 2.6);
    // a safety limiter: several sounds together get held back instead of distorting
    const limit = this.ctx.createDynamicsCompressor(); limit.threshold.value = -4; limit.knee.value = 3; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.12; limit.connect(this.ctx.destination);
    this.master.connect(this.dry).connect(limit); this.master.connect(this.verb).connect(this.wet).connect(limit);
    // people's own recordings go straight to the speaker: no limiter, no echo unless they ask for it
    this.own.connect(this.ctx.destination); this.own.connect(this.verb);
    this.setEcho(0); this.setMaster(1);
    // phones pause sound for a call, an alarm or another app, and don't always start it again: while a loop should be playing, keep asking
    const back = () => { if (this.playing && this.ctx.state !== "running") void this.ctx.resume().catch(() => undefined); };
    this.ctx.addEventListener("statechange", back); setInterval(back, 1500);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", back);
  }
  get isPlaying() { return this.playing; }
  get barSec() { return barSeconds(this.bpm, meterOf(this.meter).beatsPerBar); }
  /** How far through the grid we are, in bars (fractional). */
  positionBars(): number { return this.playing ? Math.max(0, (this.ctx.currentTime - this.t0) / this.gridBar) : 0; }
  private volume = 1; private echo = 0;
  setMaster(v: number) { this.volume = v; this.balance(); }
  setEcho(v: number) { this.echo = v; this.wet.gain.value = v; this.dry.gain.value = 1 - v * 0.3; this.balance(); }
  /** A recording on its own plays at its full, original level. With sounds or echo on top, everything steps back a little so nothing distorts. */
  private balance() {
    const alone = this.layers.length < 2 && this.echo === 0, room = alone ? 1 : 0.75, mine = this.layers.find(l => l.loop.kind === "own"), t = this.ctx.currentTime;
    // the level slider can go past 100%: on its own, that would push a full recording into distortion
    this.own.gain.setTargetAtTime((this.volume * room) / (alone ? Math.max(1, mine?.volume ?? 1) : 1), t, 0.03); this.master.gain.setTargetAtTime(this.volume * 0.85 * (mine ? room : 1), t, 0.03);
  }

  private async bufferFor(loop: Loop): Promise<AudioBuffer> {
    const key = `${loop.id}|${this.bpm}`; let b = this.cache.get(key);
    if (!b) { b = await renderLoop(loop, this.bpm); this.cache.set(key, b);
      // keep about two minutes of sound ready; recorded loops are long, so phones would run short of memory otherwise
      let held = 0; for (const x of this.cache.values()) held += x.length; for (const [k, x] of this.cache) { if (held < 120 * SAMPLE_RATE || k === key) break; held -= x.length; this.cache.delete(k); } }
    return b;
  }
  /** Throw away ready-made sound for a loop that has been changed. */
  forget(id: string) { for (const k of this.cache.keys()) if (k.startsWith(id + "|")) this.cache.delete(k); }
  applyGains() { this.balance(); for (const l of this.layers) l.gain.gain.setTargetAtTime(l.volume, this.ctx.currentTime, 0.02); }

  async add(loopId: string): Promise<boolean> {
    const loop = loopById(loopId); if (!loop || this.layers.some(l => l.loop.id === loopId)) return false;
    const gain = this.ctx.createGain(), analyser = this.ctx.createAnalyser(); analyser.fftSize = 256; gain.connect(analyser); gain.connect(loop.kind === "own" ? this.own : this.master);
    const layer: Layer = { loop, volume: loop.kind === "own" ? 1 : loop.category === "Extra" ? 0.6 : 0.9, gain, analyser, buffer: null, source: null };
    this.layers.push(layer); this.applyGains();
    layer.buffer = await this.bufferFor(loop);
    if (this.playing) this.startLayer(layer);
    return true;
  }
  remove(loopId: string) { const i = this.layers.findIndex(l => l.loop.id === loopId); if (i < 0) return; this.stopLayer(this.layers[i]); this.layers[i].gain.disconnect(); this.layers[i].analyser.disconnect(); this.layers.splice(i, 1); this.applyGains(); }
  clear() { [...this.layers].forEach(l => this.remove(l.loop.id)); }

  /** Start a layer in phase with the grid: on the next bar line, or right away (mid-bar) after a tempo change. */
  private startLayer(l: Layer, immediate = false) {
    if (!l.buffer || l.source) return;
    const bar = this.barSec; let time: number, offset: number;
    if (immediate) { time = this.ctx.currentTime + 0.05; offset = (((time - this.t0) / bar) % l.loop.bars) * bar; if (offset < 0) offset = 0; }
    else { const nb = nextBar(this.t0, bar, this.ctx.currentTime); time = nb.time; offset = loopOffset(nb.barIndex, l.loop.bars, bar); }
    const s = this.ctx.createBufferSource(); s.buffer = l.buffer; s.loop = true; s.connect(l.gain);
    s.start(time, Math.min(offset, l.buffer.duration - 0.001)); l.source = s;
  }
  private stopLayer(l: Layer) {
    const old = l.source; if (!old) return; l.source = null;
    old.onended = () => old.disconnect();                 // must hold on to the old source: by now the layer may already have a new one
    try { old.stop(); } catch { /* already stopped */ }
  }

  private turn = 0;                                          // goes up with every Play and Stop, so an older one that was waiting gives way
  async play() {
    if (this.playing) return; const turn = ++this.turn; await this.ctx.resume(); if (this.playing || turn !== this.turn) return;
    const bar = this.barSec; let start = this.ctx.currentTime + 0.1;
    if (this.countIn) { const beat = 60 / this.bpm, m = meterOf(this.meter); for (let i = 0; i < m.beatsPerBar; i++) this.tick(start + i * beat, i === 0); start += m.beatsPerBar * beat; }
    this.t0 = start; this.gridBar = bar; this.playing = true;
    for (const l of this.layers) { l.source = null; this.startLayer(l); }
  }
  private tick(t: number, accent: boolean) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = "square"; o.frequency.value = accent ? 1600 : 1100; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.08); }
  stop() { this.turn++; for (const l of this.layers) this.stopLayer(l); this.playing = false; }

  /** Change tempo: re-make every layer, then carry on from the same place in the music. */
  async retune(bpm: number, onProgress?: (d: number, t: number) => void) {
    const token = ++this.version; const pos = this.positionBars(), was = this.playing;
    this.bpm = Math.min(180, Math.max(40, bpm));
    const bufs: AudioBuffer[] = []; let done = 0;
    for (const l of this.layers) { bufs.push(await this.bufferFor(l.loop)); onProgress?.(++done, this.layers.length); if (token !== this.version) return; }
    if (token !== this.version) return;
    this.layers.forEach((l, i) => { l.buffer = bufs[i]; });
    if (was && this.playing) {                              // it may have been stopped from the lock screen meanwhile
      for (const l of this.layers) this.stopLayer(l);
      this.t0 = regridStart(this.ctx.currentTime + 0.05, pos, this.barSec); this.gridBar = this.barSec;
      for (const l of this.layers) this.startLayer(l, true);
    }
  }
  private sample: AudioBufferSourceNode | null = null;
  /** Loops a sound on its own, for trying out a cut before saving it. */
  async preview(b: AudioBuffer) { this.stop(); this.endPreview(); await this.ctx.resume(); this.endPreview(); const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.own); s.start(); this.sample = s; }
  endPreview() { const s = this.sample; this.sample = null; if (s) { s.stop(); s.disconnect(); } }
  /** Change feel (meter): only allowed when no layers are loaded. */
  setMeter(m: MeterId) { this.meter = m; this.cache.clear(); }
  level(l: Layer): number { const d = new Uint8Array(l.analyser.fftSize); l.analyser.getByteTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v - 128)); return m / 128; }
}
