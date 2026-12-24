// SPDX-License-Identifier: AGPL-3.0-or-later
// Compare a draft's fingerprint with an indexed poem. Every point scored has a plain-language reason.
export function fingerprint(c) { return { family: c.metre.family, feet: c.metre.feet, scheme: c.rhyme.stanza, density: c.rhyme.density, form: c.form.name, steady: c.metre.steadiness, size: c.stanza.size, topics: c.topics.map(t => t.topic) }; }
export const VAGUE = new Set(['metrical, mixed rhyme', 'loose rhymed verse', 'metrical, unrhymed', 'quatrains', 'couplets']);
export function score(f, p, want = { metre: 1, rhyme: 1, topic: 1 }) {
  let s = 0; const why = [];
  if (want.metre && f.family !== 'free') { if (f.family === p.metre.family) { s += 3 * want.metre; if (f.feet && f.feet === p.metre.feet) { s += 3 * want.metre; why.push(p.metre.name); } else why.push(p.metre.family); s += Math.max(0, .15 - p.metre.score) * 5; } }
  else if (want.metre && p.metre.family === 'free') { s += 3 * want.metre; why.push('no fixed meter'); }
  if (want.rhyme) { const a = f.scheme, b = p.rhyme.stanza; if (a && /[a-w]/.test(a) && a === b) { s += 4 * want.rhyme; why.push('rhymes ' + b); } else if (a && f.density < .25 && p.rhyme.density < .25) { s += 2 * want.rhyme; why.push('unrhymed'); } else if (a && a.length > 1 && /[a-w]/.test(a) && b.startsWith(a)) { s += 2 * want.rhyme; why.push('opens ' + a); } s -= Math.abs(f.density - p.rhyme.density) * want.rhyme; }
  if (f.form && f.form === p.form.name && !VAGUE.has(f.form)) { s += 2; why.push(f.form); }
  if (want.topic) { const t = p.topics.filter(t => f.topics.includes(t.topic)); t.forEach(x => { s += (1.6 + Math.min(1, x.weight * 15)) * want.topic; }); if (t.length) why.push('about ' + t.map(x => x.topic).join(' and ')); }
  return { s, why };
}
export function best(f, index, { want, limit = 5, filter = null, perAuthor = 1 } = {}) {
  const r = []; for (const p of index) { if (filter && !filter(p)) continue; const x = score(f, p, want); if (x.s > 0) r.push({ ...x, p }); }
  r.sort((a, b) => b.s - a.s); const seen = {}, out = [];
  for (const x of r) { const a = x.p.author || x.p.id; if ((seen[a] = (seen[a] || 0) + 1) > perAuthor) continue; out.push(x); if (out.length >= limit) break; } return out;
}

import { standardise, shared, TRAITS } from './voice.mjs';
/**
 * Which poets does this draft sit near? f: fingerprint, z: standardised habits, index: poems with .z
 * Closeness mixes shared labels and shared habits; a poet is scored on their three nearest poems.
 */
export function lineage(f, z, index, weights, { limit = 5, filter = null, want, habits } = {}) {
  const W = weights.reduce((a, b) => a + b, 0), by = new Map();
  for (const p of index) {
    if (!p.poet || (filter && !filter(p))) continue; let d = 0; for (let i = 0; i < weights.length; i++) d += weights[i] * (z[i] - p.z[i]) ** 2;
    const s = score(f, p, want), v = s.s / 4 - 2 * Math.sqrt(d / W); let a = by.get(p.poet); if (!a) by.set(p.poet, a = []);
    if (a.length < 3 || v > a[2].v) { a.push({ v, p, why: s.why }); a.sort((x, y) => y.v - x.v); a.length = Math.min(3, a.length); }
  }
  return [...by.entries()].filter(([, a]) => a.length === 3).map(([poet, a]) => ({ poet, s: a.reduce((x, y) => x + y.v, 0) / 3, near: a })).sort((a, b) => b.s - a.s).slice(0, limit)
    .map(r => { const m = (habits?.traits || TRAITS).map((_, i) => r.near.reduce((x, n) => x + n.p.z[i], 0) / 3), topics = [...new Set(r.near.flatMap(n => n.p.topics.map(t => t.topic)).filter(t => f.topics.includes(t)))].slice(0, 2);
      return { ...r, because: [...shared(z, m, 3, habits), ...(f.family !== 'free' && f.steady > .6 ? r.near[0].why.filter(w => !w.startsWith('about')).slice(0, 1) : []), ...(topics.length ? ['poems about ' + topics.join(' and ')] : [])] }; });
}
