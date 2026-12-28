import { BuiltinSong } from "./songs";
import { BUILTIN_STEMS, renderStem, StemSpec, SAMPLE_RATE } from "./synth";
import { UserSong } from "./storage";
import { effectiveGains, wrapPosition, beatsToSeconds, PartName, PracticeMode, practiceMix } from "./music";

export interface LoadedSection { name: string; start: number; end: number; lyrics: string }
export interface Track { spec: StemSpec; buffer: AudioBuffer; volume: number; mute: boolean; solo: boolean; gain: GainNode; analyser: AnalyserNode }
export interface LoadedSong {
  id: string; title: string; credit: string; builtin: BuiltinSong | null;
  bpm: number; beatsPerBar: number; length: number; sections: LoadedSection[]; lyrics: string;
}

function makeImpulse(ctx: AudioContext, secs: number): AudioBuffer {
  const len = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  return b;
}

export class Engine {
  ctx: AudioContext;
  tracks: Track[] = [];
  song: LoadedSong | null = null;
  tempo = 1;           // 0.5 - 1.2 (1 = written tempo)
  transpose = 0;       // semitones, built-in songs only
  loop: { start: number; end: number } | null = null;
  loopOn = false;
  countIn = false;
  practicePart: PartName | null = null;
  practiceMode: PracticeMode = "full";
  onEnded: () => void = () => {};

  private master: GainNode; private dry: GainNode; private wet: GainNode; private verb: ConvolverNode; readonly meter: AnalyserNode;
  private sources: AudioBufferSourceNode[] = [];
  private playing = false; private startedAt = 0; private startOffset = 0; private rate = 1;
  private pausedAt = 0;

  constructor() {
    this.ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
    this.master = this.ctx.createGain(); this.dry = this.ctx.createGain(); this.wet = this.ctx.createGain();
    this.verb = this.ctx.createConvolver(); this.verb.buffer = makeImpulse(this.ctx, 2.6);
    this.meter = this.ctx.createAnalyser(); this.meter.fftSize = 512;
    this.master.connect(this.dry).connect(this.meter); this.master.connect(this.verb).connect(this.wet).connect(this.meter);
    this.meter.connect(this.ctx.destination);
    this.wet.gain.value = 0.15; this.master.gain.value = 0.9;
  }

  get isPlaying() { return this.playing; }
  get hasSong() { return !!this.song; }
  setMaster(v: number) { this.master.gain.value = v; }
  setReverb(v: number) { this.wet.gain.value = v; this.dry.gain.value = 1 - v * 0.35; }

  /** Current position in song seconds (loop-aware). */
  position(): number {
    if (!this.song) return 0;
    if (!this.playing) return this.pausedAt;
    const raw = this.startOffset + Math.max(0, this.ctx.currentTime - this.startedAt) * this.rate;
    return Math.min(this.song.length, wrapPosition(raw, this.loopOn ? this.loop : null));
  }

  async load(song: LoadedSong, stems: { spec: StemSpec; buffer: AudioBuffer }[]) {
    this.stop(); this.dropTracks();
    this.song = song; this.loop = null; this.loopOn = false; this.pausedAt = 0;
    for (const s of stems) {
      const gain = this.ctx.createGain(), analyser = this.ctx.createAnalyser(); analyser.fftSize = 256;
      gain.connect(analyser); gain.connect(this.master);
      this.tracks.push({ spec: s.spec, buffer: s.buffer, volume: s.spec.group === "click" ? 0.6 : 0.8, mute: s.spec.group === "click", solo: false, gain, analyser });
    }
    this.applyGains();
  }
  private dropTracks() { for (const t of this.tracks) { t.gain.disconnect(); t.analyser.disconnect(); } this.tracks = []; }

  /** Re-render built-in stems at a new tempo or key, keeping the place in the song. */
  async rerender(onProgress?: (done: number, total: number) => void) {
    const song = this.song; if (!song?.builtin) return;
    const was = this.playing, pos = this.position() / (song.length || 1);
    this.stop();
    const bpm = song.builtin.bpm * this.tempo;
    let done = 0;
    for (const t of this.tracks) { t.buffer = await renderStem(song.builtin, t.spec.id, bpm, this.transpose); onProgress?.(++done, this.tracks.length); }
    const newLen = beatsToSeconds(song.builtin.chords.length * song.builtin.beatsPerBar, bpm);
    const scale = newLen / song.length;
    song.length = newLen; song.bpm = bpm;
    for (const s of song.sections) { s.start *= scale; s.end *= scale; }
    if (this.loop) this.loop = { start: this.loop.start * scale, end: this.loop.end * scale };
    this.pausedAt = pos * newLen;
    if (was) this.play();
  }

  applyGains() {
    const g = effectiveGains(this.tracks.map(t => ({ id: t.spec.id, volume: t.volume, mute: t.mute, solo: t.solo })));
    const pm = practiceMix(this.practicePart, this.practiceMode);
    for (const t of this.tracks) {
      const mult = t.spec.part ? pm[t.spec.part] : 1;
      t.gain.gain.setTargetAtTime(g[t.spec.id] * mult, this.ctx.currentTime, 0.015);
    }
  }

