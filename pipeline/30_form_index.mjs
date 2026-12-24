// SPDX-License-Identifier: AGPL-3.0-or-later
// Lists which published poems are clear examples of each form, so a kept poet can show how they handled one. usage: node pipeline/30_form_index.mjs
// Writes site/data/forms.json and site/data/es/forms.json: {form id: [poem numbers, clearest first]}
import fs from 'fs'; import * as F from '../engine/forms.mjs'; import { Lexicon, tokenise } from '../engine/scansion.mjs'; import * as es from '../engine/spanish.mjs';
const R = 'site/data/', W = JSON.parse(fs.readFileSync(R + 'words.json')), pat = new Map(), rh = new Map(); for (const l of W.words) { const [w, s, k] = l.split('|'); pat.set(w, s); if (k) rh.set(w, W.rhymes[+k]); }
const lex = { en: new Lexicon({ patterns: pat, odds: W.odds }), es: new es.Lexicon() };
// a reviewed correction beats the rules
const fixes = fs.existsSync('corrections/forms.jsonl') ? fs.readFileSync('corrections/forms.jsonl', 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse).filter(x => x.kind === 'poem') : [];
for (const [lang, parts, dir] of [['en', 60, R], ['es', 12, R + 'es/']]) {
  const out = {}; let n = 0, kept = 0;
  for (let i = 0; i < parts; i++) for (const [id, st] of JSON.parse(fs.readFileSync(`${dir}poems/${i}.json`))) {
    n++; const fix = fixes.findLast(x => x.lang === lang && x.n === id); if (fix) { if (fix.is !== 'none') { kept++; (out[fix.is] ??= []).push([id, 9]); } continue; }
    const all = st.flat().filter(l => tokenise(l).length); if (all.length > 160) continue;
    const text = []; let c = 0; for (const s of st) { text.push(s.slice(0, Math.max(0, 48 - c)).join('\n')); c += s.length; if (c >= 48) break; }
    const S = F.suggest(F.measure(text.join('\n\n'), lang, lex[lang], rh)), r = S[0]; if (!r || r.open || r.length < .85 || r.rhyme < .85 || r.breaks < .8 || r.f.lines && !r.whole || !r.f.lines && r.n < 4) continue;
    if (r.f.stanza > 2 && all.length % r.f.stanza) continue; kept++; (out[r.id] ??= []).push([id, r.score]);
  }
  for (const k in out) out[k] = out[k].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  fs.writeFileSync(dir + 'forms.json', JSON.stringify(out)); console.log(lang, n, 'poems', kept, 'clear examples', Object.entries(out).map(([k, v]) => k + ' ' + v.length).join(', '));
}
