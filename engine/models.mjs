// SPDX-License-Identifier: AGPL-3.0-or-later
// The two stress models, run in plain JavaScript. No library, no server, nothing to install.
// They read a word or a line and return stress odds. They have no way to output words.
// File layout: 4-byte little-endian header length, JSON header, then int8 weights.

export function openModel(buffer) {
  const v = new DataView(buffer), n = v.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, n))); const T = {};
  for (const [k, t] of Object.entries(head.tensors)) {
    const len = t.shape.reduce((a, b) => a * b, 1), raw = new Int8Array(buffer, 4 + n + t.at, len), rows = t.scale.length, w = len / rows;
    const f = new Float32Array(len); for (let r = 0; r < rows; r++) for (let i = 0; i < w; i++) f[r * w + i] = raw[r * w + i] * t.scale[r];
    T[k] = f;
  }
  return { ...head, T };
}
const layerNorm = (x, n, d, w, b) => {
  for (let i = 0; i < n; i++) {
    let m = 0, s = 0; for (let j = 0; j < d; j++) m += x[i * d + j]; m /= d; for (let j = 0; j < d; j++) s += (x[i * d + j] - m) ** 2; s = Math.sqrt(s / d + 1e-5);
    for (let j = 0; j < d; j++) x[i * d + j] = (x[i * d + j] - m) / s * w[j] + b[j];
  } return x;
};
function linear(x, n, a, b, W, B) {
  const o = new Float32Array(n * b);
  for (let i = 0; i < n; i++) for (let k = 0; k < b; k++) { let s = B[k]; const at = k * a, xi = i * a; for (let j = 0; j < a; j++) s += W[at + j] * x[xi + j]; o[i * b + k] = s; }
  return o;
}
const erf = x => { const t = 1 / (1 + 0.3275911 * Math.abs(x)); const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); return x < 0 ? -y : y; };
const gelu = x => 0.5 * x * (1 + erf(x * Math.SQRT1_2));

function encoder(M, x, n, layers, heads = 4) {
  const { T, D: d } = M, h = d / heads, q = Math.sqrt(h);
  for (let L = 0; L < layers; L++) {
    const p = `enc.layers.${L}.`; const y = layerNorm(x.slice(), n, d, T[p + 'norm1.weight'], T[p + 'norm1.bias']);
    const z = linear(y, n, d, 3 * d, T[p + 'self_attn.in_proj_weight'], T[p + 'self_attn.in_proj_bias']), out = new Float32Array(n * d), a = new Float32Array(n);
    for (let H = 0; H < heads; H++) for (let i = 0; i < n; i++) {
      let mx = -1e9; for (let j = 0; j < n; j++) { let s = 0; for (let k = 0; k < h; k++) s += z[i * 3 * d + H * h + k] * z[j * 3 * d + d + H * h + k]; a[j] = s / q; if (a[j] > mx) mx = a[j]; }
      let t = 0; for (let j = 0; j < n; j++) t += a[j] = Math.exp(a[j] - mx);
      for (let j = 0; j < n; j++) { const w = a[j] / t; for (let k = 0; k < h; k++) out[i * d + H * h + k] += w * z[j * 3 * d + 2 * d + H * h + k]; }
    }
    const o = linear(out, n, d, d, T[p + 'self_attn.out_proj.weight'], T[p + 'self_attn.out_proj.bias']); for (let i = 0; i < x.length; i++) x[i] += o[i];
    const f = linear(layerNorm(x.slice(), n, d, T[p + 'norm2.weight'], T[p + 'norm2.bias']), n, d, 3 * d, T[p + 'linear1.weight'], T[p + 'linear1.bias']); for (let i = 0; i < f.length; i++) f[i] = gelu(f[i]);
    const g = linear(f, n, 3 * d, d, T[p + 'linear2.weight'], T[p + 'linear2.bias']); for (let i = 0; i < x.length; i++) x[i] += g[i];
  }
  return layerNorm(x, n, d, T['ln.weight'], T['ln.bias']);
}
const add = (x, i, d, W, r) => { for (let j = 0; j < d; j++) x[i * d + j] += W[r * d + j]; };

/** wordStress(model, 'gossamer', 'en') -> [{pattern:'100', p:0.93}, ...] */
export function wordStress(M, word, lang, k = 3) {
  const { T, D: d } = M, c = [...word.toLowerCase()].slice(0, 24), n = c.length, x = new Float32Array((n + 1) * d);
  add(x, 0, d, T['le.weight'], M.langs.indexOf(lang));
  c.forEach((ch, i) => { const id = M.chars.indexOf(ch); add(x, i + 1, d, T['ce.weight'], id < 0 ? 1 : id); add(x, i + 1, d, T['pe.weight'], i + 1); add(x, i + 1, d, T['re.weight'], n - 1 - i); });
  const y = encoder(M, x, n + 1, M.layers), o = linear(y.slice(0, d), 1, d, M.pats.length, T['out.weight'], T['out.bias']);
  const mx = Math.max(...o); let t = 0; const e = Array.from(o, v => { const q = Math.exp(v - mx); t += q; return q; });
  return e.map((v, i) => ({ pattern: M.pats[i], p: v / t })).sort((a, b) => b.p - a.p).slice(0, k);
}

const enc = new TextEncoder();
function hash(s, B) { let x = 2166136261; for (const b of enc.encode(s)) x = Math.imul(x ^ b, 16777619) >>> 0; return x % B + 1; }
function grams(w, l, B) { const z = '<' + w + '>', g = [hash(l + ':' + w, B)], u = [...z]; for (let i = 0; i + 2 < u.length; i++) g.push(hash(u.slice(i, i + 3).join(''), B)); g.push(hash('$' + u.slice(-4).join(''), B)); return g.slice(0, 10); }

/**
 * lineStress(model, {words, breaks, patterns}, 'en')
 * -> one row per syllable: { word, prose, beat, reading }, each 0..1
 */
export function lineStress(M, { words, breaks, patterns }, lang) {
  const { T, D: d } = M, S = []; words.forEach((w, wi) => { const g = grams(w, lang, M.buckets), p = patterns[wi]; [...p].forEach((c, i) => S.push([g, p.length === 1 ? 4 : c === '0' ? 1 : c === '1' ? 2 : 3, Math.min(i, 5) + 1, Math.min(p.length, 6), 1 + +(!!breaks[wi] && i === 0), wi])); });
  const n = Math.min(S.length, M.ML), x = new Float32Array(n * d), li = M.langs.indexOf(lang);
  for (let i = 0; i < n; i++) {
    const [g, lx, a, b, br] = S[i]; for (const q of g) for (let j = 0; j < d; j++) x[i * d + j] += T['g.weight'][q * d + j] / g.length;
    add(x, i, d, T['lx.weight'], lx); add(x, i, d, T['wi.weight'], a); add(x, i, d, T['wn.weight'], b); add(x, i, d, T['br.weight'], br); add(x, i, d, T['po.weight'], i + 1); add(x, i, d, T['rp.weight'], n - i); add(x, i, d, T['la.weight'], li);
  }
  const o = linear(encoder(M, x, n, M.layers), n, d, 3, T['head.weight'], T['head.bias']), s = v => 1 / (1 + Math.exp(-v));
  return Array.from({ length: n }, (_, i) => ({ word: S[i][5], prose: s(o[i * 3]), beat: s(o[i * 3 + 1]), reading: s(o[i * 3 + 2]) }));
}