  setRate(r: number) { // uploaded audio only: changes speed and pitch together
    const pos = this.position(); const was = this.playing;
    if (was) this.stopSources(); this.rate = r; this.pausedAt = pos;
    if (was) this.play();
  }

  async play() {
    if (!this.song || this.playing) return;
    await this.ctx.resume();
    const song = this.song; const rate = this.song.builtin ? 1 : this.tempo; this.rate = rate;
    let offset = this.pausedAt >= song.length - 0.05 ? 0 : this.pausedAt;
    if (this.loopOn && this.loop && (offset >= this.loop.end || offset < 0)) offset = this.loop.start;
    let when = this.ctx.currentTime + 0.06;
    if (this.countIn) {
      const beat = 60 / (song.bpm * rate);
      for (let i = 0; i < song.beatsPerBar; i++) this.clickAt(when + i * beat, i === 0);
      when += song.beatsPerBar * beat;
    }
    for (const t of this.tracks) {
      const s = this.ctx.createBufferSource(); s.buffer = t.buffer; s.playbackRate.value = rate;
      if (this.loopOn && this.loop && this.loop.end > this.loop.start) { s.loop = true; s.loopStart = this.loop.start; s.loopEnd = Math.min(this.loop.end, t.buffer.duration); }
      s.connect(t.gain); s.start(when, Math.min(offset, t.buffer.duration)); this.sources.push(s);
    }
    this.startOffset = offset; this.startedAt = when; this.playing = true;
  }
  private clickAt(t: number, accent: boolean) {
    const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = "square"; o.frequency.value = accent ? 1600 : 1100;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.2, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.08);
  }
  private stopSources() { for (const s of this.sources) { try { s.stop(); } catch { /* already stopped */ } s.disconnect(); } this.sources = []; this.playing = false; }
  pause() { if (!this.playing) return; const p = this.position(); this.stopSources(); this.pausedAt = p; }
  stop() { this.stopSources(); this.pausedAt = this.loopOn && this.loop ? this.loop.start : 0; }
  seek(sec: number) { const was = this.playing; if (was) this.stopSources(); this.pausedAt = Math.max(0, Math.min(this.song?.length ?? 0, sec)); if (was) this.play(); }
  /** Call from the animation loop: ends playback at the end of the song. */
  tick() { if (this.playing && this.song && !(this.loopOn && this.loop) && this.position() >= this.song.length - 0.02) { this.stopSources(); this.pausedAt = 0; this.onEnded(); } }
  setLoop(loop: { start: number; end: number } | null, on: boolean) {
    const was = this.playing, pos = this.position(); if (was) this.stopSources();
    this.loop = loop; this.loopOn = on && !!loop; this.pausedAt = this.loopOn && loop && (pos < loop.start || pos >= loop.end) ? loop.start : pos;
    if (was) this.play();
  }
  level(t: Track): number { const d = new Uint8Array(t.analyser.fftSize); t.analyser.getByteTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v - 128)); return m / 128; }
}

// ---------- building songs ----------
export async function loadBuiltin(engine: Engine, song: BuiltinSong, onProgress?: (d: number, t: number) => void) {
  const bars = song.chords.length, bpm = song.bpm;
  const length = beatsToSeconds(bars * song.beatsPerBar, bpm);
  const sections: LoadedSection[] = song.sections.map(s => ({
    name: s.name, lyrics: s.lyrics ?? "", start: beatsToSeconds(s.startBar * song.beatsPerBar, bpm), end: beatsToSeconds((s.startBar + s.bars) * song.beatsPerBar, bpm),
  }));
  engine.tempo = 1; engine.transpose = 0;
  const stems: { spec: StemSpec; buffer: AudioBuffer }[] = [];
  for (const spec of BUILTIN_STEMS) { stems.push({ spec, buffer: await renderStem(song, spec.id, bpm, 0) }); onProgress?.(stems.length, BUILTIN_STEMS.length); }
  await engine.load({ id: song.id, title: song.title, credit: song.credit, builtin: song, bpm, beatsPerBar: song.beatsPerBar, length, sections, lyrics: "" }, stems);
}

export async function loadUser(engine: Engine, u: UserSong, onProgress?: (d: number, t: number) => void) {
  const stems: { spec: StemSpec; buffer: AudioBuffer }[] = [];
  let i = 0;
  for (const s of u.stems) {
    const buffer = await engine.ctx.decodeAudioData(await s.blob.arrayBuffer());
    stems.push({ spec: { id: `u${i}`, name: s.name, group: "audio", part: s.part }, buffer }); onProgress?.(++i, u.stems.length);
  }
  const length = Math.max(...stems.map(s => s.buffer.duration));
  const sections: LoadedSection[] = u.sections.map(s => ({ name: s.name, start: s.start, end: Math.min(s.end, length), lyrics: "" }));
  engine.tempo = 1; engine.transpose = 0;
  await engine.load({ id: u.id, title: u.title, credit: "Added by your choir", builtin: null, bpm: u.bpm, beatsPerBar: u.beatsPerBar, length, sections, lyrics: u.lyrics }, stems);
}
