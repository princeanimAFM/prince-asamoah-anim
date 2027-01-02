import "./style.css";
import { LOOPS, Loop, loopById, myLoops } from "./loops";
import { LoopPlayer } from "./player";
import { Category, METERS, MeterId, meterOf } from "./theory";
import { clampBpm, playback } from "./grid";
import { CREDITS } from "./credits";
import { el } from "./dom";
import { letSleep, prepare, stayAwake } from "./awake";
import { addPacked, editCut, openFile } from "./addloop";
import { loadOwn, ownPattern, removeOwn } from "./ownstore";
import { openPads } from "./pads";

function loadJson<T>(key: string, fallback: T): T { try { const v = localStorage.getItem("choirloops." + key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } }
function saveJson(key: string, value: unknown): boolean { try { localStorage.setItem("choirloops." + key, JSON.stringify(value)); return true; } catch { return false; } }

interface SavedMix { name: string; meter: MeterId; bpm: number; loops: { id: string; volume: number }[] }
/** Present only inside the Android app. */
const android = (window as unknown as { ChoirApp?: { playing(on: boolean, name: string): void } }).ChoirApp;
/** What Pause and Play on the lock screen do: the main player, or the pads while they are open. */
let remote = { play: () => undefined as void, stop: () => undefined as void };
(window as unknown as { choirControl: (on: boolean) => void }).choirControl = on => on ? remote.play() : remote.stop();
let soundName = "";
/** No name means "the same as before": the pads pausing, which Play can start again. */
function soundIs(on: boolean, name: string, play: () => void, stop: () => void) {
  if (name) { remote = { play, stop }; soundName = name; } else name = soundName;
  // the Android app stays awake by itself; on a web page a quiet file does the same job
  if (android) android.playing(on, name); else if (on) stayAwake(name, () => remote.play(), () => remote.stop()); else letSleep();
}
let player: LoopPlayer | null = null;
const P = () => (player ??= new LoopPlayer());
let halted = false; // Pause was pressed on the lock screen while a loop was still getting ready
let feel: MeterId | "all" = "all"; let working = false;
// Saved mixes stay in the browser. Ones whose loop no longer exists are kept but not listed (usable).
const allSaved: SavedMix[] = loadJson<SavedMix[]>("mixes", []);
let saved: SavedMix[] = (Array.isArray(allSaved) ? allSaved : []).filter(m => m && typeof m.name === "string" && Array.isArray(m.loops) && METERS.some(x => x.id === m.meter));
const usable = (m: SavedMix) => m.loops.some(l => loopById(l?.id)) && m.loops.every(l => !String(l?.id).startsWith("own-") || loopById(l.id));

const busy = el("div", { class: "busy", role: "status", ariaLive: "polite" }, [el("div", {}, [el("p", { id: "busyText", textContent: "Working…" })])]);
const showBusy = (t: string) => { (document.getElementById("busyText") as HTMLElement).textContent = t; busy.classList.add("show"); };
const hideBusy = () => busy.classList.remove("show");

/** In-app pop-up (hosted pages can block the browser's own alert, confirm and prompt). Resolves to the typed text, "" for a plain OK, or null if cancelled. */
function ask(text: string, ok: string, opts: { input?: boolean; cancel?: boolean; value?: string } = {}): Promise<string | null> {
  return new Promise(done => {
    const field = opts.input ? el("input", { type: "text", maxLength: 40, value: opts.value ?? "", ariaLabel: text }) : null; let result: string | null = null;
    const accept = () => { result = field ? field.value.trim() : ""; dlg.close(); };
    if (field) field.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); accept(); } };
    const body = el("div", {}, [
      el("p", { textContent: text }), field,
      el("div", { class: "row", style: "justify-content:flex-end;margin-top:1.2rem" }, [opts.cancel !== false && el("button", { type: "button" as const, textContent: "Cancel", onclick: () => dlg.close() }), el("button", { type: "button" as const, class: "primary", textContent: ok, onclick: accept })])]);
    const dlg = el("dialog", { class: "ask", ariaLabel: text, onclose: () => { dlg.remove(); done(result); } }, [body]);
    document.body.append(dlg); dlg.showModal(); field?.focus();
  });
}
const tell = (text: string) => void ask(text, "OK", { cancel: false });
// phones only allow sound that starts from a tap, so wake the audio on the first touch
document.addEventListener("pointerup", () => { const c = P().ctx; if (c.state !== "running") void c.resume(); });
document.addEventListener("click", () => { if (!android) prepare(); const c = P().ctx; if (c.state !== "running") void c.resume(); });

