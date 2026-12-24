// SPDX-License-Identifier: AGPL-3.0-or-later
import * as store from './store.js';
import { Lexicon, scanLine, scanPoem, normalise, metreName } from './engine/scansion.js';
import { scheme } from './engine/rhyme.js';
import { classify } from './engine/taxonomy.js';
import { fingerprint, lineage } from './engine/match.js';
import * as es from './engine/spanish.js';
import * as forms from './engine/forms.js';
import { ES, because as inSpanish } from './i18n.js';
import { tour } from './tour.js';
import { voice, trace, standardise } from './engine/voice.js';

const $ = id => document.getElementById(id), text = $('text'), title = $('title');
let lang = 'en'; const t = (s, ...v) => (lang === 'es' && ES[s] || s).replace(/\{(\d)\}/g, (_, i) => v[i]);
/** tx is page text to translate; textContent is left alone, since it may be the writer's or a poet's. */
const el = (tag, props = {}, ...kids) => { const { aria, tx, ...p } = props, e = Object.assign(document.createElement(tag), p); if (tx) e.textContent = t(tx); for (const [k, v] of Object.entries(aria || {})) e.setAttribute('aria-' + k, v); e.append(...kids.filter(k => k != null && k !== false)); return e; };
const when = (at, bare) => { const d = new Date(at), n = new Date(), loc = lang === 'es' ? 'es' : []; return d.toDateString() === n.toDateString() ? t(bare ? 'at {0}' : 'today at {0}', d.toLocaleTimeString(loc, { hour: 'numeric', minute: '2-digit' })) : d.toLocaleDateString(loc, { month: 'short', day: 'numeric', year: d.getFullYear() === n.getFullYear() ? undefined : 'numeric' }); };
const SAMPLE = `Art thou pale for weariness
Of climbing heaven and gazing on the earth,
Wandering companionless
Among the stars that have a different birth,
And ever changing, like a joyless eye
That finds no object worth its constancy?

Thou chosen sister of the Spirit,
That gazes on thee till in thee it pities ...`;
const ROMANCE = `¿Cuándo, númenes divinos,
dulcísimos cisnes, cuándo
merecieron mis descuidos
ocupar vuestros cuidados?

¿De dónde a mí tanto elogio?
¿De dónde a mí encomio tanto?
¿Tanto pudo la distancia
añadir a mi retrato?`;
const samples = { en: { title: 'To the Moon', text: SAMPLE, word: 'gazing' }, es: { title: 'Númenes divinos', text: ROMANCE, word: 'distancia' } };

let poem, dirty = false, timer = 0, lex = null, rhyme = null, groups = null, freq = null, stats = null, index = null, poets = null, stress = {}, showBeats = true, auto = true, saving = Promise.resolve();
/** A country filter must work in every language or none. Most English poets have no country recorded yet, so it stays off. */
const byCountry = false;
const packs = {}, own = { en: {}, es: {} }, stressKey = () => lang === 'es' ? 'stress-es' : 'stress';
const blank = () => ({ id: store.newId(), lang, title: '', text: '', created: Date.now(), updated: Date.now(), rev: 0, trail: [], at: 0, kept: [], versions: [] });
const channel = 'BroadcastChannel' in self ? new BroadcastChannel('iambler') : null;

let toastT; function toast(msg, act, fn) { const x = $('toast'), b = x.lastElementChild; ($('dlg').open ? $('dlg') : document.body).append(x);   // a modal window covers the page, so the message goes inside it
  x.firstElementChild.textContent = t(msg); b.hidden = !act; if (act) { b.textContent = t(act); b.onclick = () => { x.hidden = true; fn(); }; } x.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => x.hidden = true, act ? 9000 : 4500); }
const status = s => $('status').textContent = t(s);

/* ---------- saving ---------- */
function touch() { dirty = true; poem.updated = Date.now(); delete poem.sample; $('hint').hidden = $('offer').hidden = true; clearTimeout(timer); if (auto) { status('Saving'); timer = setTimeout(save, 400); } else { status('Changes not saved'); $('save').hidden = false; } }
/** With autosave off, only the Save button (force) writes. */
function save(force) { clearTimeout(timer); if (!auto && force !== true) return saving; $('save').hidden = true; return saving = saving.then(doSave, doSave); }
async function doSave() {
  if (!dirty) return; dirty = false; const p = poem;
  const last = p.versions.at(-1); if (p.text.trim() && (!last || (Date.now() - last.at > 300000 && last.text !== p.text))) p.versions.push({ at: Date.now(), text: p.text, why: '' });
  if (p.versions.length > 40) p.versions.splice(1, p.versions.length - 40);
  try {
    if (await store.put(p) === 'conflict') { p.id = store.newId(); p.rev = 0; p.title = t('{0} (this tab)', p.title || t('Untitled')); if (p === poem) title.value = p.title; await store.put(p); toast('This poem was also changed in another tab. Both versions are kept.'); }
    await store.setting('last', poem.id); store.clearEmergency(); channel?.postMessage({ id: p.id, rev: p.rev });
    if (!dirty) status(store.lasting ? t('Saved in this browser {0}', when(Date.now(), true)) : 'Not saved: this browser blocks storage. Use a backup file.');
  } catch { dirty = true; $('save').hidden = false; status('Could not save. Try again, or download a backup.'); }
}
/** Before leaving a poem: autosave writes it; otherwise ask. Resolves false if the writer stays. */
async function leave() {
  if (auto || !dirty) { await save(); return true; }
  return new Promise(done => { const d = $('dlg'), end = v => { d.removeEventListener('close', stay); d.close(); done(v); }, stay = () => done(false);
    dialog(t('Save your changes?'), el('p', { tx: 'Autosave is off, and this poem has changes that are not saved.' }), el('div', { className: 'row' }, el('button', { tx: 'Save', onclick: async () => { await save(true); end(true); } }), el('button', { tx: 'Leave without saving', onclick: () => { dirty = false; $('save').hidden = true; end(true); } }))); d.addEventListener('close', stay, { once: true }); });
}
addEventListener('pagehide', () => { if (dirty && auto) store.emergency(poem); });
addEventListener('beforeunload', e => { if (dirty && !auto) e.preventDefault(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && dirty && auto) { store.emergency(poem); save(); } });
channel?.addEventListener('message', async e => { if (e.data?.id === poem?.id && e.data.rev > poem.rev && !dirty) { const p = await store.get(poem.id); if (p && !dirty) show(store.tidy(p), true); } });

function show(p, quiet) { poem = p; setLang(p.lang || 'en'); title.value = p.title; text.value = p.text; $('hint').hidden = $('offer').hidden = !p.sample; analyse(); drawPath(); if (!quiet) { drawWord(); store.setting('last', p.sample ? 'sample' : p.id).catch(() => {}); } status(p.rev ? t('Saved in this browser {0}', when(p.updated, true)) : p.sample ? 'Sample' : 'Nothing to save yet'); }
async function openPoem(id) { if (!await leave()) return; const p = await store.get(id); if (p) show(store.tidy(p)); $('dlg').close(); }

