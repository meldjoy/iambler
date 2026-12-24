// SPDX-License-Identifier: AGPL-3.0-or-later
// Poems live in this browser only, in IndexedDB. If the browser refuses storage, they live in memory and the page says so.
const DB = 'iambler', EMERGENCY = 'iambler-last';
let db = null; const mem = { poems: new Map(), settings: new Map() }; export let lasting = false;
const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export const newId = () => (crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2));

export async function open() {
  try {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('poems', { keyPath: 'id' }); r.result.createObjectStore('settings'); };
    db = await Promise.race([ask(r), new Promise((_, no) => { r.onblocked = no; setTimeout(no, 4000); })]);
    db.onversionchange = () => db.close(); lasting = true;
  } catch { db = null; }
  try { navigator.storage?.persist?.(); } catch {}
  return lasting;
}
export const list = async () => (db ? await ask(db.transaction('poems').objectStore('poems').getAll()) : [...mem.poems.values()].map(p => structuredClone(p))).sort((a, b) => b.updated - a.updated);
export const get = async id => db ? ask(db.transaction('poems').objectStore('poems').get(id)) : structuredClone(mem.poems.get(id));

/** Saves only if nobody else saved this poem since we read it. Returns 'saved' or 'conflict'. */
export function put(poem) {
  const seen = poem.rev || 0, next = { ...structuredClone(poem), rev: seen + 1 };
  if (!db) { mem.poems.set(poem.id, next); poem.rev = next.rev; return Promise.resolve('saved'); }
  return new Promise((ok, no) => {
    const t = db.transaction('poems', 'readwrite'), s = t.objectStore('poems'); let out = 'saved';
    const g = s.get(poem.id); g.onsuccess = () => { if (g.result && (g.result.rev || 0) !== seen) { out = 'conflict'; return; } s.put(next); };
    t.oncomplete = () => { if (out === 'saved') poem.rev = next.rev; ok(out); }; t.onerror = t.onabort = () => no(t.error);
  });
}
export const remove = async id => { if (db) await ask(db.transaction('poems', 'readwrite').objectStore('poems').delete(id)); else mem.poems.delete(id); };
export const setting = async (k, v) => {
  if (v === undefined) return db ? ask(db.transaction('settings').objectStore('settings').get(k)) : mem.settings.get(k);
  if (db) await ask(db.transaction('settings', 'readwrite').objectStore('settings').put(v, k)); else mem.settings.set(k, v);
};
/** A synchronous copy for the moment the tab closes, when IndexedDB may not finish. */
export const emergency = p => { try { localStorage.setItem(EMERGENCY, JSON.stringify(p)); } catch {} };
export const rescue = () => { try { const p = JSON.parse(localStorage.getItem(EMERGENCY)); return p && typeof p.id === 'string' ? tidy(p) : null; } catch { return null; } };
export const clearEmergency = () => { try { localStorage.removeItem(EMERGENCY); } catch {} };

const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', num = v => Number.isFinite(v) ? v : 0;
const stop = s => s && typeof s === 'object' ? { poet: str(s.poet, 120), born: num(s.born), died: num(s.died), nat: str(s.nat, 60), lang: s.lang === 'es' ? 'es' : 'en', age: str(s.age, 40), by: num(s.by), note: str(s.note, 300), n: num(s.n), title: str(s.title, 200), lines: (Array.isArray(s.lines) ? s.lines : []).slice(0, 4).map(x => str(x, 200)), because: (Array.isArray(s.because) ? s.because : []).slice(0, 5).map(x => str(x, 100)) } : null;
/** Accepts only the fields we know, so a damaged or hand-made backup cannot break the page. */
export function tidy(p) {
  const now = Date.now();
  return { id: str(p.id, 80) || newId(), lang: p.lang === 'es' ? 'es' : 'en', title: str(p.title, 200), text: str(p.text, 200000), created: num(p.created) || now, updated: num(p.updated) || now, rev: num(p.rev), sample: p.sample === true, form: str(p.form, 40), called: str(p.called, 40),
    trail: (Array.isArray(p.trail) ? p.trail : []).slice(0, 40).map(t => ({ from: str(t?.from, 120), stops: (Array.isArray(t?.stops) ? t.stops : []).slice(0, 12).map(stop).filter(Boolean) })), at: num(p.at),
    kept: (Array.isArray(p.kept) ? p.kept : []).slice(0, 200).map(stop).filter(Boolean), versions: (Array.isArray(p.versions) ? p.versions : []).slice(-40).map(v => ({ at: num(v?.at), text: str(v?.text, 200000), why: str(v?.why, 80) })) };
}
export async function backup() { return JSON.stringify({ app: 'iambler', format: 1, exported: new Date().toISOString(), poems: await list(), stress: (await setting('stress')) || {}, stressEs: (await setting('stress-es')) || {} }, null, 1); }
/** Adds a backup to what is here. Nothing already here is overwritten. */
export async function restore(text) {
  let d; try { d = JSON.parse(text); } catch { throw new Error('That file is not an Iambler backup.'); }
  if (d?.app !== 'iambler' || !Array.isArray(d.poems)) throw new Error('That file is not an Iambler backup.');
  if (d.format > 1) throw new Error('That backup comes from a newer version of Iambler. Reload this page and try again.');
  let added = 0, same = 0;
  for (const raw of d.poems.slice(0, 5000)) {
    const p = tidy(raw || {}), here = await get(p.id);
    if (here && here.text === p.text && here.title === p.title) { same++; continue; }
    if (here) { p.id = newId(); p.title = (p.title || 'Untitled') + ' (from backup)'; }
    p.rev = 0; await put(p); added++;
  }
  for (const [field, key] of [['stress', 'stress'], ['stressEs', 'stress-es']]) { const mine = (await setting(key)) || {}, theirs = {}; for (const [w, s] of Object.entries(d[field] || {})) if (/^[\p{L}']{1,40}$/u.test(w) && /^[012]{1,12}$/.test(s)) theirs[w] = s; await setting(key, { ...theirs, ...mine }); }
  return { added, same };
}
