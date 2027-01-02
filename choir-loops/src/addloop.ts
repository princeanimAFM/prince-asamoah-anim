// "Add my own loop": choose a recording, check the cut the app suggests, name it, keep it on this device.
import { el } from "./dom";
import { analyse, bpmOf, checkFile, Cut, cutLoop, fillBar, Found, isMp3, MAX_FILE_BYTES, MAX_FILE_SECONDS, mp3Piece, nameFrom, tidy } from "./own";
import { addOwn } from "./ownstore";
import type { LoopPlayer } from "./player";
import { renderOwn } from "./render";
import { SAMPLE_RATE } from "./sounds";
import { METERS, MeterId, meterOf } from "./theory";

/** Reads how long a file is without opening all of it, so a very long one can be turned away first. */
function seconds(file: File): Promise<number> {
  return new Promise(res => { const a = new Audio(), url = URL.createObjectURL(file), end = (s: number) => { clearTimeout(t); URL.revokeObjectURL(url); res(s); }, t = setTimeout(() => end(0), 4000); a.preload = "metadata"; a.onloadedmetadata = () => end(Number.isFinite(a.duration) ? a.duration : 0); a.onerror = () => end(0); a.src = url; });
}
/** Opens the file. Throws an Error whose message can be shown to the person. */
export async function openFile(file: File): Promise<{ ch: Float32Array[]; found: Found; name: string }> {
  const bad = checkFile(file); if (bad) throw new Error(bad);
  const tooLong = `That recording is too long. Keep it under ${MAX_FILE_SECONDS / 60} minutes; 20 to 60 seconds of the loop is plenty.`;
  const long = await seconds(file); let piece: Uint8Array<ArrayBuffer> | null = null;
  const over = long > MAX_FILE_SECONDS || file.size > MAX_FILE_BYTES, unsure = long === 0 && file.size > 12e6;   // length unknown, but big enough to be long
  if ((over || unsure) && isMp3(file)) piece = await mp3Piece(file, long); if (over && !piece) throw new Error(tooLong);
  let b: AudioBuffer; try { b = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(piece ? piece.buffer : await file.arrayBuffer()); } catch { throw new Error("This phone or browser can't read that file as sound. Try an mp3, m4a or wav."); }
  if (b.duration > MAX_FILE_SECONDS) throw new Error(tooLong); if (b.duration < 1) throw new Error("That recording is too short. It needs at least one second of sound.");
  const ch = Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => piece ? b.getChannelData(c).slice(SAMPLE_RATE / 5) : b.getChannelData(c)); let peak = 0; for (const c of ch) for (const v of c) peak = Math.max(peak, Math.abs(v)); if (peak < 0.001) throw new Error("That recording is silent.");
  const { name, bpm } = nameFrom(file.name); return { name, ...fillBar(ch, analyse(ch, SAMPLE_RATE, bpm), SAMPLE_RATE) };
}

/** Loops packed inside a private copy of the Android app are added to "My own loops" the first time it opens. Returns how many were added. */
export async function addPacked(done: string[], mark: (file: string) => void): Promise<number> {
  const get = async (f: string) => { const r = await fetch("packed/" + f); if (!r.ok) throw new Error("Not packed"); return r; };
  let list: { file: string; name: string }[]; try { list = await (await get("index.json")).json(); } catch { return 0; }
  let n = 0;
  for (const { file, name } of list) {
    if (done.includes(file)) continue;                                         // already added once; if it was deleted since, leave it deleted
    try {
      const { ch, found } = await openFile(new File([await (await get(file)).blob()], file)), cut = tidy(found, ch[0].length, SAMPLE_RATE);
      const kept = await addOwn({ id: newId(), name, meter: cut.meter, bars: cut.bars, bpm: bpmOf(cut, SAMPLE_RATE), createdAt: Date.now() }, cutLoop(ch, cut, SAMPLE_RATE)); n++; if (kept) mark(file);
    } catch { /* this one couldn't be read: carry on with the rest */ }
  }
  return n;
}
export const newId = () => "own-" + (crypto.randomUUID?.() ?? `${Date.now()}-${Math.floor(Math.random() * 1e9)}`);