/* ---------- reading the draft ---------- */
const WORD = /[\p{L}\p{M}'’‘ʼ]+/gu;
const words = l => [...l.matchAll(WORD)].filter(m => /\p{L}/u.test(normalise(m[0]))).map(m => ({ at: m.index, text: m[0], w: normalise(m[0]) }));
function spots(w, n) { let v = [...w.matchAll(/[aeiouyáéíóúäöü]+/gi)].map(m => (m.index + m[0].length / 2) / w.length); if (v.length > n && /[^aeiouy]e[sd]?$/i.test(w)) v.splice(-1); if (v.length > n && /^y/i.test(w)) v.splice(0, 1); return v.length === n ? v : Array.from({ length: n }, (_, i) => (i + .5) / n); }
const traces = new Map(); let seen = 0;
function traceOf(l) { if (!traces.has(l)) { if (traces.size > 600) traces.clear(); traces.set(l, trace(l, lex)); } return traces.get(l); }
const stanzas = t => t.split(/\n\s*\n/).map(s => s.split('\n').filter(l => l.trim())).filter(s => s.length);

function analyse() {
  $('fresh')?.toggleAttribute('hidden', !!poem.sample || !!text.value.trim());
  const lines = text.value.split('\n'), front = $('front'), back = $('back'); front.textContent = back.textContent = '';
  const real = lines.filter(l => words(l).length), whole = lex && real.length ? (lang === 'es' ? es.scanPoem(real, lex) : scanPoem(real, lex)) : null; let k = 0;
  const letters = []; if (lang === 'es') { if (whole) { const ix = lines.map((l, i) => words(l).length ? i : -1).filter(i => i >= 0), R = es.scheme(ix.map(i => words(lines[i]).at(-1).w)), big = whole.keep[0] > 8 || (!whole.keep.length && whole.lines.some(r => r.count > 8)); ix.forEach((i, j) => letters[i] = big && R.s[j] !== 'x' ? R.s[j].toUpperCase() : R.s[j]); letters.by = R.by; } } else if (rhyme) { let from = 0; const flush = to => { const ix = []; for (let i = from; i < to; i++) if (words(lines[i]).length) ix.push(i); if (ix.length > 1) { const s = scheme(ix.map(i => words(lines[i]).at(-1).w), rhyme, .8, true); ix.forEach((i, j) => letters[i] = s[j]); } from = to + 1; }; lines.forEach((l, i) => { if (!l.trim()) flush(i); }); flush(lines.length); }
  let tr = 0, penta = 0; const beatsOf = []; shown = []; lineInfo = [];
  lines.forEach((l, li) => {
    const f = el('div'), b = el('div'), W = words(l); let at = 0, r = null, t0 = null;
    if (whole && W.length && lang === 'es') { r = whole.lines[k++]; if (whole.metre === 'free' && es.eleven(r)) { t0 = { from: 0, to: W.length - 1 }; tr++; } } else if (whole && W.length) { r = whole.metre === 'free' ? scanLine(l, lex, { limit: 2 }).readings[0] : whole.lines[k]; k++; if (!r?.syl) r = null; if (whole.metre === 'free') { t0 = traceOf(l); if (t0) { tr++; if (t0.metre === 'iambic' && t0.feet >= 5) penta++; } } }
    W.forEach((w, wi) => {
      const gap = l.slice(at, w.at), lit = t0 && wi > t0.from && wi <= t0.to; f.append(gap); b.append(lit ? el('span', { className: 'tr', textContent: gap }) : gap);
      const i = el('i', { textContent: w.text }); b.append(el('span', { className: t0 && wi >= t0.from && wi <= t0.to ? 'tr' : '', textContent: w.text }));
      if (r) { const own = stress[w.w], S = r.syl.map((s, j) => ({ ...s, j })).filter(s => s.ti === wi), x = lang === 'es' ? S.map(s => s.x) : spots(w.text, S.length); S.forEach((s, j) => { if (s.tie && s.on !== 1) { const u = el('span', { className: 'tie' + (j ? ' in' : '') }); u.style.left = x[j] * 100 + '%'; i.append(u); return; } const on = own?.length === S.length ? own[j] !== '0' : r.beats[s.j] === 's', q = !own && r.shaky?.[s.j]; const m = el('button', { className: 'mark' + (on ? ' s' : '') + (q ? ' q' : ''), tabIndex: -1, title: t(on ? '{0}: strong. Tap to flip.' : '{0}: light. Tap to flip.', w.text), onclick: () => flip(w.w, S.length, j, on) }); m.style.left = x[j] * 100 + '%'; m.setAttribute('aria-hidden', 'true'); i.append(m); }); }
      f.append(i); at = w.at + w.text.length;
    });
    f.append(l.slice(at) || (W.length ? '' : '\u200b')); b.append(l.slice(at) || (W.length ? '' : '\u200b'));
    if (r) f.append(el('span', { className: 'gut', title: letters[li] && letters[li] !== 'x' ? t('{0} syllables, rhyme {1}', r.count ?? r.syl.length, letters[li]) : t('{0} syllables', r.count ?? r.syl.length) }, String(r.count ?? r.syl.length), el('b', { textContent: letters[li] && letters[li] !== 'x' ? letters[li] : '' })));
    if (W.length) { lineInfo.push({ f, b, beats: !r ? '' : lang === 'es' ? Array.from({ length: r.count }, (_, i) => r.at.includes(i + 1) ? 's' : 'w').join('') : r.beats }); f.append(el('span', { className: 'num', textContent: lineInfo.length, aria: { hidden: 'true' } })); }
    if (W.length) shown.push(r ? r.count ?? r.syl.length : 0);
    if (r) beatsOf.push(lang === 'es' ? Array.from({ length: r.count }, (_, i) => r.at.includes(i + 1) ? 's' : 'w').join('') : r.beats);
    front.append(f); back.append(b);
  });
  markNow(); drawForms(); drawLand(beatsOf); text.style.height = 'auto'; text.style.height = Math.max(300, front.scrollHeight, text.scrollHeight) + 'px'; $('sheet').classList.toggle('off', !showBeats);
  if (lang === 'es') { $('sum').textContent = whole ? real.length < 2 ? t('Add another line and the meter will start to show.') : reading(whole, letters, tr) : ''; return; }
  const feet = whole ? Object.entries(whole.feet.reduce((a, f) => (a[f] = (a[f] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1])[0] : null;
  $('sum').textContent = !lex ? '' : !whole ? '' : real.length < 2 ? 'Add another line and the meter will start to show.' : whole.metre === 'iambic' && real.length >= 4 && whole.feet.filter((f, i) => f === (i % 2 ? 3 : 4)).length / real.length > .7 ? 'This moves in ballad meter: four beats, then three.' : whole.metre !== 'free' ? (feet[1] / real.length > .6 ? `This moves in ${metreName(whole.metre, +feet[0])}.` : `This moves in ${whole.metre} feet, with lines of different lengths.`) : tr ? `Free verse, with ${tr === 1 ? 'one line that leans' : tr + ' lines that lean'} into a meter${penta ? `, ${penta === 1 ? 'one' : penta} of them pentameter`.replace('one of them', 'and it is') : ''}.` : 'Free verse, with no steady meter.';
}
/** One plain sentence on a Spanish draft. */
function reading(w, letters, tr) {
  const c = w.feet, lo = Math.min(...c), hi = Math.max(...c), rh = letters.some(x => x && x !== 'x') ? `, con rima ${letters.by}` : '', off = c.filter(x => !w.keep.includes(x)).length;
  if (w.metre === 'free') return `Verso libre, de ${lo === hi ? lo : `${lo} a ${hi}`} sílabas${rh}.` + (tr ? tr === 1 ? ' Un verso es endecasílabo.' : ` ${tr} versos son endecasílabos.` : '');
  if (w.metre === 'mixta') return `Endecasílabos y heptasílabos${rh}.`;
  const n = es.metreName(w.keep[0]); return `${n[0].toUpperCase() + n.slice(1)}${rh}${off ? `; ${off === 1 ? 'un verso se sale' : off + ' versos se salen'} de la medida` : ''}.`;
}
let anT; const later = () => { clearTimeout(anT); anT = setTimeout(analyse, 30); };
function learn(w, s) { if (s) { stress[w] = s; lex.learn(w, s); } else { delete stress[w]; lex.user.delete(w); } traces.clear(); store.setting(stressKey(), stress).catch(() => {}); analyse(); drawWord(); }
function flip(w, n, j, on) { if (n === 1) return learn(w, on ? '0' : '1'); const to = on ? (j + 1) % n : j; learn(w, Array.from({ length: n }, (_, i) => i === to ? '1' : '0').join('')); }

/* ---------- forms the draft could become, or the one the writer picked ---------- */
const background = new Map(); let aboutOpen = '';
/** The opening of the form's Wikipedia article, fetched only when asked for. Nothing the writer typed is sent. */
async function readAbout(f, L) {
  for (const w of f.wiki) { const r = await fetch(`https://${L}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(w.replace(/ /g, '_'))}`, { credentials: 'omit', referrerPolicy: 'no-referrer' }); if (r.status === 404) continue; if (!r.ok) throw new Error(r.status);
    const d = await r.json(); if (d.type === 'disambiguation' || !d.extract || !/poe|vers|rhym|rima|stanza|estrof|sonnet|sonet/i.test(d.extract)) continue;
    return { text: d.extract, title: d.title, rev: /^\d+$/.test(d.revision) ? d.revision : '', when: Date.parse(d.timestamp) || 0 }; }
  return null;
}
function aboutForm(f) {
  const L = lang, k = L + f.id, open = aboutOpen === k, d = background.get(k), site = `https://${L}.wikipedia.org`, page = w => `${site}/wiki/${encodeURIComponent(w.replace(/ /g, '_'))}`, out = (href, s) => el('a', { href, target: '_blank', rel: 'noopener', textContent: s });
  const b = el('button', { className: 'chip', textContent: t('About {0}', f.said), aria: { expanded: String(open) }, onclick: async () => { aboutOpen = open ? '' : k; if (!open && !background.get(k)?.text) { background.set(k, { wait: true }); drawForms(); background.set(k, await readAbout(f, L).catch(() => null) || { none: true }); } drawForms(); } }); const key = el('span', { className: 'key', tx: 'From Wikipedia. Only the name of the form is sent.' }); if (!open || !d) return [b, key];
  if (d.wait) return [b, key, el('p', { className: 'key', tx: 'Asking Wikipedia' })];
  if (d.none) return [b, key, el('p', {}, t('Wikipedia did not answer here.') + ' ', out(page(f.wiki[0]), t('Read “{0}” on Wikipedia', f.wiki[0])))];
  return [b, key, el('figure', { className: 'wiki' }, el('blockquote', { cite: page(d.title), textContent: d.text }), el('figcaption', {}, t('Opening of') + ' ', out(d.rev ? `${site}/w/index.php?title=${encodeURIComponent(d.title.replace(/ /g, '_'))}&oldid=${d.rev}` : page(d.title), `“${d.title}”`), `, ${t('by Wikipedia contributors')}${d.when ? ', ' + t('version of {0}', new Date(d.when).toLocaleDateString(L, { day: 'numeric', month: 'long', year: 'numeric' })) : ''}, `, out('https://creativecommons.org/licenses/by-sa/4.0/' + (L === 'es' ? 'deed.es' : ''), 'CC BY-SA 4.0'), '.'))];
}
/** One friendly line, no surer than the evidence. */
const cheer = (r, S) => forms.say(lang, r.f, forms.tone(r, S));
let lineInfo = [], litT = 0;   // litT: a line was just jumped to, so keep it lit for a moment
/** Lights one line of the poem. */
function light(i) { document.querySelectorAll('.mirror>.lit').forEach(x => x.classList.remove('lit')); lineInfo[i]?.b.classList.add('lit'); }
/** Bold number on the line being written. */
function markNow() { const c = lineAt(); lineInfo.forEach((x, i) => x.f.classList.toggle('now', i === c.i && !c.empty && document.activeElement === text)); }
/** Puts the cursor at the end of written line i. */
function goTo(i) {
  let at = 0, k = -1; for (const l of text.value.split('\n')) { if (words(l).length && ++k === i) { text.focus({ preventScroll: true }); text.setSelectionRange(at + l.length, at + l.length); break; } at += l.length + 1; }
  const row = lineInfo[i]?.f; if (!row) return; row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); markNow(); if (poem.form) drawForms(); light(i); clearTimeout(litT); litT = setTimeout(() => { litT = 0; light(-1); }, 1600);
}
/** A piece of coaching that takes the writer to line i. */
const jump = (i, s, className = 'jump') => el('button', { className, textContent: s, onclick: () => goTo(i), onpointerenter: () => litT || light(i), onpointerleave: () => litT || light(-1), onfocus: () => litT || light(i), onblur: () => litT || light(-1) });
let formOpen = null, formWas = '', shown = [];   // shown: the syllable counts in the margin
const cap = s => s[0].toUpperCase() + s.slice(1), quoted = w => lang === 'es' ? `«${w}»` : `“${w}”`;
const lengthOf = w => w.feet ? metreName(w.meter, w.feet) : w.syl ? t(w.syl.length > 1 ? '{0} syllables' : w.syl[0] === 1 ? '{0} syllable' : '{0} syllables', w.syl.join(t(' or '))) : '';
function shapeOf(f, v = 0) { // "iambic pentameter, 14 lines, rhymed abab cdcd efef gg"
  const all = f.syl ? f.syl.map(x => [x].flat().join(t(' or '))) : f.feet, one = all && new Set(all.map(String)).size === 1, len = !all ? '' : one ? (f.syl ? t('{0} syllables', all[0]) : metreName(f.meter, all[0])) : f.syl ? t('{0} syllables', all.join('-')) : t('{0}, {1} feet', f.meter, all.join('-')), p = forms.pattern(f, v);
  return [len, f.lines ? t('{0} lines', f.lines) : f.stanza > 2 ? t('stanzas of {0}', f.stanza) : '', p ? t(f.assonant ? 'vowel rhyme {0}' : 'rhymed {0}', p) : f.own ? t('rhymed your own way') : f.lines && f.rhyme || f.unrhymed ? t('unrhymed') : ''].filter(Boolean).join(', ');
}
function nextOf(r, m) {
  const i = m.lines.length - (r.open ? 1 : 0), x = forms.next(r, i); if (!x) return ''; const n = i + 1, len = lengthOf(x), start = t(r.open ? 'Line {0}, the one you are on' : 'Next, line {0}', n);
  const what = x.again !== undefined ? t('repeat line {0}, {1}', x.again + 1, quoted(m.lines[x.again].trim())) : x.end !== undefined ? t('end on the word {0}', quoted(m.ends[x.end])) : x.with !== undefined ? t('rhyme with line {0}, {1}', x.with + 1, quoted(m.ends[x.with])) : x.fresh ? t('start a new rhyme') : '';
  return `${start}: ${[len, what].filter(Boolean).join(', ')}.`;
}
const missOf = (o, r, m) => { const n = o.line + 1, w = forms.wants(r.f, o.line); const c = o.kind === 'length' ? shown[o.line] || m.count(o.line) : 0, want = w.feet * (w.meter === 'iambic' ? 2 : 3); const range = w.syl || [want - (w.meter === 'iambic' ? 1 : w.feet), want + 1], lo = Math.min(...range), hi = Math.max(...range), gap = c < lo ? (w.syl ? lo : want) - c : c > hi ? c - (w.syl ? hi : want) : 0, asks = w.feet ? lengthOf(w) : t('{0} syllables', w.syl?.join(t(' or '))); return o.kind === 'length' ? !gap ? w.feet ? t('Line {0} has the length, but its beats stray from {1}. Tap a beat if you hear it another way.', n, asks) : t('Line {0} strays from {1}.', n, asks) : t(c < lo ? gap === 1 ? 'Line {0} is a syllable short of {1}.' : 'Line {0} is {2} syllables short of {1}.' : gap === 1 ? 'Line {0} runs a syllable past {1}.' : 'Line {0} runs {2} syllables past {1}.', n, asks, gap) : o.kind === 'rhyme' ? t('Line {0}, {1}, does not rhyme with line {2}, {3}.', n, quoted(m.ends[o.line]), o.with + 1, quoted(m.ends[o.with])) : o.kind === 'again' ? t('Line {0} should repeat line {1}.', n, o.with + 1) : t('Line {0} should end on {1}.', n, quoted(m.ends[o.with])); };
/** Which line is the cursor in? Counted among written lines; empty: it is waiting for a new one. */
function lineAt() { const L = text.value.split('\n'), n = text.value.slice(0, text.selectionStart).split('\n').length - 1, i = L.slice(0, n).filter(l => words(l).length).length; return { i, empty: !words(L[n] || '').length }; }
/** Coaching on one line: its beat, how far along it is, what it should end on, and what this spot in the form is for. */
function coachLine(f, r, m) {
  const c = lineAt(), N = m.lines.length, i = Math.min(c.i, N), x = forms.next({ f, variant: r?.variant || 0 }, i); if (!x) return null;
  const here = i < N && !(c.empty && c.i >= N), got = here ? shown[i] || m.count(i) : 0, B = forms.beatsFor(x), sizes = x.syl || [B.length], big = Math.max(...sizes), low = x.meter === 'anapestic' ? big - x.feet + 1 : x.feet ? big - 1 : Math.min(...sizes), off = r?.off.find(o => o.line === i && (o.kind !== 'length' || got >= low)), beats = el('span', { className: 'beats', aria: { hidden: 'true' } });
  for (let k = 0; k < (big || 0); k++) beats.append(el('u', { className: (B[k] === 's' ? 's' : '') + (k < (got >= low ? big : got) ? '' : ' todo') }));
  const goal = x.again !== undefined ? t('Repeat line {0}: {1}.', x.again + 1, quoted(m.lines[x.again].trim())) : x.end !== undefined ? t('End on the word {0}.', quoted(m.ends[x.end])) : x.with !== undefined ? t('Rhyme with line {0}, {1}.', x.with + 1, quoted(m.ends[x.with])) : x.fresh ? t('Its ending starts a new rhyme.') : x.free && f.rhyme && !f.unrhymed && !/^x+$/.test(f.rhyme[0]) ? t('It does not need to rhyme.') : '';
  const aim = x.syl ? x.syl.join(t(' or ')) : low < big && x.meter === 'anapestic' ? t('{0} to {1}', low, big) : big, state = !big ? '' : !got ? t('Aim for {0} syllables.', aim) : got < low ? t('{0} of {1} syllables so far.', got, aim) : got > big + (x.feet ? 1 : 0) ? t('{0} syllables, {1} over.', got, got - big) : x.syl && !x.syl.includes(got) ? t('{0} of {1} syllables so far.', got, aim) : t('{0} syllables: the right length.', got);
  const fits = here && !off && (!big || got >= low && (x.feet ? got <= big + 1 : x.syl.includes(got))), note = forms.note(f, i), lean = x.with ?? x.again ?? x.end;
  return el('div', { className: 'coach' }, el('div', { className: 'row' }, i < N ? jump(i, f.lines ? t('Line {0} of {1}', i + 1, f.lines) : t('Line {0}', i + 1), 'jump head') : el('strong', { textContent: f.lines ? t('Line {0} of {1}', i + 1, f.lines) : t('Line {0}', i + 1) }), beats), el('p', { textContent: [state, fits && (x.with !== undefined || x.again !== undefined || x.end !== undefined) ? t('It keeps the pattern.') : goal].filter(Boolean).join(' ') }), lean !== undefined && lean !== i ? el('p', {}, jump(lean, t('Go to line {0}', lean + 1))) : null, note ? el('p', { className: 'note', textContent: note }) : null);
}
/* A kept poet joins the coaching: their own lines at the same spot in the same form, word for word. */
const poemText = new Map(); let voiceAt = 0, voiceFor = '', voices = true;
async function stanzasOf(L, n) { const k = L + n; if (!poemText.has(k)) { const S = await fetch(L === 'es' ? `data/es/poems/${n % 12}.json` : `data/poems/${n % 60}.json`).then(x => { if (!x.ok) throw 0; return x.json(); }); poemText.set(k, S.find(x => x[0] === n)[1]); } return poemText.get(k); }
const neat = s => s.replace(/\s*\[\s*\d*\s*\]?\s*$/, '').replace(/[\s.]+$/, '');   // titles sometimes keep a footnote mark
const asStop = p => ({ poet: p.poet, n: p.n, title: p.title, lines: p.lines, lang, born: p.who[1], died: p.who[2], age: lang === 'es' ? p.who[6] : '' });
/** Poems by the kept poets that help with form f: the same form first, then a near one, then whatever moves most like it. */
function voicesFor(f) {
  const names = [...new Set(poem.kept.filter(k => (k.lang || 'en') === lang).map(k => k.poet))]; if (!names.length || !index) return null; const by = packs[lang].byForm, all = [];
  const take = (ids, how) => { const Q = names.map(n => (ids || []).filter(i => index[i]?.poet === n)); for (let r = 0; r < 12; r++) for (const q of Q) if (q[r] !== undefined) all.push({ p: index[q[r]], how, id: how === 'same' ? f.id : forms.kin(lang, f.id).find(k => by[k]?.includes(q[r])) }); };
  const moved = fixes.filter(x => x.kind === 'poem' && x.lang === lang); for (const k of new Set([f.id, ...forms.kin(lang, f.id)])) by[k] = [...moved.filter(x => x.is === k).map(x => x.n), ...(packs[lang].forms0[k] || []).filter(n => !moved.some(x => x.n === n))];   // the reader's corrections count at once
  take(by[f.id], 'same'); if (!all.length) take(forms.kin(lang, f.id).flatMap(k => by[k] || []), 'kin'); if (all.length) return all;
  const feet = f.feet?.[0], syl = [f.syl?.[0] ?? 0].flat(), scheme = forms.pattern(f).split(' ')[0], N = f.lines || 0, near = p => (f.meter && p.metre.family === f.meter ? 2 : 0) + (feet && p.metre.feet === feet || syl.includes(p.metre.feet) ? 2 : 0) + (scheme && p.rhyme.stanza === scheme ? 3 : 0);
  return names.flatMap(n => { const best = index.filter(p => p.poet === n).map(p => [near(p), p]).sort((a, b) => b[0] - a[0])[0]; return best ? [{ p: best[1], how: 'far', why: [f.meter && best[1].metre.family === f.meter && t('the same kind of meter'), (feet && best[1].metre.feet === feet || syl.includes(best[1].metre.feet)) && t('lines of the same length'), scheme && best[1].rhyme.stanza === scheme && t('the same rhyme pattern')].filter(Boolean) }] : []; });
}
function voiceBox(f, i) {
  const L = lang, pk = packs[L]; if (!pk?.index) return null; if (!poem.kept.some(k => (k.lang || 'en') === L)) return el('p', { className: 'key', tx: 'Keep a poet you like from your path, and lines of theirs can join the coaching here.' });
  const show = on => { voices = on; store.setting('voices', on).catch(() => {}); drawForms(); }; if (!voices) return el('div', { className: 'row' }, el('button', { className: 'chip quiet', tx: 'Show lines by poets you kept', onclick: () => show(true) }));
  if (!pk.byForm) { pk.byForming ??= fetch(L === 'es' ? 'data/es/forms.json' : 'data/forms.json').then(r => { if (!r.ok) throw 0; return r.json(); }).catch(() => ({})).then(x => { pk.forms0 = x; pk.byForm = { ...x }; drawForms(); }); return null; }
  const key = poem.id + L + f.id + poem.kept.map(k => k.poet).join(); if (voiceFor !== key) { voiceFor = key; voiceAt = 0; } const V = voicesFor(f); if (!V?.length) return null;
  const v = V[voiceAt % V.length], s = asStop(v.p), g = v.id ? forms.formById(L, v.id) : null, hide = el('button', { className: 'chip quiet', tx: 'Hide', onclick: () => show(false) }), more = V.length > 1 ? el('button', { className: 'chip', tx: 'Show another', onclick: () => { voiceAt++; drawForms(); } }) : null, read = el('button', { className: 'chip', tx: 'Read the whole poem', onclick: () => readPoem(s) }), row = el('div', { className: 'row' }, ...[more, read, hide].filter(Boolean));
  if (v.how === 'far') return el('div', { className: 'voice' }, el('strong', { textContent: t('A poem by {0}', s.poet) }), el('blockquote', {}, ...s.lines.map(l => el('p', { textContent: l }))), el('p', { className: 'key', textContent: `${t('From “{0}”.', neat(s.title))} ${t('Nothing here by the poets you kept reads clearly as {0}.', f.said)}${v.why.length ? ' ' + t('This one shares {0}.', v.why.join(t(' and '))) : ''}` }), row);
  row.append(wrong(v.id, s)); const T = poemText.get(L + s.n); if (!T) { stanzasOf(L, s.n).then(drawForms, () => {}); return el('p', { className: 'key', textContent: t('Finding lines by {0}', s.poet) }); }
  const all = T.flat().filter(l => words(l).length), at = forms.passage(g, i, all.length); if (!at) return null;
  return el('div', { className: 'voice' }, el('strong', { textContent: t('{0} at line {1}', s.poet, at.at + 1) }), el('blockquote', {}, ...all.slice(at.from, at.to).map((l, k) => el('p', { className: at.from + k === at.at ? 'here' : '', textContent: l }))), el('p', { className: 'key', textContent: t(at.to - at.from > 1 ? 'Lines {0} to {1} of “{2}”, {3}.' : 'Line {0} of “{2}”, {3}.', at.from + 1, at.to, neat(s.title), g.said) }), row);
}
/* Corrections: when the rules name the wrong form, the writer can say so. They are listed in this browser and leave it only when the writer posts them. */
let fixes = [];
const formName = (L, id) => id === 'none' ? t('no set form') : forms.formById(L, id)?.said || id, keepFixes = () => store.setting('fixes', fixes).catch(() => {});
const fixLine = x => `${x.kind === 'poem' ? `“${neat(x.title)}”, ${x.poet}` : t('A draft of {0} lines', x.shape.lines.length)}: ${t('read as {0}, but it is {1}', formName(x.lang, x.was), formName(x.lang, x.is))}`;
/** Asks what the form really is. was: what the rules said ('none' if nothing). stop: a poem from the collection, or null for the draft. */
function correct(was, stop) {
  const pickF = el('select', { id: 'really' }, new Option(t('Choose'), ''), ...(was === 'none' ? [] : [new Option(t('no set form'), 'none')]), ...forms.FORMS[lang].filter(f => f.id !== was).map(f => new Option(f.said, f.id))), msg = el('p', { className: 'fbmsg' }), say = el('input', { type: 'checkbox' }), note = el('input', { maxLength: 200, placeholder: t('Optional') }); msg.setAttribute('role', 'status');
  const go = e => { e.preventDefault(); if (!pickF.value) { msg.textContent = t('Choose the form it really is.'); return; }
    const x = { kind: stop ? 'poem' : 'draft', lang, was, is: pickF.value, note: note.value.trim(), rules: VERSION };
    if (stop) Object.assign(x, { n: stop.n, title: stop.title, poet: stop.poet }); else { const m = forms.measure(text.value.split('\n').slice(0, 160).join('\n'), lang, lex, rhyme); x.shape = forms.shapeOfDraft(m, lineInfo.map(l => l.beats)); m.lines.length && (x.shape.lines.forEach((l, i) => l[0] = shown[i] || l[0])); if (say.checked) x.text = m.lines.slice(0, 60).join('\n'); poem.called = x.is; touch(); }
    fixes = fixes.filter(y => !(stop && y.kind === 'poem' && y.lang === lang && y.n === stop.n)); fixes.push(x); keepFixes(); $('dlg').close(); drawForms(); toast('Noted in this browser. Share it to help improve the rules.', 'Share', shareFixes); };
  dialog(t('What form is it really?'), el('p', { textContent: stop ? t('Iambler filed “{0}” by {1} as {2}.', neat(stop.title), stop.poet, formName(lang, was)) : was === 'none' ? t('Iambler found no set form in your draft.') : t('Iambler read your draft as {0}.', formName(lang, was)) }),
    el('form', { className: 'fb', noValidate: true, onsubmit: go }, el('label', {}, el('span', { tx: 'It is really' }), pickF), el('label', {}, el('span', { tx: 'How can you tell?' }), note), ...(stop ? [] : [el('p', { className: 'key', tx: 'Only the shape of your draft is noted: syllables, beats, meter, rhymes and line breaks. Not its words.' }), el('label', { className: 'ack' }, say, el('span', { tx: 'Include my lines too. If I share this, anyone could read and reuse them.' }))]), msg, el('div', { className: 'row' }, el('button', { type: 'submit', className: 'main', tx: 'Save correction' }), el('button', { type: 'button', tx: 'Cancel', onclick: () => $('dlg').close() }))));
}
/** Hands the corrections to a GitHub Issue the writer posts themselves. */
function shareFixes() {
  const ack = el('input', { type: 'checkbox' }), msg = el('p', { className: 'fbmsg' }); msg.setAttribute('role', 'status'); if (!fixes.length) { dialog(t('Your corrections'), el('p', { tx: 'No corrections yet. When a form is named wrongly, press “Wrong form?” beside it.' })); return; }
  const link = X => `https://github.com/${REPO}/issues/new?` + new URLSearchParams({ title: `[Forms] ${X.length} correction${X.length > 1 ? 's' : ''}`, body: `${X.map(x => `- ${x.kind === 'poem' ? `${x.lang} poem ${x.n}, "${x.title}" by ${x.poet}` : `${x.lang} draft, ${x.shape.lines.length} lines`}: read as **${x.was}**, really **${x.is}**`).join('\n')}\n\nShared to improve Iambler's rules and as open data (CC0). Please leave the block below as it is.\n\n\`\`\`json\n${JSON.stringify({ iambler: 'form-corrections', format: 1, fixes: X })}\n\`\`\`` });
  let k = fixes.length; while (k && link(fixes.slice(0, k)).length > 7800) k--;
  const ul = el('ul', {}, ...fixes.map((x, i) => el('li', {}, el('div', {}, el('span', { textContent: fixLine(x) }), ...(x.note ? [el('small', { textContent: x.note })] : []), ...(x.text ? [el('small', { tx: 'Includes your lines' })] : [])), el('button', { tx: 'Remove', onclick: () => { fixes.splice(i, 1); keepFixes(); drawForms(); shareFixes(); } }))));
  const go = () => { if (!ack.checked) { msg.textContent = t('Please tick the box to confirm your post will be public.'); return; } if (!k) { msg.textContent = t('That correction is too long to hand over to GitHub. Remove it, or save it again without your lines.'); return; } el('a', { href: link(fixes.slice(0, k)), target: '_blank', rel: 'noopener' }).click(); $('dlg').close(); toast('GitHub opened in a new tab. Press the button there to post.', 'I posted it', () => { fixes.splice(0, k); keepFixes(); drawForms(); }); };
  dialog(t('Your corrections'), el('p', { tx: 'These help catch what the rules get wrong. A person checks each one before it is used.' }), ul, el('details', {}, el('summary', { tx: 'See exactly what would be sent' }), el('pre', { className: 'raw', textContent: JSON.stringify(fixes.slice(0, k || 1), null, 1) })), ...(k && k < fixes.length ? [el('p', { textContent: t('The first {0} fit in one post. Share again for the rest.', k) })] : []),
    el('label', { className: 'ack' }, ack, el('span', { tx: 'I understand this will be posted publicly under my GitHub name, as open data that anyone may use (CC0).' })), msg, el('div', { className: 'row' }, el('button', { className: 'main', tx: 'Continue on GitHub', onclick: go }), el('button', { tx: 'Cancel', onclick: () => $('dlg').close() })));
}
const wrong = (was, stop) => el('button', { className: 'chip quiet', tx: 'Wrong form?', onclick: () => correct(was, stop) }), sharing = () => fixes.length ? el('button', { className: 'chip quiet', textContent: t('Share corrections ({0})', fixes.length), onclick: shareFixes }) : null;
/** The setting under the title. */
function drawAim() {
  const s = $('aim'); if (!s) return; const want = lang + forms.FORMS[lang].length; if (s.dataset.for !== want) { s.dataset.for = want; s.replaceChildren(new Option(t('whatever comes'), ''), ...forms.FORMS[lang].filter(f => !f.own).map(f => new Option(f.said, f.id))); }
  s.value = poem.form && forms.formById(lang, poem.form) ? poem.form : '';
}
function drawForms() {
  drawAim(); const box = $('forms'); if (!box) return; if (!lex || lang === 'en' && !rhyme) { box.hidden = true; return; } box.hidden = false;
  const m = forms.measure(text.value.split('\n').slice(0, 160).join('\n'), lang, lex, rhyme), pick = poem.form && forms.formById(lang, poem.form), called = !pick && poem.called && m.lines.length ? poem.called : '', S = pick || called ? [] : forms.suggest(m), out = [], button = el('button', { className: 'chip quiet', tx: 'See all forms', onclick: chooseForm });
  if (pick) {
    const N = m.lines.length, over = pick.lines && N > pick.lines, r = N ? forms.against(pick, m, over ? pick.lines : N) : null; if (r) for (let i = 0; i < r.n; i++) { const w = forms.wants(r.f, i); if (w.meter === 'iambic' && shown[i] > 2 * w.feet + 1 && !r.off.some(o => o.line === i && o.kind === 'length')) r.off.push({ line: i, kind: 'length' }); } r?.off.sort((a, b) => a.line - b.line);
    const at = lineAt(), miss = r ? r.off.filter(o => !(o.line === at.i && !at.empty)) : [], good = r && !over && forms.finished(r) && !r.off.length;
    out.push(el('div', { className: 'row' }, el('h2', { textContent: t('Writing {0}', pick.said) }), el('button', { className: 'chip quiet', tx: 'Stop coaching', onclick: () => follow('') })), el('p', { textContent: `${pick.about} ${cap(shapeOf(pick, r?.variant))}.` })); if (pick.lines) out.push(track(r || { off: [], variant: 0 }, pick, N));
    if (over) out.push(el('p', { textContent: t('This form ends at line {0}. You have {1} lines.', pick.lines, N) })); else if (good) out.push(el('p', { className: 'cheer', textContent: forms.say(lang, pick, { is: 'done' }) })); else { const c = coachLine(r?.f || pick, r, m); if (c) out.push(c); }
    if (miss.length) out.push(el('p', { className: 'key', tx: 'To come back to' }), el('ul', { className: 'miss' }, ...miss.slice(0, 3).map(o => el('li', {}, jump(o.line, missOf(o, r, m)))), ...(miss.length > 3 ? [el('li', { textContent: t('And {0} more.', miss.length - 3) })] : [])));
    const V = voiceBox(pick, Math.min(at.i, pick.lines ? pick.lines - 1 : at.i)); if (V) out.push(V); const [more, key, ...rest] = aboutForm(pick); out.push(el('div', { className: 'row' }, more, key), ...rest);
  } else if (called) {
    const f = forms.formById(lang, called), r = f && forms.against(f, m, f.lines ? Math.min(f.lines, m.lines.length) : m.lines.length); out.push(el('h2', { textContent: f ? t('You say this is {0}.', f.said) : t('You say this has no set form.') })); if (f) { out.push(el('p', { textContent: `${f.about} ${cap(shapeOf(f, r?.variant))}.` })); if (f.lines && r) out.push(track(r, f, m.lines.length)); }
    const [more, key, ...rest] = f ? aboutForm(f) : []; out.push(el('div', { className: 'row' }, ...[f && el('button', { className: 'chip', tx: 'Coach me in this form', onclick: () => follow(f.id) }), more, el('button', { className: 'chip quiet', tx: 'Let Iambler decide', onclick: () => { poem.called = ''; touch(); drawForms(); } }), sharing()].filter(Boolean)), ...(rest || []));
  } else if (S.length) {
    const r = S.find(x => x.id === formOpen) || S[0], done = forms.tone(r, S).is === 'done';
    out.push(el('h2', { textContent: cheer(r, S) }), el('div', { className: 'row' }, ...(S.length < 2 ? [] : S).map(x => el('button', { className: 'chip', textContent: x.f.name, aria: { pressed: String(x === r) }, onclick: () => { formOpen = x.id; drawForms(); } })), button), el('p', { textContent: `${r.f.about} ${cap(shapeOf(r.f, r.variant))}.` }));
    if (r.f.lines) out.push(track(r, r.f, r.open ? r.n + 1 : r.n)); const x = done ? '' : nextOf(r, m); if (x) out.push(el('p', { textContent: x })); const [more, key, ...rest] = aboutForm(r.f); out.push(el('div', { className: 'row' }, ...(done ? [] : [el('button', { className: 'chip', tx: 'Coach me in this form', onclick: () => follow(r.id) })]), more, ...[wrong(r.id, null), sharing()].filter(Boolean), key), ...rest);
  } else out.push(el('div', { className: 'row' }, el('span', { className: 'key', tx: m.lines.length < 2 ? 'Forms appear here as your lines take shape.' : 'No set form so far, and none is needed.' }), button, ...(m.lines.length > 2 ? [wrong('none', null)] : []), ...[sharing()].filter(Boolean)));
  const now = out.map(n => n.outerHTML).join(''); if (now === formWas && box.childElementCount) return; formWas = now; const f = document.activeElement, had = box.contains(f) ? f.textContent : null; box.replaceChildren(...out); if (had !== null) ([...box.querySelectorAll('button')].find(b => b.textContent === had) || box.querySelector('button'))?.focus({ preventScroll: true });
}
/** One mark per line of a fixed form: written, amiss, or still to come, with its rhyme letter. */
function track(r, f, n) {
  const ol = el('ol', { className: 'track', aria: { label: t('{0} of {1} lines written', Math.min(n, f.lines), f.lines) } }), p = f.rhyme?.[r.variant] || '', bad = new Set(r.off.map(o => o.line)), gaps = forms.spaces(f, r.variant);
  for (let i = 0; i < f.lines; i++) { const c = p[i] && p[i] !== 'x' ? f.refrainRhyme && p[i] === 'C' ? 'A' : p[i] : '·', li = el('li', { className: (i < n ? 'on' : '') + (i < n && bad.has(i) && !(r.open && i === n - 1) ? ' bad' : '') + (gaps.includes(i) ? ' gap' : '') }); if (i < lineInfo.length) { const b = jump(i, c, ''); b.title = t('Go to line {0}', i + 1); b.setAttribute('aria-label', b.title); li.append(b); } else li.textContent = c; ol.append(li); } return ol;
}
function follow(id) { poem.form = id; formOpen = null; if (!poem.sample) touch(); $('dlg').close(); drawForms(); }
function chooseForm() {
  const ul = el('ul'); for (const f of forms.FORMS[lang]) if (!f.own) ul.append(el('li', {}, el('div', {}, el('strong', { textContent: cap(f.name) }), el('span', { textContent: f.about }), el('small', { textContent: cap(shapeOf(f)) || t('repeated lines and words') })), el('button', { tx: 'Coach me', aria: { label: t('Coach me') + ': ' + f.name }, onclick: () => follow(f.id) })));
  dialog(t('Forms'), el('p', { tx: 'Pick one and Iambler will coach you line by line. The words stay yours.' }), ul);
}

/* ---------- the land: every ridge is a line of the poem, rising on its strong beats ---------- */
const REST = ['wswswswsws', 'wswswsws', 'swswswsw', 'wwswwswws', 'wswswswsws'];
let landWas = '';
function drawLand(rows) {
  if (!$('land')) return;   // an older copy of the page, still in the browser's cache
  const L = rows.filter(b => b && b.length > 1 && b.length < 22), use = L.length ? L : REST, N = 5, box = $('land').getBoundingClientRect(), W = Math.round(Math.max(330, Math.min(1500, 170 * box.width / (box.height || 170)))), key = W + use.slice(0, N).join('/'); if (key === landWas) return; landWas = key;
  const n0 = b => b.length, ridge = (b, base, amp, k) => { const n = b.length, P = [...b].map((c, i) => [(i + .5) / n * W, base + (c === 's' ? -amp : amp * .6) + Math.sin((i / n) * 3.2 + k * 1.9) * amp * .55]); P.unshift([-30, P[0][1] + (b[0] === 's' ? amp : -amp * .5)]); P.push([W + 30, P.at(-1)[1] + (b.at(-1) === 's' ? amp : -amp * .5)]);
    let d = `M${P[0][0]} ${P[0][1].toFixed(1)}`; for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x, y] = P[i], h = (x - x0) * .46; d += `C${(x0 + h).toFixed(1)} ${y0.toFixed(1)} ${(x - h).toFixed(1)} ${y.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; } return { d, P: P.slice(1, -1) }; };
  $('land').setAttribute('viewBox', `0 0 ${W} 170`); let out = `<circle cx="${Math.round(W * .84)}" cy="27" r="15" fill="var(--gorse)"/>`;
  for (let k = 0; k < N; k++) { // far ridges first; the nearest one is the poem's first line
    const j = N - 1 - k, b = use[j % use.length], t = k / (N - 1), { d, P } = ridge(b, 56 + k * 23, (13 - k * 1.1) * Math.min(1, W / n0(b) / 34), j), fill = k === N - 1 ? 'var(--heath)' : `color-mix(in oklab, var(--heath2) ${Math.round(Math.min(1, t * 1.34) * 100)}%, var(--far))`;
    out += `<path d="${d}V175H-30z" fill="${fill}"/>`; if (k < N - 1) for (let e = 1; e < 4; e++) out += `<path d="${d}" transform="translate(0 ${e * 5})" fill="none" stroke="var(--sky)" stroke-opacity="${(.42 - e * .09).toFixed(2)}" stroke-width=".9"/>`;
    if (k === N - 1) out += P.map(([x, y], i) => b[i] === 's' ? `<path d="M${(x - 7).toFixed(1)} ${(y - 8).toFixed(1)}h14" stroke="var(--gorse)" stroke-width="4" stroke-linecap="round"/>` : `<circle cx="${x.toFixed(1)}" cy="${(y - 8).toFixed(1)}" r="2.3" fill="var(--gorse)"/>`).join('');
  }
  $('land').innerHTML = out;
}

/* ---------- the word under the cursor ---------- */
let cur = null;
function caret() { const s = text.selectionStart, t = text.value, a = t.lastIndexOf('\n', s - 1) + 1, e = t.indexOf('\n', s), l = t.slice(a, e < 0 ? undefined : e), w = words(l).find(w => s - a >= w.at && s - a <= w.at + w.text.length); return w ? { ...w, start: a + w.at } : null; }
function swap(to) { const c = cur; if (!c || text.value.substr(c.start, c.text.length) !== c.text) return; if (/^\p{Lu}/u.test(c.text)) to = to[0].toUpperCase() + to.slice(1); text.focus(); text.setSelectionRange(c.start, c.start + c.text.length); if (!document.execCommand('insertText', false, to)) { text.setRangeText(to, c.start, c.start + c.text.length, 'end'); text.dispatchEvent(new Event('input')); } }
const base = w => [w, w.replace(/'s$/, ''), w.replace(/ies$/, 'y'), w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ed$/, ''), w.replace(/ed$/, 'e'), w.replace(/ing$/, ''), w.replace(/ing$/, 'e'), w.replace(/(.)\1(ed|ing)$/, '$1')];
const baseEs = w => [w, w.replace(/s$/, ''), w.replace(/es$/, ''), w.replace(/ces$/, 'z'), w.replace(/as?$/, 'o'), w.replace(/ones$/, 'ón')];
async function drawWord() {
  const box = $('word'); cur = lex ? caret() : null; const c = cur;
  if (!c) { box.replaceChildren(el('p', { className: 'key', tx: 'Put your cursor in a word for its stress, synonyms and rhymes.' })); return; }
  const now = lex.patterns(c.w)[0].s, n = now.length, mine = stress[c.w], dd = el('dd'); const dots = s => { const b = el('span', { className: 'beats' }); for (const x of s) b.append(el('u', { className: x === '0' ? '' : 's' })); return b; };
  const opts = n === 1 ? ['1', '0'] : Array.from({ length: n }, (_, j) => Array.from({ length: n }, (_, i) => i === j ? '1' : '0').join('')), main = n === 1 ? mine : now.replace(/2/g, '0');
  const E = lang === 'es' ? es.split(c.w) : null;
  if (E) { const w = el('p', { className: 'syl' }); E.syl.forEach((s, i) => { if (i) w.append('-'); w.append(el(now[i] !== '0' || n > 1 && !mine && i === E.stress ? 'b' : 'span', { textContent: s.text })); }); w.append(el('span', { className: 'key', textContent: es.kind(c.w) + (now.includes('1') ? '' : ', átona en el verso') })); dd.append(w); }
  else for (const o of opts) dd.append(el('button', { className: 'chip', onclick: () => learn(c.w, o), aria: { pressed: String(main === o), label: n === 1 ? (o === '1' ? 'Strong' : 'Light') : `Stress on syllable ${o.indexOf('1') + 1} of ${n}` } }, dots(o)));
  if (mine) dd.append(el('button', { className: 'chip quiet', tx: 'Use the dictionary', onclick: () => learn(c.w, null) }));
  const dl = el('dl', {}, el('dt', { tx: 'Stress' }), dd), chips = L => el('dd', {}, ...L.map(x => el('button', { className: 'chip', textContent: x, onclick: () => swap(x) })));
  const note = lex.has(c.w) || mine ? null : el('p', { className: 'key', tx: 'Not in the dictionary, so this stress is a guess.' }), head = el('h2', { textContent: c.text }); box.replaceChildren(head, ...(note ? [note] : []), dl);
  const pk = packs[lang]; pk.syn ??= fetch(lang === 'es' ? 'data/es/synonyms.json' : 'data/synonyms.json').then(r => r.json()).catch(() => (pk.syn = null, {}));
  const S = await pk.syn; if (cur !== c) return; const hits = [...new Set(E ? baseEs(c.w) : base(c.w))].filter(w => S && Object.hasOwn(S, w)).map(w => [...new Set(S[w].flatMap(g => g.slice(1)))]), hit = []; for (let i = 0; hit.length < 18 && hits.some(h => h[i]); i++) for (const h of hits) if (h[i] && h[i] !== c.w && !hit.includes(h[i])) hit.push(h[i]);
  dl.append(el('dt', { tx: 'Synonyms' }), hit.length ? chips(hit) : el('dd', { className: 'key', tx: 'None listed.' }));
  if (E) {
    const k = es.rhymeKey(c.w), other = x => x.w !== c.w, full = k ? pk.rhymes.filter(x => other(x) && x.k.full === k.full).slice(0, 16) : [], got = new Set(full.map(x => x.w)), near = k ? pk.rhymes.filter(x => other(x) && !got.has(x.w) && x.k.vowels === k.vowels).slice(0, 12) : [];
    dl.append(el('dt', { tx: 'Rhymes' }), full.length ? chips(full.map(x => x.w)) : el('dd', { className: 'key', tx: 'No exact rhymes.' })); if (near.length) dl.append(el('dt', { tx: 'Near rhymes' }), chips(near.map(x => x.w))); return;
  }
  const key = rhyme.get(c.w), R = key ? groups.get(key).filter(w => w !== c.w).sort((a, b) => (freq.get(b) || 0) - (freq.get(a) || 0)).slice(0, 16) : [];
  dl.append(el('dt', { tx: 'Rhymes' }), R.length ? chips(R) : el('dd', { className: 'key', tx: key ? 'No exact rhymes.' : 'Not in the rhyming dictionary.' }));
}

/* ---------- the walk ---------- */
const life = p => p.born && p.died ? t('{0} to {1}', p.born, p.died) : p.born ? t('born {0}', p.born) : p.age || '';
const record = s => index?.[s.n]?.title === s.title && index[s.n].poet === s.poet ? index[s.n] : index?.find(p => p.title === s.title && p.poet === s.poet);
function walk(f, z, skip) {
  const [a, b] = ($('era').value || '0-9999').split('-').map(Number), Es = lang === 'es', place = byCountry ? $('place').value : '', yr = w => Es ? w[5] : w[1], ok = p => !skip.has(p.poet) && (!$('era').value || (yr(p.who) >= a && yr(p.who) < b)) && (!place || p.who[3] === place);
  return lineage(f, z, index, stats.weights, { limit: 5, filter: ok, habits: Es ? { traits: es.TRAITS, says: es.TRAIT_WORDS, quiet: es.QUIET } : undefined }).map(r => { const n = r.near[0].p, w = n.who; return { poet: r.poet, born: w[1], died: w[2], nat: w[3], note: w[4], lang, age: Es ? w[6] : '', by: yr(w), n: n.n, title: n.title, lines: n.lines, because: Es ? r.because.map(inSpanish) : r.because }; }).sort((x, y) => y.by - x.by);
}
function begin() {
  const st = stanzas(text.value); if (st.flat().length < 3) { toast('Write at least three lines, then walk.'); text.focus(); return; }
  const p = { stanzas: st }, c = lang === 'es' ? es.classify(p, lex) : classify(p, lex, rhyme), z = lang === 'es' ? standardise(es.voice(p, lex, c.scan).traits, stats.stats, es.TRAITS) : standardise(voice(p, lex, rhyme, { maxLines: 40 }).traits, stats.stats), stops = walk(fingerprint(c), z, new Set());
  if (!stops.length) { toast('No poets from that time are close. Try any time.'); return; }
  poem.trail = [{ from: '', stops }]; poem.at = 0; if (!poem.sample) touch(); drawPath();
}
function onward(s) {
  const r = record(s); if (!r) { toast('That poem is no longer in the collection.'); return; }
  const skip = new Set([s.poet, ...poem.trail.slice(0, poem.at + 1).flatMap(t => t.stops.map(x => x.poet))]), stops = walk(fingerprint({ metre: r.metre, rhyme: r.rhyme, form: r.form, stanza: { size: 0 }, topics: r.topics }), r.z, skip);
  if (!stops.length) { toast('No one else from that time is close. Try any time.'); return; }
  poem.trail = [...poem.trail.slice(0, poem.at + 1), { from: s.poet, stops }]; poem.at = poem.trail.length - 1;
  const i = poem.kept.findIndex(k => k.poet === s.poet), was = poem.kept[i], mine = poem; if (was) poem.kept.splice(i, 1);   // walking on leaves that poet behind
  touch(); drawPath(); if (was) { drawForms(); toast(t('You walked on from {0}, so they are no longer kept.', s.poet), 'Keep them', () => { if (poem === mine && !poem.kept.some(k => k.poet === was.poet)) keepPoet(was); }); }
  $('ptitle').scrollIntoView({ block: 'start', behavior: 'smooth' });
}
function keepPoet(s) { const i = poem.kept.findIndex(k => k.poet === s.poet); if (i < 0) poem.kept.push(s); else poem.kept.splice(i, 1); touch(); drawPath(); drawForms(); }
async function readPoem(s) {
  const far = (s.lang || 'en') !== lang, r = far ? s : record(s); if (!r) { toast('That poem is no longer in the collection.'); return; }
  try { const st = await stanzasOf(s.lang || 'en', r.n), b = el('div', { className: 'poem' }); st.forEach((v, i) => { if (i) b.append(el('p', { className: 'gap' })); v.forEach(l => b.append(el('p', { textContent: l }))); }); dialog(s.title, el('p', { textContent: [s.poet, life(s)].filter(Boolean).join(', ') }), b); }
  catch { toast('That poem could not be loaded. Check your connection and try again.'); }
}
function beatDash() { const l = text.value.split('\n').find(l => words(l).length > 2), r = l && lex ? (lang === 'es' ? es.scanPoem(text.value.split('\n').filter(x => words(x).length), lex).lines[0] : scanLine(l, lex, { limit: 1 }).readings[0]) : null; return r ? lang === 'es' ? Array.from({ length: r.count }, (_, i) => r.at.includes(i + 1) ? 's' : 'w') : [...r.beats] : [...'wsws']; }
function drawPath() {
  const T = poem.trail[poem.at], ol = $('trail'), kept = new Set(poem.kept.map(k => k.poet)); ol.textContent = '';
  $('ptitle').textContent = !T ? t('See where your lines take you') : T.from ? t('Walking on from {0}', T.from) : t('Your lines sit near these poets'); $('plead').textContent = !T ? t('Iambler reads how your lines move, then walks you back through time to poets who moved the same way.') : T.from ? t('These poets move the way {0} does.', T.from) : t('The trail starts today and runs back in time. Its dashes are the beat of your first line, and the hills rise wherever your lines do.');
  $('go').textContent = t(T ? 'Walk again from my poem' : 'Find my poets');
  $('crumbs').replaceChildren(...(poem.trail.length > 1 ? poem.trail.map((x, i) => { const b = el('button', { textContent: x.from || t('Your poem'), onclick: () => { poem.at = i; touch(); drawPath(); } }); if (i === poem.at) b.setAttribute('aria-current', 'step'); return b; }) : []));
  if (T) {
    for (const s of T.stops) { const u = encodeURIComponent(s.poet), k = kept.has(s.poet);
      ol.append(el('li', {}, el('div', { className: 'yr', textContent: s.born ? t('born {0}', s.born) : s.age || t('date unknown') }), el('h3', { textContent: s.poet }), el('p', { className: 'meta', textContent: [s.nat, s.died && t('died {0}', s.died)].filter(Boolean).join(', ') + (s.note ? `. ${s.note} (unverified).` : '') }),
        el('blockquote', {}, ...s.lines.map(l => el('p', { textContent: l })), el('p', { className: 'meta', textContent: t('from {0}', s.title) })), s.because.length ? el('p', { className: 'meta', textContent: t(T.from ? 'They share: {0}.' : 'You share: {0}.', s.because.join(', ')) }) : null,
        el('div', { className: 'row' }, el('button', { tx: k ? 'Kept' : 'Keep this voice', aria: { pressed: String(k) }, onclick: () => keepPoet(s) }), el('button', { tx: 'Walk on from here', disabled: !index, onclick: () => onward(s) }), el('button', { tx: 'Read the poem', disabled: !index, onclick: () => readPoem(s) }), el('a', { href: `https://${s.lang === 'es' ? 'es' : 'en'}.wikipedia.org/w/index.php?search=${u}`, target: '_blank', rel: 'noopener', tx: 'Look them up' })))); }
    drawTrail();
  }
  const K = $('kept'); K.hidden = !poem.kept.length; if (poem.kept.length) K.replaceChildren(el('h2', { tx: 'Voices with you' }), el('p', { className: 'lead', tx: 'The poets you kept for this poem, oldest first.' }), el('div', { className: 'row' }, ...[...poem.kept].sort((a, b) => (a.by || a.born) - (b.by || b.born)).map(s => el('button', { textContent: s.poet + (s.born ? `, ${s.born}` : ''), onclick: () => readPoem(s) }))));
}
function drawTrail() {
  const ol = $('trail'); ol.querySelector('svg')?.remove(); const L = [...ol.querySelectorAll('li')]; if (!L.length) return;
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'), P = L.map((l, i) => [i % 2 ? 24 : 64, l.offsetTop + 15]); svg.setAttribute('aria-hidden', 'true'); P.unshift([44, -14]); P.push([P.at(-1)[0] === 24 ? 60 : 28, ol.offsetHeight - 8]);
  let d = `M${P[0]}`; for (let i = 1; i < P.length; i++) { const [x0, y0] = P[i - 1], [x, y] = P[i], h = (y - y0) / 2, s = i % 2 ? 26 : -26; d += h > 60 ? `C${x0 - s} ${y0 + h * .7} ${x + s * .8} ${y - h * .8} ${x} ${y}` : `C${x0} ${y0 + h} ${x} ${y - h} ${x} ${y}`; }
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'var(--gorse)'); p.setAttribute('stroke-width', '5'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-dasharray', beatDash().flatMap(b => [b === 's' ? 13 : .1, 11]).join(' ')); svg.append(p);
  P.slice(1, -1).forEach(([x, y]) => { const c = document.createElementNS(NS, 'circle'); for (const [k, v] of Object.entries({ cx: x, cy: y, r: 11, fill: 'var(--gorse)', stroke: 'var(--heath)', 'stroke-width': 6 })) c.setAttribute(k, v); svg.append(c); }); ol.prepend(svg);
}

/* ---------- dialogs ---------- */
function dialog(head, ...body) { $('dt').textContent = head; $('db').replaceChildren(...body); const d = $('dlg'); if (!d.open) d.showModal(); d.scrollTop = 0; }
let dl = null; const inClaude = !!window.claude?.use; if (inClaude) window.claude.use('downloads').then(d => dl = d).catch(() => {});
async function download() {
  if (!await leave()) return; const data = await store.backup(), d = new Date(), filename = `iambler-backup-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
  try { if (dl) await dl.save({ filename, data }); else if (inClaude) { await navigator.clipboard.writeText(data); toast('Downloads are not available here, so the backup was copied. Paste it into a file.'); return; } else { const a = el('a', { href: URL.createObjectURL(new Blob([data], { type: 'application/json' })), download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } toast('Backup ready.'); } catch { toast('The backup was not saved.'); }
}
async function library() {
  await save(); const P = await store.list(), ul = el('ul');
  for (const p of P) { const n = p.kept?.length || 0; ul.append(el('li', {}, el('div', {}, el('strong', { textContent: p.title || p.text.split('\n').find(l => l.trim())?.slice(0, 60) || t('Untitled') }), el('small', { textContent: t('Changed {0}', when(p.updated)) + (n ? ', ' + t(n === 1 ? '{0} voice kept' : '{0} voices kept', n) : '') })), p.id === poem.id ? el('span', { className: 'key', tx: 'Open now' }) : el('button', { tx: 'Open', onclick: () => openPoem(p.id) }), el('button', { tx: 'Copy', onclick: async () => { const c = store.tidy({ ...p, id: '', rev: 0, title: t('{0} (copy)', p.title || t('Untitled')), created: Date.now(), updated: Date.now() }); c.rev = 0; await store.put(c); library(); } }), el('button', { tx: 'Delete', aria: { label: t('Delete {0}', p.title || t('Untitled')) }, onclick: async () => { await store.remove(p.id); if (p.id === poem.id) { dirty = false; $('save').hidden = true; show(blank()); } library(); toast('Poem deleted.', 'Undo', async () => { const q = store.tidy(p); q.rev = 0; await store.put(q); if ($('dlg').open) library(); }); } }))); }
  dialog(t('Your poems'), P.length ? ul : el('p', { tx: 'Nothing saved yet. Poems appear here as soon as you start typing.' }), el('p', { className: 'key', tx: store.lasting ? 'Saved only in this browser on this device. Clearing site data deletes them, so download a backup now and then.' : 'This browser is blocking storage, so poems will be lost when you close the page. Download a backup.' }), el('div', { className: 'row' }, el('button', { tx: 'Download a backup', onclick: download }), el('button', { tx: 'Load a backup', onclick: () => $('file').click() }), el('button', { tx: 'See the sample poem', onclick: seeSample })));
}
$('file').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { if (f.size > 5e7) throw new Error('That file is too large to be a backup.'); const r = await store.restore(await f.text()); for (const k of ['en', 'es']) { own[k] = (await store.setting(k === 'es' ? 'stress-es' : 'stress')) || {}; if (packs[k]?.lex) for (const [w, s] of Object.entries(own[k])) packs[k].lex.learn(w, s); } stress = own[lang]; toast(r.added ? t(r.added === 1 ? 'Added {0} poem.' : 'Added {0} poems.', r.added) : 'Everything in that backup is already here.'); library(); } catch (x) { toast(x.message); } };
function versions() {
  const V = [...poem.versions].reverse(), ul = el('ul'); for (const v of V) ul.append(el('li', {}, el('div', {}, el('strong', { textContent: when(v.at) + (v.why ? ', ' + t(v.why) : '') }), el('small', { textContent: v.text.split('\n').filter(Boolean).slice(0, 2).join(' / ') })), v.text === poem.text ? el('span', { className: 'key', tx: 'Same as now' }) : el('button', { tx: 'Go back to this', onclick: () => { const was = poem.text; poem.versions.push({ at: Date.now(), text: was, why: 'before going back' }); text.value = poem.text = v.text; touch(); analyse(); $('dlg').close(); toast('Went back to that version.', 'Undo', () => { text.value = poem.text = was; touch(); analyse(); }); } })));
  dialog(t('Versions'), el('p', { className: 'key', tx: auto ? 'Iambler keeps a version every few minutes while you write.' : 'Autosave is off, so a version is kept when you save.' }), V.length ? ul : el('p', { tx: 'No versions yet.' }));
}

/* ---------- feedback: the same form as Hankbook. It opens a filled-in public Issue on GitHub; nothing is sent from here ---------- */
const REPO = 'meldjoy/iambler', VERSION = 'preview', KINDS = [['Feature request', 'Something Iambler should do'], ['Bug', 'Something went wrong or was read wrong'], ['Praise', 'Something you like'], ['Question', 'Something you want to know'], ['Other', 'Anything else']];
const said = { kind: '', title: '', body: '' };   // kept while the page is open, so closing the form loses nothing
function feedback() {
  const msg = el('p', { className: 'fbmsg' }), kinds = el('fieldset', { className: 'fbkinds' }, el('legend', { tx: 'What kind of feedback?' }), ...KINDS.map(([k, about]) => el('label', {}, el('input', { type: 'radio', name: 'kind', value: k, checked: said.kind === k, onchange: () => said.kind = k }), el('span', {}, el('b', { tx: k }), el('small', { tx: about })))));
  const name = el('input', { maxLength: 120, value: said.title, placeholder: t('A short summary'), oninput: e => said.title = e.target.value }), body = el('textarea', { rows: 6, maxLength: 3000, value: said.body, placeholder: t('What happened, or what would you like? If a line was read wrong, include the line and how you hear it.'), oninput: e => said.body = e.target.value }), ack = el('input', { type: 'checkbox' }); msg.setAttribute('role', 'status');
  const go = e => { e.preventDefault(); const T = said.title.trim(), B = said.body.trim(), wrong = !said.kind ? 'Choose what kind of feedback this is.' : T.length < 3 ? 'Add a short title.' : B.length < 10 ? 'Add a few words to the message.' : !ack.checked ? 'Please tick the box to confirm your post will be public.' : ''; if (wrong) { msg.textContent = t(wrong); return; }
    const url = `https://github.com/${REPO}/issues/new?` + new URLSearchParams({ title: `[${said.kind}] ${T}`, body: `${B}\n\n---\n_From the Iambler feedback form (${lang === 'es' ? 'Spanish' : 'English'} page, version ${VERSION})._` }); if (url.length > 7800) { msg.textContent = t('That message is too long to hand over to GitHub. Please shorten it.'); return; }
    el('a', { href: url, target: '_blank', rel: 'noopener' }).click(); $('dlg').close(); toast('GitHub opened in a new tab. Press the button there to post.', 'Clear the form', () => { said.kind = said.title = said.body = ''; }); };
  dialog(t('Send feedback'), el('p', { className: 'notice' }, el('b', { tx: 'Your post will be public.' }), ' ' + t('It becomes an Issue in Iambler\'s GitHub repository, where anyone can read it. Leave out your name, email, and any poem you want to keep private.')),
    el('form', { className: 'fb', noValidate: true, onsubmit: go }, kinds, el('label', {}, el('span', { tx: 'Title' }), name), el('label', {}, el('span', { tx: 'Message' }), body), el('label', { className: 'ack' }, ack, el('span', { tx: 'I understand this will be posted publicly on GitHub.' })), msg, el('div', { className: 'row' }, el('button', { type: 'submit', className: 'main', tx: 'Continue on GitHub' }), el('button', { type: 'button', tx: 'Cancel', onclick: () => $('dlg').close() })), el('p', { className: 'key', tx: 'You will finish posting on GitHub, which needs a free GitHub account.' })));
}
document.querySelectorAll('.tour').forEach(b => b.addEventListener('click', () => tour(t, el)));
document.querySelectorAll('.say').forEach(b => b.addEventListener('click', feedback));

