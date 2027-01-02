import { Category, CATEGORIES, DRUM_PATTERNS, Hit, INST_INFO, Inst, MeterId, METERS, Note, PROGRESSIONS, WARMUPS, barNotes, clickHits, drumHits, meterOf, warmupNotes } from "./theory";

export interface Loop {
  id: string; name: string; category: Category; meter: MeterId; bars: number; mode: "major" | "minor" | "any";
  kind: "chords" | "drums" | "warmup" | "click" | "audio"; inst?: Inst; asset?: { file: string; bpm: number }; desc: string; tags: string;
}

const INSTS: Inst[] = ["piano", "epiano", "organ", "pad", "voices", "guitar", "bass"];
function build(): Loop[] {
  const out: Loop[] = [];
  for (const m of METERS) {
    for (const p of PROGRESSIONS) for (const inst of INSTS) {
      const info = INST_INFO[inst];
      out.push({ id: `${m.id}-${p.id}-${inst}`, name: `${info.label}: ${p.name}`, category: info.category, meter: m.id, bars: p.chords.length, mode: p.mode, kind: "chords", inst,
        desc: `${info.label} playing ${p.chords.map(c => c.label).join(" ")} in ${m.label}.`, tags: `${info.label} ${p.name} ${m.label} ${p.mode} ${p.chords.map(c => c.label).join(" ")}`.toLowerCase() });
    }
    for (const d of DRUM_PATTERNS.filter(d => d.meter === m.id)) {
      const { bars } = drumHits(d);
      out.push({ id: d.id, name: d.name, category: d.category, meter: m.id, bars, mode: "any", kind: "drums", desc: `${d.category === "Drums" ? "Drum beat" : "Percussion"} in ${m.label}.`, tags: `${d.name} ${m.label} ${d.category}`.toLowerCase() });
    }
    const ck = clickHits(m);
    out.push({ id: `click-${m.id}`, name: `Click ${m.label}`, category: "Click", meter: m.id, bars: ck.bars, mode: "any", kind: "click", desc: "Metronome: accent on beat 1.", tags: `click metronome ${m.label}` });
  }
  // Recorded loops, cut to whole bars. The files stay on this computer only (git-ignored, see public/loops/README.md), so an entry is
  // hidden when its file is missing. They have no key: changing the key leaves them as they are. Speed changes use time-stretch.
  const rec = (id: string, name: string, category: Category, meter: MeterId, bpm: number, bars: number, file: string, extra: string): void => { out.push({ id, name, category, meter, bars, mode: "any", kind: "audio", asset: { file: `loops/${file}`, bpm }, desc: `Recording: ${bars} bars at ${bpm} bpm. ${extra}`, tags: `${name} recording live ${extra}`.toLowerCase() }); };
  rec("a-ariaria", "Nigeria Ariaria praise (recording)", "Percussion", "128", 124, 8, "ariaria-recording.wav", "Mostly percussion.");
  rec("a-woro", "Woro praise (recording)", "Percussion", "128", 148, 8, "woro-praise-recording.wav", "Live praise groove.");
  rec("a-worship44", "4/4 worship loop (recording)", "Keys", "44", 70, 8, "worship-44-recording.wav", "Slow worship groove.");
  for (const w of WARMUPS) out.push({ id: w.id, name: w.name, category: "Warm-ups", meter: "44", bars: w.bars, mode: "major", kind: "warmup", desc: "Vocal warm-up played on piano. Move the key up a semitone each round.", tags: `warm-up warmup vocal ${w.name}`.toLowerCase() });
  return out;
}
export const LOOPS: Loop[] = build();
export const loopById = (id: string): Loop | undefined => LOOPS.find(l => l.id === id);
export { CATEGORIES };

export interface LoopEvents { notes: Note[]; hits: Hit[]; beats: number }
/** Every note and drum hit of a loop for a given key (pitch class of the key note, 0-11). All times in beats within [0, beats). */
export function eventsFor(loop: Loop, rootPc: number): LoopEvents {
  const m = meterOf(loop.meter), beats = loop.bars * m.beatsPerBar;
  if (loop.kind === "chords") {
    const p = PROGRESSIONS.find(x => loop.id.includes(`-${x.id}-`))!;
    const notes = p.chords.flatMap((ch, i) => barNotes(loop.inst!, m, rootPc, ch, i * m.beatsPerBar));
    return { notes, hits: [], beats };
  }
  if (loop.kind === "drums") return { notes: [], hits: drumHits(DRUM_PATTERNS.find(d => d.id === loop.id)!).hits, beats };
  if (loop.kind === "audio") return { notes: [], hits: [], beats };
  if (loop.kind === "click") return { notes: [], hits: clickHits(m).hits, beats };
  return { notes: warmupNotes(WARMUPS.find(w => w.id === loop.id)!, rootPc), hits: [], beats };
}

export interface StarterMix { id: string; name: string; desc: string; meter: MeterId; bpm: number; rootPc: number; loops: string[] }
export const STARTER_MIXES: StarterMix[] = [
  { id: "s-worship", name: "Gentle worship (C)", desc: "Pad, piano and soft drums under a worship turn.", meter: "44", bpm: 72, rootPc: 0, loops: ["44-worship-pad", "44-worship-piano", "44-worship-bass", "d-ballad"] },
  { id: "s-gospel", name: "Gospel praise (G)", desc: "Organ, bass, claps and gospel beat.", meter: "44", bpm: 104, rootPc: 7, loops: ["44-turnaround-organ", "44-turnaround-bass", "44-turnaround-epiano", "d-gospel", "p-tamb"] },
  { id: "s-swing", name: "Gospel swing 12/8 (F)", desc: "Slow swinging 12/8 with organ and voices.", meter: "128", bpm: 64, rootPc: 5, loops: ["128-prayer-organ", "128-prayer-bass", "128-prayer-voices", "d-gshuffle"] },
  { id: "s-prayer", name: "Quiet prayer pad (D)", desc: "Just a soft pad and voices. Nothing else.", meter: "44", bpm: 60, rootPc: 2, loops: ["44-slow-pad", "44-slow-voices"] },
  { id: "s-warm", name: "Warm-up round (C)", desc: "Five-note scale with a click. Go up a key each round.", meter: "44", bpm: 90, rootPc: 0, loops: ["w-5up", "click-44"] },
  { id: "s-ariaria", name: "Nigeria Ariaria praise (G)", desc: "The Ariaria bell and shaker pattern at 124 bpm, with guitar and bass.", meter: "128", bpm: 124, rootPc: 7, loops: ["p-ariaria", "128-vamp-guitar", "128-vamp-bass"] },
  { id: "s-woro", name: "Woro praise (G)", desc: "The Woro bell and drums at 148 bpm, with guitar and bass.", meter: "128", bpm: 148, rootPc: 7, loops: ["p-woro", "128-vamp-guitar", "128-vamp-bass"] },
  { id: "s-worship44", name: "Worship groove (C)", desc: "The 4/4 worship groove at 70 bpm, with pad, piano and bass.", meter: "44", bpm: 70, rootPc: 0, loops: ["p-worship44", "44-worship-pad", "44-worship-piano", "44-worship-bass"] },
  { id: "s-afro", name: "Afro praise (A)", desc: "Highlife groove with guitar and bass.", meter: "44", bpm: 112, rootPc: 9, loops: ["44-vamp-guitar", "44-vamp-bass", "44-vamp-epiano", "d-afro", "p-shaker"] },
];
