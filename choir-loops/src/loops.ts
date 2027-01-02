import { Category, DRUM_PATTERNS, Hit, MeterId, METERS, clickHits, drumHits, meterOf } from "./theory";

export interface Loop {
  id: string; name: string; category: Category; meter: MeterId; bars: number; bpm: number;   // bpm = the speed the loop was made for
  kind: "drums" | "click" | "audio"; file?: string;
}
/** Patterns are played out over 4 bars so that the small human differences between hits don't repeat every bar. */
export const DRUM_BARS = 4;

export const LOOPS: Loop[] = [
  ...DRUM_PATTERNS.map((d): Loop => ({ id: d.id, name: d.name, category: d.category, meter: d.meter, bars: DRUM_BARS, bpm: d.bpm, kind: "drums" })),
  ...METERS.map((m): Loop => ({ id: `click-${m.id}`, name: "Click", category: "Extra", meter: m.id, bars: 1, bpm: 100, kind: "click" })),
  // Recorded loops, cut to whole bars. The files stay on this computer only (git-ignored, see public/loops/README.md), so an entry is
  // hidden when its file is missing. Speed changes use time-stretch.
  { id: "a-ariaria", name: "Nigeria Ariaria praise (recording)", category: "Praise", meter: "128", bars: 8, bpm: 124, kind: "audio", file: "loops/ariaria-recording.wav" },
  { id: "a-woro", name: "Woro praise (recording)", category: "Praise", meter: "128", bars: 8, bpm: 148, kind: "audio", file: "loops/woro-praise-recording.wav" },
  { id: "a-worship44", name: "4/4 worship loop (recording)", category: "Worship", meter: "44", bars: 8, bpm: 70, kind: "audio", file: "loops/worship-44-recording.wav" },
];
export const loopById = (id: string): Loop | undefined => LOOPS.find(l => l.id === id);

/** Every hit of a loop, in beats within [0, beats). */
export function eventsFor(loop: Loop): { hits: Hit[]; beats: number } {
  const m = meterOf(loop.meter), beats = loop.bars * m.beatsPerBar;
  if (loop.kind === "audio") return { hits: [], beats };
  const { hits, bars } = loop.kind === "click" ? clickHits(m) : drumHits(DRUM_PATTERNS.find(d => d.id === loop.id)!);
  const out: Hit[] = [];
  for (let b = 0; b < loop.bars; b += bars) for (const h of hits) out.push({ ...h, start: h.start + b * m.beatsPerBar });
  return { hits: out, beats };
}