/* ---------- controls ---------- */
text.addEventListener('input', () => { poem.text = text.value; touch(); later(); }); title.addEventListener('input', () => { poem.title = title.value; touch(); });
let wT; const selected = () => { clearTimeout(wT); wT = setTimeout(() => { markNow(); if (document.activeElement === text) { if (poem?.form) drawForms(); const c = caret(); if (c?.start !== cur?.start || c?.text !== cur?.text) drawWord(); } }, 120); }; document.addEventListener('selectionchange', selected); text.addEventListener('keyup', selected); text.addEventListener('click', selected);
$('new').onclick = async () => { if (!await leave()) return; show(blank()); text.focus(); }; $('open').onclick = library; $('vers').onclick = versions; $('dx').onclick = () => $('dlg').close(); $('dlg').addEventListener('close', () => document.body.append($('toast'))); $('dlg').addEventListener('click', e => { if (e.target === $('dlg')) $('dlg').close(); });
$('keep').onclick = () => { if (!poem.text.trim()) return toast('Write something first.'); poem.versions.push({ at: Date.now(), text: poem.text, why: 'kept by you' }); touch(); toast('Version kept.'); };
$('aim').onchange = e => { follow(e.target.value); text.focus(); }; $('beats').onclick = () => { showBeats = !showBeats; $('beats').setAttribute('aria-pressed', showBeats); $('sheet').classList.toggle('off', !showBeats); store.setting('beats', showBeats).catch(() => {}); }; $('go').onclick = begin; $('save').onclick = () => save(true);
function setAuto(on, quiet) { auto = on; $('auto').checked = on; if (quiet) return; store.setting('autosave', on).catch(() => {}); if (on) { if (dirty) save(); toast('Autosave is on.'); } else toast('Autosave is off. Use Save, or Ctrl or Command S.'); }
$('auto').onchange = e => setAuto(e.target.checked);
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); dirty = true; save(true).then(() => { if (!dirty) toast('Saved in this browser.'); }); } });
let rw = 0; const size = new ResizeObserver(() => { const w = innerWidth; if (w !== rw) { rw = w; analyse(); drawTrail(); } });

