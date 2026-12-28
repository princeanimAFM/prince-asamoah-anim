import { BuiltinSong } from "./songs";
import { parseMelody, parseChord, chordAt, voiceChord, midiToFreq, transposeMidi, beatsToSeconds, PARTS, PartName, NoteEvent } from "./music";

export interface StemSpec { id: string; name: string; group: "band" | "voice" | "click" | "audio"; part?: PartName }
export const BUILTIN_STEMS: StemSpec[] = [
  { id: "piano", name: "Piano", group: "band" },
  { id: "pad", name: "Strings pad", group: "band" },
  { id: "bass", name: "Bass", group: "band" },
  { id: "drums", name: "Drums", group: "band" },
  { id: "S", name: "Soprano guide", group: "voice", part: "S" },
  { id: "A", name: "Alto guide", group: "voice", part: "A" },
  { id: "T", name: "Tenor guide", group: "voice", part: "T" },
  { id: "B", name: "Bass guide", group: "voice", part: "B" },
  { id: "click", name: "Click", group: "click" },
];
export const SAMPLE_RATE = 44100;

interface Plan { notes: NoteEvent[]; totalBeats: number; voices: Record<PartName, NoteEvent[]>; chordEvents: { start: number; dur: number; midi: number[]; root: number }[] }

/** Work out every note each stem plays (in beats), already transposed. */
export function planSong(song: BuiltinSong, transpose: number): Plan {
  const bars = song.chords.length;
  const totalBeats = bars * song.beatsPerBar;
  const mel = song.melody ? parseMelody(song.melody).notes : null;
  // Without a melody, the soprano guide sings the third of each chord (one note per chord).
  const events: { start: number; dur: number; midi: number }[] = mel
    ? mel.filter(n => n.midi).map(n => ({ start: n.start, dur: n.dur, midi: n.midi }))
    : song.chords.flatMap((list, b) => list.map((c, i) => {
        const len = song.beatsPerBar / list.length; const ch = parseChord(c);
        let m = 60 + ch.root; while (m < 64) m += 12; m += ch.tones.includes((ch.root + 4) % 12) ? 4 : 3;
        return { start: b * song.beatsPerBar + i * len, dur: len, midi: m };
      }));
  const voices: Record<PartName, NoteEvent[]> = { S: [], A: [], T: [], B: [] };
  for (const e of events) {
    const chord = parseChord(chordAt(song.chords, song.beatsPerBar, e.start));
    const v = voiceChord(chord, e.midi);
    for (const p of PARTS) voices[p].push({ midi: transposeMidi(v[p], transpose), start: e.start, dur: e.dur });
  }
  const chordEvents = song.chords.flatMap((list, b) => list.map((c, i) => {
    const len = song.beatsPerBar / list.length; const ch = parseChord(c);
    let root = 48 + ch.root; if (root > 54) root -= 12;
    const midi = ch.tones.map(pc => { let m = 60 + ((pc - 0 + 12) % 12); while (m < 57) m += 12; while (m > 71) m -= 12; return m; }).sort((a, b) => a - b);
    return { start: b * song.beatsPerBar + i * len, dur: len, midi: midi.map(m => transposeMidi(m, transpose)), root: transposeMidi(root, transpose) };
  }));
  return { notes: mel ?? [], totalBeats, voices, chordEvents };
}

function env(g: GainNode, t: number, peak: number, attack: number, hold: number, release: number) {
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + attack);
  g.gain.setValueAtTime(Math.max(peak, 0.0002), t + attack + Math.max(0, hold));
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + Math.max(0, hold) + release);
}
function tone(ctx: BaseAudioContext, dest: AudioNode, type: OscillatorType, freq: number, t: number, peak: number, attack: number, hold: number, release: number, detune = 0) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
  const g = ctx.createGain(); env(g, t, peak, attack, hold, release);
  o.connect(g).connect(dest); o.start(t); o.stop(t + attack + hold + release + 0.05);
}
function noiseBuffer(ctx: BaseAudioContext, secs: number): AudioBuffer {
  const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * secs), ctx.sampleRate); const d = b.getChannelData(0);
  let seed = 12345; for (let i = 0; i < d.length; i++) { seed = (seed * 1664525 + 1013904223) >>> 0; d[i] = (seed / 0xffffffff) * 2 - 1; }
  return b;
}

type Painter = (ctx: BaseAudioContext, out: AudioNode, plan: Plan, song: BuiltinSong, sec: (beats: number) => number) => void;

