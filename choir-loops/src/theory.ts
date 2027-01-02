// Pure music theory for the loop library (no audio, no DOM) so it can be unit tested.

export type MeterId = "44" | "128" | "34";
export interface Meter { id: MeterId; label: string; name: string; beatsPerBar: number; sub: number } // sub = steps per beat
export const METERS: Meter[] = [
  { id: "44", label: "4/4", name: "Steady (4/4)", beatsPerBar: 4, sub: 4 },
  { id: "128", label: "12/8", name: "Gospel swing (12/8)", beatsPerBar: 4, sub: 3 },
  { id: "34", label: "3/4", name: "Waltz (3/4)", beatsPerBar: 3, sub: 4 },
];
export const meterOf = (id: MeterId): Meter => METERS.find(m => m.id === id)!;

export const NOTE_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];

export type Quality = "maj" | "min" | "dom7" | "min7" | "maj7" | "sus4";
const QUAL: Record<Quality, number[]> = { maj: [0, 4, 7], min: [0, 3, 7], dom7: [0, 4, 7, 10], min7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus4: [0, 5, 7] };
export interface ProgChord { semi: number; q: Quality; label: string }   // semi = semitones above the key note
export interface Progression { id: string; name: string; mode: "major" | "minor"; chords: ProgChord[] } // one chord per bar

const c = (semi: number, q: Quality, label: string): ProgChord => ({ semi, q, label });
export const PROGRESSIONS: Progression[] = [
  { id: "worship", name: "Worship I–V–vi–IV", mode: "major", chords: [c(0, "maj", "I"), c(7, "maj", "V"), c(9, "min", "vi"), c(5, "maj", "IV")] },
  { id: "slow", name: "Slow vi–IV–I–V", mode: "major", chords: [c(9, "min", "vi"), c(5, "maj", "IV"), c(0, "maj", "I"), c(7, "maj", "V")] },
  { id: "turnaround", name: "Gospel I–vi–ii–V", mode: "major", chords: [c(0, "maj", "I"), c(9, "min7", "vi"), c(2, "min7", "ii"), c(7, "dom7", "V")] },
  { id: "vamp", name: "Praise vamp I–IV", mode: "major", chords: [c(0, "maj", "I"), c(5, "maj", "IV")] },
  { id: "amen", name: "Amen I–IV–I–I", mode: "major", chords: [c(0, "maj", "I"), c(5, "maj", "IV"), c(0, "maj", "I"), c(0, "maj", "I")] },
  { id: "rise", name: "Rising I–iii–IV–V", mode: "major", chords: [c(0, "maj", "I"), c(4, "min", "iii"), c(5, "maj", "IV"), c(7, "maj", "V")] },
  { id: "prayer", name: "Prayer I–IV–vi–V", mode: "major", chords: [c(0, "maj", "I"), c(5, "maj", "IV"), c(9, "min", "vi"), c(7, "maj", "V")] },
  { id: "251", name: "Gospel ii–V–I", mode: "major", chords: [c(2, "min7", "ii"), c(7, "dom7", "V"), c(0, "maj7", "I"), c(0, "maj7", "I")] },
  { id: "minor1", name: "Minor i–VI–III–VII", mode: "minor", chords: [c(0, "min", "i"), c(8, "maj", "VI"), c(3, "maj", "III"), c(10, "maj", "VII")] },
  { id: "minor2", name: "Minor i–iv–v–i", mode: "minor", chords: [c(0, "min", "i"), c(5, "min", "iv"), c(7, "min", "v"), c(0, "min", "i")] },
];

/** Notes are in beats from the start of the loop. vel 0..1 */
export interface Note { midi: number; start: number; dur: number; vel: number }
export type DrumKind = "kick" | "snare" | "hat" | "openhat" | "clap" | "shaker" | "tamb" | "conga" | "rim" | "cowbell" | "bell" | "deep" | "drumLo" | "drumMid" | "drumHi";
export interface Hit { kind: DrumKind; start: number; vel: number }

const wrap12 = (n: number) => ((n % 12) + 12) % 12;
export function chordPitchClasses(rootPc: number, ch: ProgChord): number[] { return QUAL[ch.q].map(i => wrap12(rootPc + ch.semi + i)); }

/** Chord notes stacked upward from the lowest root at or above `low`, then pulled down into [low, low+15]. */
export function voiceChord(rootPc: number, ch: ProgChord, low = 55): number[] {
  const r = wrap12(rootPc + ch.semi); let base = low; while (wrap12(base) !== r) base++;
  let notes = QUAL[ch.q].map(i => base + i);
  while (Math.max(...notes) > low + 15) notes = notes.map(n => n - 12);
  return notes;
}
/** Bass note in the octave from E1 (28) to Eb2 (39)... shifted up one octave for small speakers: 36..47. */
export function bassNote(rootPc: number, ch: ProgChord): number { let m = 36; const r = wrap12(rootPc + ch.semi); while (wrap12(m) !== r) m++; return m; }
export function bassFifth(rootPc: number, ch: ProgChord): number { return bassNote(rootPc, ch) + 7; }