/* ---------- opening ---------- */
async function pull(files) { let got = 0; const total = files.reduce((a, f) => a + f[1], 0); return Promise.all(files.map(async ([u]) => { const r = await fetch(u); if (!r.ok) throw 0; const rd = r.body.getReader(), parts = []; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; const p = Math.min(99, got / total * 100); $('bar').value = p; $('loadt').textContent = t('Loading the poems, {0}%', Math.round(p)); } return JSON.parse(await new Blob(parts).text()); })); }
const unpack = (I, P, name) => I.map(([p, title, lines, z, fam, feet, sc, sd, rs, rd, fo, to], n) => ({ n, who: P.poets[p], poet: P.poets[p][0], title, lines, z: z.map(x => x / 20), metre: { family: P.families[fam], feet, name: name(P.families[fam], feet), score: sc / 1000, steadiness: sd / 100 }, rhyme: { stanza: rs, density: rd / 100 }, form: { name: P.forms[fo] }, topics: to.map(([i, w]) => ({ topic: P.topics[i], weight: w / 1000 })) }));
async function loadPack(k) {
  if (k === 'es') {
    const [W, I, P] = await pull([['data/es/words.json', 160000], ['data/es/index.json', 760000], ['data/es/poets.json', 18000]]), n = {}; for (const p of P.poets) if (p[3]) n[p[3]] = (n[p[3]] || 0) + 1;
    return { lex: new es.Lexicon(), rhymes: W.words.map(w => ({ w, k: es.rhymeKey(w) })).filter(x => x.k), stats: W.voice, places: Object.keys(n).filter(c => n[c] > 1).sort((a, b) => a.localeCompare(b, 'es')), index: unpack(I, P, (f, c) => c ? es.metreName(c) : f === 'mixta' ? 'endecasílabos y heptasílabos' : 'sin medida fija') };
  }
  const [W, I, P] = await pull([['data/words.json', 3465902], ['data/index.json', 4162548], ['data/poets.json', 29580]]);
  const pat = new Map(), rhyme = new Map(), groups = new Map(), freq = new Map(); for (const l of W.words) { const [w, s, k, f] = l.split('|'); pat.set(w, s); if (k) { const g = W.rhymes[k]; rhyme.set(w, g); let a = groups.get(g); if (!a) groups.set(g, a = []); if (f) { a.push(w); freq.set(w, +f); } } }
  return { lex: new Lexicon({ patterns: pat, odds: W.odds }), rhyme, groups, freq, stats: W.voice, index: unpack(I, P, metreName) };
}
/** Puts one language's rules and poems in use. Until they arrive, the page still writes and saves. */
function use(p) { ({ lex = null, rhyme = null, groups = null, freq = null, stats = null, index = null } = p || {}); traces.clear(); if (p?.places && $('place').options.length < 2) for (const c of p.places) $('place').add(new Option(c, c)); }
async function data() {
  const k = lang; $('load').hidden = !!packs[k]?.lex; $('go').disabled = true; $('bar').value = 0;
  try {
    const p = packs[k]?.lex ? packs[k] : packs[k] = await loadPack(k); for (const [w, s] of Object.entries(own[k])) p.lex.learn(w, s); if (lang !== k) return;
    use(p); $('load').hidden = true; $('go').disabled = false; analyse(); if (poem.sample && !poem.trail.length) { const i = poem.text.indexOf(samples[k].word); text.setSelectionRange(i, i); drawWord(); begin(); } else drawPath(); if (document.activeElement === text) drawWord();
  } catch (e) { console.error(e); if (lang !== k) return; $('loadt').replaceChildren(t('The poems did not load. You can still write and save. '), el('button', { tx: 'Try again', onclick: data })); $('bar').value = 0; }
}