const painters: Record<string, Painter> = {
  piano(ctx, out, plan, song, sec) {
    for (const c of plan.chordEvents) {
      const stepBeats = song.drums === "ballad" ? 1 : 1;
      for (let b = 0; b < c.dur; b += stepBeats) {
        const t = sec(c.start + b);
        c.midi.forEach((m, i) => {
          const at = t + (song.drums === "groove" ? i * 0.025 : 0);
          const f = midiToFreq(m);
          tone(ctx, out, "triangle", f, at, b === 0 ? 0.16 : 0.1, 0.006, 0.02, Math.min(1.6, sec(c.dur - b)));
          tone(ctx, out, "sine", f * 2, at, 0.04, 0.004, 0.01, 0.5);
        });
      }
    }
  },
  pad(ctx, out, plan, _s, sec) {
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400; lp.connect(out);
    for (const c of plan.chordEvents) {
      const t = sec(c.start), len = sec(c.dur);
      for (const m of c.midi) for (const d of [-7, 7]) tone(ctx, lp, "sawtooth", midiToFreq(m), t, 0.035, 0.35, Math.max(0, len - 0.5), 0.5, d);
    }
  },
  bass(ctx, out, plan, song, sec) {
    for (const c of plan.chordEvents) {
      const hits = song.beatsPerBar === 3 ? [0] : [0, 2];
      for (const h of hits) { if (h >= c.dur) continue; const t = sec(c.start + h);
        const f = midiToFreq(c.root - 12);
        tone(ctx, out, "sine", f, t, 0.5, 0.01, sec(Math.min(c.dur - h, 1.5)) * 0.6, 0.25);
        tone(ctx, out, "triangle", f * 2, t, 0.12, 0.01, 0.05, 0.2); }
    }
  },
  drums(ctx, out, plan, song, sec) {
    const nb = noiseBuffer(ctx, 0.5);
    const kick = (t: number, v: number) => { const o = ctx.createOscillator(); o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      const g = ctx.createGain(); env(g, t, v, 0.003, 0.02, 0.22); o.connect(g).connect(out); o.start(t); o.stop(t + 0.3); };
    const noise = (t: number, v: number, type: BiquadFilterType, f: number, dur: number) => { const s = ctx.createBufferSource(); s.buffer = nb;
      const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = ctx.createGain(); env(g, t, v, 0.002, 0.005, dur);
      s.connect(fl).connect(g).connect(out); s.start(t); s.stop(t + dur + 0.05); };
    const bars = Math.round(plan.totalBeats / song.beatsPerBar);
    for (let bar = 0; bar < bars; bar++) for (let b = 0; b < song.beatsPerBar; b++) {
      const beat = bar * song.beatsPerBar + b; const t = sec(beat);
      if (song.drums === "ballad") { if (b === 0) kick(t, 0.5); if (b === 1 || b === 2) noise(t, 0.05, "highpass", 7000, 0.08); }
      else if (song.drums === "march") { if (b % 2 === 0) kick(t, 0.55); else noise(t, 0.22, "bandpass", 1800, 0.14); noise(sec(beat + 0.5), 0.05, "highpass", 8000, 0.05); }
      else { if (b === 0 || b === 2) kick(t, 0.55); if (b === 1 || b === 3) noise(t, 0.2, "bandpass", 1900, 0.16); noise(t, 0.05, "highpass", 8000, 0.05); noise(sec(beat + 0.5), 0.035, "highpass", 8000, 0.04); }
    }
  },
  click(ctx, out, plan, song, sec) {
    for (let beat = 0; beat < plan.totalBeats; beat++) tone(ctx, out, "square", beat % song.beatsPerBar === 0 ? 1600 : 1100, sec(beat), 0.25, 0.001, 0.005, 0.03);
  },
};
function voicePainter(part: PartName): Painter {
  return (ctx, out, plan, _s, sec) => {
    const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = part === "B" ? 700 : 1100; lp.Q.value = 1.5; lp.connect(out);
    for (const n of plan.voices[part]) {
      const t = sec(n.start), len = sec(n.dur), f = midiToFreq(n.midi);
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5.2; const lg = ctx.createGain(); lg.gain.value = 6; lfo.connect(lg);
      const o = ctx.createOscillator(); o.type = "sawtooth"; o.frequency.value = f; lg.connect(o.detune);
      const g = ctx.createGain(); env(g, t, 0.07, 0.06, Math.max(0, len - 0.14), 0.08);
      o.connect(g).connect(lp); o.start(t); o.stop(t + len + 0.15); lfo.start(t); lfo.stop(t + len + 0.15);
    }
  };
}
painters.S = voicePainter("S"); painters.A = voicePainter("A"); painters.T = voicePainter("T"); painters.B = voicePainter("B");

/** Renders one stem of a built-in song to an AudioBuffer (offline, faster than real time). */
export async function renderStem(song: BuiltinSong, stemId: string, bpm: number, transpose: number): Promise<AudioBuffer> {
  const plan = planSong(song, transpose);
  const secs = beatsToSeconds(plan.totalBeats, bpm) + 2.5;
  const ctx = new OfflineAudioContext(1, Math.ceil(secs * SAMPLE_RATE), SAMPLE_RATE);
  const master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  const paint = painters[stemId]; if (!paint) throw new Error(`Unknown stem ${stemId}`);
  paint(ctx, master, plan, song, (beats: number) => beatsToSeconds(beats, bpm));
  return ctx.startRendering();
}
