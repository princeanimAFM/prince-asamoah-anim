// Pure timing maths for keeping loops of different lengths locked to one bar grid.

/** Seconds per bar. */
export const barSeconds = (bpm: number, beatsPerBar: number): number => (60 / bpm) * beatsPerBar;

/** Bar boundary at or after `now` (audio-clock seconds) on a grid that started at t0. Returns { time, barIndex }. */
export function nextBar(t0: number, bar: number, now: number, lead = 0.05): { time: number; barIndex: number } {
  const idx = Math.max(0, Math.ceil((now + lead - t0) / bar - 1e-9));
  return { time: t0 + idx * bar, barIndex: idx };
}

/** Offset (seconds) into a loop that is `loopBars` long when starting at global bar `barIndex`, so it stays in phase. */
export const loopOffset = (barIndex: number, loopBars: number, bar: number): number => (barIndex % loopBars) * bar;

/** Keep the same musical position when the tempo changes: new grid start so that `posBars` bars have elapsed at `now`. */
export const regridStart = (now: number, posBars: number, newBar: number): number => now - posBars * newBar;

/** Speed compared with the original, the way music players show it: 1.00 is the original, 0.95 a little slower. */
export const playback = (bpm: number, original: number): string => (bpm / original).toFixed(2) + "×";

export const clampBpm = (bpm: number): number => Math.min(180, Math.max(40, Math.round(bpm)));
