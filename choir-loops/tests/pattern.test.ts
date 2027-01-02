import { describe, expect, it } from "vitest";
import { addHit, beatsOf, blank, due, oneHit, placed, readPattern, setBars, tapDelay } from "../src/pattern";

const P = (o = {}) => ({ ...blank(), ...o });
describe("playing on the pads", () => {
  it("leaves taps alone, pulls them halfway, or puts them on the step", () => {
    expect(placed(P({ tidy: 0 }), 1.1)).toBeCloseTo(1.1); expect(placed(P({ tidy: 0.5 }), 1.06)).toBeCloseTo(1.03); expect(placed(P({ tidy: 1 }), 1.1)).toBeCloseTo(1);
    expect(placed(P({ tidy: 1, meter: "128" }), 1.3)).toBeCloseTo(4 / 3);
  });
  it("counts a tap just before the end as beat 1", () => { expect(placed(P({ tidy: 1 }), 7.95)).toBe(0); expect(addHit(P(), "clap", -0.03, 1).hits[0].t).toBeCloseTo(7.97); });
  it("replaces a double tap, also across the join, but keeps other sounds", () => {
    let p = addHit(P({ tidy: 1 }), "clap", 2, 0.5); p = addHit(p, "clap", 10.02, 1); expect(p.hits).toHaveLength(1); expect(p.hits[0].v).toBe(1);
    p = addHit(addHit(p, "clap", 0.02, 1), "clap", 7.98, 1); expect(p.hits).toHaveLength(2); expect(addHit(p, "cow", 2, 1).hits).toHaveLength(3);
  });
  it("doesn't play a new tap twice in the same round, then plays it every round", () => {
    const p = addHit(P({ tidy: 1 }), "clap", 9.95, 1);                       // tapped a touch early, so its step is still to come
    expect(due(p, 9.96, 12)).toEqual([]); expect(due(p, 17.5, 18.5).map(h => h.beat)).toEqual([18]); expect(due(p, 18.5, 34.5).map(h => h.beat)).toEqual([26, 34]);
  });
  it("never misses or repeats a hit, however the time is sliced", () => {
    let p = P({ tidy: 0.5 }); for (let i = 0; i < 16; i++) p = addHit(p, "shake", i * 0.5 + 0.03, 0.6); p = { ...p, hits: p.hits.map(h => ({ ...h, from: undefined })) };
    let n = 0, a = -4; while (a < 80) { const b = Math.min(80, a + 0.01 + ((a * 7919) % 1 + 1) % 1 * 0.3); n += due(p, a, b).length; a = b; } expect(n).toBe(160);
  });
  it("is silent when muted and during the count-in", () => { const p = addHit(P(), "cow", 1, 1); p.hits[0].from = undefined; expect(due(p, -4, 0)).toEqual([]); expect(due({ ...p, mute: ["cow"] }, 0, 8)).toEqual([]); });
  it("repeats when made longer and keeps the start when made shorter", () => {
    let p = addHit(addHit(addHit(P(), "clap", 1, 1), "clap", 5, 1), "deep", 7.97, 1); const long = setBars(p, 4);
    expect(long.hits.map(h => h.t).sort((a, b) => a - b).map(t => Math.round(t * 100) / 100)).toEqual([1, 5, 7.97, 9, 13, 15.97]);
    p = setBars(long, 1); expect(p.hits.map(h => Math.round(h.t * 100) / 100).sort()).toEqual([1, 3.97]); expect(p.hits.every(h => h.t < beatsOf(p))).toBe(true);
  });
});
describe("reading a saved one", () => {
  it("round-trips, and drops anything it doesn't know", () => {
    const p = addHit(P(), "my2", 1, 0.5), back = readPattern(JSON.parse(JSON.stringify(p)))!; expect(back.hits).toEqual([{ s: "my2", t: 1, v: 0.5 }]);
    expect(readPattern({ ...p, hits: [{ s: "constructor", t: 1, v: 1 }, { s: "clap", t: 99, v: 1 }, null, { s: "clap", t: 1, v: 1 }] })!.hits).toHaveLength(1);
    for (const bad of [null, 5, {}, { ...p, bars: 3 }, { ...p, bpm: "fast" }, { ...p, meter: "x" }, { ...p, hits: 1 }]) expect(readPattern(bad)).toBeNull();
  });
});
describe("the tablet's delay", () => {
  it("is measured from uneven taps", () => { const t = [0.1, 0.12, 0.08, 0.11, 0.09, 0.1].map((d, i) => i * 0.6 + d); expect(tapDelay(t, 0.6)).toBeCloseTo(0.1, 2); expect(tapDelay(t.map(x => x - 0.11), 0.6)).toBeCloseTo(-0.01, 2); });
  it("is not guessed from taps all over the place", () => { expect(tapDelay([0, 0.7, 1.5, 1.9, 2.7, 3.2, 3.9], 0.6)).toBeNull(); expect(tapDelay([0.1, 0.7], 0.6)).toBeNull(); });
});
describe("a sound of your own", () => {
  it("starts at the hit and loses the silence around it", () => {
    const x = new Float32Array(44100 * 3); for (let i = 0; i < 4000; i++) x[50000 + i] = 0.3 * Math.sin(i / 5) * Math.exp(-i / 700); const [h] = oneHit([x], 44100)!;
    expect(h.length).toBeLessThan(5000); expect(Math.max(...h.map(Math.abs))).toBeGreaterThan(0.6); expect(h.slice(0, 200).some(v => Math.abs(v) > 0.05)).toBe(true); expect(oneHit([new Float32Array(1000)], 44100)).toBeNull();
  });
});
