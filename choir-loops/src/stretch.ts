// Time-stretch that keeps the pitch (WSOLA), for recorded loops. The loop is treated as circular so the result repeats without a seam.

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
