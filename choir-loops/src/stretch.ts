// Time-stretch that keeps the pitch, for recorded loops. Loops are treated as circular so the result repeats without a seam.

/** Stretch `src` (one array per channel, all the same length) to exactly `outLen` samples. */
export function stretchLoop(src: Float32Array[], outLen: number, sampleRate = 44100): Float32Array[] {
  const Ls = src[0].length, r = outLen / Ls;
  if (Math.abs(r - 1) < 0.002) return src.map(c => c.slice(0, outLen));
  const N = Math.round(0.046 * sampleRate) & ~1, Hs = N >> 2, Ha = Hs / r, tol = Math.round(0.006 * sampleRate);
  const D = 4;                                                               // a quarter-rate mono copy is used only to pick alignments
  const dec = new Float32Array(Math.floor(Ls / D));
  for (let i = 0; i < dec.length; i++) { let a = 0; for (const c of src) for (let k = 0; k < D; k++) a += c[i * D + k]; dec[i] = a / (D * src.length); }
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / N);
  const out = src.map(() => new Float32Array(outLen)), norm = new Float32Array(outLen);
  const at = (i: number) => ((i % Ls) + Ls) % Ls;
  const frames = Math.ceil(outLen / Hs);
  let prevPos = 0; const M = N / D, sd = Math.floor(tol / D), pad = sd + 1, len = dec.length;
  const ext = new Float32Array(len + 2 * pad + M);                           // wrapped copy, so the search needs no modulo
  for (let i = 0; i < ext.length; i++) ext[i] = dec[(((i - pad) % len) + len) % len];
  for (let k = 0; k < frames; k++) {
    const nominal = Math.round(k * Ha); let pos = nominal;
    if (k > 0) {
      // the natural continuation of the previous frame is the best template for this one
      const tmpl = Math.floor(at(prevPos + Hs) / D) + pad, base = Math.floor(at(nominal) / D) + pad; let best = -Infinity, bd = 0;
      for (let d = -sd; d <= sd; d++) {
        let c = 0; for (let i = 0; i < M; i += 2) c += ext[tmpl + i] * ext[base + d + i];
        if (c > best) { best = c; bd = d; }
      }
      pos = nominal + bd * D;
    }
    prevPos = pos; const o0 = k * Hs;
    for (let i = 0; i < N; i++) { const w = win[i], oi = (o0 + i) % outLen, si = at(pos + i); norm[oi] += w; for (let c = 0; c < src.length; c++) out[c][oi] += src[c][si] * w; }
  }
  for (let c = 0; c < out.length; c++) for (let i = 0; i < outLen; i++) if (norm[i] > 1e-6) out[c][i] /= norm[i];
  return out;
}

/** Where the drum hits are, in samples. Each is a sudden rise in high-frequency-weighted energy, at least 45 ms after the one before. */
export function findHits(src: Float32Array[], sampleRate = 44100): number[] {
  const len = src[0].length, h = Math.round(0.0015 * sampleRate), n = Math.floor(len / h), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0; for (const c of src) for (let k = 0; k < h; k++) { const j = i * h + k, d = c[j] - 0.9 * c[(j + len - 1) % len]; a += d * d; } e[i] = Math.log(1e-7 + a / (h * src.length)); }
  const rise = new Float32Array(n), at = (i: number) => ((i % n) + n) % n;
  for (let i = 0; i < n; i++) { let a = 0, b = 0; for (let k = 0; k < 4; k++) a += e[at(i + k)]; for (let k = 1; k <= 8; k++) b += e[at(i - k)]; rise[i] = a / 4 - b / 8; }
  const gap = Math.round(0.045 * sampleRate / h), order = [...rise.keys()].filter(i => rise[i] > 0.9 && rise[i] >= rise[at(i - 1)] && rise[i] >= rise[at(i + 1)]).sort((a, b) => rise[b] - rise[a]), kept: number[] = [];
  for (const i of order) if (kept.every(k => { const d = Math.abs(k - i); return Math.min(d, n - d) >= gap; })) kept.push(i);
  return kept.sort((a, b) => a - b).map(i => i * h);
}

/**
 * Change the speed of a drum recording. Every hit is copied untouched to its new, exact place in the bar;
 * only the quieter tail after it is lengthened (or cut short), so the drums keep their punch and their timing.
 */
