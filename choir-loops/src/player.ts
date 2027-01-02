import { Loop, loopById } from "./loops";
import { MeterId, meterOf } from "./theory";
import { barSeconds, clampBpm, loopOffset, nextBar, regridStart } from "./grid";
import { renderLoop, SAMPLE_RATE } from "./render";

export interface Layer { loop: Loop; volume: number; mute: boolean; solo: boolean; on: boolean; gain: GainNode; analyser: AnalyserNode; buffer: AudioBuffer | null; source: AudioBufferSourceNode | null }

function impulse(ctx: AudioContext, secs: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  return b;
}

export class LoopPlayer {
  ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
  layers: Layer[] = [];
  meter: MeterId = "44"; bpm = 80; rootPc = 0; countIn = false;
  private master = this.ctx.createGain(); private dry = this.ctx.createGain(); private wet = this.ctx.createGain(); private verb = this.ctx.createConvolver();
  private cache = new Map<string, AudioBuffer>();
  private playing = false; private t0 = 0; private gridBar = 1; // bar length the current grid was started with
  private version = 0;

  constructor() {
    this.verb.buffer = impulse(this.ctx, 2.6);
    this.master.connect(this.dry).connect(this.ctx.destination); this.master.connect(this.verb).connect(this.wet).connect(this.ctx.destination);
    this.wet.gain.value = 0.12; this.master.gain.value = 0.85;
  }
  get isPlaying() { return this.playing; }
  get barSec() { return barSeconds(this.bpm, meterOf(this.meter).beatsPerBar); }
  /** How far through the grid we are, in bars (fractional). */
  positionBars(): number { return this.playing ? Math.max(0, (this.ctx.currentTime - this.t0) / this.gridBar) : 0; }
  setMaster(v: number) { this.master.gain.value = v; }
  setEcho(v: number) { this.wet.gain.value = v; this.dry.gain.value = 1 - v * 0.3; }

  private async bufferFor(loop: Loop): Promise<AudioBuffer> {
    const key = `${loop.id}|${this.bpm}|${this.rootPc}`; let b = this.cache.get(key);
    if (!b) { b = await renderLoop(loop, loop.kind === "drums" || loop.kind === "click" || loop.kind === "audio" ? 0 : this.rootPc, this.bpm); this.cache.set(key, b); if (this.cache.size > 400) this.cache.delete(this.cache.keys().next().value as string); }
    return b;
  }
  private gainValue(l: Layer): number { const anySolo = this.layers.some(x => x.solo); return l.mute || (anySolo && !l.solo) ? 0 : l.volume; }
  applyGains() { for (const l of this.layers) l.gain.gain.setTargetAtTime(this.gainValue(l), this.ctx.currentTime, 0.02); }

  async add(loopId: string): Promise<boolean> {
    const loop = loopById(loopId); if (!loop || this.layers.some(l => l.loop.id === loopId)) return false;
    const gain = this.ctx.createGain(), analyser = this.ctx.createAnalyser(); analyser.fftSize = 256; gain.connect(analyser); gain.connect(this.master);
    const layer: Layer = { loop, volume: loop.category === "Click" ? 0.5 : 0.8, mute: false, solo: false, on: true, gain, analyser, buffer: null, source: null };
    this.layers.push(layer); this.applyGains();
    layer.buffer = await this.bufferFor(loop);
    if (this.playing && layer.on) this.startLayer(layer);
    return true;
  }
  remove(loopId: string) { const i = this.layers.findIndex(l => l.loop.id === loopId); if (i < 0) return; this.stopLayer(this.layers[i]); this.layers[i].gain.disconnect(); this.layers[i].analyser.disconnect(); this.layers.splice(i, 1); this.applyGains(); }
  clear() { [...this.layers].forEach(l => this.remove(l.loop.id)); }
  setOn(loopId: string, on: boolean) { const l = this.layers.find(x => x.loop.id === loopId); if (!l) return; l.on = on; if (this.playing) { if (on) this.startLayer(l); else this.stopLayer(l); } }

  /** Start a layer in phase with the grid: on the next bar line, or right away (mid-bar) after a tempo or key change. */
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

  async play() {
    if (this.playing) return; await this.ctx.resume();
    const bar = this.barSec; let start = this.ctx.currentTime + 0.1;
    if (this.countIn) { const beat = 60 / this.bpm, m = meterOf(this.meter); for (let i = 0; i < m.beatsPerBar; i++) this.tick(start + i * beat, i === 0); start += m.beatsPerBar * beat; }
    this.t0 = start; this.gridBar = bar; this.playing = true;
    for (const l of this.layers) if (l.on) { l.source = null; this.startLayer(l); }
  }
  private tick(t: number, accent: boolean) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = "square"; o.frequency.value = accent ? 1600 : 1100; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.08); }
  stop() { for (const l of this.layers) this.stopLayer(l); this.playing = false; }

  /** Change tempo and/or key: re-make every layer, then carry on from the same place in the music. */
  async retune(bpm: number, rootPc: number, onProgress?: (d: number, t: number) => void) {
    const token = ++this.version; const pos = this.positionBars(), was = this.playing;
    this.bpm = clampBpm(bpm); this.rootPc = ((rootPc % 12) + 12) % 12;
    const bufs: AudioBuffer[] = []; let done = 0;
    for (const l of this.layers) { bufs.push(await this.bufferFor(l.loop)); onProgress?.(++done, this.layers.length); if (token !== this.version) return; }
    if (token !== this.version) return;
    this.layers.forEach((l, i) => { l.buffer = bufs[i]; });
    if (was) {
      for (const l of this.layers) this.stopLayer(l);
      this.t0 = regridStart(this.ctx.currentTime + 0.05, pos, this.barSec); this.gridBar = this.barSec;
      for (const l of this.layers) if (l.on) this.startLayer(l, true);
    }
  }
  /** Change feel (meter): only allowed when no layers are loaded. */
  setMeter(m: MeterId) { this.meter = m; this.cache.clear(); }
  level(l: Layer): number { const d = new Uint8Array(l.analyser.fftSize); l.analyser.getByteTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v - 128)); return m / 128; }
}
