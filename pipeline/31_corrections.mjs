// SPDX-License-Identifier: AGPL-3.0-or-later
// Collects form corrections that readers posted as Issues and a maintainer accepted, then shows how the rules do on them.
// usage: node pipeline/31_corrections.mjs [issues.json]   (without a file it asks GitHub; GITHUB_TOKEN is optional)
// Only Issues labeled "accepted" count, because anyone can post one. Accepted corrections go to corrections/forms.jsonl.
import fs from 'fs'; import { execFileSync } from 'child_process'; import * as F from '../engine/forms.mjs'; import { Lexicon } from '../engine/scansion.mjs'; import * as es from '../engine/spanish.mjs';
const OUT = 'corrections/forms.jsonl', REPO = 'meldjoy/iambler'; let issues = [];
const page = async p => { const path = `repos/${REPO}/issues?labels=accepted&state=all&per_page=100&page=${p}`, ask = token => fetch(`https://api.github.com/${path}`, { headers: { accept: 'application/vnd.github+json', ...(token ? { authorization: `Bearer ${token}` } : {}) } });
  let r = await ask(process.env.GITHUB_TOKEN).catch(() => null); if (r?.status === 401) r = await ask('').catch(() => null); if (r?.ok) return r.json();
  try { return JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 5e7 })); } catch { throw new Error(`GitHub could not be reached (${r?.status || 'no answer'}). Save the Issues to a file and pass its name instead.`); } };   // gh is GitHub's own command-line tool
if (process.argv[2]) issues = JSON.parse(fs.readFileSync(process.argv[2])); else for (let p = 1; ; p++) { const x = await page(p); issues.push(...x); if (x.length < 100) break; }
const known = (l, id) => id === 'none' || !!F.formById(l, id), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
const index = Object.fromEntries([['en', 'site/data/'], ['es', 'site/data/es/']].map(([l, d]) => [l, JSON.parse(fs.readFileSync(d + 'index.json'))]));
/** Keeps only fields we expect, in the ranges we expect. Returns null for anything else. */
function clean(x) {
  if (!x || !['en', 'es'].includes(x.lang) || !known(x.lang, x.was) || !known(x.lang, x.is) || x.was === x.is) return null; const o = { kind: x.kind, lang: x.lang, was: x.was, is: x.is, note: String(x.note || '').slice(0, 200) };
  if (x.kind === 'poem') { if (!int(x.n, 0, index[x.lang].length - 1) || index[x.lang][x.n][1] !== x.title) return null; return { ...o, n: x.n, title: x.title, poet: String(x.poet || '').slice(0, 120) }; }   // the title guards against a renumbered collection
  const L = x.shape?.lines, G = x.shape?.gaps; if (x.kind !== 'draft' || !Array.isArray(L) || !L.length || L.length > 60 || !Array.isArray(G) || !G.every(g => int(g, 0, 59)) || !L.every((l, i) => Array.isArray(l) && int(l[0], 0, 60) && /^[sw]{0,60}$/.test(l[1]) && [2, 3, 4].every(k => int(l[k], 0, i)) && (l[5] === undefined || /^\d{7}$/.test(l[5])))) return null;
  return { ...o, shape: { gaps: G, lines: L.map(l => l.slice(0, 6)) }, ...(typeof x.text === 'string' && x.text ? { text: x.text.slice(0, 6000) } : {}) };
}
const have = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [], all = new Map(have.map(x => [x.id, x])); let bad = 0;
for (const i of issues) { if (i.pull_request || !(i.labels || []).some(l => (l.name || l) === 'accepted')) continue; const j = /```json\s*([\s\S]*?)```/.exec(i.body || ''); if (!j || !/form-corrections/.test(j[1])) continue; let d; try { d = JSON.parse(j[1]); } catch { bad++; continue; } (Array.isArray(d.fixes) ? d.fixes : []).slice(0, 100).forEach((x, k) => { const c = clean(x); if (c) all.set(`${i.number}.${k}`, { id: `${i.number}.${k}`, ...c }); else bad++; }); }
fs.mkdirSync('corrections', { recursive: true }); fs.writeFileSync(OUT, [...all.values()].map(x => JSON.stringify(x) + '\n').join('')); console.log(all.size, 'accepted corrections in', OUT + (bad ? `; ${bad} could not be read` : ''));
const W = JSON.parse(fs.readFileSync('site/data/words.json')), pat = new Map(), rh = new Map(); for (const l of W.words) { const [w, s, k] = l.split('|'); pat.set(w, s); if (k) rh.set(w, W.rhymes[+k]); } const lex = { en: new Lexicon({ patterns: pat, odds: W.odds }), es: new es.Lexicon() };
const read = x => { if (x.kind === 'poem') { const [p, d] = x.lang === 'es' ? [12, 'site/data/es/'] : [60, 'site/data/'], st = JSON.parse(fs.readFileSync(`${d}poems/${x.n % p}.json`)).find(y => y[0] === x.n)[1]; return F.measure(st.map(s => s.join('\n')).join('\n\n').split('\n').slice(0, 48).join('\n'), x.lang, lex[x.lang], rh); } return x.text ? F.measure(x.text, x.lang, lex[x.lang], rh) : F.fromShape(x.shape, x.lang); };
const tally = {}; let fixed = 0; for (const x of all.values()) { const got = F.suggest(read(x))[0]?.id || 'none', ok = got === x.is; fixed += ok; const k = `${x.lang} ${x.was} -> ${x.is}`; (tally[k] ??= [0, 0])[1]++; tally[k][0] += ok; }
if (all.size) { console.log(`the rules now get ${fixed} of ${all.size} right`); for (const [k, [a, b]] of Object.entries(tally).sort((p, q) => q[1][1] - p[1][1])) console.log(`  ${k}: reported ${b}, now right ${a}`); }
