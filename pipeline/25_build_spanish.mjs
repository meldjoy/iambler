// SPDX-License-Identifier: AGPL-3.0-or-later
// Builds site/data/es from the DISCO sonnets (07_corpora.py writes out/corpus/es.jsonl). usage: node pipeline/25_build_spanish.mjs [corpus] [synonyms.json.gz] [dictionary]
import fs from 'fs'; import zlib from 'zlib';
import * as es from '../engine/spanish.mjs'; import { tokenise } from '../engine/scansion.mjs'; import { fingerprint, lineage } from '../engine/match.mjs'; import { standardise } from '../engine/voice.mjs';
const [corpus = 'out/corpus/es.jsonl', syn = 'site-data/synonyms/spa.json.gz', dict = 'site-data/es_full.json'] = process.argv.slice(2), S = 'site/data/es/', lex = new es.Lexicon();
fs.mkdirSync(S + 'poems', { recursive: true }); const FIX = { 'Baralt, Rafael María': { death: 1860 } };   // the source has 1960
const CENT = { g: 1600, e: 1730, n: 1850, t: 1885 }, NAME = { g: 'siglos XVI y XVII', e: 'siglo XVIII', n: 'siglo XIX', t: 'siglo XX' };
let R = fs.readFileSync(corpus, 'utf8').trim().split('\n').map(JSON.parse).map(r => ({ ...r, ...FIX[r.author], cent: /([nget])(?:\.\d+)?$/.exec(r.id)?.[1] })), by = {};
R = R.filter(r => r.author && !/an[oó]nimo/i.test(r.author) && !(r.death > 1945)); R.forEach(r => (by[r.author] ??= []).push(r)); R = R.filter(r => by[r.author].length >= 3);
const freq = new Map(); for (const r of R) for (const l of r.stanzas.flat()) for (const t of tokenise(l)) freq.set(t.w, (freq.get(t.w) || 0) + 1);
for (const r of R) { const p = { stanzas: r.stanzas }, c = es.classify(p, lex); r.c = c; r.t = es.voice(p, lex, c.scan).traits; }
const T = es.TRAITS, mean = a => a.reduce((x, y) => x + y, 0) / a.length, stats = {}, weights = [];
for (const t of T) { const v = R.map(r => r.t[t]), m = mean(v), sd = Math.sqrt(mean(v.map(x => (x - m) ** 2))) || 1; stats[t] = [+m.toFixed(4), +sd.toFixed(4)]; }
R.forEach(r => r.z = standardise(r.t, stats, T));
// a habit counts for more when poets differ from each other in it more than from themselves
T.forEach((t, i) => { const g = Object.values(Object.groupBy(R, r => r.author)); const w = mean(g.map(a => { const m = mean(a.map(r => r.z[i])); return mean(a.map(r => (r.z[i] - m) ** 2)); })), b = mean(g.map(a => mean(a.map(r => r.z[i])) ** 2)); weights.push(+Math.max(.05, Math.min(1.5, b / w - .3)).toFixed(3)); });
const rec = r => ({ id: r.id, poet: r.author, z: r.z, metre: r.c.metre, rhyme: r.c.rhyme, form: r.c.form, topics: r.c.topics });
if (process.env.TEST) { // hide a poem, ask who wrote it
  const all = R.map(rec), poets = new Set(R.map(r => r.author)).size, pick = R.filter((r, i) => by[r.author].length >= 6 && i % 7 === 0).slice(0, 400);
  for (const [name, W] of [['equal', T.map(() => 1)], ['weighted', weights]]) { let a = 0, b = 0; for (const q of pick) { const L = lineage(fingerprint(q.c), q.z, all, W, { limit: 10, filter: p => p.id !== q.id }).map(x => x.poet), k = L.indexOf(q.author); a += k >= 0 && k < 5; b += k >= 0; } console.log(name, 'poems', pick.length, 'poets', poets, 'top5', (a / pick.length).toFixed(3), 'top10', (b / pick.length).toFixed(3), 'chance top5', (5 / poets).toFixed(3)); }
}
const forms = [], fi = new Map(), topics = Object.keys(es.TOPICS), fam = ['free', 'regular', 'mixta'], poets = [], pi = new Map(), recs = [], N = 12, shards = Array.from({ length: N }, () => []);
const clean = l => l.replace(/\s+([,.;:!?»)])/g, '$1').replace(/([¡¿«(])\s+/g, '$1').replace(/\s+/g, ' ').trim(), ttl = t => { t = clean(t || '').replace(/[.]$/, ''); return (t && t === t.toUpperCase() ? t[0] + t.slice(1).toLowerCase() : t).slice(0, 90) || 'Soneto'; };
for (const r of R) {
  const L = r.stanzas.flat().map(clean); if (L.length < 3 || L.some(l => /[<>{}|=\[\]]/.test(l))) continue;
  if (!pi.has(r.author)) { const nm = r.author.split(', '), a = by[r.author]; pi.set(r.author, poets.length); poets.push([(nm.length === 2 ? nm.reverse() : nm).join(' '), r.birth || 0, r.death || 0, r.country || '', '', r.birth || CENT[r.cent] || 0, r.birth ? '' : NAME[r.cent] || '']); }
  const f = r.c.form.name; if (!fi.has(f)) { fi.set(f, forms.length); forms.push(f); } const n = recs.length, m = r.c.metre;
  recs.push([pi.get(r.author), ttl(r.title), L.slice(0, 3), r.z.map(x => Math.round(x * 20)), fam.indexOf(m.family), m.feet, Math.round(m.score * 1000), Math.round(m.steadiness * 100), r.c.rhyme.stanza, Math.round(r.c.rhyme.density * 100), fi.get(f), r.c.topics.map(t => [topics.indexOf(t.topic), Math.round(t.weight * 1000)])]); shards[n % N].push([n, r.stanzas.map(s => s.map(clean))]);
}
const lines = a => '[\n' + a.map(x => JSON.stringify(x)).join(',\n') + '\n]';
fs.writeFileSync(S + 'poets.json', `{"forms":${JSON.stringify(forms)},"topics":${JSON.stringify(topics)},"families":${JSON.stringify(fam)},"poets":${lines(poets)}}`); fs.writeFileSync(S + 'index.json', lines(recs)); shards.forEach((s, i) => fs.writeFileSync(`${S}poems/${i}.json`, lines(s)));
const known = JSON.parse(fs.readFileSync(dict)), W = [...freq].filter(([w, n]) => /^[a-záéíóúüñ]{2,}$/.test(w) && w in known && n > 1).sort((a, b) => b[1] - a[1]);
fs.writeFileSync(S + 'words.json', JSON.stringify({ words: W.map(x => x[0]), voice: { stats, weights } }));
const G = JSON.parse(zlib.gunzipSync(fs.readFileSync(syn))), out = {}; for (const [w, g] of Object.entries(G)) { if (!/^[a-záéíóúüñ]+$/.test(w) || !(w in known)) continue; const q = g.map(([t, ws]) => [t, ...ws.filter(x => x !== w && x.length < 24 && x.split(' ').every(y => y in known)).slice(0, 10)]).filter(x => x.length > 1).slice(0, 6); if (q.length) out[w] = q; }
fs.writeFileSync(S + 'synonyms.json', JSON.stringify(out));
console.log('poems', recs.length, 'poets', poets.length, 'dated', poets.filter(p => p[1]).length, 'placed', poets.filter(p => p[3]).length, 'rhyme words', W.length, 'synonyms', Object.keys(out).length); console.log(Object.fromEntries(T.map((t, i) => [t, weights[i]])));
