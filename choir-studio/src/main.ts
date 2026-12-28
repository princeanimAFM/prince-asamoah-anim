import "./style.css";
import { BUILTIN_SONGS } from "./songs";
import { Engine, loadBuiltin, loadUser } from "./engine";
import { listUserSongs, saveUserSong, deleteUserSong, loadJson, saveJson, checkAudioFile, newId, MAX_STEMS, UserSong, UserStem } from "./storage";
import { formatTime, PARTS, PartName, PracticeMode } from "./music";

// Everything below builds the screen with textContent / properties (never innerHTML), so song titles and file names can't inject markup.
type Kids = (Node | string | null | false)[];
function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<Omit<HTMLElementTagNameMap[K], "style" | "dataset">> & { class?: string; style?: string; dataset?: Record<string, string>; title?: string } = {}, kids: Kids = []): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props as Record<string, unknown>)) {
    if (k === "class") e.className = String(v);
    else if (k === "style") e.style.cssText = String(v);
    else if (k === "dataset") Object.assign(e.dataset, v as Record<string, string>);
    else if (k.startsWith("aria") && k.length > 4) e.setAttribute("aria-" + k.slice(4).toLowerCase(), String(v));
    else (e as unknown as Record<string, unknown>)[k] = v;
  }
  for (const kid of kids) if (kid) e.append(kid);
  return e;
}
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

let engine: Engine | null = null;
let userSongs: UserSong[] = [];
let setlist: string[] = loadJson<string[]>("setlist", []);
let mode: "director" | "practice" = loadJson("mode", "director");
let currentId = "";
let currentUser: UserSong | null = null;
let rafOn = false;

const busy = el("div", { class: "busy", role: "status", ariaLive: "polite" }, [el("div", {}, [el("p", { id: "busyText", textContent: "Loading…" })])]);

function showBusy(text: string) { $("busyText").textContent = text; busy.classList.add("show"); }
function hideBusy() { busy.classList.remove("show"); }
const getEngine = () => (engine ??= new Engine());

// ---------- layout ----------
const app = $("app");
document.body.dataset.mode = mode;
const modeBtns = {
  director: el("button", { textContent: "Director (live)", onclick: () => setMode("director") }),
  practice: el("button", { textContent: "Practice (my part)", onclick: () => setMode("practice") }),
};
function setMode(m: "director" | "practice") {
  mode = m; document.body.dataset.mode = m; saveJson("mode", m);
  modeBtns.director.classList.toggle("on", m === "director"); modeBtns.practice.classList.toggle("on", m === "practice");
  modeBtns.director.setAttribute("aria-pressed", String(m === "director")); modeBtns.practice.setAttribute("aria-pressed", String(m === "practice"));
}

const titleEl = el("h2", { class: "title", textContent: "Choose a song to begin" });
const creditEl = el("p", { class: "muted", textContent: "Pick a song from the library on the right." });
const timeEl = el("span", { class: "time", textContent: "0:00 / 0:00" });
const playBtn = el("button", { class: "primary play", textContent: "▶ Play", onclick: () => togglePlay() });
const timeline = el("div", { class: "timeline", role: "slider", tabIndex: 0, ariaLabel: "Song position. Click to jump." });
const playhead = el("div", { class: "playhead" });
const loopBox = el("div", { class: "loopbox" }); loopBox.style.display = "none";
const chips = el("div", { class: "chips", role: "group", ariaLabel: "Sections to loop" });
const lyricsEl = el("div", { class: "lyrics", ariaLive: "polite", textContent: "" });
const mixerEl = el("div", { class: "mixer" });
const loopInfo = el("span", { class: "muted", textContent: "No loop" });
const tempoVal = el("span", { textContent: "100%" }); const keyVal = el("span", { textContent: "0" });
const tempo = el("input", { type: "range", min: "50", max: "120", step: "5", value: "100" });
const keyDown = el("button", { textContent: "−", title: "Down a semitone", ariaLabel: "Key down a semitone", onclick: () => changeKey(-1) });
const keyUp = el("button", { textContent: "+", title: "Up a semitone", ariaLabel: "Key up a semitone", onclick: () => changeKey(1) });
const speedNote = el("p", { class: "note", textContent: "" });
const reverb = el("input", { type: "range", min: "0", max: "60", value: "15" });
const master = el("input", { type: "range", min: "0", max: "100", value: "90" });
const countIn = el("input", { type: "checkbox" });
const loopToggle = el("button", { textContent: "⟳ Loop on/off", onclick: () => toggleLoop() });
const saveSec = el("button", { textContent: "Save loop as section", title: "Keep this loop for next time (your own songs)", onclick: () => saveSection() });
const libEl = el("ul", { class: "list" }); const setEl = el("ul", { class: "list" });
const partBtns = el("div", { class: "row part-btns", role: "group", ariaLabel: "Which part do you sing?" });
const modeSel = el("select", { ariaLabel: "Practice mode" }, [
  el("option", { value: "full", textContent: "Hear everything" }), el("option", { value: "learn", textContent: "Learn my part (others quiet)" }), el("option", { value: "sing", textContent: "Sing my part (it is muted)" }),
]);