const GROUPS: { cat: Category; title: string }[] = [{ cat: "Praise", title: "Praise" }, { cat: "Worship", title: "Worship" }];
const nameEl = el("h2", { class: "now", textContent: "Choose a loop" }); const aboutEl = el("p", { class: "muted", style: "margin:.2rem 0 1.4rem", textContent: "Tap any loop and it starts playing." });
const bpmEl = el("div", { class: "bigbpm", textContent: "–" }); const rateEl = el("span", { class: "rate" }); const dots = el("div", { class: "beatdots", ariaHidden: "true" });
const playBtn = el("button", { class: "primary play", textContent: "▶ Play", onclick: () => void toggle() });
const bpmSlider = el("input", { type: "range", min: "40", max: "180", value: "100", ariaLabel: "Speed in beats per minute", oninput: () => { bpmEl.textContent = bpmSlider.value; showRate(Number(bpmSlider.value)); }, onchange: () => void setSpeed(Number(bpmSlider.value)) });
const resetBtn = el("button", { textContent: "Original speed", onclick: () => { const g = groove(); if (g) void setSpeed(g.bpm, true); } });
const countIn = el("input", { type: "checkbox", onchange: () => { P().countIn = countIn.checked; } });
const echo = el("input", { type: "range", min: "0", max: "60", value: "0", oninput: () => P().setEcho(Number(echo.value) / 100) });
const vol = el("input", { type: "range", min: "0", max: "100", value: "100", oninput: () => P().setMaster(Number(vol.value) / 100) });
const extrasEl = el("div", { class: "chips", role: "group", ariaLabel: "Add a sound" }); const levelsEl = el("div", { class: "levels" });
const feelEl = el("div", { class: "chips", role: "group", ariaLabel: "Feel" }); const libEl = el("div", {}); const ownEl = el("div", { class: "grooves" }); const savedEl = el("ul", { class: "list" });
const picker = el("input", { type: "file", accept: "audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac,.mp4", hidden: true, ariaLabel: "Choose a recording", onchange: () => { const f = picker.files?.[0]; picker.value = ""; if (f) void addMine(f); } });
const step = (label: string, aria: string, d: number) => el("button", { class: "round", textContent: label, ariaLabel: aria, onclick: () => void setSpeed(P().bpm + d) });

document.getElementById("app")!.append(
  el("header", {}, [el("h1", { textContent: "∞ Choir Loops" }), el("span", { class: "muted", textContent: "Percussion loops to play along with your band and choir" })]),
  el("main", {}, [
    el("div", { class: "side" }, [
      el("section", { class: "card", ariaLabel: "Now playing" }, [
        nameEl, aboutEl,
        el("div", { class: "row transport" }, [playBtn, dots]),
        el("div", { class: "speed" }, [step("−5", "Slower by 5", -5), step("−1", "Slower by 1", -1), el("div", { class: "bpmbox" }, [bpmEl, el("span", { class: "muted", textContent: "beats per minute" }), rateEl]), step("+1", "Faster by 1", 1), step("+5", "Faster by 5", 5)]),
        bpmSlider,
        el("div", { class: "row", style: "justify-content:space-between;margin-top:.6rem" }, [resetBtn, el("label", { class: "row" }, [countIn, "Count-in"])]),
      ]),
      el("section", { class: "card", ariaLabel: "Add a sound" }, [el("h2", { textContent: "Add a sound" }), extrasEl, levelsEl,
        el("div", { class: "grid2", style: "margin-top:1rem" }, [el("label", { class: "ctl" }, ["Hall echo", echo]), el("label", { class: "ctl" }, ["Volume", vol])])]),
      el("section", { class: "card", ariaLabel: "Saved mixes" }, [el("div", { class: "row", style: "justify-content:space-between;margin-bottom:.8rem" }, [el("h2", { textContent: "Saved mixes", style: "margin:0" }), el("button", { textContent: "Save this one", onclick: () => void saveMix() })]), savedEl]),
    ]),
    el("section", { class: "card", ariaLabel: "Loops" }, [el("h2", { textContent: "My own loops" }), ownEl, el("button", { class: "makeown primary", textContent: "Make a loop on the pads", onclick: () => void makeLoop() }), el("button", { class: "addown", textContent: "+ Add my own loop", onclick: () => picker.click() }), el("p", { class: "muted small", textContent: "Your loops stay on this device and are never uploaded. Only add ones you have permission to use, and keep the original file too." }), picker, feelEl, libEl]),
  ]),
  el("footer", {}, ["Choir Loops · nothing is uploaded or tracked",
    el("details", { class: "credits" }, [el("summary", { textContent: "Credits" }), el("ul", {}, CREDITS.map(c => el("li", {}, [el("strong", { textContent: c.what }), el("span", { textContent: c.who }),
      el("span", {}, [el("a", { href: c.url, target: "_blank", rel: "noopener noreferrer", textContent: "Source" }), " · ", el("a", { href: c.licenceUrl, target: "_blank", rel: "noopener noreferrer", textContent: c.licence })])])))])]), busy,
);