export function stretchDrums(src: Float32Array[], outLen: number, sampleRate = 44100): Float32Array[] {
  const Ls = src[0].length, r = outLen / Ls;
  if (Math.abs(r - 1) < 0.002) return src.map(c => c.slice(0, outLen));
  const hits = findHits(src, sampleRate); if (hits.length < 2) return stretchLoop(src, outLen, sampleRate);
  const ms = sampleRate / 1000, pre = Math.round(4 * ms), fade = Math.round(3 * ms), G = Math.round(24 * ms) & ~1, H = G >> 1;
  const wrap = (i: number, n: number) => ((i % n) + n) % n;
  const out = src.map(() => new Float32Array(outLen));
  hits.forEach((hit, k) => {
    const last = k === hits.length - 1, next = last ? hits[0] + Ls : hits[k + 1], sl = next - hit;
    const t0 = Math.round(hit * r), tl = Math.round(next * r) - t0, head = Math.round(Math.min(sl, tl) * 0.65);
    // where in the slice each output sample is read from: first the hit itself, then overlapping grains across the tail
    const total = tl + fade, buf = src.map(() => new Float32Array(total));
    const copy = (o: number, s: number, n: number, w: (i: number) => number) => { for (let i = 0; i < n && o + i < total; i++) { if (o + i < 0) continue; const g = w(i); for (let c = 0; c < src.length; c++) buf[c][o + i] += g * src[c][wrap(hit - pre + s + i, Ls)]; } };
    if (tl <= sl) copy(0, 0, total, () => 1);                                // faster: the tail is simply cut short
    else {
      copy(0, 0, head + H, i => i < head ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (i - head + 0.5) / H));
      const lim = sl - G; let prev = head;
      for (let o = head; o < total; o += H) {
        const want = Math.min(lim, head + (o - head) * (sl - head) / (tl - head)); let best = -Infinity, pos = Math.max(0, Math.min(lim, want));
        const reach = Math.round(5 * ms), cont = prev + (o === head ? 0 : H);
        for (let d = -reach; d <= reach; d += 4) { const q = Math.round(want + d); if (q < 0 || q > lim) continue; let a = 0, b = 1e-9; for (let i = 0; i < H; i += 3) { const y = src[0][wrap(hit - pre + q + i, Ls)]; a += y * src[0][wrap(hit - pre + cont + i, Ls)]; b += y * y; } const v = a / Math.sqrt(b); if (v > best) { best = v; pos = q; } }
        pos = Math.round(pos); copy(o, pos, G, i => i < H ? 0.5 - 0.5 * Math.cos(Math.PI * (i + 0.5) / H) : 0.5 + 0.5 * Math.cos(Math.PI * (i - H + 0.5) / H)); prev = pos;
      }
    }
    for (let i = 0; i < total; i++) { const g = Math.min(1, (i + 0.5) / fade, (total - i - 0.5) / fade), o = wrap(t0 - pre + i, outLen); for (let c = 0; c < src.length; c++) out[c][o] += g * buf[c][i]; }
  });
  return out;
}

/** Plays a loop slightly faster or slower the way a record player would, treating it as circular. Nothing is cut or glued, so it stays completely clean. */
export function varispeed(src: Float32Array[], outLen: number): Float32Array[] {
  const Ls = src[0].length, r = Ls / outLen, T = 16, cut = Math.min(1, 1 / r), Q = 512, tab = new Float32Array((2 * T + 1) * Q + 2);
  for (let i = 0; i < tab.length; i++) { const x = i / Q - T, w = Math.abs(x) >= T ? 0 : 0.42 + 0.5 * Math.cos(Math.PI * x / T) + 0.08 * Math.cos(2 * Math.PI * x / T); tab[i] = w * (x === 0 ? cut : Math.sin(Math.PI * x * cut) / (Math.PI * x)); }
  return src.map(c => {
    const pad = new Float32Array(Ls + 2 * T + 2); for (let i = 0; i < pad.length; i++) pad[i] = c[(((i - T) % Ls) + Ls) % Ls];
    const o = new Float32Array(outLen);
    for (let i = 0; i < outLen; i++) { const x = i * r, k = Math.floor(x), f = x - k; let s = 0; for (let m = -T + 1; m <= T; m++) { const q = (m - f + T) * Q, a = q | 0, u = q - a; s += pad[k + m + T] * (tab[a] + (tab[a + 1] - tab[a]) * u); } o[i] = s; }
    return o;
  });
}
/** How much of a speed change may come from a small change of pitch: 6% is one semitone, which drums carry without anyone noticing. */
const EASY = 1.06;
/** Changes the speed of a recording with as little processing as possible: small changes are completely clean, and only what is beyond them is stretched. */
export function changeSpeed(src: Float32Array[], outLen: number, rate = 44100): Float32Array[] {
  const Ls = src[0].length; if (outLen === Ls) return src;
  const r = outLen / Ls, easy = Math.min(EASY, Math.max(1 / EASY, r)), rest = Math.round(outLen / easy);
  return varispeed(Math.abs(r - easy) < 1e-9 ? src : stretchDrums(src, rest, rate), outLen);
}