/* ---------- language ---------- */
const fixed = []; { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; n = w.nextNode();) { const s = n.data.trim(); if (s && Object.hasOwn(ES, s)) fixed.push([n, s, n.data]); } }
const attrs = [...document.querySelectorAll('[placeholder],[aria-label]')].flatMap(e => ['placeholder', 'aria-label'].filter(a => Object.hasOwn(ES, e.getAttribute(a) || '')).map(a => [e, a, e.getAttribute(a)]));
let started = false;

/** The page speaks the language of the poem that is open. */
function setLang(k) {
  if (started && lang === k) return; started = true; lang = k; document.documentElement.lang = text.lang = title.lang = k; $('lang').value = k; $('place').parentElement.hidden = !byCountry; $('tiekey').hidden = k !== 'es'; stress = own[k];
  for (const [n, s, raw] of fixed) n.data = raw.replace(s, t(s)); for (const [e, a, s] of attrs) e.setAttribute(a, t(s));
  use(packs[k]); store.setting('lang', k).catch(() => {}); queueMicrotask(data);
}
/** Whose sample is this text? Kept voices or a walk do not make it the writer's own poem; changing a word does. */
const flat = x => x.trim().replace(/\s+/g, ' '), PAST = [['My grandmother kept oranges', 'no one looked outside.'], ['¿Qué es poesía?, dices', 'eres tú.'], ['¿Por qué volvéis a la memoria mía,', 'que el alma anegan.']];
const sampleOf = x => { const f = flat(x); return Object.keys(samples).find(k => flat(samples[k].text) === f) || (f.length < 420 && PAST.some(([a, b]) => f.startsWith(a) && f.endsWith(b)) ? 'past' : null); };
const sample = k => ({ ...blank(), lang: k, title: samples[k].title, text: samples[k].text, sample: true });
const seeSample = async () => { if (!await leave()) return; show(sample(lang)); $('dlg').close(); data(); };
$('see')?.addEventListener('click', seeSample);
$('lang').onchange = async e => {
  const k = e.target.value; if (poem.sample || sampleOf(poem.text)) { if (!await leave()) { e.target.value = lang; return; } return show(sample(k)); } if (!poem.text.trim() && !poem.title.trim()) return show(sample(k));
  poem.lang = k; poem.trail = []; poem.at = 0; show(poem, true); drawWord(); touch(); toast(k === 'es' ? 'This poem is now read as Spanish.' : 'This poem is now read as English.');
};
(async () => {
  await store.open(); own.en = (await store.setting('stress').catch(() => null)) || {}; own.es = (await store.setting('stress-es').catch(() => null)) || {}; fixes = await store.setting('fixes').catch(() => null) || []; voices = await store.setting('voices').catch(() => null) !== false; if (await store.setting('beats').catch(() => null) === false) { showBeats = false; $('beats').setAttribute('aria-pressed', 'false'); }
  if (await store.setting('autosave').catch(() => null) === false) setAuto(false, true);
  const lost = store.rescue(); if (lost) { const now = await store.get(lost.id); if (!now || lost.updated > now.updated) { lost.rev = now?.rev || 0; await store.put(lost).catch(() => {}); } store.clearEmergency(); }
  const last = await store.setting('last').catch(() => null), all = await store.list().catch(() => []), p = all.find(x => x.id === last) || all[0];
  const said = await store.setting('lang').catch(() => null), first = said || (/^es\b/.test(navigator.language) ? 'es' : 'en');
  const of = p && sampleOf(p.text), mixed = of && of !== (p.lang || 'en');   // a sample once carried into the other language
  show(p && last !== 'sample' && !mixed ? store.tidy(p) : sample(mixed ? p.lang || 'en' : first)); size.observe(document.body); document.fonts?.ready.then(() => { analyse(); drawTrail(); });
})();
