// The rhythms (no audio, no DOM) so they can be unit tested. Percussion only: the choir's own band plays the music on top.

export type MeterId = "44" | "128" | "34";
export interface Meter { id: MeterId; label: string; name: string; beatsPerBar: number; sub: number } // sub = steps per beat
export const METERS: Meter[] = [
  { id: "44", label: "4/4", name: "Steady (4/4)", beatsPerBar: 4, sub: 4 },
  { id: "128", label: "12/8", name: "Gospel swing (12/8)", beatsPerBar: 4, sub: 3 },
  { id: "34", label: "3/4", name: "Waltz (3/4)", beatsPerBar: 3, sub: 4 },
];
export const meterOf = (id: MeterId): Meter => METERS.find(m => m.id === id)!;

export type DrumKind = "kick" | "snare" | "hat" | "openhat" | "clap" | "shaker" | "tamb" | "conga" | "rim" | "cowbell" | "bell" | "deep" | "drumLo" | "drumMid" | "drumHi";
export interface Hit { kind: DrumKind; start: number; vel: number }

/** Drum patterns: a string per drum voice per bar. One char per step; '.' rest, 'o' ghost, 'x' normal, 'X' accent. */
export type Category = "Praise" | "Worship" | "Drum kit" | "Extra";
export interface DrumPattern { id: string; name: string; meter: MeterId; category: Category; bpm: number; rows: Partial<Record<DrumKind, string[]>> }
const P = (id: string, name: string, meter: MeterId, category: Category, bpm: number, rows: DrumPattern["rows"]): DrumPattern => ({ id, name, meter, category, bpm, rows });
export const DRUM_PATTERNS: DrumPattern[] = [
  // ---- Transcribed from Prince's recordings by measuring which sound starts on each step (rhythm only, no audio is copied) ----
  // Praise loop, 141 bpm: the bell plays the 3-3-4-2-4 clave; drums, claps and shaker lock around it, with a push just before beat 1.
  P("p-praise", "Praise loop", "44", "Praise", 141, {
    bell: ["X..x..x...x.x..."], drumHi: ["X..x..x.x.x.x.X."], clap: ["X..x..x.o.x.x.o."], shaker: ["x.xx..xox.X.x.X."], deep: ["X.....x.x.....X."], drumMid: ["..............x."] }),
  // Ariaria, 124 bpm: fume-fume bell, a deep drum, and three drums climbing in pitch on 1-2-3 and 7-8-9.
  P("p-ariaria", "Nigeria Ariaria praise", "128", "Praise", 124, {
    bell: ["X.x.X..x.X.."], shaker: ["xX.X.oXx.xoo"], deep: ["x....Xx....x"], drumLo: [".X.....x...."], drumMid: ["..x.....X..."], drumHi: ["...X.....x.."] }),
  // Woro, 148 bpm: a two-step pulse with the bell leading into beat 1, and a deep drum every other bar.
  P("p-woro", "Woro praise", "128", "Praise", 148, {
    bell: [".xo.x.x.x.oX", ".xx.x.x.x.oX"], shaker: [".oX.X.X.X.xX"], drumHi: ["X...........", "x..........."], drumLo: ["X.......X...", "............"], deep: ["X...........", "............"] }),
  // Worship groove, 70 bpm: shaker on the beat, drums on a 3-3-6 figure, a rim fill every second bar.
  P("p-worship44", "4/4 worship groove", "44", "Worship", 70, {
    shaker: ["X.ooX.o.X.ooX.oo"], drumHi: ["x..x..X.o...x...", "X.o.o.x.o...x..."], rim: ["x..x..x.....x...", "....o.....xxX..."], deep: ["x.....x.....X...", "X.....o........."] }),

  // ---- New grooves in the same style: bell or wood carrying the pace, hand drums, claps and shaker, no melody ----
  P("g-highlife", "Highlife praise", "44", "Praise", 118, {
    bell: ["X..x..x...x.x..."], shaker: ["XoxoXoxoXoxoXoxo"], deep: ["X.......X.....x."], drumLo: ["......x.......x.", "......x....x..x."], drumHi: ["..xx..o...xx..o."], clap: ["....X.......X..."] }),
  P("g-dance", "Thanksgiving dance", "44", "Praise", 132, {
    bell: ["X.x.x.xxX.x.x.xx"], shaker: ["xoXoxoXoxoXoxoXo"], deep: ["X...X...X...X..."], drumLo: ["...x......x.....", "...x......x...xx"], drumHi: ["..x..xx...x..xx."], clap: ["....X.......X..."] }),
  P("g-threetwo", "Jumping praise", "44", "Praise", 126, {
    cowbell: ["X..x..x.X..x..x."], shaker: ["XoxoXoxoXoxoXoxo"], deep: ["X...X...X...X..."], drumMid: ["...x..x....x..x."], drumHi: ["..o..x....o..x..", "..o..x....o.xXxX"], clap: ["....X.......X.x."] }),
  P("g-stomp", "Stomp and clap", "44", "Praise", 100, {
    deep: ["X.....x.X.x....."], kick: ["X.......X......."], clap: ["....X.......X..."], tamb: ["x.x.X.x.x.x.X.x."], drumLo: ["..........x...x."] }),
  P("g-praise128", "Ghana 12/8 praise", "128", "Praise", 120, {
    bell: ["X.x.xX.x.x.x"], shaker: ["XoxXoxXoxXox"], deep: ["X.....X....."], drumLo: ["..x..x..x..x"], drumHi: [".x..x..x..x.", ".x..x..xX.xx"], clap: ["...X.....X.."] }),
  P("g-jubilee", "Jubilee 12/8", "128", "Praise", 138, {
    bell: ["X..x.xX..x.x"], tamb: ["x.xX.xx.xX.x"], deep: ["X..X..X..X.."], drumMid: ["..x.....x..."], drumHi: [".....x....xx"], clap: ["...X.....X.."] }),
  P("g-lively34", "Lively 3/4 praise", "34", "Praise", 140, {
    bell: ["X...x.x.x.x."], shaker: ["XoxoxoxoxoXo"], deep: ["X..........."], drumLo: ["......x....."], drumHi: ["....x...x.x."], clap: ["....x...x..."] }),
  P("g-gentle44", "Gentle worship", "44", "Worship", 76, {
    shaker: ["XoxoXoxoXoxoXoxo"], deep: ["X.........x....."], drumLo: [".......x........"], drumHi: ["...o..x......ox.", "...o..x....o.ox."], rim: ["....X.......X..."] }),
  P("g-mid44", "Mid-tempo worship", "44", "Worship", 92, {
    shaker: ["XoxoXoxoXoxoXoxo"], deep: ["X.....x...x....."], drumMid: ["...x.......x...."], drumHi: [".....o.x.....oxo"], clap: ["....X.......X..."], bell: ["x.....o.x.....o."] }),
  P("g-slow128", "Slow 12/8 worship", "128", "Worship", 60, {
    shaker: ["XoxXoxXoxXox"], deep: ["X.....x....."], drumLo: [".....x.....o"], drumHi: ["..o.....o.x."], rim: ["...X.....X.."] }),
  P("g-hymn34", "3/4 hymn", "34", "Worship", 88, {
    shaker: ["XoxoxoxoxoXo"], deep: ["X..........."], drumLo: ["...........x", "..........x."], drumHi: ["....x...x...", "....x...x.oo"] }),

  // ---- Drum kit ----
  P("d-ballad", "Ballad beat", "44", "Drum kit", 72, { kick: ["X.........x....."], snare: ["....X.......X..."], hat: ["x.o.x.o.x.o.x.o."] }),
  P("d-pop", "Steady beat", "44", "Drum kit", 96, { kick: ["X.....x.X.x....."], snare: ["....X.......X..."], hat: ["xoxoxoxoxoxoxoxo"] }),
  P("d-gospel", "Gospel clap beat", "44", "Drum kit", 104, { kick: ["X.....x...x.x..."], snare: ["....X.......X..x"], clap: ["....X.......X..."], hat: ["x.x.x.x.x.x.x.xo"] }),
  P("d-half", "Half-time beat", "44", "Drum kit", 80, { kick: ["X.....x...x....."], snare: ["........X......."], hat: ["x.x.x.x.x.x.x.x."], rim: ["..............o."] }),
  P("d-praise", "Up-tempo beat", "44", "Drum kit", 128, { kick: ["X...X...X...X..."], snare: ["....X.......X..."], hat: ["oxXxoxXxoxXxoxXx"], clap: ["....X.......X..."] }),
  P("d-fill", "Beat with fill every 2nd bar", "44", "Drum kit", 100, { kick: ["X.....x.X.x.....", "X.....x.X.x....."], snare: ["....X.......X...", "....X...x.x.XxXX"], hat: ["xoxoxoxoxoxoxoxo", "xoxoxoxoxoxo...."] }),
  P("d-gshuffle", "Gospel shuffle", "128", "Drum kit", 96, { kick: ["X.....x..x.."], snare: ["...X.....X.."], hat: ["x.xx.xx.xx.x"] }),
  P("d-g128slow", "Slow 12/8 beat", "128", "Drum kit", 60, { kick: ["X....xx....."], snare: ["...X.....X.."], hat: ["xoxxoxxoxxox"] }),
  P("d-g128drive", "Driving 12/8 beat", "128", "Drum kit", 126, { kick: ["X..X..X..X.."], snare: ["...X.....X.."], hat: ["xoxxoxxoxxox"] }),
  P("d-waltz", "3/4 beat", "34", "Drum kit", 96, { kick: ["X..........."], snare: ["....x...x..."], hat: ["x.x.x.x.x.x."] }),

  // ---- Extras: one sound to add on top of a groove ----
  P("p-shaker", "Shaker", "44", "Extra", 100, { shaker: ["XxoxXxoxXxoxXxox"] }),
  P("p-claps", "Claps", "44", "Extra", 100, { clap: ["....X.......X..."] }),
  P("p-tamb", "Tambourine", "44", "Extra", 100, { tamb: ["x.x.X.x.x.x.X.x."] }),
  P("p-conga", "Congas", "44", "Extra", 100, { conga: ["x..x..x.x..x..x."] }),
  P("p-cowbell", "Cowbell", "44", "Extra", 100, { cowbell: ["X...x...x...x..."] }),
  P("x-deep44", "Big drum", "44", "Extra", 100, { deep: ["X...X...X...X..."] }),
  P("p-g128shaker", "Shaker", "128", "Extra", 100, { shaker: ["XoxXoxXoxXox"] }),
  P("p-g128clap", "Claps", "128", "Extra", 100, { clap: ["...X.....X.."] }),
  P("p-g128tamb", "Tambourine", "128", "Extra", 100, { tamb: ["X.xX.xX.xX.x"] }),
  P("x-cow128", "Cowbell", "128", "Extra", 100, { cowbell: ["X..x..x..x.."] }),
  P("x-deep128", "Big drum", "128", "Extra", 100, { deep: ["X..X..X..X.."] }),
  P("p-waltzshaker", "Shaker", "34", "Extra", 100, { shaker: ["XoxoxoxoxoXo"] }),
  P("p-waltzclap", "Claps", "34", "Extra", 100, { clap: ["....X...X..."] }),
  P("x-deep34", "Big drum", "34", "Extra", 100, { deep: ["X..........."] }),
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

export const clickHits = (m: Meter): { hits: Hit[]; bars: number } => ({ bars: 1, hits: Array.from({ length: m.beatsPerBar }, (_, i) => ({ kind: i === 0 ? "rim" as const : "hat" as const, start: i, vel: i === 0 ? 1 : 0.6 })) });
