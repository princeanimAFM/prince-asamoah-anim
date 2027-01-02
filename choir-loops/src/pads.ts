// "Make a loop": a full-screen set of percussion pads. Taps are recorded in time with a click while the loop goes round, one sound on top of another.
import { el } from "./dom";
import { clampBpm } from "./grid";
import { newId } from "./addloop";
import { checkFile } from "./own";
import { addOwn, keepSound, mySound } from "./ownstore";
import { addHit, BAR_CHOICES, beatsOf, blank, dropSound, due, MY_SLOTS, MySlot, isMine, oneHit, Pattern, placed, readPattern, setBars, SoundId, soundsIn, tapDelay, Tidy } from "./pattern";
import { Hitter, KIT_FILE, loadAsset, MySounds, renderPattern, SAMPLE_RATE } from "./sounds";
import { meterOf, METERS } from "./theory";

export interface PadHelp {
  ask(text: string, ok: string, opts?: { input?: boolean; cancel?: boolean; value?: string }): Promise<string | null>; tell(text: string): void;
  load<T>(key: string, fallback: T): T; save(key: string, value: unknown): boolean;
  /** Keeps the screen on and the sound going while the loop plays. */
  awake(on: boolean, name: string, play: () => void, stop: () => void): void;
}
export interface Made { id: string; kept: boolean }

const PADS: { s: SoundId; name: string; hue: number }[] = [
  { s: "bellh", name: "High bell", hue: 44 }, { s: "belll", name: "Low bell", hue: 44 }, { s: "cow", name: "Cowbell", hue: 44 }, { s: "tamb", name: "Tambourine", hue: 20 }, { s: "my1", name: "My sound 1", hue: 150 },
  { s: "shake", name: "Shaker", hue: 200 }, { s: "beads", name: "Beaded shaker", hue: 200 }, { s: "wood", name: "Wood block", hue: 20 }, { s: "clave", name: "Claves", hue: 20 }, { s: "my2", name: "My sound 2", hue: 150 },
  { s: "bongh", name: "High bongo", hue: 285 }, { s: "bongl", name: "Low bongo", hue: 285 }, { s: "slap", name: "Conga slap", hue: 255 }, { s: "conh", name: "High conga", hue: 255 }, { s: "my3", name: "My sound 3", hue: 150 },
  { s: "clap", name: "Claps", hue: 345 }, { s: "conm", name: "Middle conga", hue: 255 }, { s: "conl", name: "Low conga", hue: 255 }, { s: "deep", name: "Deep drum", hue: 285 }, { s: "my4", name: "My sound 4", hue: 150 },
];