export type Inst = "pad" | "piano" | "epiano" | "organ" | "guitar" | "bass" | "voices";
export const INST_INFO: Record<Inst, { label: string; category: Category }> = {
  pad: { label: "Strings pad", category: "Pads & Voices" }, voices: { label: "Choir ooh", category: "Pads & Voices" },
  piano: { label: "Piano", category: "Keys" }, epiano: { label: "Electric piano", category: "Keys" }, organ: { label: "Organ", category: "Organ" },
  guitar: { label: "Guitar strum", category: "Guitar" }, bass: { label: "Bass", category: "Bass" },
};
export type Category = "Pads & Voices" | "Keys" | "Organ" | "Guitar" | "Bass" | "Drums" | "Percussion" | "Warm-ups" | "Click";
export const CATEGORIES: Category[] = ["Keys", "Organ", "Pads & Voices", "Guitar", "Bass", "Drums", "Percussion", "Warm-ups", "Click"];

/** One bar of an instrument playing one chord. `beat0` = where the bar starts (beats). */
export function barNotes(inst: Inst, m: Meter, rootPc: number, ch: ProgChord, beat0: number): Note[] {
  const B = m.beatsPerBar, v = voiceChord(rootPc, ch), bass = bassNote(rootPc, ch), out: Note[] = [];
  const add = (midi: number, s: number, dur: number, vel: number) => out.push({ midi, start: beat0 + s, dur, vel });
  const swing = m.id === "128";
  switch (inst) {
    case "pad": v.forEach(n => add(n, 0, B, 0.5)); break;
    case "voices": v.forEach(n => add(n, 0, B, 0.55)); break;
    case "organ": v.forEach(n => add(n, 0, B, 0.5)); add(bass + 12, 0, B, 0.35); break;
    case "piano": {
      if (m.id === "34") { add(bass + 12, 0, 1, 0.7); for (let b = 1; b < 3; b++) v.forEach((n, i) => add(n, b + i * 0.01, 1, 0.42)); break; }
      const steps = swing ? B * 3 : B * 2; const per = B / steps; const cyc = [0, 1, 2, v.length > 3 ? 3 : 1, 2, 1];
      for (let i = 0; i < steps; i++) add(i === 0 ? bass + 12 : v[cyc[i % cyc.length]] + (i % 6 === 3 ? 12 : 0), i * per, per * 1.6, i % (swing ? 3 : 2) === 0 ? 0.6 : 0.4);
      break;
    }
    case "epiano": {
      const hits = m.id === "34" ? [0, 1.5, 2] : swing ? [0, 1, 1.66, 2.66, 3] : [0, 1.5, 2.5, 3];
      hits.forEach((s, i) => v.forEach(n => add(n, s, i === 0 ? 1.4 : 0.8, i === 0 ? 0.5 : 0.38)));
      break;
    }
    case "guitar": {
      const strums = m.id === "34" ? [0, 1, 2] : swing ? [0, 1, 1.33, 2, 3, 3.33] : [0, 1, 1.5, 2.5, 3, 3.5];
      strums.forEach((s, k) => { const dir = k % 2 === 0 ? v : [...v].reverse(); dir.forEach((n, i) => add(n, s + i * 0.03, 0.9, k === 0 ? 0.5 : 0.36)); });
      break;
    }
    case "bass": {
      if (m.id === "34") { add(bass, 0, 1.6, 0.85); add(bass + 7, 2, 0.9, 0.6); break; }
      if (swing) { add(bass, 0, 1.6, 0.9); add(bass + 7, 1.66, 0.7, 0.6); add(bass, 2, 1.6, 0.8); add(bass + 12, 3.33, 0.6, 0.6); break; }
      add(bass, 0, 1.4, 0.9); add(bass + 7, 1.5, 0.45, 0.6); add(bass, 2, 1.4, 0.8); add(bass + 12, 3.5, 0.45, 0.6);
      break;
    }
  }
  return out;
}

