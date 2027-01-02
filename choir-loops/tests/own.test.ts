import { describe, it, expect } from "vitest";
import { analyse, bpmOf, checkFile, cutLoop, fillBar, MAX_FILE_BYTES, nameFrom, tidy } from "../src/own";

import { changeSpeed } from "../src/stretch";
import { mp3Piece } from "../src/own";
import { quietWav } from "../src/awake";

const sr = 44100;
/** A made-up percussion recording: step = seconds per step, rows of hits [step, pitch, strength], with a little noise and room before the start. */
function play(step: number, steps: number, hits: [number, number, number][], secs: number, lead = 0, noise = 0.004): Float32Array {
  const x = new Float32Array(Math.round(secs * sr)); let s = 5; const rnd = () => (s = (s * 1103515245 + 12345) % 2147483648) / 1073741824 - 1;
  for (let i = 0; i < x.length; i++) x[i] = rnd() * noise;
  for (let r = 0; lead + r * step * steps < secs; r++) for (const [k, f, v] of hits) { const at = Math.round((lead + (r * steps + k) * step) * sr); for (let i = 0; i < 5000 && at + i < x.length; i++) x[at + i] += v * Math.exp(-i / 900) * (Math.sin(2 * Math.PI * f * i / sr) * 0.7 + (i < 200 ? rnd() * 0.4 : 0)); }
  return x;
}
const CLAVE: [number, number, number][] = [[0, 1100, .6], [3, 1100, .5], [6, 1100, .5], [10, 1100, .5], [12, 1100, .5], [0, 120, .7], [8, 140, .5], [5, 320, .3], [15, 330, .25]];
const BELL: [number, number, number][] = [[0, 1000, .6], [2, 1000, .4], [4, 1000, .5], [5, 1000, .3], [7, 1000, .5], [9, 1000, .5], [11, 1000, .4], [0, 120, .6], [6, 150, .4]];

