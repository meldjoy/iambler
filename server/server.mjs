// SPDX-License-Identifier: AGPL-3.0-or-later
// The only server piece: given a fingerprint (never the draft itself), return poems that share the pattern.
// usage: INDEX_DIR=out PORT=8080 node server/server.mjs   - no packages needed.
import http from 'http'; import fs from 'fs'; import readline from 'readline'; import { best, lineage } from '../engine/match.mjs'; import { standardise } from '../engine/voice.mjs';
const DIR = process.env.INDEX_DIR || 'out', LANGS = (process.env.LANGS || 'en,de').split(','), PORT = +(process.env.PORT || 8080), ORIGIN = process.env.ALLOW_ORIGIN || '*';
const index = {}, where = new Map();
for (const l of LANGS) { if (!fs.existsSync(`${DIR}/index_${l}.jsonl`)) continue; index[l] = []; for await (const r of readline.createInterface({ input: fs.createReadStream(`${DIR}/index_${l}.jsonl`) })) if (r) { const p = JSON.parse(r); index[l].push(p); }
  let off = 0; for await (const r of readline.createInterface({ input: fs.createReadStream(`${DIR}/corpus/${l}.jsonl`) })) { const n = Buffer.byteLength(r) + 1; const id = /"id": ?"([^"]+)"/.exec(r)?.[1]; if (id) where.set(id, [l, off, n]); off += n; } }
// Habits, for lineage. Editors and unnamed entries are left out: their poems are other people's.
const HAB = fs.existsSync(`${DIR}/voice_stats.json`) ? JSON.parse(fs.readFileSync(`${DIR}/voice_stats.json`)) : null, tidy = a => (a || '').replace(/\s*,\s*/g, ', ').trim();
const people = new Map((fs.existsSync(`${DIR}/poets.json`) ? JSON.parse(fs.readFileSync(`${DIR}/poets.json`)) : []).map(p => [p.poet, p]));
if (HAB && index.en) { const v = new Map(); for await (const r of readline.createInterface({ input: fs.createReadStream(`${DIR}/voice_en.jsonl`) })) if (r) { const x = JSON.parse(r); v.set(x.id, x); }
  for (const p of index.en) { const x = v.get(p.id), a = tidy(p.author); if (!x) continue; p.z = Float32Array.from(standardise(x.t, HAB.stats)); p.traces = x.x; p.poet = /\p{L}{2}/u.test(a) && people.get(a)?.role !== 'editor' ? a : null; } }
const aboutPoet = a => { const q = people.get(a) || {}, name = a.replace(/\s*\(.*?\)/, '').split(', ').reverse().join(' '), u = encodeURIComponent(name + (q.born ? ' ' + q.born : '')); return { name, born: q.born || null, died: q.died || null, nationality: q.nationality || null, note: q.note || null, noteChecked: q.note ? q.basis !== 'Claude, from general knowledge' : null, translated: /translated/.test(q.role || ''), links: { wikidataSearch: 'https://www.wikidata.org/w/index.php?search=' + encodeURIComponent(name), wikipediaSearch: 'https://en.wikipedia.org/w/index.php?search=' + u } }; };
const poem = id => { const w = where.get(id); if (!w) return null; const b = Buffer.alloc(w[2]); const fd = fs.openSync(`${DIR}/corpus/${w[0]}.jsonl`); fs.readSync(fd, b, 0, w[2], w[1]); fs.closeSync(fd); const p = JSON.parse(b.toString()); return { id: p.id, author: p.author, birth: p.birth, death: p.death, title: p.title, year: p.year, stanzas: p.stanzas }; };
http.createServer((q, s) => {
  const send = (c, o) => { s.writeHead(c, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': ORIGIN, 'access-control-allow-headers': 'content-type' }); s.end(JSON.stringify(o)); };
  if (q.method === 'OPTIONS') return send(204, {}); const u = new URL(q.url, 'http://x');
  if (u.pathname === '/source') return send(200, { license: 'AGPL-3.0-or-later', source: process.env.SOURCE_URL || null, credit: 'Based on Iambler by Meldjoy AI LLC' });
  if (u.pathname === '/health') return send(200, Object.fromEntries(Object.entries(index).map(([k, v]) => [k, v.length])));
  if (u.pathname === '/poem') { const p = poem(u.searchParams.get('id')); return p ? send(200, p) : send(404, { error: 'No poem with that id.' }); }
  if (u.pathname === '/lineage' && q.method === 'POST') { let b = ''; q.on('data', d => { b += d; if (b.length > 2e4) q.destroy(); }); q.on('end', () => { try {
    const { fingerprint: f, habits, limit = 5, want, born } = JSON.parse(b); if (!HAB) return send(503, { error: 'Lineage data is not installed.' });
    const filter = Array.isArray(born) ? p => p.birth >= born[0] && p.birth <= born[1] : p => p.z;
    send(200, lineage({ topics: [], density: 0, ...f }, standardise(habits, HAB.stats), index.en.filter(p => p.z), HAB.weights, { limit: Math.min(+limit || 5, 12), want, filter }).map(r => ({ ...aboutPoet(r.poet), because: r.because, near: r.near.slice(0, 2).map(n => ({ id: n.p.id, title: n.p.title, lines: n.p.first })) })));
  } catch { send(400, { error: 'That request needs a fingerprint and habits.' }); } }); return; }
  if (u.pathname === '/match' && q.method === 'POST') { let b = ''; q.on('data', d => { b += d; if (b.length > 2e4) q.destroy(); }); q.on('end', () => { try {
    const { lang = 'en', fingerprint: f, want, limit = 5, born } = JSON.parse(b); if (!index[lang]) return send(404, { error: `No ${lang} poems are indexed.` });
    const filter = Array.isArray(born) ? p => p.birth >= born[0] && p.birth <= born[1] : null;
    send(200, best({ topics: [], density: 0, ...f }, index[lang], { want: { metre: 1, rhyme: 1, topic: 1, ...want }, limit: Math.min(+limit || 5, 25), filter }).map(x => ({ id: x.p.id, author: x.p.author, birth: x.p.birth, death: x.p.death, title: x.p.title, first: x.p.first, why: x.why, score: +x.s.toFixed(2) })));
  } catch { send(400, { error: 'That request was not valid JSON with a fingerprint.' }); } }); return; }
  send(404, { error: 'Try /health, /lineage, /match or /poem?id=' });
}).listen(PORT, () => console.log('listening on', PORT, Object.entries(index).map(([k, v]) => k + ' ' + v.length).join(', ')));