/** Drum patterns: a string per drum voice per bar. One char per step; '.' rest, 'o' ghost, 'x' normal, 'X' accent. */
export interface DrumPattern { id: string; name: string; meter: MeterId; category: "Drums" | "Percussion"; rows: Partial<Record<DrumKind, string[]>> }
const P = (id: string, name: string, meter: MeterId, category: "Drums" | "Percussion", rows: DrumPattern["rows"]): DrumPattern => ({ id, name, meter, category, rows });
export const DRUM_PATTERNS: DrumPattern[] = [
  // 4/4, 16 steps per bar
  P("d-ballad", "Worship ballad", "44", "Drums", { kick: ["X...........x..."], snare: ["....X.......X..."], hat: ["x.x.x.x.x.x.x.x."] }),
  P("d-pop", "Steady pop", "44", "Drums", { kick: ["X.....x.X.x....."], snare: ["....X.......X..."], hat: ["xoxoxoxoxoxoxoxo"] }),
  P("d-gospel", "Gospel clap beat", "44", "Drums", { kick: ["X.....x...x.x..."], snare: ["....X.......X..x"], clap: ["....x.......x..."], hat: ["x.x.x.x.x.x.x.xo"] }),
  P("d-half", "Half-time groove", "44", "Drums", { kick: ["X.......X.x....."], snare: ["........X......."], hat: ["x.x.x.x.x.x.x.x."], rim: ["..............o."] }),
  P("d-praise", "Up-tempo praise", "44", "Drums", { kick: ["X...X...X...X..."], snare: ["....X.......X..."], hat: ["xxxxxxxxxxxxxxxx"], clap: ["....x.......x..."] }),
  P("d-afro", "Afro-highlife", "44", "Drums", { kick: ["X..x..X...x.X..."], snare: ["....o.......X..."], hat: ["x.xxx.xxx.xxx.xx"], cowbell: ["x..x..x...x.x..."], conga: ["..x..x.x..x..x.."] }),
  P("d-kickclick", "Kick and rim", "44", "Drums", { kick: ["X...x...X...x..."], rim: ["....x.......x..."] }),
  P("d-fill", "Pop with fill every 2nd bar", "44", "Drums", { kick: ["X.....x.X.x.....", "X.....x.X.x....."], snare: ["....X.......X...", "....X...x.x.XxXX"], hat: ["xoxoxoxoxoxoxoxo", "xoxoxoxoxoxo...."] }),
  P("p-claps", "Claps on 2 and 4", "44", "Percussion", { clap: ["....X.......X..."] }),
  P("p-shaker", "Shaker 16ths", "44", "Percussion", { shaker: ["XxoxXxoxXxoxXxox"] }),
  P("p-tamb", "Tambourine 8ths", "44", "Percussion", { tamb: ["X.x.X.x.X.x.X.x."] }),
  P("p-conga", "Congas", "44", "Percussion", { conga: ["x..x..x.x..x..x."] }),
  P("p-cowbell", "Cowbell pulse", "44", "Percussion", { cowbell: ["x...x...x...x..."] }),
  // Transcribed from a recording, 70 bpm: shaker on the beat, drums on a 3-3-6 figure, a rim fill every second bar.
  P("p-worship44", "4/4 worship groove", "44", "Percussion", {
    shaker: ["X.ooX.o.X.ooX.oo"], drumHi: ["x..x..X.o...x...", "X.o.o.x.o...x..."], rim: ["x..x..x.....x...", "....o.....xxX..."], deep: ["x.....x.....X...", "X.....o........."] }),
  // 12/8, 12 steps per bar (4 beats x 3)
  P("d-gshuffle", "Gospel shuffle", "128", "Drums", { kick: ["X.....x....."], snare: ["...X.....X.."], hat: ["x.xx.xx.xx.x"] }),
  P("d-g128slow", "Slow 12/8 ballad", "128", "Drums", { kick: ["X..........."], snare: ["......X....."], hat: ["x.xx.xx.xx.x"] }),
  P("d-g128drive", "Driving 12/8", "128", "Drums", { kick: ["X..X..X..X.."], snare: ["...X.....X.."], hat: ["xxxxxxxxxxxx"] }),
  P("p-g128shaker", "Shaker 12/8", "128", "Percussion", { shaker: ["XoxXoxXoxXox"] }),
  P("p-g128clap", "Claps 12/8", "128", "Percussion", { clap: ["...X.....X.."] }),
  P("p-g128tamb", "Tambourine 12/8", "128", "Percussion", { tamb: ["X.xX.xX.xX.x"] }),
  // Transcribed from recordings by measuring which drum pitch starts on each step (rhythm only, no audio is copied).
  // Ariaria, 124 bpm: fume-fume bell, a deep drum, and three drums climbing in pitch on 1-2-3 and 7-8-9.
  P("p-ariaria", "Nigeria Ariaria praise", "128", "Percussion", {
    bell: ["X.x.X..x.X.."], shaker: ["xX.X.oXx.xoo"], deep: ["x....Xx....x"], drumLo: [".X.....x...."], drumMid: ["..x.....X..."], drumHi: ["...X.....x.."] }),
  // Woro, 148 bpm: a two-step pulse with the bell leading into beat 1, and a deep drum every other bar.
  P("p-woro", "Woro praise", "128", "Percussion", {
    bell: [".xo.x.x.x.oX", ".xx.x.x.x.oX"], shaker: [".oX.X.X.X.xX"], drumHi: ["X...........", "x..........."], drumLo: ["X.......X...", "............"], deep: ["X...........", "............"] }),
  // 3/4, 12 steps per bar (3 beats x 4)
  P("d-waltz", "Waltz", "34", "Drums", { kick: ["X..........."], snare: ["....x...x..."], hat: ["x.x.x.x.x.x."] }),
  P("d-waltzslow", "Slow waltz", "34", "Drums", { kick: ["X..........."], rim: ["....x...x..."] }),
  P("p-waltzshaker", "Shaker 3/4", "34", "Percussion", { shaker: ["Xoo.xo.xo..."] }),
  P("p-waltzclap", "Claps 3/4", "34", "Percussion", { clap: ["....x...x..."] }),
];
export function drumHits(p: DrumPattern): { hits: Hit[]; bars: number } {
  const m = meterOf(p.meter), steps = m.beatsPerBar * m.sub; const bars = Math.max(...Object.values(p.rows).map(r => r!.length));
  const hits: Hit[] = [];
  for (const [kind, rows] of Object.entries(p.rows) as [DrumKind, string[]][]) {
    for (let bar = 0; bar < bars; bar++) {
      const row = rows[bar % rows.length];
      for (let i = 0; i < row.length; i++) { const ch = row[i]; if (ch === ".") continue; hits.push({ kind, start: bar * m.beatsPerBar + (i * m.beatsPerBar) / steps, vel: ch === "X" ? 1 : ch === "o" ? 0.3 : 0.7 }); }
    }
  }
  return { hits, bars };
}

