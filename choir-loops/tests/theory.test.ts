import { describe, it, expect } from "vitest";
import { LOOPS, eventsFor, loopById } from "../src/loops";
import { existsSync } from "node:fs";
import { KIT } from "../src/kit";
import { MATCHED } from "../src/matched";
import { CREDITS } from "../src/credits";
import { METERS, meterOf, DRUM_PATTERNS, drumHits } from "../src/theory";
import { barSeconds, nextBar, loopOffset, regridStart, clampBpm, playback } from "../src/grid";
import { stretchLoop, stretchDrums, findHits } from "../src/stretch";

const steps = (id: string, kind: string) => { const p = DRUM_PATTERNS.find(x => x.id === id)!, m = meterOf(p.meter); return drumHits(p).hits.filter(h => h.kind === kind && h.start < m.beatsPerBar).map(h => Math.round(h.start * m.sub)); };

describe("library", () => {
  it("is percussion only, with unique ids", () => {
    expect(new Set(LOOPS.map(l => l.id)).size).toBe(LOOPS.length);
    expect([...new Set(LOOPS.map(l => l.category))].sort()).toEqual(["Extra", "Praise", "Worship"]);
    for (const l of LOOPS) expect(l.name, l.id).not.toMatch(/piano|organ|guitar|bass|strings|choir/i);
    for (const k of Object.keys(KIT)) expect(k).not.toMatch(/kick|snare|hat|^hh|tom|crash|ride|cymbal/i); // the church has its own drummer
  });
  it("has praise and extras for every feel", () => { for (const m of METERS) for (const c of ["Praise", "Extra"]) expect(LOOPS.some(l => l.meter === m.id && l.category === c), `${m.label} ${c}`).toBe(true); });
  it("every groove has at least three sounds, so none is thin", () => { for (const p of DRUM_PATTERNS.filter(p => p.category !== "Extra")) expect(Object.keys(p.rows).length, p.id).toBeGreaterThanOrEqual(3); });
  it("every loop's hits are inside its length and its speed is allowed", () => {
    for (const l of LOOPS) {
      const e = eventsFor(l); expect(e.beats).toBe(l.bars * meterOf(l.meter).beatsPerBar); expect(clampBpm(l.bpm)).toBe(l.bpm);
      expect(e.hits.length, l.id).toBeGreaterThan(0);
      for (const h of e.hits) { expect(h.start).toBeGreaterThanOrEqual(0); expect(h.start).toBeLessThan(e.beats); }
    }
  });
  it("rows have the right number of steps per bar", () => {
    for (const d of DRUM_PATTERNS) for (const rows of Object.values(d.rows)) { expect([1, 2, 4]).toContain(rows!.length); for (const r of rows!) { expect(r.length, d.id).toBe(meterOf(d.meter).beatsPerBar * meterOf(d.meter).sub); expect(r).toMatch(/^[.oxX]+$/); } }
  });
  it("sound files exist, and every one is credited", () => {
    for (const f of ["sounds/percussion.flac"]) expect(existsSync(`public/${f}`), f).toBe(true);
    expect(CREDITS.length).toBe(1); for (const c of CREDITS) { expect(c.url).toMatch(/^https:/); expect(c.licenceUrl).toMatch(/^https:\/\/creativecommons\.org\//); }
  });
  it("every sound has soft to loud recordings", () => { for (const [k, v] of Object.entries(KIT)) for (const g of v.layers) { expect(g.length, k).toBeGreaterThan(0); for (const [at, n] of g) { expect(at).toBeGreaterThanOrEqual(0); expect(n).toBeGreaterThan(1000); } } });
});
describe("matched grooves", () => {
  it("every part has one strength per step, small timing shifts and gentle retuning", () => {
    for (const g of MATCHED) {
      const m = meterOf(g.meter), n = g.bars * m.beatsPerBar * m.sub; expect(g.push.length).toBe(n); for (const p of g.push) expect(Math.abs(p)).toBeLessThanOrEqual(20);
      expect(loopById(g.id)!.bars % g.bars).toBe(0); expect(g.parts.length).toBeGreaterThanOrEqual(5);
      for (const p of g.parts) { expect(KIT[p.kind]).toBeDefined(); expect(p.hits.length).toBe(n); expect(Math.max(...p.hits)).toBe(99); expect(Math.abs(p.semis)).toBeLessThanOrEqual(7); }
    }
  });
});
describe("claps", () => { it("most praise loops have strong claps", () => { const praise = DRUM_PATTERNS.filter(p => p.category === "Praise"); expect(praise.filter(p => p.rows.clap?.some(r => r.includes("X"))).length).toBeGreaterThanOrEqual(praise.length - 1); }); });
describe("traditional bell patterns", () => {
  it("praise loop: 3-3-4-2-4 clave bell at 141", () => { expect(steps("p-praise", "bellh")).toEqual([0, 3, 6, 10, 12]); expect(loopById("p-praise")!.bpm).toBe(141); });
  it("Ariaria: 2-2-3-2-3 bell", () => { expect(steps("p-ariaria2", "bellh")).toEqual([0, 2, 4, 7, 9]); expect(loopById("p-ariaria2")!.bpm).toBe(126); });
  it("woro: seven-stroke 12/8 bell at 120", () => { expect(steps("p-woro2", "bellh")).toEqual([0, 2, 4, 5, 7, 9, 11]); expect(loopById("p-woro2")!.bpm).toBe(120); });
});
describe("bar grid", () => {
  it("bar length", () => { expect(barSeconds(120, 4)).toBe(2); expect(barSeconds(60, 3)).toBe(3); });
  it("next bar boundary", () => {
    expect(nextBar(10, 2, 10, 0).barIndex).toBe(0); expect(nextBar(10, 2, 10.5, 0).time).toBeCloseTo(12); expect(nextBar(10, 2, 13.99, 0).barIndex).toBe(2); expect(nextBar(10, 2, 4, 0).barIndex).toBe(0);
    expect(nextBar(10, 2, 10).barIndex).toBe(1); // a loop asked for right on the beat waits one bar rather than clip its start
  });
  it("loops of different lengths stay in phase", () => { expect(loopOffset(0, 4, 2)).toBe(0); expect(loopOffset(5, 4, 2)).toBe(2); expect(loopOffset(7, 4, 2)).toBe(6); expect(loopOffset(6, 1, 2)).toBe(0); expect(loopOffset(3, 2, 2)).toBe(2); });
  it("tempo change keeps the musical position", () => { expect((100 - regridStart(100, 2.5, 3)) / 3).toBeCloseTo(2.5); });
  it("speed limits", () => { expect(clampBpm(10)).toBe(40); expect(clampBpm(999)).toBe(180); expect(clampBpm(72.4)).toBe(72); });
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

describe("drum time-stretch", () => {
  const sr = 44100, every = 11025, n = 8, src = new Float32Array(every * n);
  for (let k = 0; k < n; k++) for (let i = 0; i < 6000; i++) src[k * every + 2000 + i] = Math.sin(i * 0.19) * Math.exp(-i / 900) * 0.8;
  it("finds every hit", () => { expect(findHits([src], sr).length).toBe(n); });
  it("keeps hits on time and at full strength, slower and faster", () => {
    for (const r of [1 / 0.7, 1 / 0.88, 1 / 1.1, 1 / 1.3]) {
      const len = Math.round(src.length * r), out = stretchDrums([src], len, sr)[0]; expect(out.length).toBe(len);
      for (let k = 0; k < n; k++) {
        const at = Math.round((k * every + 2000) * r); let first = -1, peak = 0;
        for (let i = at - 900; i < at + 900; i++) { const a = Math.abs(out[i]); peak = Math.max(peak, a); if (first < 0 && a > 0.3) first = i; }
        expect(Math.abs(first - at)).toBeLessThan(sr * 0.003); expect(peak).toBeGreaterThan(0.7); expect(peak).toBeLessThan(0.9);
      }
    }
  });
});
describe("playback speed", () => { it("compares with the original", () => { expect(playback(130, 130)).toBe("1.00×"); expect(playback(124, 130)).toBe("0.95×"); expect(playback(143, 130)).toBe("1.10×"); }); });
