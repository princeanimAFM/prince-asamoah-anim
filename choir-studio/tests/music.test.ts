import { describe, it, expect } from "vitest";
import { noteToMidi, midiToFreq, parseMelody, parseChord, chordAt, voiceChord, RANGES, wrapPosition, effectiveGains, practiceMix, beatsToSeconds, formatTime } from "../src/music";
import { BUILTIN_SONGS } from "../src/songs";

describe("notes", () => {
  it("maps note names to midi", () => {
    expect(noteToMidi("C4")).toBe(60); expect(noteToMidi("A4")).toBe(69); expect(noteToMidi("F#3")).toBe(54); expect(noteToMidi("Bb4")).toBe(70);
  });
  it("rejects junk", () => { expect(() => noteToMidi("H9")).toThrow(); expect(() => parseMelody("C4:0")).toThrow(); });
  it("A4 is 440 Hz", () => { expect(midiToFreq(69)).toBeCloseTo(440); expect(midiToFreq(81)).toBeCloseTo(880); });
  it("parses chords", () => {
    expect(parseChord("C").tones).toEqual([0, 4, 7]); expect(parseChord("Em").tones).toEqual([4, 7, 11]); expect(parseChord("G7").tones).toEqual([7, 11, 2, 5]);
    expect(() => parseChord("X")).toThrow();
  });
});

describe("built-in songs are well formed", () => {
  for (const s of BUILTIN_SONGS) {
    it(`${s.title}: every bar has the right number of beats and a chord`, () => {
      if (s.melody) {
        const m = parseMelody(s.melody);
        expect(m.barBeats.length).toBe(s.chords.length);
        m.barBeats.forEach((b, i) => expect(b, `bar ${i + 1}`).toBe(s.beatsPerBar));
      }
      s.chords.forEach(c => c.forEach(parseChord));
      const total = s.chords.length;
      for (const sec of s.sections) { expect(sec.startBar + sec.bars).toBeLessThanOrEqual(total); expect(sec.bars).toBeGreaterThan(0); }
    });
    it(`${s.title}: guide voices stay in range and in order`, () => {
      const notes = s.melody ? parseMelody(s.melody).notes.filter(n => n.midi) : [];
      for (const n of notes) {
        const chord = parseChord(chordAt(s.chords, s.beatsPerBar, n.start));
        const v = voiceChord(chord, n.midi);
        expect(v.S % 12).toBe(n.midi % 12);
        expect(v.S).toBeGreaterThan(v.A); expect(v.A).toBeGreaterThan(v.T); expect(v.T).toBeGreaterThan(v.B);
        for (const p of ["A", "T", "B"] as const) { expect(v[p]).toBeGreaterThanOrEqual(RANGES[p][0] - 4); expect(v[p]).toBeLessThanOrEqual(RANGES[p][1]); }
        expect(chord.tones).toContain(v.A % 12); expect(chord.tones).toContain(v.T % 12); expect(v.B % 12).toBe(chord.root);
      }
    });
  }
});

describe("chordAt", () => {
  it("splits a bar evenly between chords", () => {
    const c = [["C", "G"], ["F"]];
    expect(chordAt(c, 4, 0)).toBe("C"); expect(chordAt(c, 4, 1.9)).toBe("C"); expect(chordAt(c, 4, 2)).toBe("G"); expect(chordAt(c, 4, 4)).toBe("F");
  });
});

describe("loop and mixer helpers", () => {
  it("wraps position inside a loop", () => {
    const loop = { start: 10, end: 20 };
    expect(wrapPosition(5, loop)).toBe(5); expect(wrapPosition(10, loop)).toBe(10); expect(wrapPosition(25, loop)).toBe(15); expect(wrapPosition(35, loop)).toBe(15); expect(wrapPosition(5, null)).toBe(5);
  });
  it("solo silences the others, mute silences itself", () => {
    const g = effectiveGains([{ id: "a", volume: 1, mute: false, solo: false }, { id: "b", volume: 0.5, mute: false, solo: true }, { id: "c", volume: 1, mute: true, solo: false }]);
    expect(g).toEqual({ a: 0, b: 0.5, c: 0 });
    expect(effectiveGains([{ id: "a", volume: 0.7, mute: false, solo: false }])).toEqual({ a: 0.7 });
  });
  it("practice presets", () => {
    expect(practiceMix("T", "learn").T).toBeGreaterThan(1); expect(practiceMix("T", "learn").S).toBeLessThan(0.2);
    expect(practiceMix("A", "sing").A).toBe(0); expect(practiceMix("A", "sing").S).toBe(0.5);
    expect(practiceMix(null, "learn")).toEqual({ S: 1, A: 1, T: 1, B: 1 });
  });
  it("time helpers", () => { expect(beatsToSeconds(4, 120)).toBe(2); expect(formatTime(125)).toBe("2:05"); });
});