// ---------- actions ----------
const groove = (): Loop | undefined => player?.layers.find(l => l.loop.category !== "Extra")?.loop;
/** Playback speed next to the loop's own speed. Empty when no loop is chosen. */
function showRate(bpm: number) { const g = groove(); rateEl.textContent = g ? `Playback ${playback(bpm, g.bpm)}` : ""; }
/** Runs one change at a time, and only shows the waiting message if it takes a moment. */
async function work(job: () => Promise<void>) {
  if (working) return; working = true; const t = setTimeout(() => showBusy("Getting the loop ready…"), 350);
  try { await job(); } catch { tell("Sorry, that loop could not be made."); } finally { clearTimeout(t); hideBusy(); working = false; sync(); }
}
async function load(m: { meter: MeterId; bpm: number; loops: { id: string; volume?: number }[] }) {
  halted = false;
  await work(async () => {
    const p = P(); p.stop(); p.clear(); p.setMeter(m.meter); p.bpm = Math.min(180, Math.max(40, m.bpm)); // not rounded, so a recording plays exactly at its own speed
   
    for (const l of m.loops) { if (!loopById(l.id)) continue; await p.add(l.id); const layer = p.layers.find(x => x.loop.id === l.id); if (layer && typeof l.volume === "number") layer.volume = Math.min(1.2, Math.max(0, l.volume)); }
    p.applyGains(); if (p.layers.length && !halted) await p.play();
  });
}
/** Tap a loop: it replaces the current one at its own speed. Added sounds stay if the feel is the same. */
function choose(l: Loop) {
  const p = P(); if (groove()?.id === l.id) return void toggle();
  const keep = p.meter === l.meter ? p.layers.filter(x => x.loop.category === "Extra").map(x => ({ id: x.loop.id, volume: x.volume })) : [];
  void load({ meter: l.meter, bpm: l.bpm, loops: [{ id: l.id }, ...keep] });
}
/** Pick a recording, check the cut, save it, play it. */
async function addMine(file: File) {
  if (working) return; working = true; P().stop(); sync(); showBusy("Listening to your recording…"); let opened;
  try { await new Promise(r => setTimeout(r, 60)); opened = await openFile(file); } catch (e) { tell(e instanceof Error ? e.message : "Sorry, that file could not be opened."); } finally { hideBusy(); working = false; }
  const made = opened && await editCut(P(), opened); if (!made) return;
  const l = loopById(made.id); if (l) choose(l); if (!made.kept) tell("This browser wouldn't store the loop, so it will only last until you close this page.");
}
/** The pads: make a loop, or change one made there before. */
async function makeLoop(l?: Loop) {
  if (working) return; working = true; P().stop(); sync(); android?.playing(false, ""); const t = setTimeout(() => showBusy("Getting the pads ready…"), 250); const pattern = l && ownPattern(l.id); let made;
  try { const open = openPads({ ask, tell, load: loadJson, save: saveJson, awake: soundIs }, l && pattern ? { id: l.id, name: l.name, pattern } : undefined, () => { clearTimeout(t); hideBusy(); }); made = await open; }
  catch (e) { tell(`Sorry, the pads could not be opened. (${e instanceof Error ? `${e.name}: ${e.message}`.slice(0, 160) : "unknown reason"})`); } finally { clearTimeout(t); hideBusy(); working = false; }
  sync(); if (!made) return; P().forget(made.id); P().remove(made.id); const fresh = loopById(made.id);
  // saved mixes that use it follow its feel, without added sounds that no longer fit
  if (fresh && saved.some(m => m.meter !== fresh.meter && m.loops.some(x => x.id === fresh.id))) { saved = saved.map(m => m.meter === fresh.meter || !m.loops.some(x => x.id === fresh.id) ? m : { ...m, meter: fresh.meter, loops: m.loops.filter(x => loopById(x.id)?.meter === fresh.meter) }); saveJson("mixes", saved); renderSaved(); }
  if (fresh) choose(fresh); if (!made.kept) tell("This browser wouldn't store the loop, so it will only last until you close this page.");
}
async function deleteMine(l: Loop) {
  const uses = saved.filter(m => m.loops.some(x => x?.id === l.id)), also = uses.length ? ` This also deletes ${uses.length === 1 ? "the saved mix" : "the saved mixes"} made with it: ${uses.map(m => m.name).join(", ")}.` : "";
  if ((await ask(`Delete "${l.name}"?${also} ${ownPattern(l.id) ? "It can't be brought back." : "You'd need the original recording to add it again."}`, "Delete")) === null) return;
  try { await removeOwn(l.id); } catch { tell("Sorry, that loop could not be deleted."); return; }
  if (uses.length) { saved = saved.filter(m => !uses.includes(m)); saveJson("mixes", saved); }
  if (groove()?.id === l.id) { P().stop(); P().clear(); } sync(); renderSaved();
}
async function toggle() { const p = P(); if (!p.layers.length) { const first = loopById("p-praise"); if (first) choose(first); return; } if (p.isPlaying) p.stop(); else await p.play(); sync(); }
async function setSpeed(bpm: number, exact = false) { const p = P(); if (!p.layers.length) return; bpmEl.textContent = String(clampBpm(bpm)); showRate(exact ? bpm : clampBpm(bpm)); await work(() => p.retune(exact ? bpm : clampBpm(bpm))); }
function toggleExtra(id: string) { const p = P(); if (p.layers.some(l => l.loop.id === id)) { p.remove(id); if (!p.layers.length) p.stop(); sync(); } else void work(async () => { await p.add(id); }); }
async function saveMix() {
  const p = P(); if (!p.layers.length) { tell("Choose a loop first."); return; }
  const name = (await ask("Name this loop", "Save", { input: true }))?.slice(0, 40); if (!name) return;
  if (saved.some(s => s.name === name && usable(s)) && (await ask(`Replace the one you already saved as "${name}"?`, "Replace")) === null) return;
  saved = [{ name, meter: p.meter, bpm: p.bpm, loops: p.layers.map(l => ({ id: l.loop.id, volume: l.volume })) }, ...saved.filter(s => s.name !== name)].slice(0, 200);
  const kept = saveJson("mixes", saved); renderSaved(); if (!kept) tell("This browser wouldn't store it, so it will only last until you close this page.");
}

