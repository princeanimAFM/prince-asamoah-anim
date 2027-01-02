import { Category, DRUM_PATTERNS, Hit, MeterId, METERS, clickHits, drumHits, meterOf } from "./theory";
import { MATCHED } from "./matched";
import { ownLoops } from "./ownstore";

export interface Loop {
  id: string; name: string; category: Category; meter: MeterId; bars: number; bpm: number;   // bpm = the speed the loop was made for
  kind: "matched" | "drums" | "click" | "own";
}
/** Patterns are played out over 8 bars so that the small human differences between hits don't repeat every bar. */
export const DRUM_BARS = 8;

export const LOOPS: Loop[] = [
  ...MATCHED.map((g): Loop => ({ id: g.id, name: g.name, category: g.category, meter: g.meter, bars: g.bars === 3 ? 6 : DRUM_BARS, bpm: g.bpm, kind: "matched" })),
  ...DRUM_PATTERNS.map((d): Loop => ({ id: d.id, name: d.name, category: d.category, meter: d.meter, bars: DRUM_BARS, bpm: d.bpm, kind: "drums" })),
  ...METERS.map((m): Loop => ({ id: `click-${m.id}`, name: "Click", category: "Extra", meter: m.id, bars: 1, bpm: 100, kind: "click" })),
];
/** Loops people added themselves, newest first. */
export const myLoops = (): Loop[] => ownLoops().map((l): Loop => ({ id: l.id, name: l.name, category: "Own", meter: l.meter, bars: l.bars, bpm: l.bpm, kind: "own" }));
export const loopById = (id: string): Loop | undefined => LOOPS.find(l => l.id === id) ?? myLoops().find(l => l.id === id);

/** Every hit of a loop, in beats within [0, beats). */
export function eventsFor(loop: Loop): { hits: Hit[]; beats: number } {
  const m = meterOf(loop.meter), beats = loop.bars * m.beatsPerBar;
  if (loop.kind === "matched") {
    const g = MATCHED.find(x => x.id === loop.id)!, steps = g.bars * m.beatsPerBar * m.sub, out: Hit[] = [];
    for (let s = 0; s < (loop.bars * m.beatsPerBar * m.sub); s++) for (const p of g.parts) { const v = p.hits[s % steps]; if (v) out.push({ kind: p.kind, start: s / m.sub, vel: v / 99, gain: p.gain, semis: p.semis, late: g.push[s % steps] / 1000 }); }
    return { hits: out, beats };
  }
  if (loop.kind === "own") return { hits: [], beats };                         // a recording, not a pattern
  const { hits, bars } = loop.kind === "click" ? clickHits(m) : drumHits(DRUM_PATTERNS.find(d => d.id === loop.id)!);
  const out: Hit[] = [];
  for (let b = 0; b < loop.bars; b += bars) for (const h of hits) out.push({ ...h, start: h.start + b * m.beatsPerBar });
  return { hits: out, beats };
}
