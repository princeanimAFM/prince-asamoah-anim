// The rhythms (no audio, no DOM) so they can be unit tested. Percussion only: the choir's own band plays the music on top.

import type { KIT } from "./kit";

export type MeterId = "44" | "128" | "34";
export interface Meter { id: MeterId; label: string; name: string; beatsPerBar: number; sub: number } // sub = steps per beat
export const METERS: Meter[] = [
  { id: "44", label: "4/4", name: "Steady (4/4)", beatsPerBar: 4, sub: 4 },
  { id: "128", label: "12/8", name: "Gospel swing (12/8)", beatsPerBar: 4, sub: 3 },
  { id: "34", label: "3/4", name: "Waltz (3/4)", beatsPerBar: 3, sub: 4 },
];
export const meterOf = (id: MeterId): Meter => METERS.find(m => m.id === id)!;

/**
 * Every sound is a real recorded instrument (src/kit.ts). Percussion only: the church has its own drummer and band, so there is no kick, snare,
 * hi-hat or cymbal here, and nothing that plays a tune. conl/conm/conh are low, middle and high hand drums; deep is the largest one.
 */
export type DrumKind = keyof typeof KIT;
export interface Hit { kind: DrumKind; start: number; vel: number }

/** Patterns: a string per sound per bar. One char per step; '.' rest, 'o' ghost, 'x' normal, 'X' accent. */
export type Category = "Praise" | "Worship" | "Extra";
export interface DrumPattern { id: string; name: string; meter: MeterId; category: Category; bpm: number; rows: Partial<Record<DrumKind, string[]>> }
const P = (id: string, name: string, meter: MeterId, category: Category, bpm: number, rows: DrumPattern["rows"]): DrumPattern => ({ id, name, meter, category, bpm, rows });
const CLAVE = "X..x..x...x.x...", BELL7 = "X.x.xx.x.x.x", BELL5 = "X.x.X..x.x..", ROLL = "XoxoXoxoXoxoXoxo", ROLL12 = "XoxXoxXoxXox";
export const DRUM_PATTERNS: DrumPattern[] = [
  // ---- Praise, 4/4 ----
  P("p-praise", "Praise loop", "44", "Praise", 141, {
    bellh: [CLAVE], conh: ["X..x..x.x.x.x.X."], clap: ["o..oX.o...o.X.o."], shake: ["x.xx..xox.X.x.X."], deep: ["X.....x.x.....X."], conl: ["..............x.", "..............x.", "..............x.", "..........x.x.x."] }),
  P("p-praise2", "Praise loop, fuller", "44", "Praise", 136, {
    bellh: [CLAVE], beads: [ROLL], clap: ["....X.......X..."], deep: ["X.....x.X.....x."], conl: ["...x......x....."], conh: ["..xx..X...xx..X.", "..xx..X...xx.xX."], slap: ["....x.......x...", "....x.......x..x"], bongh: ["......o.o.....o.", "............oxox"] }),
  P("p-highlife", "Highlife bell", "44", "Praise", 118, {
    clap: ["....X.......X..."], bellh: ["X...x.x...x.x..."], belll: ["..x.....x.x...x."], shake: ["XoxoXoxoXoxoXoxo"], clave: ["x..x..x...x.x..."], deep: ["X.......X.....x."], conl: ["......x.......x."], conh: ["..x.xx....x.xx..", "..x.xx..x.x.xx.x"] }),
  P("p-clave", "Hand drums and bell", "44", "Praise", 112, {
    clap: ["....X.......X..."], bellh: [CLAVE], belll: ["........x......."], shake: [ROLL], deep: ["X.......X......."], conl: ["......x.......x.", "......x...x...x."], conh: ["x..xx...x..xx..o"], conm: ["..o...o...o...o."] }),
  P("p-dance", "Thanksgiving dance", "44", "Praise", 128, {
    cow: ["X.x.x.x.X.x.x.x."], beads: [ROLL], clap: ["....X.......X..."], deep: ["X..x....X..x...."], conl: ["......x.......xx"], conm: ["..x...x...x...x."], conh: ["x...xx..x...xx..", "x...xx..x.x.xxxx"] }),
  P("p-jump", "Jumping praise", "44", "Praise", 132, {
    bellh: ["X.xx.xx.X.xx.xx."], shake: ["x.Xxx.Xxx.Xxx.Xx"], clap: ["X...X...X...X..."], deep: ["X..x..x.X..x..x."], conh: ["..x...x...x...xx"], slap: ["....x.......x..."], bongh: ["......xx......xx", "......xx..xxxxxx"] }),
  P("p-bongo", "Bongos and claves", "44", "Praise", 116, {
    clave: ["X..X...X..X.X..."], bongh: ["XoxoXox.XoxoXox."], bongl: [".......X.......X"], beads: ["X.xxX.xxX.xxX.xx"], conl: ["..........x...xx"], conh: ["....x.......x..."] }),
  P("p-conga", "Congas rolling", "44", "Praise", 104, {
    clap: ["....X.......X.X."], conl: ["..........x...xx"], conm: ["o.....o.o......."], conh: ["..x....x..x....x"], slap: ["....X.......X..."], cow: ["X...x...X...x..."], shake: [ROLL], clave: ["X..X...X..X.X..."] }),
  P("p-claps", "Claps and shaker", "44", "Praise", 124, {
    clap: ["X..x..x...X.X...", "X..x..x...X.X.x."], shake: [ROLL], tamb: ["....X.......X..."], deep: ["X.......x......."] }),
  P("p-offbeat", "Offbeat bell", "44", "Praise", 126, {
    bellh: ["..X...X...X...X."], belll: ["x...x...x...x..."], beads: [ROLL], clap: ["....X.......X..."], deep: ["X.....x...x....."], conm: ["..xx..x...xx..x."], conh: [".......x.....x.x", ".......x...x.xxx"] }),
  // ---- Praise, 12/8, on traditional West African bells. Ariaria rides the five-stroke bell; woro shares its seven-stroke bell with many dances. ----
  P("p-ariaria", "Ariaria praise", "128", "Praise", 124, {
    bellh: [BELL5], shake: [ROLL12], clap: ["...X.....X.."], deep: ["X.....x....."], conl: ["...X........", "...X........", "...X........", "...X.....x.x"],
    conm: ["oo...xX.....", ".o...xX.o...", "oo...xX.....", ".o...xX.xx.."], conh: ["....oo.x...x", "..o.oo.X....", "....oo.x...x", "..o.ox.X...."] }),
  P("p-ariaria2", "Ariaria, fuller", "128", "Praise", 126, {
    bellh: [BELL5], belll: ["...x.....x.."], beads: ["X.xX.xX.xX.x"], clap: ["X..X..X..X.."], deep: ["X....xX....x"], conl: ["...X.....X.."], conm: [".xx...xx....", ".xx...xx..x."], conh: ["....xX....xX", "....xX..xxxX"] }),
  P("p-woro", "Woro praise", "128", "Praise", 148, {
    bellh: ["x.X.xX.x.X.x"], shake: [ROLL12], clap: ["...X.....X.."], deep: ["X.....X.....", "X.....X....x"], conl: [".....x......", ".....x.....X"],
    conm: ["...Xx.......", "...xxo......", "...Xx.......", "...xx...o.o."], conh: ["..o...x...X.", "......x..ox.", "..o...x...X.", "......x.xxX."] }),
  P("p-woro2", "Woro, slower", "128", "Praise", 120, {
    bellh: [BELL7], beads: [ROLL12], clap: ["...X.....X.."], deep: ["X.....x....."], conl: ["X.......x..x", "X.......x.xx"], conh: ["..xx....xx..", "..xx....xxox"], slap: ["......x....."] }),
  P("p-bell128", "12/8 bell praise", "128", "Praise", 112, {
    bellh: [BELL7], shake: ["X.xX.xX.xX.x"], clap: ["...X.....X.."], deep: ["X....xX....."], conl: ["X.....x..x.."], conh: ["..xx....xx.o"] }),
  P("p-shuffle", "Shaker shuffle", "128", "Praise", 108, {
    shake: ["X.xX.xX.xX.x"], tamb: ["...X.....X.."], clap: ["...X.....X.."], deep: ["X.....X....."], conl: ["..x.....x..."], conh: ["x..x.xx..x.x"] }),
  // ---- Worship: softer and with more space ----
  P("p-worship44", "Worship groove", "44", "Worship", 70, {
    shake: [ROLL], wood: ["....x.......x...", "....x.......x..o"], deep: ["X.....x...x....."], conl: ["...x..x.....o...", "...x..x....xx..."], conm: ["....o..x........", "....o..x.....ox."], conh: [".........xo...o.", ".........xo....."] }),
  P("p-soft", "Soft shaker and hand drum", "44", "Worship", 66, { shake: ["xoxoxoxoxoxoxoxo"], deep: ["x.........x....."], conh: ["....o..o....o...", "....o..o....o.oo"] }),
  P("p-walk", "Gentle walk", "44", "Worship", 84, { beads: ["x.xox.xox.xox.xo"], conl: ["X.......x.x....."], conh: ["....x.......x..o", "....x....o..x.oo"], tamb: ["....o.......o..."] }),
  P("p-rise", "Worship rising", "44", "Worship", 76, { shake: [ROLL], deep: ["X..x....x.x....."], conl: ["......x.......xx"], conh: ["..o.x..o..o.x..o"], clap: ["....X.......X..."], tamb: ["x.x.X.x.x.x.X.x."] }),
  P("p-bells", "Quiet claves", "44", "Worship", 90, { clave: ["x..x..x...x.x..."], shake: ["xoxoxoxoxoxoxoxo"], deep: ["x.......x......."], conm: ["......o...o...o."] }),
  P("p-slow128", "Slow 12/8 worship", "128", "Worship", 56, {
    shake: [ROLL12], wood: ["...x.....x.."], deep: ["X....xX.....", "X....xX....x"], conl: ["X.......x...", "X.......x..x"], conh: ["..o.x...o.xo", "..o.x...oxxo"], tamb: ["...o.....o.."] }),
  P("p-soft128", "Soft 12/8", "128", "Worship", 66, { beads: ["x.ox.ox.ox.o"], deep: ["x.....x....."], conh: ["...o.o...o.o", "...o.o...ooo"] }),
  P("p-hand34", "Hand drums in three", "34", "Worship", 88, {
    shake: ["XoxoXoxoXoxo"], deep: ["X..........."], conl: ["X.....x....."], conm: ["....x...x...", "....x...x.xo"], conh: ["...o..x...o."], tamb: ["....o...o..."] }),
  P("p-praise34", "Lively three", "34", "Praise", 138, { bellh: ["X...x.x.x..."], beads: ["X.x.X.x.X.x."], clap: ["....X...X..."], deep: ["X..........."], conh: ["..x...xx..x.", "..x...xx.xxx"] }),
  // ---- Extras: one sound to add on top ----
  P("p-shaker", "Shaker", "44", "Extra", 100, { shake: [ROLL] }),
  P("x-beads", "Beaded shaker", "44", "Extra", 100, { beads: ["X.xxX.xxX.xxX.xx"] }),
  P("x-claps", "Claps", "44", "Extra", 100, { clap: ["....X.......X..."] }),
  P("p-tamb", "Tambourine", "44", "Extra", 100, { tamb: ["x.x.X.x.x.x.X.x."] }),
  P("p-bell44", "Bell", "44", "Extra", 100, { bellh: [CLAVE] }),
  P("x-conga", "Hand drums", "44", "Extra", 100, { conh: ["x..x....x..x...."], conl: ["......x.......x."] }),
  P("x-bongo", "Bongos", "44", "Extra", 100, { bongh: ["XoxoXox.XoxoXox."], bongl: [".......x.......x"] }),
  P("p-cowbell", "Cowbell", "44", "Extra", 100, { cow: ["X...x...x...x..."] }),
  P("p-g128shaker", "Shaker", "128", "Extra", 100, { shake: [ROLL12] }),
  P("p-g128clap", "Claps", "128", "Extra", 100, { clap: ["...X.....X.."] }),
  P("p-g128tamb", "Tambourine", "128", "Extra", 100, { tamb: ["X.xX.xX.xX.x"] }),
  P("x-bell128", "Bell", "128", "Extra", 100, { bellh: [BELL7] }),
  P("x-cow128", "Cowbell", "128", "Extra", 100, { cow: ["X..x..x..x.."] }),
  P("x-conga128", "Hand drums", "128", "Extra", 100, { conh: ["..xx....xx.."], conl: ["X.....x....."] }),
  P("p-waltzshaker", "Shaker", "34", "Extra", 100, { shake: ["XoxoXoxoXoxo"] }),
  P("p-waltzclap", "Claps", "34", "Extra", 100, { clap: ["....X...X..."] }),
  P("x-tamb34", "Tambourine", "34", "Extra", 100, { tamb: ["X.x.x.x.x.x."] }),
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

export const clickHits = (m: Meter): { hits: Hit[]; bars: number } => ({ bars: 1, hits: Array.from({ length: m.beatsPerBar }, (_, i) => ({ kind: i === 0 ? "clave" as const : "wood" as const, start: i, vel: i === 0 ? 1 : 0.6 })) });
