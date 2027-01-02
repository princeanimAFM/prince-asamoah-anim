import { Category, DRUM_PATTERNS, Hit, MeterId, METERS, clickHits, drumHits, meterOf } from "./theory";

export interface Loop {
  id: string; name: string; category: Category; meter: MeterId; bars: number; bpm: number;   // bpm = the speed the loop was made for
  kind: "drums" | "click" | "audio"; file?: string;
}
/** Patterns are played out over 8 bars so that the small human differences between hits don't repeat every bar. */
export const DRUM_BARS = 8;
const audio = (id: string, name: string, bars: number, bpm: number, file: string): Loop => ({ id, name, category: "Praise", meter: "44", bars, bpm, kind: "audio", file: `sounds/${file}.flac` });

export const LOOPS: Loop[] = [
  ...DRUM_PATTERNS.map((d): Loop => ({ id: d.id, name: d.name, category: d.category, meter: d.meter, bars: DRUM_BARS, bpm: d.bpm, kind: "drums" })),
  // free recorded loops, cut to whole bars (licences in credits.ts)
  audio("a-african", "African drums", 8, 138, "african-drums"), audio("a-perc126", "Percussion groove", 8, 126, "percussion-126"),
  ...METERS.map((m): Loop => ({ id: `click-${m.id}`, name: "Click", category: "Extra", meter: m.id, bars: 1, bpm: 100, kind: "click" })),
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