app.append(
  el("header", {}, [el("h1", { textContent: "♪ Choir Studio" }), el("div", { class: "tabs", role: "group", ariaLabel: "Mode" }, [modeBtns.director, modeBtns.practice])]),
  el("main", {}, [
    el("div", { class: "grid" , style: "display:grid;gap:1rem" }, [
      el("section", { class: "card", ariaLabel: "Player" }, [
        titleEl, creditEl,
        el("div", { class: "row transport" }, [
          el("button", { textContent: "⏮", title: "Back to start (or loop start)", ariaLabel: "Back to start", onclick: () => { const e = getEngine(); e.seek(e.loopOn && e.loop ? e.loop.start : 0); } }),
          playBtn,
          el("button", { textContent: "⏹", title: "Stop", ariaLabel: "Stop", onclick: () => { engine?.stop(); updatePlayBtn(); } }),
          timeEl,
        ]),
        timeline,
        el("div", { class: "row" }, [
          el("button", { textContent: "Set loop start (A)", onclick: () => setLoopPoint("start") }),
          el("button", { textContent: "Set loop end (B)", onclick: () => setLoopPoint("end") }),
          loopToggle,
          el("button", { textContent: "Clear loop", onclick: () => { engine?.setLoop(null, false); refreshLoopUi(); } }),
          saveSec, loopInfo,
        ]),
        chips,
        lyricsEl,
      ]),
      el("section", { class: "card practice-only", ariaLabel: "Practice" }, [
        el("h2", { textContent: "Practice: my part" }),
        el("p", { class: "muted", textContent: "Choose the part you sing. The part guides are simple computer voices to help you find your notes." }),
        partBtns, el("div", { class: "row", style: "margin-top:.6rem" }, [el("label", { class: "ctl" }, ["Mode", modeSel])]),
      ]),
      el("section", { class: "card", ariaLabel: "Controls" }, [
        el("h2", { textContent: "Tempo, key and sound" }),
        el("div", { class: "grid2" }, [
          el("label", { class: "ctl" }, [el("span", {}, ["Tempo ", tempoVal]), tempo]),
          el("div", { class: "ctl" }, [el("span", {}, ["Key change: ", keyVal, " semitones"]), el("div", { class: "row" }, [keyDown, keyUp])]),
          el("label", { class: "ctl" }, ["Church hall echo", reverb]),
          el("label", { class: "ctl" }, ["Master volume", master]),
          el("label", { class: "row" }, [countIn, " Count-in (one bar of clicks)"]),
        ]),
        speedNote,
      ]),
      el("section", { class: "card", ariaLabel: "Mixer" }, [el("h2", { textContent: "Mixer (each stem on its own)" }), mixerEl]),
    ]),
    el("div", { style: "display:grid;gap:1rem" }, [
      el("section", { class: "card director-only", ariaLabel: "Setlist" }, [
        el("h2", { textContent: "Service setlist" }), setEl,
        el("div", { class: "row", style: "margin-top:.6rem" }, [
          el("button", { textContent: "⏭ Next song", onclick: () => nextInSetlist() }),
          el("button", { textContent: "Clear", onclick: () => { setlist = []; saveJson("setlist", setlist); renderLists(); } }),
        ]),
      ]),
      el("section", { class: "card", ariaLabel: "Library" }, [
        el("h2", { textContent: "Library" }), libEl,
        el("div", { class: "row", style: "margin-top:.6rem" }, [el("button", { class: "primary", textContent: "＋ Add your own song", onclick: () => openAdd() })]),
        el("p", { class: "note", textContent: "Songs you add stay on this device only. Nothing is uploaded. Only add music your church is allowed to use (check your CCLI/PRS/MCPS licences)." }),
      ]),
    ]),
  ]),
  el("footer", { textContent: "Choir Studio · built-in songs are out of copyright · guide voices are simplified, please check by ear." }),
  busy,
);
modeBtns[mode].classList.add("on"); setMode(mode);

