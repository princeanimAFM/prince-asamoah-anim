// Pure music logic (no audio, no DOM) so it can be unit tested.

export type PartName = "S" | "A" | "T" | "B";
export const PARTS: PartName[] = ["S", "A", "T", "B"];

const NOTE_INDEX: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "C4" -> 60, "F#3" -> 54, "Bb4" -> 70. Throws on bad input. */
export function noteToMidi(name: string): number {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  if (!m) throw new Error(`Bad note: ${name}`);
  const acc = m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0;
  return 12 * (Number(m[3]) + 1) + NOTE_INDEX[m[1]] + acc;
}
export const midiToFreq = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

export interface NoteEvent { midi: number; start: number; dur: number } // beats; midi 0 = rest

/** "G4:1.5 A4:0.5 R:1 | E4:3" -> note events (bars separated by | are only for readability). */
export function parseMelody(src: string): { notes: NoteEvent[]; totalBeats: number; barBeats: number[] } {
  const notes: NoteEvent[] = [];
  const barBeats: number[] = [];
  let t = 0;
  for (const bar of src.split("|")) {
    let barLen = 0;
    for (const tok of bar.trim().split(/\s+/).filter(Boolean)) {
      const [n, d] = tok.split(":");
      const dur = Number(d);
      if (!(dur > 0)) throw new Error(`Bad duration in "${tok}"`);
      notes.push({ midi: n === "R" ? 0 : noteToMidi(n), start: t, dur });
      t += dur; barLen += dur;
    }
    barBeats.push(barLen);
  }
  return { notes, totalBeats: t, barBeats };
}

export type Chord = { root: number; tones: number[] }; // root = pitch class 0-11, tones = pitch classes
const QUAL: Record<string, number[]> = { "": [0, 4, 7], m: [0, 3, 7], "7": [0, 4, 7, 10], m7: [0, 3, 7, 10], dim: [0, 3, 6], sus4: [0, 5, 7] };
export function parseChord(name: string): Chord {
  const m = /^([A-G])([#b]?)(m7|m|7|dim|sus4)?$/.exec(name);
  if (!m) throw new Error(`Bad chord: ${name}`);
  const root = (NOTE_INDEX[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + 12) % 12;
  return { root, tones: QUAL[m[3] ?? ""].map(i => (root + i) % 12) };
}

/** Chord per beat position: "C G7" in a bar of 4 beats = C for beats 0-1, G7 for beats 2-3. */
export function chordAt(chordsPerBar: string[][], barBeats: number, beat: number): string {
  const bar = Math.min(chordsPerBar.length - 1, Math.floor(beat / barBeats));
  const list = chordsPerBar[bar];
  const within = beat - bar * barBeats;
  return list[Math.min(list.length - 1, Math.floor((within / barBeats) * list.length))];
}

export interface Voicing { S: number; A: number; T: number; B: number } // midi notes
export const RANGES: Record<PartName, [number, number]> = { S: [60, 81], A: [53, 72], T: [46, 67], B: [38, 62] };

const nearestBelow = (tones: number[], ceiling: number, floor: number): number => {
  for (let m = ceiling; m >= floor; m--) if (tones.includes(((m % 12) + 12) % 12)) return m;
  for (let m = ceiling; m >= 0; m--) if (tones.includes(((m % 12) + 12) % 12)) return m;
  return ceiling;
};
/** Simple guide parts: soprano = melody, alto and tenor = nearest chord tones below, bass = chord root. */
export function voiceChord(chord: Chord, melody: number): Voicing {
  let soprano = melody;
  while (soprano < RANGES.S[0]) soprano += 12; // a low melody note is sung an octave up by the soprano guide
  const A = nearestBelow(chord.tones, Math.min(soprano - 2, RANGES.A[1]), RANGES.A[0]);
  const T = nearestBelow(chord.tones, Math.min(A - 2, RANGES.T[1]), RANGES.T[0]);
  let B = chord.root + 12 * 3; // octave 2 start = 36
  while (B < RANGES.B[0]) B += 12;
  while (B > RANGES.B[1]) B -= 12;
  return { S: soprano, A, T, B };
}

/** Beats -> seconds at a tempo. */
export const beatsToSeconds = (beats: number, bpm: number): number => (beats * 60) / bpm;

/** Where playback is, given a loop. Position wraps inside [loopStart, loopEnd). */
export function wrapPosition(pos: number, loop: { start: number; end: number } | null): number {
  if (!loop || loop.end <= loop.start || pos < loop.start) return pos;
  const len = loop.end - loop.start;
  return loop.start + ((pos - loop.start) % len);
}

export interface TrackState { id: string; volume: number; mute: boolean; solo: boolean }
/** Gain per track after mute and solo: any soloed track silences the non-soloed ones. */
export function effectiveGains(tracks: TrackState[]): Record<string, number> {
  const anySolo = tracks.some(t => t.solo);
  const out: Record<string, number> = {};
  for (const t of tracks) out[t.id] = t.mute || (anySolo && !t.solo) ? 0 : t.volume;
  return out;
}

export type PracticeMode = "full" | "learn" | "sing";
/** Practice presets by voice part. Returns a volume multiplier per voice stem id ("S","A","T","B"). */
export function practiceMix(part: PartName | null, mode: PracticeMode): Record<PartName, number> {
  const all: Record<PartName, number> = { S: 1, A: 1, T: 1, B: 1 };
  if (!part || mode === "full") return all;
  const out = { ...all };
  for (const p of PARTS) {
    if (mode === "learn") out[p] = p === part ? 1.15 : 0.12;
    if (mode === "sing") out[p] = p === part ? 0 : 0.5;
  }
  return out;
}

export const transposeMidi = (midi: number, semitones: number): number => (midi === 0 ? 0 : midi + semitones);

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
export const KEY_NAMES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