/** Vocal warm-ups: semitone offsets from the key note, in beats. Rest = null. */
export interface WarmUp { id: string; name: string; bars: number; notes: { semi: number | null; dur: number }[]; drone?: boolean }
const run = (semis: number[], dur: number) => semis.map(semi => ({ semi, dur }));
export const WARMUPS: WarmUp[] = [
  { id: "w-5up", name: "Five-note scale (do re mi fa sol fa mi re do)", bars: 4, notes: [...run([0, 2, 4, 5, 7, 5, 4, 2], 1), { semi: 0, dur: 2 }, { semi: null, dur: 6 }] },
  { id: "w-arp", name: "Arpeggio 1-3-5-8-5-3-1", bars: 2, notes: [...run([0, 4, 7, 12, 7, 4], 1), { semi: 0, dur: 2 }] },
  { id: "w-scale", name: "Major scale up and down", bars: 4, notes: [...run([0, 2, 4, 5, 7, 9, 11, 12], 1), ...run([11, 9, 7, 5, 4, 2], 1), { semi: 0, dur: 2 }] },
  { id: "w-mum", name: "Lip trill glide: 1-5-1", bars: 2, notes: [{ semi: 0, dur: 2 }, { semi: 7, dur: 2 }, { semi: 0, dur: 2 }, { semi: null, dur: 2 }] },
  { id: "w-thirds", name: "Thirds pattern 1-3-2-4-3-5", bars: 2, notes: [...run([0, 4, 2, 5, 4, 7], 1), { semi: 5, dur: 1 }, { semi: 0, dur: 1 }] },
  { id: "w-drone", name: "Drone: key note and fifth (hum along)", bars: 2, notes: [{ semi: 0, dur: 8 }], drone: true },
];
export function warmupNotes(w: WarmUp, rootPc: number): Note[] {
  let t = 0; const out: Note[] = []; let base = 60; while (wrap12(base) !== rootPc) base++; if (base > 66) base -= 12;
  for (const n of w.notes) { if (n.semi !== null) { out.push({ midi: base + n.semi, start: t, dur: n.dur * 0.95, vel: 0.7 }); if (w.drone) out.push({ midi: base + 7, start: t, dur: n.dur, vel: 0.5 }, { midi: base - 12, start: t, dur: n.dur, vel: 0.6 }); } t += n.dur; }
  return out;
}

export const clickHits = (m: Meter): { hits: Hit[]; bars: number } => ({ bars: 1, hits: Array.from({ length: m.beatsPerBar }, (_, i) => ({ kind: i === 0 ? "rim" as const : "hat" as const, start: i, vel: i === 0 ? 1 : 0.6 })) });