for (const p of PARTS) {
  const names: Record<PartName, string> = { S: "Soprano", A: "Alto", T: "Tenor", B: "Bass" };
  const b = el("button", { textContent: p, title: names[p], ariaLabel: names[p], onclick: () => { const e = getEngine(); e.practicePart = e.practicePart === p ? null : p; syncPractice(); } });
  partBtns.append(b);
}
function syncPractice() {
  const e = getEngine(); [...partBtns.children].forEach((c, i) => { c.classList.toggle("on", e.practicePart === PARTS[i]); (c as HTMLElement).setAttribute("aria-pressed", String(e.practicePart === PARTS[i])); }); e.applyGains();
}
modeSel.onchange = () => { getEngine().practiceMode = modeSel.value as PracticeMode; syncPractice(); };

// ---------- transport ----------
async function togglePlay() {
  const e = getEngine(); if (!e.hasSong) return;
  if (e.isPlaying) e.pause(); else await e.play();
  updatePlayBtn();
}
function updatePlayBtn() { playBtn.textContent = engine?.isPlaying ? "⏸ Pause" : "▶ Play"; }
function toggleLoop() { const e = getEngine(); if (!e.loop) return; e.setLoop(e.loop, !e.loopOn); refreshLoopUi(); }
function setLoopPoint(which: "start" | "end") {
  const e = getEngine(); if (!e.song) return; const p = e.position();
  const cur = e.loop ?? { start: 0, end: e.song.length };
  const next = which === "start" ? { start: p, end: Math.max(cur.end, p + 1) } : { start: Math.min(cur.start, p - 1 < 0 ? 0 : p - 1), end: p };
  if (next.end - next.start < 0.5) return;
  e.setLoop(next, true); refreshLoopUi();
}
function loopSection(i: number) {
  const e = getEngine(); const s = e.song?.sections[i]; if (!s) return;
  const same = e.loopOn && e.loop && Math.abs(e.loop.start - s.start) < 0.01 && Math.abs(e.loop.end - s.end) < 0.01;
  if (same) e.setLoop(null, false); else { e.setLoop({ start: s.start, end: s.end }, true); e.seek(s.start); }
  refreshLoopUi();
}
function refreshLoopUi() {
  const e = getEngine(); const song = e.song;
  loopBox.style.display = song && e.loop ? "block" : "none";
  if (song && e.loop) { loopBox.style.left = `${(e.loop.start / song.length) * 100}%`; loopBox.style.width = `${((e.loop.end - e.loop.start) / song.length) * 100}%`; }
  loopInfo.textContent = e.loop ? `${e.loopOn ? "Looping" : "Loop off"}: ${formatTime(e.loop.start)}–${formatTime(e.loop.end)}` : "No loop";
  loopToggle.classList.toggle("on", e.loopOn);
  [...chips.children].forEach((c, i) => { const s = song?.sections[i]; c.classList.toggle("on", !!(s && e.loopOn && e.loop && Math.abs(e.loop.start - s.start) < 0.01 && Math.abs(e.loop.end - s.end) < 0.01)); });
  updatePlayBtn();
}
async function saveSection() {
  const e = getEngine(); if (!currentUser || !e.loop) { alert("Set a loop first. You can save sections for songs you added yourself."); return; }
  const name = window.prompt("Name this section (for example Chorus):", "")?.trim().slice(0, 40); if (!name) return;
  currentUser.sections.push({ name, start: e.loop.start, end: e.loop.end }); await saveUserSong(currentUser); await openSong(currentUser.id);
}
timeline.addEventListener("pointerdown", ev => {
  const e = getEngine(); if (!e.song) return; const r = timeline.getBoundingClientRect(); e.seek(((ev.clientX - r.left) / r.width) * e.song.length);
});
timeline.addEventListener("keydown", ev => { const e = getEngine(); if (!e.song) return; if (ev.key === "ArrowRight") e.seek(e.position() + 5); if (ev.key === "ArrowLeft") e.seek(e.position() - 5); });
document.addEventListener("keydown", ev => {
  const t = ev.target as HTMLElement; if (["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(t.tagName) || t.closest("dialog")) return;
  if (ev.code === "Space") { ev.preventDefault(); void togglePlay(); } else if (ev.key.toLowerCase() === "l") toggleLoop();
});

// ---------- tempo, key, sound ----------
tempo.onchange = async () => {
  const e = getEngine(); if (!e.song) return; const v = Number(tempo.value) / 100; tempoVal.textContent = `${tempo.value}%`; e.tempo = v;
  if (e.song.builtin) { showBusy("Changing tempo…"); await e.rerender((d, t) => $("busyText").textContent = `Changing tempo… ${d}/${t}`); hideBusy(); refreshSong(); } else e.setRate(v);
};
tempo.oninput = () => { tempoVal.textContent = `${tempo.value}%`; };
async function changeKey(d: number) {
  const e = getEngine(); if (!e.song?.builtin) return; const next = e.transpose + d; if (next < -6 || next > 6) return;
  e.transpose = next; keyVal.textContent = next > 0 ? `+${next}` : String(next);
  showBusy("Changing key…"); await e.rerender((a, t) => $("busyText").textContent = `Changing key… ${a}/${t}`); hideBusy();
}
reverb.oninput = () => getEngine().setReverb(Number(reverb.value) / 100);
master.oninput = () => getEngine().setMaster(Number(master.value) / 100);
countIn.onchange = () => { getEngine().countIn = countIn.checked; };

// ---------- loading songs ----------
function refreshSong() {
  const e = getEngine(), s = e.song; if (!s) return;
  titleEl.textContent = s.title; creditEl.textContent = s.credit;
  timeline.replaceChildren(...s.sections.map(sec => { const d = el("div", { class: "sec", textContent: sec.name }); d.style.left = `${(sec.start / s.length) * 100}%`; d.style.width = `${((sec.end - sec.start) / s.length) * 100}%`; return d; }), loopBox, playhead);
  chips.replaceChildren(...s.sections.map((sec, i) => el("button", { textContent: `⟳ ${sec.name}`, onclick: () => loopSection(i) })));
  keyDown.disabled = keyUp.disabled = !s.builtin; saveSec.disabled = !currentUser;
  speedNote.textContent = s.builtin ? "Tempo and key are re-made exactly, with no change in sound quality." : "For your own recordings, tempo changes the speed and the pitch together. Key change is only for the built-in songs.";
  refreshLoopUi();
}
function buildMixer() {
  const e = getEngine();
  mixerEl.replaceChildren(...e.tracks.map(t => {
    const vol = el("input", { type: "range", min: "0", max: "120", value: String(Math.round(t.volume * 100)), ariaLabel: `${t.spec.name} volume` });
    const m = el("button", { class: "m" + (t.mute ? " on" : ""), textContent: "M", title: "Mute", ariaLabel: `Mute ${t.spec.name}` });
    const so = el("button", { class: "s", textContent: "S", title: "Solo", ariaLabel: `Solo ${t.spec.name}` });
    vol.oninput = () => { t.volume = Number(vol.value) / 100; e.applyGains(); };
    m.onclick = () => { t.mute = !t.mute; m.classList.toggle("on", t.mute); e.applyGains(); };
    so.onclick = () => { t.solo = !t.solo; so.classList.toggle("on", t.solo); e.applyGains(); };
    const meter = el("div", { class: "meter" }, [el("i")]);
    (meter as HTMLElement & { fill?: HTMLElement }).fill = meter.firstElementChild as HTMLElement;
    return el("div", { class: `trk ${t.spec.group}`, dataset: { id: t.spec.id } }, [el("span", { textContent: t.spec.name }), vol, m, so, meter]);
  }));
}
async function openSong(id: string) {
  const e = getEngine(); const builtin = BUILTIN_SONGS.find(s => s.id === id); const user = userSongs.find(s => s.id === id);
  if (!builtin && !user) return;
  showBusy("Getting the song ready…");
  try {
    e.stop();
    if (builtin) { currentUser = null; await loadBuiltin(e, builtin, (d, t) => $("busyText").textContent = `Making the band and voices… ${d}/${t}`); }
    else if (user) { currentUser = user; await loadUser(e, user, (d, t) => $("busyText").textContent = `Reading your audio… ${d}/${t}`); }
    currentId = id; tempo.value = "100"; tempoVal.textContent = "100%"; keyVal.textContent = "0";
    e.practiceMode = modeSel.value as PracticeMode;
    buildMixer(); refreshSong(); syncPractice(); renderLists();
  } catch (err) {
    alert(`Sorry, that song could not be opened. ${err instanceof Error ? err.message : ""}`);
  } finally { hideBusy(); }
}
function nextInSetlist() {
  if (!setlist.length) return; const i = setlist.indexOf(currentId); void openSong(setlist[(i + 1) % setlist.length]);
}

// ---------- library and setlist ----------
const titleOf = (id: string) => BUILTIN_SONGS.find(s => s.id === id)?.title ?? userSongs.find(s => s.id === id)?.title ?? null;
function renderLists() {
  const all = [...BUILTIN_SONGS.map(s => ({ id: s.id, title: s.title, user: false })), ...userSongs.map(s => ({ id: s.id, title: s.title, user: true }))];
  libEl.replaceChildren(...all.map(s => el("li", { class: s.id === currentId ? "cur" : "" }, [
    el("button", { class: "name", textContent: (s.user ? "♫ " : "") + s.title, onclick: () => void openSong(s.id) }),
    el("button", { class: "sm", textContent: "＋", title: "Add to setlist", ariaLabel: `Add ${s.title} to setlist`, onclick: () => { if (!setlist.includes(s.id)) setlist.push(s.id); saveJson("setlist", setlist); renderLists(); } }),
    s.user && el("button", { class: "sm danger", textContent: "🗑", title: "Delete", ariaLabel: `Delete ${s.title}`, onclick: async () => { if (confirm(`Delete "${s.title}" from this device?`)) { await deleteUserSong(s.id); setlist = setlist.filter(x => x !== s.id); saveJson("setlist", setlist); userSongs = await listUserSongs(); renderLists(); } } }),
  ])));
  const valid = setlist.filter(id => titleOf(id)); if (valid.length !== setlist.length) { setlist = valid; saveJson("setlist", setlist); }
  setEl.replaceChildren(...(setlist.length ? setlist.map((id, i) => el("li", { class: id === currentId ? "cur" : "" }, [
    el("span", { textContent: `${i + 1}.`, class: "muted" }),
    el("button", { class: "name", textContent: titleOf(id) ?? "", onclick: () => void openSong(id) }),
    el("button", { class: "sm", textContent: "▲", ariaLabel: "Move up", disabled: i === 0, onclick: () => { [setlist[i - 1], setlist[i]] = [setlist[i], setlist[i - 1]]; saveJson("setlist", setlist); renderLists(); } }),
    el("button", { class: "sm", textContent: "▼", ariaLabel: "Move down", disabled: i === setlist.length - 1, onclick: () => { [setlist[i + 1], setlist[i]] = [setlist[i], setlist[i + 1]]; saveJson("setlist", setlist); renderLists(); } }),
    el("button", { class: "sm danger", textContent: "✕", ariaLabel: "Remove from setlist", onclick: () => { setlist.splice(i, 1); saveJson("setlist", setlist); renderLists(); } }),
  ])) : [el("li", { class: "muted", textContent: "Empty. Use ＋ in the library." })]));
}

// ---------- add your own song ----------
function openAdd() {
  const dlg = el("dialog"); const err = el("p", { class: "err", role: "alert" });
  const title = el("input", { type: "text", maxLength: 80, required: true }); const bpm = el("input", { type: "number", min: "30", max: "240", value: "100" });
  const bpb = el("input", { type: "number", min: "2", max: "12", value: "4" }); const lyr = el("textarea", { rows: 4, maxLength: 5000, placeholder: "Optional: paste the words" });
  const files = el("input", { type: "file", multiple: true, accept: "audio/*,.mp3,.wav,.ogg,.m4a,.flac,.aac" });
  const stemList = el("div", { class: "mixer" }); let picked: { file: File; name: HTMLInputElement; part: HTMLSelectElement }[] = [];
  files.onchange = () => {
    err.textContent = ""; picked = []; stemList.replaceChildren();
    const chosen = [...(files.files ?? [])]; if (chosen.length > MAX_STEMS) { err.textContent = `Up to ${MAX_STEMS} files per song.`; return; }
    for (const f of chosen) {
      const bad = checkAudioFile(f); if (bad) { err.textContent = bad; picked = []; stemList.replaceChildren(); return; }
      const name = el("input", { type: "text", maxLength: 40, value: f.name.replace(/\.[^.]+$/, "").slice(0, 40) });
      const part = el("select", { ariaLabel: `Voice part for ${f.name}` }, [el("option", { value: "", textContent: "Not a voice part" }), ...PARTS.map(p => el("option", { value: p, textContent: { S: "Soprano", A: "Alto", T: "Tenor", B: "Bass" }[p] }))]);
      picked.push({ file: f, name, part }); stemList.append(el("div", { class: "row" }, [name, part]));
    }
    if (!title.value && chosen.length) title.value = chosen[0].name.replace(/\.[^.]+$/, "").slice(0, 80);
  };
  const form = el("form", { method: "dialog" }, [
    el("h2", { textContent: "Add your own song" }),
    el("p", { class: "muted", textContent: "Add one recording, or several stems that line up together (piano, backing vocals, each choir part…). They stay on this device." }),
    el("label", { class: "ctl" }, ["Song name", title]),
    el("div", { class: "row" }, [el("label", { class: "ctl" }, ["Tempo (beats per minute)", bpm]), el("label", { class: "ctl" }, ["Beats in a bar", bpb])]),
    el("label", { class: "ctl" }, ["Audio files (all the same length)", files]), stemList,
    el("label", { class: "ctl" }, ["Words (optional)", lyr]), err,
    el("div", { class: "row" }, [
      el("button", { class: "primary", type: "submit", textContent: "Save song" }),
      el("button", { type: "button", textContent: "Cancel", onclick: () => dlg.close() }),
    ]),
  ]);
  form.onsubmit = async ev => {
    ev.preventDefault();
    if (!picked.length) { err.textContent = "Choose at least one audio file."; return; }
    const stems: UserStem[] = picked.map(p => ({ name: p.name.value.trim() || p.file.name.slice(0, 40), part: (p.part.value || undefined) as PartName | undefined, blob: p.file }));
    const song: UserSong = { id: newId(), title: title.value.trim().slice(0, 80) || "Untitled", bpm: Math.min(240, Math.max(30, Number(bpm.value) || 100)), beatsPerBar: Math.min(12, Math.max(2, Number(bpb.value) || 4)), lyrics: lyr.value.slice(0, 5000), stems, sections: [], createdAt: Date.now() };
    try { await saveUserSong(song); } catch { err.textContent = "Could not save on this device (the browser may be out of space or blocking storage)."; return; }
    userSongs = await listUserSongs(); dlg.close(); renderLists(); await openSong(song.id);
  };
  dlg.append(form); dlg.addEventListener("close", () => dlg.remove()); document.body.append(dlg); dlg.showModal();
}

// ---------- animation loop ----------
function frame() {
  const e = engine; const s = e?.song;
  if (e && s) {
    e.tick(); const pos = e.position();
    playhead.style.left = `${(pos / s.length) * 100}%`; timeline.ariaValueText = formatTime(pos);
    timeEl.textContent = `${formatTime(pos)} / ${formatTime(s.length)}`;
    const sec = s.sections.find(x => pos >= x.start && pos < x.end); const text = s.builtin ? (sec?.lyrics ?? "") : s.lyrics;
    if (lyricsEl.textContent !== text) lyricsEl.textContent = text;
    mixerEl.querySelectorAll<HTMLElement>(".trk").forEach((row, i) => { const t = e.tracks[i]; const fill = row.querySelector<HTMLElement>(".meter i"); if (t && fill) fill.style.width = `${Math.min(100, e.isPlaying ? e.level(t) * 140 : 0)}%`; });
    if (!e.isPlaying && playBtn.textContent !== "▶ Play") updatePlayBtn();
  }
  if (rafOn) requestAnimationFrame(frame);
}
rafOn = true; requestAnimationFrame(frame);

(async () => { try { userSongs = await listUserSongs(); } catch { userSongs = []; } renderLists(); })();