// ---------- drawing ----------
function sync() {
  const p = player, g = groove(), on = !!p?.isPlaying;
  soundIs(on, g?.name ?? "Your own mix", () => { halted = false; if (!P().isPlaying && !working && P().layers.length && !document.querySelector("dialog.add, dialog.padscreen")) void toggle(); }, () => { halted = true; P().stop(); sync(); });
  if (!p?.layers.length) android?.playing(false, "");                          // nothing to start again: take it off the lock screen
  playBtn.textContent = on ? "■ Stop" : "▶ Play"; nameEl.textContent = g?.name ?? (p?.layers.length ? "Your own mix" : "Choose a loop");
  aboutEl.textContent = p?.layers.length ? `${meterOf(p.meter).label}${g ? ` · ${g.kind === "own" && !ownPattern(g.id) ? "recorded at" : "made for"} ${Math.round(g.bpm)} beats per minute` : ""}` : "Tap any loop and it starts playing.";
  if (p?.layers.length) { bpmEl.textContent = String(Math.round(p.bpm)); bpmSlider.value = String(p.bpm); }
  showRate(p?.bpm ?? 0); bpmSlider.disabled = !p?.layers.length; resetBtn.disabled = !g || g.bpm === p?.bpm;
  const m = p?.meter ?? "44";
  extrasEl.replaceChildren(...LOOPS.filter(l => l.category === "Extra" && l.meter === m).map(l => { const inMix = !!p?.layers.some(x => x.loop.id === l.id); return el("button", { class: inMix ? "on" : "", textContent: l.name, ariaPressed: String(inMix), onclick: () => toggleExtra(l.id) }); }));
  levelsEl.replaceChildren(...(p && p.layers.length > 1 ? p.layers : []).map(l => { const v = el("input", { type: "range", min: "0", max: "120", value: String(Math.round(l.volume * 100)), ariaLabel: `${l.loop.name} volume`, oninput: () => { l.volume = Number(v.value) / 100; p!.applyGains(); } }); return el("label", { class: "level" }, [l.loop.name, v]); }));
  renderLib();
}
function renderFeel() { feelEl.replaceChildren(...[{ id: "all" as const, name: "All" }, ...METERS].map(m => el("button", { class: m.id === feel ? "on" : "", textContent: m.name, ariaPressed: String(m.id === feel), onclick: () => { feel = m.id; renderFeel(); renderLib(); } }))); }
function renderLib() {
  const now = groove()?.id, on = !!player?.isPlaying;
  const button = (l: Loop) => el("button", { class: "groove" + (l.id === now ? " in" : ""), ariaPressed: String(l.id === now), onclick: () => choose(l) }, [
    el("span", { class: "ico", ariaHidden: "true", textContent: l.id === now && on ? "■" : "▶" }), el("span", { class: "gname", textContent: l.name }), el("span", { class: "desc", textContent: `${Math.round(l.bpm)} · ${meterOf(l.meter).label}` })]);
  ownEl.replaceChildren(...myLoops().map(l => el("div", { class: "mine" }, [button(l), ownPattern(l.id) && el("button", { class: "sm", textContent: "Edit", ariaLabel: `Edit ${l.name}`, onclick: () => void makeLoop(l) }), el("button", { class: "sm danger", textContent: "✕", ariaLabel: `Delete ${l.name}`, onclick: () => void deleteMine(l) })])));
  libEl.replaceChildren(...GROUPS.flatMap(g => { const items = LOOPS.filter(l => l.category === g.cat && (feel === "all" || l.meter === feel));
    return items.length ? [el("h2", { textContent: g.title, style: "margin-top:1.4rem" }), el("div", { class: "grooves" }, items.map(button))] : []; }));
}
function renderSaved() {
  const list = saved.filter(usable);
  savedEl.replaceChildren(...(list.length ? list.map(s => el("li", {}, [el("button", { class: "name", textContent: `${s.name} · ${Math.round(s.bpm)}`, onclick: () => void load(s) }),
    el("button", { class: "sm danger", textContent: "✕", ariaLabel: `Delete ${s.name}`, onclick: async () => { if ((await ask(`Delete "${s.name}"?`, "Delete")) !== null) { saved = saved.filter(x => x !== s); saveJson("mixes", saved); renderSaved(); } } })])) : [el("li", { class: "muted", textContent: "Set the speed and sounds you like, then save it for Sunday." })]));
}
renderFeel(); renderSaved(); sync();
void loadOwn().catch(() => { /* storage blocked: added loops then last until the page is closed */ }).then(async () => {
  renderLib(); renderSaved(); if (!android && !(window as unknown as { choirPacked?: boolean }).choirPacked) return; // only private copies have loops packed inside
  const done = loadJson<string[]>("packed", []); if (await addPacked(done, f => { done.push(f); saveJson("packed", done); })) renderLib();
});

document.addEventListener("keydown", ev => { const t = ev.target as HTMLElement; if (working || ["INPUT", "BUTTON"].includes(t.tagName) || t.closest("dialog")) return; if (ev.code === "Space") { ev.preventDefault(); void toggle(); } });

// beat lights
function frame() {
  const m = meterOf(player?.meter ?? "44"); if (dots.children.length !== m.beatsPerBar) dots.replaceChildren(...Array.from({ length: m.beatsPerBar }, () => el("i")));
  const now = player?.isPlaying ? Math.floor((player.positionBars() % 1) * m.beatsPerBar) : -1;
  [...dots.children].forEach((d, i) => d.classList.toggle("now", i === now));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