/** Opens the pads. `edit` is a loop made here before. Resolves to the saved loop, or null if the person left without saving. */
export async function openPads(help: PadHelp, edit?: { id: string; name: string; pattern: Pattern }, ready: () => void = () => undefined): Promise<Made | null> {
  const kit = await loadAsset(KIT_FILE), mine: MySounds = new Map();
  const names: Partial<Record<MySlot, string>> = { ...help.load<Partial<Record<MySlot, string>>>("padNames", {}) };
  const toBuffer = (ch: Float32Array[]) => { const b = new AudioBuffer({ length: ch[0].length, numberOfChannels: ch.length, sampleRate: SAMPLE_RATE }); ch.forEach((c, i) => b.copyToChannel(c as Float32Array<ArrayBuffer>, i)); return b; };
  for (const s of MY_SLOTS) { const ch = (edit && await mySound(s, edit.id)) ?? await mySound(s); if (ch) mine.set(s, toBuffer(ch)); }

  return new Promise(done => {
    // a context of its own at the tablet's own rate: that is the quickest path from tap to sound
    const ctx = new AudioContext({ latencyHint: "interactive" }), master = ctx.createGain(), limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -3; limit.knee.value = 2; limit.ratio.value = 20; limit.attack.value = 0.002; limit.release.value = 0.1; master.gain.value = 0.9; master.connect(limit).connect(ctx.destination);
    const hitter = new Hitter(ctx, master, kit, mine);                          // what is tapped
    let bus = ctx.createGain(), looper = hitter;                               // what the loop plays: new for each Play, so Stop can silence all of it
    let p: Pattern = edit ? edit.pattern : readPattern(help.load<unknown>("padDraft", null)) ?? blank();
    let playing = false, rec = false, click = true, saving = false, changed = false, leaving = false, result: Made | null = null;
    let t0 = 0, sent = 0, lastPass = -1;                                       // t0: the moment beat 0 is played. sent: beats already handed to the sound system
    const history: Pattern[] = [], ahead: { at: number; off: number }[] = [];
    let delay = help.load<number | null>("padDelay", null);

    // ---------- time ----------
    const spb = () => 60 / p.bpm, beatAt = (t: number) => (t - t0) / spb();
    /** The sound clock moves in jumps. Following its furthest point against the screen's clock gives a smooth time for each tap. */
    const clock = () => { const now = performance.now() / 1000, off = ctx.currentTime - now;
      if (ctx.state !== "running" || (ahead.length && off < ahead[ahead.length - 1].off - 0.15)) ahead.length = 0;                       // it had stopped: start measuring again
      ahead.push({ at: now, off }); while (ahead[0].at < now - 3) ahead.shift(); return ahead.reduce((m, a) => Math.max(m, a.off), -Infinity); };
    const late = () => typeof delay === "number" && delay > -0.11 && delay < 0.6 ? delay : Math.min(0.25, (ctx.outputLatency || ctx.baseLatency || 0.02) + 0.03);
    const tapTime = (ev: Event) => ev.timeStamp / 1000 + clock();
    function tick(t: number, strong: boolean, to: AudioNode = bus) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = "square"; o.frequency.value = strong ? 1700 : 1100; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.16, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.045); o.connect(g).connect(to); o.start(t); o.stop(t + 0.06); }
    /** Hands over everything due in the next moment. Browsers slow this timer down when the screen is off, so it then works further ahead. */
    function pump() {
      clock(); if (!playing) return; if (ctx.state !== "running") { void ctx.resume().catch(() => undefined); return; }
      const upTo = beatAt(ctx.currentTime + (document.hidden ? 2.5 : 0.12)); if (upTo <= sent) return;
      const from = Math.max(sent, beatAt(ctx.currentTime - 0.05)), when = (b: number) => Math.max(ctx.currentTime, t0 + b * spb());   // after an interruption, skip what was missed
      for (const h of due(p, from, upTo)) looper.hit(h.s, when(h.beat), h.v, p.level[h.s]);
      const per = meterOf(p.meter).beatsPerBar; for (let b = Math.ceil(from - 1e-9); b < upTo - 1e-9; b++) if (b < 0 || click) tick(when(b), ((b % per) + per) % per === 0);
      sent = upTo;
    }
    /** Back from a dark screen, seconds of sound are already on their way. Take them back, so that a change is heard at once. */
    function reseat() { if (!playing || (sent - beatAt(ctx.currentTime)) * spb() < 0.3) return; hush(); newBus(); sent = beatAt(ctx.currentTime + 0.02); }
    const hush = () => { const old = bus; old.gain.setTargetAtTime(0, ctx.currentTime, 0.015); setTimeout(() => old.disconnect(), 200); }, newBus = () => { bus = ctx.createGain(); bus.connect(master); looper = new Hitter(ctx, bus, kit, mine); };
    const timer = setInterval(pump, 25);
    const hidden = () => { if (document.hidden && rec) { rec = false; draw(); } if (!document.hidden) reseat(); pump(); }; document.addEventListener("visibilitychange", hidden);

    // ---------- actions ----------
    const keepDraft = () => { changed = true; if (!edit) help.save("padDraft", p); };
    const change = (next: Pattern, undoable = true) => { if (undoable) { history.push(p); if (history.length > 60) history.shift(); } p = next; keepDraft(); draw(); };
    async function start(withCount: boolean) {
      if (!dlg.isConnected) return; await ctx.resume(); if (playing || !dlg.isConnected) return; const n = withCount ? -meterOf(p.meter).beatsPerBar : 0;
      p = { ...p, hits: p.hits.map(h => ({ ...h, from: undefined })) }; t0 = ctx.currentTime + 0.12 - n * spb(); sent = n; lastPass = -1; playing = true; newBus(); pump(); draw();
      help.awake(true, "New loop", () => void start(false), stop);
    }
    function stop() { if (!playing && !rec) return; playing = rec = false; hush(); draw(); help.awake(false, "", () => undefined, () => undefined); }
    async function record() { if (rec) { rec = false; draw(); return; } rec = true; lastPass = -1; if (playing) draw(); else await start(true); }
    /** One go round the loop is one step back, so a round that went wrong is a single tap to remove. */
    function undo() { const last = history.pop(); if (!last) return; const gone = (s: SoundId) => !p.hits.some(h => h.s === s);   // settings changed since then stay, except for a sound that is being brought back
      p = { ...last, bpm: p.bpm, tidy: p.tidy, meter: p.meter, level: { ...last.level, ...p.level }, mute: [...p.mute, ...last.mute.filter(s => gone(s) && !p.mute.includes(s))], hits: last.hits.map(h => ({ ...h, from: undefined })) }; lastPass = -1; keepDraft(); draw(); }
    function setSpeed(n: number) { const bpm = clampBpm(n); if (bpm === p.bpm) return; const now = ctx.currentTime, b = beatAt(now); p = { ...p, bpm }; t0 = now - b * spb(); keepDraft(); draw(); }

    function tap(s: SoundId, v: number, ev: Event) {
      void ctx.resume(); if (isMine(s) && !mine.has(s)) { pick(s); return; }
      hitter.hit(s, ctx.currentTime, v, p.level[s]); if (!rec || !playing) return;
      const beat = beatAt(tapTime(ev) - late()); if (beat < -0.5 / meterOf(p.meter).sub) return;                                     // still counting in
      const pass = Math.max(0, Math.floor((beat + 0.5 / meterOf(p.meter).sub) / beatsOf(p))); if (pass !== lastPass) { history.push(p); if (history.length > 60) history.shift(); lastPass = pass; }
      p = addHit(p, s, beat, v); if (p.mute.includes(s)) p = { ...p, mute: p.mute.filter(m => m !== s) }; keepDraft(); drawRows();
    }

    // ---------- your own sounds ----------
    let slot: MySlot = "my1";
    const picker = el("input", { type: "file", accept: "audio/*,.mp3,.m4a,.wav,.aac,.ogg,.flac,.mp4", hidden: true, ariaLabel: "Choose a sound", onchange: () => { const f = picker.files?.[0]; picker.value = ""; if (f) void useSound(slot, f); } });
    const pick = (s: MySlot) => { slot = s; stop(); picker.click(); };
    async function useSound(s: MySlot, f: File) {
      const bad = checkFile(f); if (bad) { help.tell(bad); return; } let ch: Float32Array[] | null;
      try { if (f.size > 20e6) throw new Error(); const b = await new OfflineAudioContext(1, 1, SAMPLE_RATE).decodeAudioData(await f.arrayBuffer()); ch = oneHit(Array.from({ length: Math.min(2, b.numberOfChannels) }, (_, c) => b.getChannelData(c)), SAMPLE_RATE); }
      catch { help.tell("This tablet or browser can't read that file as a short sound. Try an mp3, m4a or wav of one hit."); return; }
      if (!dlg.isConnected) return; if (!ch) { help.tell("That recording is silent."); return; }
      const name = (await help.ask("Name this sound", "Save", { input: true, value: f.name.replace(/\.[^.]*$/, "").replace(/[_-]+/g, " ").trim().slice(0, 20) }))?.slice(0, 20); if (name === undefined || !dlg.isConnected) return;
      mine.set(s, toBuffer(ch)); names[s] = name || PADS.find(x => x.s === s)!.name; help.save("padNames", names); drawPads(); draw(); hitter.hit(s, ctx.currentTime, 0.9);
      if (!await keepSound(s, ch)) help.tell("This browser wouldn't store the sound, so it will only last until you close this page.");
    }

    // ---------- saving and leaving ----------
    async function save() {
      if (saving) return; if (!p.hits.some(h => !p.mute.includes(h.s))) { help.tell(p.hits.length ? "Every sound is switched off. Switch one on first." : "Press Record and tap some pads first."); return; }
      const lost = soundsIn(p).find(s => isMine(s) && !p.mute.includes(s) && !mine.has(s)); if (lost) { help.tell(`The sound for "${nameOf(lost)}" is missing. Choose it again on its pad, or delete it from the loop.`); return; }
      saving = true; stop();
      try {
        const text = edit ? "Keep this name to update the loop, or type a new one to save a copy" : "Name your loop";
        const name = (await help.ask(text, "Save", { input: true, value: edit?.name ?? "" }))?.slice(0, 40); if (name === undefined) return;
        const clean = readPattern(p)!, b = await renderPattern(clean, mine), id = edit && (name === edit.name || !name) ? edit.id : newId();
        const kept = await addOwn({ id, name: name || edit?.name || "My loop", meter: clean.meter, bars: clean.bars, bpm: clean.bpm, createdAt: Date.now(), pattern: clean }, [b.getChannelData(0), b.getChannelData(1)]);
        for (const s of soundsIn(clean)) { const m = isMine(s) && mine.get(s); if (m) await keepSound(s as MySlot, Array.from({ length: m.numberOfChannels }, (_, c) => m.getChannelData(c)), id); }
        if (!edit && kept) help.save("padDraft", null); result = { id, kept }; leaving = true; dlg.close();
      } catch { help.tell("Sorry, that loop could not be made."); } finally { saving = false; }
    }
    async function leave() { if (saving) return; stop(); if (edit && changed && (await help.ask("Leave without saving your changes?", "Leave")) === null) return; leaving = true; dlg.close(); }

    /** Measures how late this tablet is, from taps along to a click. */
    function fixDelay() {
      stop(); const gap = 0.6, taps: number[] = []; let first = 0, ticks: ReturnType<typeof setInterval> | undefined, next = 0; const clicks = ctx.createGain(); clicks.connect(ctx.destination);
      const say = el("p", { role: "status", ariaLive: "polite", textContent: "Turn the sound up, press Start, then tap the big button in time with the click, 12 times." });
      const finish = () => { clearInterval(ticks); ticks = undefined; clicks.gain.value = 0; const d = tapDelay(taps.slice(3), gap); go.hidden = false; big.hidden = true;
        if (d === null) { say.textContent = "Those taps were a bit uneven. Try again and follow the click."; go.textContent = "Try again"; return; }
        delay = d; help.save("padDelay", d); say.textContent = d > 0.25 ? "Saved. Your sound is very late, which usually means Bluetooth. Playing will feel much better on the tablet's own speaker or with a cable." : "Saved. Your taps will now land where you meant them."; go.textContent = "Do it again"; };
      const go = el("button", { type: "button" as const, class: "primary", textContent: "Start", onclick: () => { void ctx.resume().then(() => { if (!box.isConnected) return; taps.length = 0; clicks.gain.value = 1; first = ctx.currentTime + 0.3; next = 0; go.hidden = true; big.hidden = false; say.textContent = "Tap with the click…";
        clearInterval(ticks); ticks = setInterval(() => { clock(); while (first + next * gap < ctx.currentTime + 0.15) { tick(first + next * gap, true, clicks); next++; } }, 25); }); } });
      const big = el("button", { type: "button" as const, class: "bigtap", hidden: true, textContent: "Tap", onpointerdown: ev => { ev.preventDefault(); taps.push(tapTime(ev) - first); if (taps.length >= 12) finish(); else say.textContent = `Tap with the click… ${12 - taps.length} to go`; } });
      const box = el("dialog", { class: "ask", ariaLabel: "Fix the delay", onclose: () => { clearInterval(ticks); clicks.disconnect(); box.remove(); } }, [el("h2", { class: "now", textContent: "Fix the delay" }), say, big, el("div", { class: "row", style: "justify-content:flex-end;margin-top:1rem" }, [el("button", { type: "button" as const, textContent: "Close", onclick: () => box.close() }), go])]);
      document.body.append(box); box.showModal();
    }

    // ---------- the screen ----------
    const b = (text: string, aria: string, onclick: () => void, cls = "") => el("button", { type: "button" as const, textContent: text, ariaLabel: aria, class: cls, onclick });
    const recB = b("● Record", "Record", () => void record(), "rec"), playB = b("▶ Play", "Play", () => { if (playing) stop(); else void start(false); }), undoB = b("↶ Undo", "Undo", undo), saveB = b("Save", "Save loop", () => void save(), "primary");
    const padsEl = el("div", { class: "padgrid", role: "group", ariaLabel: "Pads" }), rowsEl = el("div", { class: "padrows" }), bpmEl = el("strong", { class: "padbpm" }), hint = el("p", { class: "muted padhint", role: "status" });
    const barsEl = el("div", { class: "chips" }), tidyEl = el("div", { class: "chips" }), feelEl = el("div", { class: "chips" });
    const clickC = el("input", { type: "checkbox", checked: true, onchange: () => { click = clickC.checked; } });
    const lights = new Map<SoundId, HTMLElement>();
    function drawPads() {
      lights.clear(); padsEl.replaceChildren(...PADS.map(({ s, name, hue }) => {
        const empty = isMine(s) && !mine.has(s), label = isMine(s) ? (empty ? "+ My sound" : names[s] ?? name) : name;
        const strength = (ev: PointerEvent) => { const r = (ev.currentTarget as HTMLElement).getBoundingClientRect(); return Math.min(1, Math.max(0.3, 0.3 + 0.85 * (ev.clientY - r.top) / r.height)); };   // soft at the top, loud at the bottom
        const flash = () => { pad.classList.remove("hit"); void pad.offsetWidth; pad.classList.add("hit"); };
        const pad = el("button", { type: "button" as const, class: "pad" + (isMine(s) ? " own" : "") + (empty ? " empty" : ""), style: `--h:${hue}`, ariaLabel: empty ? `${name}: choose a sound` : label,
          onpointerdown: ev => { if (empty || ev.button > 0) return; ev.preventDefault(); tap(s, strength(ev), ev); flash(); },
          onclick: ev => { if (empty) pick(s as MySlot); else if (ev.detail === 0) { tap(s, 0.85, ev); flash(); } },                // keyboards and screen readers
          oncontextmenu: ev => ev.preventDefault() }, [el("span", { textContent: label })]);
        lights.set(s, pad); return pad;
      }));
    }
    const chips = <T,>(box: HTMLElement, list: { v: T; t: string }[], now: T, set: (v: T) => void) => box.replaceChildren(...list.map(x => el("button", { type: "button" as const, textContent: x.t, class: x.v === now ? "on" : "", ariaPressed: String(x.v === now), onclick: () => set(x.v) })));
    const nameOf = (s: SoundId) => (isMine(s) ? names[s] : undefined) ?? PADS.find(x => x.s === s)!.name;
    function drawRows() {
      const n = beatsOf(p), per = meterOf(p.meter).beatsPerBar; undoB.disabled = !history.length;
      rowsEl.replaceChildren(...soundsIn(p).map(s => {
        const off = p.mute.includes(s), lev = el("input", { type: "range", min: "10", max: "150", value: String(Math.round((p.level[s] ?? 1) * 100)), ariaLabel: `${nameOf(s)} volume`, oninput: () => { p = { ...p, level: { ...p.level, [s]: Number(lev.value) / 100 } }; keepDraft(); } });
        const lane = el("div", { class: "lane", ariaHidden: "true" }, [...Array.from({ length: n }, (_, i) => el("i", { class: i % per ? "beat" : "beat bar", style: `left:${i / n * 100}%` })), ...p.hits.filter(h => h.s === s).map(h => el("b", { style: `left:${placed(p, h.t) / n * 100}%;height:${30 + 70 * h.v}%` }))]);
        return el("div", { class: "padrow" + (off ? " off" : ""), style: `--h:${PADS.find(x => x.s === s)!.hue}` }, [el("div", { class: "rowtop" }, [el("span", { class: "gname", textContent: nameOf(s) }), lev,
          el("button", { type: "button" as const, class: "sm", textContent: off ? "Off" : "On", ariaLabel: `${nameOf(s)} on`, ariaPressed: String(!off), onclick: () => change({ ...p, mute: off ? p.mute.filter(m => m !== s) : [...p.mute, s] }, false) }), b("✕", `Delete ${nameOf(s)}`, () => change(dropSound(p, s)), "sm danger")]), lane]);
      }));
      if (!p.hits.length) rowsEl.replaceChildren(el("p", { class: "muted", textContent: "Each sound you record shows up here, so you can turn it down, switch it off or delete just that one." }));
    }
    function draw() {
      recB.classList.toggle("live", rec); recB.textContent = rec ? "● Recording" : "● Record"; recB.setAttribute("aria-pressed", String(rec)); playB.textContent = playing ? "■ Stop" : "▶ Play"; playB.setAttribute("aria-label", playing ? "Stop" : "Play"); bpmEl.textContent = String(Math.round(p.bpm));
      hint.textContent = rec ? "Keep adding sounds as it goes round. Press Recording when you're done." : "Tap low on a pad for loud, high on a pad for soft.";
      chips(barsEl, BAR_CHOICES.map(v => ({ v, t: v === 1 ? "1 bar" : `${v} bars` })), p.bars, v => { if (v !== p.bars) { lastPass = -1; change(setBars(p, v)); } });
      chips<Tidy>(tidyEl, [{ v: 0, t: "As I played it" }, { v: 0.5, t: "A little" }, { v: 1, t: "Exact" }], p.tidy, v => change({ ...p, tidy: v }, false));
      chips(feelEl, METERS.map(m => ({ v: m.id, t: m.name })), p.meter, v => change({ ...p, meter: v }, false)); drawRows();
    }
    const field = (label: string, box: HTMLElement) => el("div", { class: "padfield", role: "group", ariaLabel: label }, [el("span", { class: "muted", textContent: label }), box]);
    const dlg = el("dialog", { class: "padscreen", ariaLabel: "Make a loop", oncancel: ev => { if (ev.target !== dlg) return; ev.preventDefault(); void leave(); }, onclose: ev => {
      if (ev.target !== dlg) return; if (!leaving) { dlg.showModal(); void leave(); return; }                                      // the browser can close it by force on a second Back: ask first
      playing = rec = false; clearInterval(timer); cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", hidden); help.awake(false, "", () => undefined, () => undefined); void ctx.close(); dlg.remove(); done(result); } }, [
      el("div", { class: "padtop" }, [b("←", "Back", () => void leave(), "sm"), el("h2", { class: "now", textContent: edit ? edit.name : "Make a loop" }), el("div", { class: "row padmain" }, [recB, playB, undoB, saveB])]),
      el("div", { class: "padbody" }, [el("div", { class: "padleft" }, [padsEl, hint]), el("div", { class: "padside" }, [
        field("Speed", el("div", { class: "row speedrow" }, [b("−5", "Slower by 5", () => setSpeed(p.bpm - 5), "round"), b("−1", "Slower by 1", () => setSpeed(p.bpm - 1), "round"), bpmEl, b("+1", "Faster by 1", () => setSpeed(p.bpm + 1), "round"), b("+5", "Faster by 5", () => setSpeed(p.bpm + 5), "round")])),
        field("Length", barsEl), field("Tidy my timing", tidyEl),
        el("div", { class: "row padextras" }, [el("label", { class: "row" }, [clickC, "Click"]), b("Fix the delay", "Fix the delay", fixDelay), b("Start again", "Start again", () => { if (p.hits.length) { stop(); change({ ...p, hits: [], mute: [], level: {} }); } })]),
        rowsEl,
        el("details", {}, [el("summary", { textContent: "Feel and your own sounds" }), field("Feel", feelEl), el("p", { class: "muted", textContent: "To use your own sound, record one clap, shake or hit with the tablet's voice recorder, then choose that file here. It stays on this device." }),
          el("div", { class: "chips" }, MY_SLOTS.map((s, i) => b(`Change my sound ${i + 1}`, `Change my sound ${i + 1}`, () => pick(s))))])])]), picker]);
    let raf = 0; const frame = () => { const n = beatsOf(p), at = playing ? beatAt(ctx.currentTime - Math.min(0.2, ctx.outputLatency || 0)) : -1; rowsEl.style.setProperty("--pos", at < 0 ? "-1" : String((at % n) / n)); const per = meterOf(p.meter).beatsPerBar; bpmEl.classList.toggle("blink", playing && ((at % 1) + 1) % 1 < 0.25); recB.dataset.count = playing && at < 0 ? String(Math.min(per, Math.floor(at + per) + 1)) : ""; raf = requestAnimationFrame(frame); };
    document.body.append(dlg); dlg.showModal(); drawPads(); draw(); raf = requestAnimationFrame(frame); ready(); void ctx.resume();
  });
}