describe("finding the loop in a recording", () => {
  it("finds the speed, feel and repeat in 4/4", () => {
    const st = 60 / 120 / 4, x = play(st, 16, CLAVE, 20, 0.33), f = analyse([x], sr); expect(f.sure).toBe(true); expect(f.meter).toBe("44"); expect(bpmOf(f, sr)).toBeCloseTo(120, 0);
    expect(f.length / f.bars / sr).toBeCloseTo(2, 3); expect(f.start + f.length).toBeLessThanOrEqual(x.length);
    const off = (((f.start / sr - 0.33) % 2) + 2) % 2; expect(Math.min(off, 2 - off)).toBeLessThan(0.02);  // starts on beat 1
  });
  it("finds 12/8", () => { const f = analyse([play(60 / 132 / 3, 12, BELL, 18, 0.2)], sr); expect(f.sure).toBe(true); expect(f.meter).toBe("128"); expect(bpmOf(f, sr)).toBeCloseTo(132, 0); });
  it("keeps a file that is already cut to length whole", () => { const st = 60 / 100 / 4, x = play(st, 16, CLAVE, st * 64), f = analyse([x], sr); expect(f.start).toBe(0); expect(f.length).toBe(x.length); expect(bpmOf(f, sr)).toBeCloseTo(100, 1); });
  it("keeps a one-bar file whole, and trusts the speed in its name", () => { const st = 60 / 96 / 4, x = play(st, 16, CLAVE, st * 16), f = analyse([x], sr, 96); expect(f.sure).toBe(false); expect(f.start).toBe(0); expect(Math.abs(f.length - x.length)).toBeLessThan(20); expect(bpmOf(f, sr)).toBeCloseTo(96, 0); });
  it("copes with noise, silence and very short sounds", () => { for (const x of [new Float32Array(sr * 3), play(.1, 16, [], 5, 0, .3), new Float32Array(sr).fill(.2)]) { const f = tidy(analyse([x], sr), x.length, sr); expect(f.length).toBeGreaterThan(0); expect(f.start + f.length).toBeLessThanOrEqual(x.length); expect(Number.isFinite(bpmOf(f, sr))).toBe(true); } });
});
describe("cutting", () => {
  it("joins smoothly, and moving beat 1 only turns the loop round", () => {
    const x = new Float32Array(sr * 3); for (let i = 0; i < x.length; i++) x[i] = Math.sin(2 * Math.PI * 441 * i / sr) * 0.5; // 100 samples a cycle
    const c = { start: 5000, length: 40030, bars: 1, meter: "44" as const }, o = cutLoop([x], c, sr)[0]; let big = 0; for (let i = 0; i < o.length; i++) big = Math.max(big, Math.abs(o[i] - o[(i + 1) % o.length])); expect(big).toBeLessThan(0.05);
    const t = cutLoop([x], { ...c, turn: 1000 }, sr)[0]; expect(t[0]).toBe(o[1000]); expect(t[t.length - 1]).toBe(o[999]); const b = cutLoop([x], { ...c, turn: -1000 }, sr)[0]; expect(b[1000]).toBe(o[0]);
  });
  it("leaves the sound itself untouched", () => { const x = play(.125, 16, CLAVE, 6), o = cutLoop([x, x], { start: 1000, length: 88200, bars: 1, meter: "44" }, sr); expect(o.length).toBe(2); expect([...o[1].subarray(0, 80000)]).toEqual([...x.subarray(1000, 81000)]); });
});
it("fills a whole bar from a very short loop", () => { const x = play(.07, 16, CLAVE, 1.05), f = analyse([x], sr), r = fillBar([x], f, sr); expect(bpmOf(r.found, sr)).toBeLessThanOrEqual(180); expect(bpmOf(r.found, sr)).toBeGreaterThanOrEqual(40); expect(r.found.length).toBe(r.ch[0].length); });
describe("files", () => {
  it("turns away the wrong files in plain words", () => {
    const f = (name: string, size = 1000, type = "") => checkFile({ name, size, type }); expect(f("a.m4a")).toBeNull(); expect(f("REC.MP3", 5, "audio/mpeg")).toBeNull(); expect(f("voice", 5, "audio/mp4")).toBeNull();
    expect(f("photo.jpg", 5, "image/jpeg")).toMatch(/sound file/); expect(f("a.mp3", 0)).toMatch(/empty/); expect(f("a.wav", MAX_FILE_BYTES + 1)).toMatch(/too big/);
    expect(f("1 Hour Praise Loop.mp3", 58e6)).toBeNull(); expect(f("document", 58e6, "audio/mpeg")).toBeNull(); expect(f("a.mp3", 600 * 1024 * 1024)).toMatch(/too big/);
  });
  it("reads a name and a speed from the file name", () => { expect(nameFrom("Woro_Praise 128bpm.wav")).toEqual({ name: "Woro Praise 128bpm", bpm: 128 }); expect(nameFrom("loop 999 bpm.mp3").bpm).toBeNull(); expect(nameFrom(".mp3").name).toBe("My loop"); });
});
describe("changing the speed", () => {
  it("leaves a recording untouched at its own speed", () => { const x = play(.125, 16, CLAVE, 2); expect(changeSpeed([x], x.length)[0]).toBe(x); });
  it("keeps a pure tone pure, with no clicks at the join", () => {
    const n = 44100, x = Float32Array.from({ length: n }, (_, i) => 0.5 * Math.sin(2 * Math.PI * 3000 * i / n));
    for (const m of [42000, 46200]) { const o = changeSpeed([x], m)[0]; expect(o.length).toBe(m); let e = 0; for (let i = 0; i < m; i++) e = Math.max(e, Math.abs(o[i] - 0.5 * Math.sin(2 * Math.PI * 3000 * i / m))); expect(e).toBeLessThan(0.002); }
  });
});
describe("staying awake", () => { it("the quiet file is a real WAV nobody can hear", () => { const b = quietWav(2, 8000), v = new DataView(b.buffer); expect(String.fromCharCode(...b.subarray(0, 4))).toBe("RIFF"); expect(v.getUint32(40, true)).toBe(b.length - 44); for (let i = 44; i < b.length; i += 2) expect(v.getInt16(i, true)).toBeLessThanOrEqual(1); }); });
describe("a one-hour mp3", () => {
  const frame = (pad: number) => { const f = new Uint8Array(417 + pad); f.set([0xff, 0xfb, 0x90 | pad << 1, 0]); return f; };
  it("gives a piece that starts on a whole block", async () => {
    const parts: Uint8Array<ArrayBuffer>[] = [new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 1, 0]), new Uint8Array(128).fill(0xff)]; for (let i = 0; i < 9000; i++) parts.push(frame(i % 20 ? 1 : 0));
    const p = (await mp3Piece(new Blob(parts), 9000 * 1152 / 44100))!; expect([...p.slice(0, 2)]).toEqual([0xff, 0xfb]); expect(p.length / 16000).toBeGreaterThan(78); expect(p.length / 16000).toBeLessThan(81);
  });
  it("says no to something that only has the name of an mp3", async () => { expect(await mp3Piece(new Blob([new Uint8Array(200000).fill(7)]), 3600)).toBeNull(); });
});
