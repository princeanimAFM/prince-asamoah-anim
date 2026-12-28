// Built-in songs. All three are out of copyright (tunes and words), or original chord loops.
// The tunes were entered by hand as simple arrangements: the choir director should check them by ear.

export interface Section { name: string; startBar: number; bars: number; lyrics?: string }
export interface BuiltinSong {
  kind: "builtin";
  id: string;
  title: string;
  credit: string;
  bpm: number;
  beatsPerBar: number;
  melody?: string;          // see parseMelody in music.ts
  chords: string[][];       // one list per bar: ["C"] or ["G7","C"] (split evenly across the bar)
  sections: Section[];
  drums: "ballad" | "march" | "groove";
}

const ode = (end: string) => `E4:1 E4:1 F4:1 G4:1 | G4:1 F4:1 E4:1 D4:1 | C4:1 C4:1 D4:1 E4:1 | ${end}`;

export const BUILTIN_SONGS: BuiltinSong[] = [
  {
    kind: "builtin", id: "joyful", title: "Joyful, Joyful, We Adore Thee",
    credit: "Tune: Beethoven (Ode to Joy). Words: Henry van Dyke, 1907. Public domain.",
    bpm: 100, beatsPerBar: 4, drums: "march",
    melody: [
      ode("E4:1.5 D4:0.5 D4:2"), ode("D4:1.5 C4:0.5 C4:2"),
      "D4:1 D4:1 E4:1 C4:1 | D4:1 E4:0.5 F4:0.5 E4:1 C4:1 | D4:1 E4:0.5 F4:0.5 E4:1 D4:1 | C4:1 D4:1 G3:2",
      ode("D4:1.5 C4:0.5 C4:2"),
    ].join(" | "),
    chords: [
      ["C"], ["G7"], ["C"], ["G7"], ["C"], ["G7"], ["C"], ["G7", "C"],
      ["G7", "C"], ["G7", "C"], ["G7"], ["C", "G"],
      ["C"], ["G7"], ["C"], ["G7", "C"],
    ],
    sections: [
      { name: "Verse line 1", startBar: 0, bars: 4, lyrics: "Joyful, joyful, we adore Thee,\nGod of glory, Lord of love;" },
      { name: "Verse line 2", startBar: 4, bars: 4, lyrics: "Hearts unfold like flowers before Thee,\nOpening to the sun above." },
      { name: "Verse line 3", startBar: 8, bars: 4, lyrics: "Melt the clouds of sin and sadness;\nDrive the dark of doubt away;" },
      { name: "Verse line 4", startBar: 12, bars: 4, lyrics: "Giver of immortal gladness,\nFill us with the light of day!" },
    ],
  },
  {
    kind: "builtin", id: "silent-night", title: "Silent Night",
    credit: "Music: Franz Gruber, 1818. Words: Joseph Mohr, 1816, tr. John Young Freeman. Public domain.",
    bpm: 72, beatsPerBar: 3, drums: "ballad",
    melody: [
      "G4:1.5 A4:0.5 G4:1", "E4:3", "G4:1.5 A4:0.5 G4:1", "E4:3",
      "D5:2 D5:1", "B4:3", "C5:2 C5:1", "G4:3",
      "A4:2 A4:1", "C5:1.5 B4:0.5 A4:1", "G4:1.5 A4:0.5 G4:1", "E4:3",
      "A4:2 A4:1", "C5:1.5 B4:0.5 A4:1", "G4:1.5 A4:0.5 G4:1", "E4:3",
      "D5:2 D5:1", "F5:1.5 D5:0.5 B4:1", "C5:3", "E5:3",
      "C5:1 G4:1 E4:1", "G4:1.5 F4:0.5 D4:1", "C4:3",
    ].join(" | "),
    chords: [
      ["C"], ["C"], ["C"], ["C"], ["G7"], ["G7"], ["C"], ["C"],
      ["F"], ["F"], ["C"], ["C"], ["F"], ["F"], ["C"], ["C"],
      ["G7"], ["G7"], ["C"], ["C"], ["C"], ["G7"], ["C"],
    ],
    sections: [
      { name: "Line 1-2", startBar: 0, bars: 4, lyrics: "Silent night, holy night,\nAll is calm, all is bright," },
      { name: "Line 3-4", startBar: 4, bars: 4, lyrics: "Round yon virgin mother and child,\nHoly infant so tender and mild," },
      { name: "Line 5-6", startBar: 8, bars: 8, lyrics: "" },
      { name: "Last line", startBar: 16, bars: 7, lyrics: "Sleep in heavenly peace,\nsleep in heavenly peace." },
    ],
  },
  {
    kind: "builtin", id: "worship-groove", title: "Worship Groove in G (chord loop)",
    credit: "Original chord loop for rehearsal and improvising. G – D – Em – C. No melody.",
    bpm: 76, beatsPerBar: 4, drums: "groove",
    chords: [
      ["G"], ["D"], ["Em"], ["C"], ["G"], ["D"], ["Em"], ["C"],
      ["G"], ["D"], ["Em"], ["C"], ["G"], ["D"], ["C"], ["G"],
    ],
    sections: [
      { name: "Loop 1", startBar: 0, bars: 4 }, { name: "Loop 2", startBar: 4, bars: 4 },
      { name: "Loop 3", startBar: 8, bars: 4 }, { name: "Ending", startBar: 12, bars: 4 },
    ],
  },
];
