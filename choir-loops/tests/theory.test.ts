import { describe, it, expect } from "vitest";
import { LOOPS, eventsFor, STARTER_MIXES, loopById } from "../src/loops";
import { METERS, meterOf, voiceChord, bassNote, chordPitchClasses, PROGRESSIONS, DRUM_PATTERNS, WARMUPS, drumHits } from "../src/theory";
import { barSeconds, nextBar, loopOffset, regridStart, clampBpm, transposeRoot } from "../src/grid";

describe("library", () => {
  it("has lots of loops with unique ids", () => {
    expect(LOOPS.length).toBeGreaterThan(200);
    expect(new Set(LOOPS.map(l => l.id)).size).toBe(LOOPS.length);
  });
  it("covers every category and every meter", () => {
    for (const cat of ["Keys", "Organ", "Pads & Voices", "Guitar", "Bass", "Drums", "Percussion", "Warm-ups", "Click"]) expect(LOOPS.some(l => l.category === cat), cat).toBe(true);
    for (const m of METERS) expect(LOOPS.filter(l => l.meter === m.id && l.kind === "drums").length, m.label).toBeGreaterThan(2);
  });
  it("every loop has events inside its own length, in every key", () => {
    for (const l of LOOPS.filter(x => x.kind !== "audio")) for (const root of [0, 5, 7, 9, 11]) {
      const e = eventsFor(l, root), beats = l.bars * meterOf(l.meter).beatsPerBar;
      expect(e.beats).toBe(beats);
      expect(e.notes.length + e.hits.length, l.id).toBeGreaterThan(0);
      for (const n of e.notes) { expect(n.start, l.id).toBeGreaterThanOrEqual(0); expect(n.start, l.id).toBeLessThan(beats); expect(n.dur).toBeGreaterThan(0); expect(n.midi).toBeGreaterThanOrEqual(24); expect(n.midi).toBeLessThanOrEqual(96); expect(n.vel).toBeGreaterThan(0); expect(n.vel).toBeLessThanOrEqual(1); }
      for (const h of e.hits) { expect(h.start, l.id).toBeGreaterThanOrEqual(0); expect(h.start, l.id).toBeLessThan(beats); }
    }
  });
  it("warm-ups fill their bars exactly", () => {
    for (const w of WARMUPS) expect(w.notes.reduce((a, n) => a + n.dur, 0), w.id).toBe(w.bars * 4);
  });
  it("drum rows have the right number of steps per bar", () => {
    for (const d of DRUM_PATTERNS) { const m = meterOf(d.meter), steps = m.beatsPerBar * m.sub; for (const rows of Object.values(d.rows)) for (const r of rows!) expect(r.length, `${d.id}`).toBe(steps); expect(drumHits(d).hits.length).toBeGreaterThan(0); }
  });
  it("chords are in the chosen key and the bass plays the root", () => {
    const g = PROGRESSIONS.find(p => p.id === "worship")!; // G = 7
    const names = g.chords.map(ch => chordPitchClasses(7, ch));
    expect(names[0]).toEqual([7, 11, 2]); expect(names[1]).toEqual([2, 6, 9]); expect(names[2]).toEqual([4, 7, 11]); expect(names[3]).toEqual([0, 4, 7]);
    for (const ch of g.chords) { const v = voiceChord(7, ch); expect(Math.min(...v)).toBeGreaterThanOrEqual(43); expect(Math.max(...v)).toBeLessThanOrEqual(70); expect(bassNote(7, ch) % 12).toBe((7 + ch.semi) % 12); }
  });
  it("starter mixes only use loops that exist in that meter", () => {
    for (const s of STARTER_MIXES) for (const id of s.loops) { const l = loopById(id); expect(l, id).toBeDefined(); expect(l!.meter, id).toBe(s.meter); }
  });
});

describe("bar grid", () => {
  it("bar length", () => { expect(barSeconds(120, 4)).toBe(2); expect(barSeconds(60, 3)).toBe(3); });
  it("next bar boundary", () => {
    expect(nextBar(10, 2, 10, 0).barIndex).toBe(0); expect(nextBar(10, 2, 10.5, 0).time).toBeCloseTo(12); expect(nextBar(10, 2, 13.99, 0).barIndex).toBe(2); expect(nextBar(10, 2, 4, 0).barIndex).toBe(0);
    expect(nextBar(10, 2, 10).barIndex).toBe(1); // a loop asked for right on the beat waits one bar rather than clip its start
  });
  it("loops of different lengths stay in phase", () => {
    expect(loopOffset(0, 4, 2)).toBe(0); expect(loopOffset(5, 4, 2)).toBe(2); expect(loopOffset(7, 4, 2)).toBe(6); expect(loopOffset(6, 1, 2)).toBe(0); expect(loopOffset(3, 2, 2)).toBe(2);
  });
  it("tempo change keeps the musical position", () => {
    const newStart = regridStart(100, 2.5, 3); expect((100 - newStart) / 3).toBeCloseTo(2.5);
  });
  it("limits and transposing", () => { expect(clampBpm(10)).toBe(40); expect(clampBpm(999)).toBe(160); expect(clampBpm(72.4)).toBe(72); expect(transposeRoot(11, 2)).toBe(1); expect(transposeRoot(0, -1)).toBe(11); });
});

import { stretchLoop } from "../src/stretch";
describe("Ariaria praise", () => {
  it("bell plays the fume-fume pattern 2-2-3-2-3 once per 12/8 bar", () => {
    const l = loopById("p-ariaria")!; expect(l.meter).toBe("128"); expect(l.name).toBe("Nigeria Ariaria praise");
    const bell = eventsFor(l, 0).hits.filter(h => h.kind === "bell").map(h => h.start);
    expect(bell).toEqual([0, 2 / 3, 4 / 3, 7 / 3, 3]);
  });
  it("recorded loops are whole bars at a sensible tempo, and name a file in public/loops", () => {
    const recs = LOOPS.filter(l => l.kind === "audio"); expect(recs.map(r => r.id).sort()).toEqual(["a-ariaria", "a-worship44", "a-woro"].sort());
    for (const r of recs) { expect(Number.isInteger(r.bars)).toBe(true); expect(r.asset!.bpm).toBeGreaterThan(40); expect(r.asset!.bpm).toBeLessThan(161); expect(r.asset!.file).toMatch(/^loops\/[a-z0-9-]+\.wav$/); }
  });
});
describe("time-stretch", () => {
  const sr = 44100, tone = (n: number) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = Math.sin(2 * Math.PI * 441 * i / sr); return a; };
  const zc = (a: Float32Array) => { let z = 0; for (let i = 1; i < a.length; i++) if (a[i - 1] < 0 && a[i] >= 0) z++; return z; };
  it("gives exactly the requested length and keeps the pitch", () => {
    const src = [tone(sr * 2)];
    for (const ratio of [0.8, 1.25, 1.6]) {
      const n = Math.round(sr * 2 * ratio), out = stretchLoop(src, n, sr)[0];
      expect(out.length).toBe(n);
      const hz = zc(out) / (n / sr); expect(hz).toBeGreaterThan(436); expect(hz).toBeLessThan(446);
      let pk = 0; for (const v of out) pk = Math.max(pk, Math.abs(v)); expect(pk).toBeLessThan(1.2); expect(pk).toBeGreaterThan(0.8);
    }
  });
  it("leaves a loop alone when the speed is unchanged", () => { const s = tone(10000); expect(stretchLoop([s], 10000, sr)[0]).toEqual(s); });
});
