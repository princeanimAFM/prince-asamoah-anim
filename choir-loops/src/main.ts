import "./style.css";
import { CATEGORIES, LOOPS, STARTER_MIXES, loopById } from "./loops";
import { LoopPlayer, Layer } from "./player";
import { METERS, MeterId, NOTE_NAMES, meterOf } from "./theory";
import { clampBpm, transposeRoot } from "./grid";
import { assetExists } from "./render";

// The screen is built with textContent and properties only (never innerHTML).
type Kids = (Node | string | null | false)[];
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], "style" | "dataset">> & { class?: string; style?: string; title?: string } = {}, kids: Kids = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
    if (k === "class") e.className = String(v); else if (k === "style") e.style.cssText = String(v);
    else if (k.startsWith("aria") && k.length > 4) e.setAttribute("aria-" + k.slice(4).toLowerCase(), String(v)); else (e as unknown as Record<string, unknown>)[k] = v;
  }
  for (const kid of kids) if (kid) e.append(kid);
  return e;
}
function loadJson<T>(key: string, fallback: T): T { try { const v = localStorage.getItem("choirloops." + key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; } }
function saveJson(key: string, value: unknown) { try { localStorage.setItem("choirloops." + key, JSON.stringify(value)); } catch { /* storage blocked */ } }

interface SavedMix { name: string; meter: MeterId; bpm: number; rootPc: number; loops: { id: string; volume: number; mute: boolean }[] }
let player: LoopPlayer | null = null;
const P = () => (player ??= new LoopPlayer());
const present = new Set<string>();
let category = "All"; let query = ""; let meter: MeterId = "44";
let saved: SavedMix[] = loadJson<SavedMix[]>("mixes", []).filter(m => m && typeof m.name === "string" && Array.isArray(m.loops) && METERS.some(x => x.id === m.meter));

const busy = el("div", { class: "busy", role: "status", ariaLive: "polite" }, [el("div", {}, [el("p", { id: "busyText", textContent: "Working…" })])]);
const showBusy = (t: string) => { (document.getElementById("busyText") as HTMLElement).textContent = t; busy.classList.add("show"); };
const hideBusy = () => busy.classList.remove("show");

/** In-app pop-up (hosted pages can block the browser's own alert, confirm and prompt). Resolves to the typed text, "" for a plain OK, or null if cancelled. */
function ask(text: string, ok: string, opts: { input?: boolean; cancel?: boolean } = {}): Promise<string | null> {
  return new Promise(done => {
    const field = opts.input ? el("input", { type: "text", maxLength: 40, ariaLabel: text }) : null; let result: string | null = null;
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
document.addEventListener("click", () => { const c = P().ctx; if (c.state !== "running") void c.resume(); });

const bpmEl = el("div", { class: "bigbpm", textContent: "80" }); const keyEl = el("div", { class: "keyname", textContent: "C" });
const playBtn = el("button", { class: "primary", textContent: "▶ Play", style: "min-width:120px;font-size:1.2rem", onclick: () => toggle() });
const dots = el("div", { class: "beatdots", ariaHidden: "true" });
const layersEl = el("div", { class: "mixer" }); const libEl = el("div", { class: "lib-list" });
const catEl = el("div", { class: "chips", role: "group", ariaLabel: "Loop types" });
const meterEl = el("div", { class: "chips", role: "group", ariaLabel: "Feel" });
const search = el("input", { type: "search", placeholder: "Search loops (for example gospel, organ, 12/8, minor)", ariaLabel: "Search loops", oninput: () => { query = search.value.toLowerCase().trim(); renderLib(); } });
const starterEl = el("div", { class: "chips" }); const savedEl = el("ul", { class: "list" });
const countIn = el("input", { type: "checkbox", onchange: () => { P().countIn = countIn.checked; } });
const echo = el("input", { type: "range", min: "0", max: "60", value: "12", ariaLabel: "Church hall echo", oninput: () => P().setEcho(Number(echo.value) / 100) });
const vol = el("input", { type: "range", min: "0", max: "100", value: "85", ariaLabel: "Master volume", oninput: () => P().setMaster(Number(vol.value) / 100) });
const emptyMsg = el("p", { class: "muted", textContent: "Nothing here yet. Pick a starter mix or choose loops from the library on the right." });

const bpmSlider = el("input", { type: "range", min: "40", max: "160", value: "80", ariaLabel: "Tempo in beats per minute", oninput: () => { bpmEl.textContent = bpmSlider.value; }, onchange: () => void retune(Number(bpmSlider.value), P().rootPc) });
const keySel = el("select", { ariaLabel: "Choose key" }, NOTE_NAMES.map((n, i) => el("option", { value: String(i), textContent: n })));
keySel.onchange = () => void retune(P().bpm, Number(keySel.value));
const step = (label: string, aria: string, fn: () => void, title = "") => el("button", { textContent: label, ariaLabel: aria, title, onclick: fn });

document.getElementById("app")!.append(
  el("header", {}, [el("h1", { textContent: "∞ Choir Loops" }), el("span", { class: "muted", textContent: "Layer loops · change speed and key · for rehearsal and worship" })]),
  el("main", {}, [
    el("div", { style: "display:grid;gap:1rem" }, [
      el("section", { class: "card", ariaLabel: "Player" }, [
        el("div", { class: "row transport" }, [playBtn, el("button", { textContent: "⏹ Stop", onclick: () => { P().stop(); sync(); } }), dots,
          el("label", { class: "row", style: "margin-left:auto" }, [countIn, " Count-in"])]),
        el("div", { class: "grid2", style: "margin-top:.8rem" }, [
          el("div", {}, [el("div", { class: "muted", textContent: "Speed (beats per minute)" }), el("div", { class: "row" }, [step("−5", "Slower by 5", () => nudgeBpm(-5)), step("−1", "Slower by 1", () => nudgeBpm(-1)), bpmEl, step("+1", "Faster by 1", () => nudgeBpm(1)), step("+5", "Faster by 5", () => nudgeBpm(5))]), bpmSlider,
            el("div", { class: "row" }, [el("button", { textContent: "Slow 60", onclick: () => void retune(60, P().rootPc) }), el("button", { textContent: "Medium 80", onclick: () => void retune(80, P().rootPc) }), el("button", { textContent: "Lively 110", onclick: () => void retune(110, P().rootPc) })])]),
          el("div", {}, [el("div", { class: "muted", textContent: "Key" }), el("div", { class: "row" }, [step("♭", "Key down a semitone", () => void retune(P().bpm, transposeRoot(P().rootPc, -1)), "Down a semitone"), keyEl, step("♯", "Key up a semitone", () => void retune(P().bpm, transposeRoot(P().rootPc, 1)), "Up a semitone")]),
            el("label", { class: "ctl", style: "margin-top:.6rem" }, ["Jump to key", keySel])]),
        ]),
        el("div", { class: "grid2", style: "margin-top:.6rem" }, [el("label", { class: "ctl" }, ["Church hall echo", echo]), el("label", { class: "ctl" }, ["Master volume", vol])]),
      ]),
      el("section", { class: "card", ariaLabel: "Your mix" }, [
        el("div", { class: "row" }, [el("h2", { textContent: "Your mix", style: "margin:0" }), el("button", { textContent: "Clear all", style: "margin-left:auto", onclick: () => { P().clear(); sync(); renderLib(); } }), el("button", { textContent: "Save this mix", onclick: () => void saveMix() })]),
        emptyMsg, layersEl,
        el("p", { class: "note", textContent: "Loops always start on the next bar, so everything stays together. Slow the speed for learning a part; speed it up when the choir is confident." }),
      ]),
      el("section", { class: "card", ariaLabel: "Starter mixes" }, [el("h2", { textContent: "Starter mixes" }), starterEl, el("h2", { textContent: "My saved mixes", style: "margin-top:1rem" }), savedEl]),
    ]),
    el("section", { class: "card", ariaLabel: "Loop library" }, [
      el("h2", { textContent: `Loop library (${LOOPS.filter(l => l.kind !== "audio").length} loops)` }), meterEl, search, catEl, libEl,
    ]),
  ]),
  el("footer", { textContent: "Choir Loops · built-in sounds are made by the app itself · nothing is uploaded or tracked" }), busy,
);

// ---------- actions ----------
async function toggle() { const p = P(); if (p.isPlaying) p.stop(); else await p.play(); sync(); }
function nudgeBpm(d: number) { void retune(clampBpm(P().bpm + d), P().rootPc); }
async function retune(bpm: number, rootPc: number) {
  const p = P(); bpm = clampBpm(bpm); bpmEl.textContent = String(bpm); bpmSlider.value = String(bpm); keyEl.textContent = NOTE_NAMES[rootPc];
  if (p.layers.length) { showBusy("Changing…"); try { await p.retune(bpm, rootPc, (d, t) => { (document.getElementById("busyText") as HTMLElement).textContent = `Changing… ${d}/${t}`; }); } finally { hideBusy(); } }
  else { p.bpm = bpm; p.rootPc = rootPc; }
  (document.querySelector<HTMLSelectElement>("select[aria-label='Choose key']")!).value = String(rootPc);
}
async function addLoop(id: string) {
  const p = P(); showBusy("Making the loop…");
  try { await p.add(id); } catch { tell("Sorry, that loop could not be made."); } finally { hideBusy(); }
  sync(); renderLib();
}
function toggleLoop(id: string) { const p = P(); if (p.layers.some(l => l.loop.id === id)) { p.remove(id); sync(); renderLib(); } else void addLoop(id); }
async function setFeel(m: MeterId) {
  const p = P(); if (m === meter) return;
  if (p.layers.length && (await ask("Changing the feel clears your mix.", "Change feel")) === null) return;
  p.stop(); p.clear(); p.setMeter(m); meter = m; renderMeter(); renderLib(); sync();
}
async function loadMix(m: { meter: MeterId; bpm: number; rootPc: number; loops: { id: string; volume?: number; mute?: boolean }[] }) {
  const p = P(); p.stop(); p.clear(); p.setMeter(m.meter); meter = m.meter; p.bpm = clampBpm(m.bpm); p.rootPc = transposeRoot(m.rootPc, 0);
  bpmEl.textContent = String(p.bpm); bpmSlider.value = String(p.bpm); keyEl.textContent = NOTE_NAMES[p.rootPc];
  (document.querySelector<HTMLSelectElement>("select[aria-label='Choose key']")!).value = String(p.rootPc);
  showBusy("Making the loops…");
  try { for (const l of m.loops) { if (!loopById(l.id)) continue; await p.add(l.id); const layer = p.layers.find(x => x.loop.id === l.id); if (layer) { layer.volume = Math.min(1.2, Math.max(0, l.volume ?? layer.volume)); layer.mute = !!l.mute; } } p.applyGains(); }
  finally { hideBusy(); }
  renderMeter(); renderLib(); sync(); await p.play(); sync();
}
async function saveMix() {
  const p = P(); if (!p.layers.length) { tell("Add some loops first."); return; }
  const name = (await ask("Name this mix", "Save", { input: true }))?.slice(0, 40); if (!name) return;
  saved = [{ name, meter, bpm: p.bpm, rootPc: p.rootPc, loops: p.layers.map(l => ({ id: l.loop.id, volume: l.volume, mute: l.mute })) }, ...saved.filter(s => s.name !== name)].slice(0, 30);
  saveJson("mixes", saved); renderSaved();
}

// ---------- rendering ----------
function sync() {
  const p = P(); playBtn.textContent = p.isPlaying ? "⏸ Pause" : "▶ Play"; playBtn.setAttribute("aria-pressed", String(p.isPlaying));
  emptyMsg.style.display = p.layers.length ? "none" : "block";
  layersEl.replaceChildren(...p.layers.map((l: Layer) => {
    const v = el("input", { type: "range", min: "0", max: "120", value: String(Math.round(l.volume * 100)), ariaLabel: `${l.loop.name} volume`, oninput: () => { l.volume = Number(v.value) / 100; p.applyGains(); } });
    const pw = el("button", { class: "pw" + (l.on ? " on" : ""), textContent: l.on ? "On" : "Off", ariaLabel: `${l.on ? "Switch off" : "Switch on"} ${l.loop.name}`, ariaPressed: String(l.on), onclick: () => { p.setOn(l.loop.id, !l.on); sync(); } });
    const m = el("button", { class: "m" + (l.mute ? " on" : ""), textContent: "M", title: "Mute", ariaLabel: `Mute ${l.loop.name}`, onclick: () => { l.mute = !l.mute; p.applyGains(); sync(); } });
    const s = el("button", { class: "s" + (l.solo ? " on" : ""), textContent: "S", title: "Solo", ariaLabel: `Solo ${l.loop.name}`, onclick: () => { l.solo = !l.solo; p.applyGains(); sync(); } });
    const x = el("button", { textContent: "✕", title: "Remove", ariaLabel: `Remove ${l.loop.name}`, onclick: () => { p.remove(l.loop.id); sync(); renderLib(); } });
    const meterBar = el("div", { class: "meter" }, [el("i")]);
    return el("div", { class: "layer" + (l.on ? "" : " off"), title: l.loop.name }, [pw, el("span", { textContent: l.loop.name }), v, m, s, x, meterBar]);
  }));
}
function renderMeter() { meterEl.replaceChildren(...METERS.map(m => el("button", { class: m.id === meter ? "on" : "", textContent: m.name, ariaPressed: String(m.id === meter), onclick: () => void setFeel(m.id) }))); }
function renderCats() { catEl.replaceChildren(...["All", ...CATEGORIES].map(c => el("button", { class: c === category ? "on" : "", textContent: c, ariaPressed: String(c === category), onclick: () => { category = c; renderCats(); renderLib(); } }))); }
function renderLib() {
  const p = P(); const items = LOOPS.filter(l => (l.kind !== "audio" || present.has(l.id)) && l.meter === meter && (category === "All" || l.category === category) && (!query || l.tags.includes(query) || l.name.toLowerCase().includes(query)));
  libEl.replaceChildren(...(items.length ? items.map(l => { const inMix = p.layers.some(x => x.loop.id === l.id);
    return el("div", { class: "lib-item" + (inMix ? " in" : "") }, [el("button", { class: "name", onclick: () => toggleLoop(l.id) }, [l.name, el("span", { class: "desc", textContent: `${l.category} · ${l.bars} bar${l.bars > 1 ? "s" : ""}${l.mode === "minor" ? " · minor" : ""}` })]),
      el("button", { class: inMix ? "on" : "", textContent: inMix ? "✓" : "＋", ariaLabel: `${inMix ? "Remove" : "Add"} ${l.name}`, ariaPressed: String(inMix), onclick: () => toggleLoop(l.id) })]); }) : [el("p", { class: "muted", textContent: "No loops match. Try another type or clear the search." })]));
}
function renderStarters() { starterEl.replaceChildren(...STARTER_MIXES.map(s => el("button", { textContent: s.name, title: s.desc, onclick: () => void loadMix({ meter: s.meter, bpm: s.bpm, rootPc: s.rootPc, loops: s.loops.map(id => ({ id })) }) }))); }
function renderSaved() {
  savedEl.replaceChildren(...(saved.length ? saved.map((s, i) => el("li", {}, [el("button", { class: "name", textContent: `${s.name} (${s.bpm} bpm, ${NOTE_NAMES[s.rootPc] ?? "C"}, ${meterOf(s.meter).label})`, onclick: () => void loadMix(s) }),
    el("button", { class: "sm danger", textContent: "🗑", ariaLabel: `Delete ${s.name}`, onclick: async () => { if ((await ask(`Delete "${s.name}"?`, "Delete")) !== null) { saved.splice(i, 1); saveJson("mixes", saved); renderSaved(); } } })])) : [el("li", { class: "muted", textContent: "None yet. Build a mix, then press Save this mix." })]));
}
renderMeter(); renderCats(); renderLib(); renderStarters(); renderSaved(); sync();
void Promise.all(LOOPS.filter(l => l.asset).map(async l => { if (await assetExists(l.asset!.file)) present.add(l.id); })).then(() => renderLib());

document.addEventListener("keydown", ev => { const t = ev.target as HTMLElement; if (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(t.tagName)) return; if (ev.code === "Space") { ev.preventDefault(); void toggle(); } });

// beat dots and level meters
function frame() {
  const p = player;
  if (p) {
    const m = meterOf(meter); if (dots.children.length !== m.beatsPerBar) dots.replaceChildren(...Array.from({ length: m.beatsPerBar }, () => el("i")));
    const now = p.isPlaying ? Math.floor((p.positionBars() % 1) * m.beatsPerBar) : -1;
    [...dots.children].forEach((d, i) => d.classList.toggle("now", i === now));
    layersEl.querySelectorAll<HTMLElement>(".layer").forEach((row, i) => { const l = p.layers[i]; const fill = row.querySelector<HTMLElement>(".meter i"); if (l && fill) fill.style.width = `${Math.min(100, p.isPlaying && l.on ? p.level(l) * 140 : 0)}%`; });
  } else if (dots.children.length === 0) dots.replaceChildren(...Array.from({ length: 4 }, () => el("i")));
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
