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
    for (const l of LOOPS) for (const root of [0, 5, 7, 9, 11]) {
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
