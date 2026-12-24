// SPDX-License-Identifier: AGPL-3.0-or-later
// Reads every indexed poem again after a change to the rules, keeping the same poems in the same order. usage: node pipeline/28_relabel.mjs [corpus] [index] [out]
import fs from 'fs'; import { Lexicon } from '../engine/scansion.mjs'; import { classify } from '../engine/taxonomy.mjs';
const [, , corpus = 'out/corpus/en.jsonl', index = 'out/index_en.jsonl', out = index] = process.argv, J = f => JSON.parse(fs.readFileSync(f)), rd = f => fs.readFileSync(f, 'utf8').trim().split('\n').map(JSON.parse);
const lex = new Lexicon({ patterns: J('site-data/en_full.json'), odds: J('site-data/odds_en.json') }), rt = new Map(Object.entries(J('site-data/rhyme_en.json'))), P = new Map(rd(corpus).map(p => [p.id, p])), moved = {}; let n = 0;
const L = rd(index).map(r => { const p = P.get(r.id); if (!p) return r; const c = classify(p, lex, rt), k = r.metre.family + ' -> ' + c.metre.family; if (r.metre.family !== c.metre.family) moved[k] = (moved[k] || 0) + 1; n++; return { ...r, ...c }; });
fs.writeFileSync(out, L.map(x => JSON.stringify(x)).join('\n') + '\n'); console.log('read again', n, 'of', L.length, Object.fromEntries(Object.entries(moved).sort((a, b) => b[1] - a[1])));
