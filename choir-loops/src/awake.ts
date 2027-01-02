// Keeps a loop playing when the phone's screen goes off or another app is opened.
// Phones put a web page to sleep unless it is playing an ordinary media file, and the loops are mixed live (Web Audio), which doesn't count. So while
// a loop plays, a near-silent file plays alongside it. That also puts the loop's name and a stop button on the lock screen.

/** Ten seconds of near-silence (one step out of 32768, far too quiet to hear), as a WAV file. */
export function quietWav(seconds = 10, rate = 8000): Uint8Array<ArrayBuffer> {
  const n = seconds * rate, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), text = (at: number, t: string) => { for (let i = 0; i < t.length; i++) b[at + i] = t.charCodeAt(i); };
  text(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); text(8, "WAVEfmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); text(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, i % 2, true);
  return b;
}

let quiet: HTMLAudioElement | null = null, wanted = false;
const session = () => (typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null);

/** Start the quiet file again if something else paused it. */
function again(): void { if (wanted && quiet?.paused) void quiet.play().catch(() => undefined); }
/** Call from a tap (phones only allow sound that starts from one). */
export function prepare(): void {
  if (quiet) return;
  quiet = new Audio(URL.createObjectURL(new Blob([quietWav()], { type: "audio/wav" }))); quiet.loop = true; quiet.preload = "auto";
  const q = quiet; void q.play().then(() => { if (!wanted) q.pause(); }).catch(() => undefined);          // unlocks it while we are still inside the tap
  q.addEventListener("pause", () => { if (wanted) setTimeout(again, 800); });
  try { const s = (navigator as unknown as { audioSession?: { type: string } }).audioSession; if (s) s.type = "playback"; } catch { /* only newer iPhones have this */ }
  // a call or another app can pause the quiet file: start it again shortly after, and when the person comes back
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") again(); });
}
export function stayAwake(name: string, onPlay: () => void, onStop: () => void): void {
  prepare(); wanted = true; if (quiet!.paused) void quiet!.play().catch(() => undefined);
  const s = session(); if (!s) return;
  try { s.metadata = new MediaMetadata({ title: name, artist: "Choir Loops" }); s.playbackState = "playing"; for (const a of ["pause", "stop"] as const) s.setActionHandler(a, onStop); s.setActionHandler("play", onPlay); } catch { /* lock screen buttons are a bonus */ }
}
export function letSleep(): void { wanted = false; quiet?.pause(); const s = session(); if (s) s.playbackState = "paused"; }