/** Shows the cut so it can be heard, corrected and saved. Resolves to the new loop's id, or null if cancelled. */
export function editCut(p: LoopPlayer, { ch, found, name }: { ch: Float32Array[]; found: Found; name: string }): Promise<{ id: string; kept: boolean } | null> {
  return new Promise(done => {
    let cut: Cut = tidy(found, ch[0].length, SAMPLE_RATE), playing = false, result: { id: string; kept: boolean } | null = null, saving = false; const phrase = (found.length / found.bars) * found.phrase, total = ch[0].length, taps: number[] = [];
    const bpm = (c = cut) => bpmOf(c, SAMPLE_RATE), ok = (c: Cut) => bpm(c) >= 40 && bpm(c) <= 180, step = () => cut.length / (cut.bars * meterOf(cut.meter).beatsPerBar * meterOf(cut.meter).sub);
    const wave = el("canvas", { class: "wave", ariaHidden: "true" }), info = el("p", { class: "cutinfo", role: "status", ariaLive: "polite" });
    const listen = el("button", { type: "button" as const, class: "primary", onclick: () => { playing = !playing; void sound(); } });
    const field = el("input", { type: "text", maxLength: 40, value: name, id: "ownName" }), click = el("input", { type: "checkbox", onchange: () => { if (playing) void sound(); } });
    const act = (label: string, aria: string, f: () => Cut, id = "") => { const b = el("button", { type: "button" as const, textContent: label, ariaLabel: aria, onclick: () => { const c = tidy(f(), total, SAMPLE_RATE); if (ok(c)) { cut = c; changed(); } } }); if (id) b.id = id; return b; };
    const longer = (d: number): Cut => { const bars = cut.bars + d * found.phrase * (cut.bars / cut.length) / (found.bars / found.length); const length = cut.length + d * phrase, start = cut.start + length > total ? cut.start - phrase : cut.start; return { ...cut, bars, start, length }; };
    const fits = (c: Cut) => c.length >= phrase * 0.99 && c.start >= 0 && c.start + c.length <= total + 1 && Math.abs(c.bars - Math.round(c.bars)) < 0.01 && c.bars >= 1 && tidy(c, total, SAMPLE_RATE).length === Math.round(c.length);
    const shorterB = act("Shorter", "Shorter loop", () => longer(-1)), longerB = act("Longer", "Longer loop", () => longer(1));
    const halfB = act("Half speed", "Count it at half the speed", () => ({ ...cut, bars: cut.bars / 2 })), doubleB = act("Double speed", "Count it at double the speed", () => ({ ...cut, bars: cut.bars * 2 }));
    const feels = METERS.map(m => { const b = act(m.name, m.name, () => ({ ...cut, meter: m.id as MeterId })); return { m, b }; });
    const ms = (n: number) => Math.round(n * SAMPLE_RATE / 1000);
    const tap = el("button", { type: "button" as const, textContent: "Tap the beat", onclick: ev => { const t = ev.timeStamp; if (taps.length && t - taps[taps.length - 1] > 2000) taps.length = 0; taps.push(t); if (taps.length < 5) { info.textContent = `Keep tapping… ${taps.length}`; return; }
      const beat = (taps[taps.length - 1] - taps[0]) / (taps.length - 1) / 1000, bars = Math.max(1, Math.round(cut.length / SAMPLE_RATE / (beat * 4))), c = { ...cut, bars }; if (ok(c) && bars !== cut.bars) { cut = c; changed(); } else draw(); } });
    const line = (label: string, kids: Node[]) => el("div", { class: "fix", role: "group", ariaLabel: label }, [el("span", { class: "muted", textContent: label }), el("div", { class: "row" }, kids)]);
    const save = el("button", { type: "button" as const, class: "primary", textContent: "Save loop", onclick: () => void keep() });

    async function sound() {
      listen.textContent = playing ? "■ Stop" : "▶ Listen"; if (!playing) { p.endPreview(); return; }
      const out = renderOwn(cutLoop(ch, cut, SAMPLE_RATE), cut.length);
      if (click.checked) { const beats = cut.bars * meterOf(cut.meter).beatsPerBar; for (let c = 0; c < out.numberOfChannels; c++) { const d = out.getChannelData(c); for (let b = 0; b < beats; b++) { const at = Math.round(b * cut.length / beats), f = b % 4 ? 1100 : 1700; for (let i = 0; i < 1800 && at + i < d.length; i++) d[at + i] = Math.max(-1, Math.min(1, d[at + i] * 0.7 + 0.45 * Math.sin(2 * Math.PI * f * i / SAMPLE_RATE) * Math.exp(-i / 350))); } } }
      await p.preview(out); if (!playing || !dlg.isConnected) p.endPreview();
    }
    function draw() {
      info.textContent = `${Math.round(bpm())} beats per minute · ${cut.bars} ${cut.bars === 1 ? "bar" : "bars"} · ${(cut.length / SAMPLE_RATE).toFixed(1)} seconds`;
      shorterB.disabled = !fits(longer(-1)); longerB.disabled = !fits(longer(1)); halfB.disabled = cut.bars % 2 !== 0 || !ok({ ...cut, bars: cut.bars / 2 }); doubleB.disabled = !ok({ ...cut, bars: cut.bars * 2 });
      for (const { m, b } of feels) { b.className = m.id === cut.meter ? "on" : ""; b.setAttribute("aria-pressed", String(m.id === cut.meter)); }
      const dpr = window.devicePixelRatio || 1, w = wave.clientWidth, h = wave.clientHeight, g = wave.getContext("2d"); if (!g || !w) return; wave.width = w * dpr; wave.height = h * dpr; g.scale(dpr, dpr);
      const n = Math.floor(w / 3), per = total / n; let top = 1e-6; const bars = Array.from({ length: n }, (_, i) => { let m = 0; for (let k = Math.floor(i * per); k < (i + 1) * per; k += 7) m = Math.max(m, Math.abs(ch[0][k] ?? 0)); top = Math.max(top, m); return m; });
      bars.forEach((v, i) => { const mid = (i + 0.5) * per, y = Math.max(2, v / top * h); g.fillStyle = mid >= cut.start && mid < cut.start + cut.length ? "#f4c97a" : "rgba(255,255,255,.16)"; g.fillRect(i * 3, (h - y) / 2, 2, y); });
    }
    const changed = () => { draw(); if (playing) void sound(); };
    async function keep() {
      if (saving || !ok(cut)) return; saving = true; save.disabled = true; playing = false; p.endPreview(); const id = newId();
      const kept = await addOwn({ id, name: field.value.trim().slice(0, 40) || "My loop", meter: cut.meter, bars: cut.bars, bpm: bpm(), createdAt: Date.now() }, cutLoop(ch, cut, SAMPLE_RATE)); result = { id, kept }; dlg.close();
    }
    const dlg = el("dialog", { class: "ask add", ariaLabel: "Add my own loop", oncancel: ev => { if (saving) ev.preventDefault(); }, onclose: () => { playing = false; p.endPreview(); removeEventListener("resize", draw); dlg.remove(); done(result); } }, [
      el("h2", { class: "now", textContent: "Check your loop" }),
      el("p", { class: "muted", textContent: found.sure ? "I found where it repeats. The gold part is what will loop." : "I couldn't hear a clear repeat, so the gold part is a guess. Check the speed with the click." }),
      wave, info,
      el("div", { class: "row" }, [listen, el("label", { class: "row" }, [click, "Play a click with it"])]),
      el("label", { class: "ctl", style: "margin-top:1.2rem" }, ["Name", field]),
      el("details", { open: !found.sure }, [el("summary", { textContent: "Doesn't sound right? Fix it" }),
        line("The click is too fast or too slow", [halfB, doubleB, tap]),
        line("The feel", feels.map(f => f.b)),
        line("Beat 1 (the higher click) is in the wrong place", [act("◀ Earlier", "Start one step earlier", () => ({ ...cut, turn: (cut.turn ?? 0) - Math.round(step()) })), act("Later ▶", "Start one step later", () => ({ ...cut, turn: (cut.turn ?? 0) + Math.round(step()) }))]),
        line("How much of it loops", [shorterB, longerB]),
        line("It trips when it goes round", [act("End sooner", "End 5 thousandths of a second sooner", () => ({ ...cut, length: cut.length - ms(5) })), act("End later", "End 5 thousandths of a second later", () => ({ ...cut, length: Math.min(total - cut.start, cut.length + ms(5)) }))])]),
      el("div", { class: "row end" }, [el("button", { type: "button" as const, textContent: "Cancel", onclick: () => { if (!saving) dlg.close(); } }), save])]);
    document.body.append(dlg); dlg.showModal(); addEventListener("resize", draw); void sound(); draw(); listen.focus();
  });
}
