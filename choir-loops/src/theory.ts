// The rhythms (no audio, no DOM) so they can be unit tested. Percussion only: the choir's own band plays the music on top.

import type { KIT } from "./kit";

export type MeterId = "44" | "128";
export interface Meter { id: MeterId; label: string; name: string; beatsPerBar: number; sub: number } // sub = steps per beat
export const METERS: Meter[] = [
  { id: "44", label: "4/4", name: "Steady (4/4)", beatsPerBar: 4, sub: 4 },
  { id: "128", label: "12/8", name: "Gospel swing (12/8)", beatsPerBar: 4, sub: 3 },
];
export const meterOf = (id: MeterId): Meter => METERS.find(m => m.id === id)!;

/**
 * Every sound is a real recorded instrument (src/kit.ts). Percussion only: the church has its own drummer and band, so there is no kick, snare,
 * hi-hat or cymbal here, and nothing that plays a tune. conl/conm/conh are low, middle and high hand drums; deep is the largest one.
 */
export type DrumKind = keyof typeof KIT;
export interface Hit { kind: DrumKind; start: number; vel: number; gain?: number; semis?: number; late?: number } // the last three are only set on matched grooves

/** Patterns: a string per sound per bar. One char per step; '.' rest, 'o' ghost, 'x' normal, 'X' accent. */
export type Category = "Praise" | "Worship" | "Extra" | "Own";
export interface DrumPattern { id: string; name: string; meter: MeterId; category: Category; bpm: number; rows: Partial<Record<DrumKind, string[]>> }
const P = (id: string, name: string, meter: MeterId, category: Category, bpm: number, rows: DrumPattern["rows"]): DrumPattern => ({ id, name, meter, category, bpm, rows });
const CLAVE = "X..x..x...x.x...", BELL7 = "X.x.xx.x.x.x", BELL5 = "X.x.X..x.x..", ROLL = "XoxoXoxoXoxoXoxo", ROLL12 = "XoxXoxXoxXox";
export const DRUM_PATTERNS: DrumPattern[] = [
  // ---- Our own patterns on traditional West African bells ----
  P("p-praise", "Praise loop", "44", "Praise", 141, {
    bellh: [CLAVE], conh: ["X..x..x.x.x.x.X."], clap: ["o..oX.o...o.X.o."], shake: ["x.xx..xox.X.x.X."], deep: ["X.....x.x.....X."], conl: ["..............x.", "..............x.", "..............x.", "..........x.x.x."] }),
  P("p-ariaria2", "Ariaria, fuller", "128", "Praise", 126, {
    bellh: [BELL5], belll: ["...x.....x.."], beads: ["X.xX.xX.xX.x"], clap: ["X..X..X..X.."], deep: ["X....xX....x"], conl: ["...X.....X.."], conm: [".xx...xx....", ".xx...xx..x."], conh: ["....xX....xX", "....xX..xxxX"] }),
  P("p-woro2", "Woro, slower", "128", "Praise", 120, {
    bellh: [BELL7], beads: [ROLL12], clap: ["...X.....X.."], deep: ["X.....x....."], conl: ["X.......x..x", "X.......x.xx"], conh: ["..xx....xx..", "..xx....xxox"], slap: ["......x....."] }),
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
