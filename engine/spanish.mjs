// SPDX-License-Identifier: AGPL-3.0-or-later
// Spanish verse. The meter counts syllables, so this reads spelling, joins vowels across words (sinalefa),
// and counts to the last stress plus one. Rules only: Spanish spelling shows where every word is stressed.
import { normalise, tokenise } from './scansion.mjs';

const plain = s => s.normalize('NFD').replace(/[\u0300\u0301]/g, '').normalize('NFC');   // keeps ñ and ü
const V = 'aeiouáéíóúüï', STRONG = 'aeoáéó', TILDE = 'áéíóú', isV = c => !!c && V.includes(c), PAIR = /^(?:[pbtdcgf]r|[pbcgf]l|ch|ll|rr)$/;

/** Splits a word: [{a, b, text, x}] with x the middle of the vowel, plus the stressed syllable. */
const splitCache = new Map();
export function split(word) {
  if (splitCache.has(word)) return splitCache.get(word);
  const w = word.normalize('NFC').toLowerCase(), n = w.length, v = [];   // v[i]: 1 when the letter sounds as a vowel
  for (let i = 0; i < n; i++) { const c = w[i], p = w[i - 1], q = w[i + 1];
    v[i] = isV(c) ? !(c === 'u' && ((p === 'q') || (p === 'g' && 'eiéí'.includes(q || '-')))) : c === 'y' && !isV(q) && (i === n - 1 || !q); }
  const nuc = []; let i = 0;
  while (i < n) {
    if (!v[i]) { i++; continue; }
    let j = i + 1; const strong = k => STRONG.includes(w[k]) || 'íú'.includes(w[k]); let has = strong(i);
    while (j < n && v[j]) { if ('ïü'.includes(w[j]) || w[j - 1] === 'ï' || (w[j - 1] === 'ü' && w[j - 2] !== 'g')) break;   // süave, glorïoso, ruïdo: the poet's own mark for a split
      const s = strong(j); if (has && s) break; if (s && 'íú'.includes(w[j]) && has) break; if (has && j + 1 < n && v[j + 1] && strong(j + 1) && !strong(j) && w[j] !== 'ü') break; has ||= s; j++; if ('íú'.includes(w[j - 1]) && j < n && STRONG.includes(w[j])) break; }
    nuc.push([i, j]); i = j;
  }
  if (!nuc.length) { const r = { syl: [{ a: 0, b: n, text: w, x: .5, core: '' }], stress: 0, marked: false }; splitCache.set(word, r); return r; }
  const cut = [0]; for (let k = 1; k < nuc.length; k++) { const a = nuc[k - 1][1], b = nuc[k][0]; let m = b - a; const tail = w.slice(a, b); if (/^qu|gu$/.test(tail) || (m >= 2 && /(?:qu|gu)$/.test(tail))) m--; const cons = tail.slice(0, m);
    cut.push(m <= 1 ? a : PAIR.test(cons.slice(-2)) ? a + m - 2 : a + m - 1); } cut.push(n);
  const syl = nuc.map(([a, b], k) => ({ a: cut[k], b: cut[k + 1], text: w.slice(cut[k], cut[k + 1]), x: (a + b) / 2 / n, core: w.slice(a, b) }));
  let stress = syl.findIndex(s => [...s.text].some(c => TILDE.includes(c))); const marked = stress >= 0;
  if (!marked) stress = syl.length === 1 ? 0 : /[aeiouns]$/.test(w.replace(/[^\p{L}]/gu, '')) ? syl.length - 2 : syl.length - 1;
  if (/.mente$/.test(w) && syl.length > 3) stress = syl.length - 2;   // inútilmente keeps its accent mark but rhymes on -mente
  const r = { syl, stress, marked }; if (splitCache.size > 60000) splitCache.clear(); splitCache.set(word, r); return r;
}
export const kind = w => { const { syl, stress } = split(w), k = syl.length - 1 - stress; return syl.length === 1 ? 'monosílaba' : ['aguda', 'llana', 'esdrújula'][k] || 'sobresdrújula'; };

const LIGHT = new Set('el la los las lo al del de a ante bajo con contra desde en entre hacia hasta para por sin so sobre tras y e o u ni que si mas pero sino aunque pues porque como cuando donde adonde do cual cuales cuanto cuanta cuantos cuantas cuan cuyo cuya cuyos cuyas quien quienes me te se nos os le les mi mis tu tus su sus nuestro nuestra nuestros nuestras vuestro vuestra vuestros vuestras don doña fray san tan aun mientras'.split(' '));
// strong by the usual rule, though a reader may well pass over them
const EITHER = new Set('un una unos unas esta este esto estos estas ese esa eso esos esas aquel aquella aquello aquellos aquellas muy ya según oh'.split(' '));
const STRETCH = /^(?:suaves?|suavidad|cruel(?:es)?|crueldad|ruidos?|ruinas?|viajes?|viajeros?|juicios?|orientes?|glorios[oa]s?|precios[oa]s?|piados[oa]s?|vicios[oa]s?|ansios[oa]s?|confianzas?|violentos?|violencia)$/;   // words poets have long given an extra syllable
const OURS = /^(?:nuestr|vuestr)[oa]s?$/, NOUN = /^(?:sobre|sino|bajo|contra|don)$/;
// -mente adverbs carry two beats, solo-men-te; these only look like them
const adverb = (w, n) => n > 3 && /.mente$/.test(w) && !/^(?:vehe|incle|ali|sobreali|ator|escar|experi|condi|comple|suple|imple|incre|regla|parla|sedi|docu|argu|funda|jura|orna|instru|pavi|cumpli|movi|ador|aco|recla|decre|desti|decla|excre)mente$/.test(w);
/** Words that change with their place in the line: 1 strong, 0 light, null as usual. */
function placed(T, k) {
  const w = T[k].w, p = T[k - 1]?.w, q = T[k + 1]; if (!q) return 1;   // the last word always lands
  if (w === 'mientras' && q.brk && p) return T[k].brk ? 1 : null;       // Mientras, ... stands alone; mientras duerme joins on
  if (OURS.test(w) && p && !T[k].brk && !LIGHT.has(p) && (q.brk || LIGHT.has(q.w))) return 1;   // la voz vuestra, but vuestra voz
  if (NOUN.test(w) && /^(?:un|el|mi|tu|su|ese|este|del|al)$/.test(p || '') && !T[k].brk) return 1;   // el sobre, su sino, este don
  return null;
}

/** The same face as the English Lexicon, but every answer comes from the spelling. */
export class Lexicon {
  constructor() { this.user = new Map(); }
  learn(w, s) { this.user.set(normalise(w), s); }
  has() { return true; }
  patterns(w) { const u = this.user.get(w); if (u) return [{ s: u, cost: 0 }]; const { syl, stress } = split(w); return [{ s: syl.map((_, i) => i === stress && !LIGHT.has(w) ? '1' : '0').join(''), cost: 0 }]; }
  /** 0 light, 1 strong */
  beats(w) { const u = this.user.get(w), n = split(w).syl.length; if (u && u.length === n) return [...u].map(Number); const b = [...this.patterns(w)[0].s].map(Number); if (adverb(w, n)) b[split(w.slice(0, -5)).stress] = 1; return b; }
  /** True where a reader could fairly go the other way. */
  open(w, i) { const { syl, stress } = split(w); return !this.user.has(w) && (EITHER.has(w) ? i === stress : adverb(w, syl.length) && i === split(w.slice(0, -5)).stress); }
}

const opens = w => /^h?[aeiouáéíóúü]/.test(w) && !/^h?(?:ie|ue|ia|io|ua|uo)/.test(w) || w === 'y', closes = w => /[aeiouáéíóúü]$/.test(w) || /(?:^|[aeiouáéíóú])y$/.test(w);

/**
 * Reads one line. want: the syllable count to aim for, or 0 to read it plainly.
 * Vowels meeting across words join unless keeping them apart, or squeezing or stretching a word, brings the line to the count.
 */
export function scanLine(line, lex, want = 0) { return read(tokenise(line), lex, want); }
function read(T, lex, want) {
  if (!T.length) return null; const U = [];
  T.forEach((t, ti) => { const { syl, stress } = split(t.w), b = lex.beats(t.w), at = lex.user.has(t.w) ? null : placed(T, ti); if (at !== null) b[stress] = at; syl.forEach((s, i) => U.push({ ti, i, n: syl.length, open: at === null && lex.open(t.w, i), x: s.x, core: s.core, on: b[i], tie: false, brk: i === 0 && t.brk })); });
  // places where the count can move: +1 or -1 at a cost
  const moves = [];
  for (let k = 0; k < U.length - 1; k++) { const a = U[k], b = U[k + 1];
    if (a.ti !== b.ti) { const x = T[a.ti].w, y = T[b.ti].w; if (closes(x) && opens(y)) { const strong = b.on === 1; b.tie = true; moves.push({ k: k + 1, d: 1, c: (strong ? .5 : 1) - (b.brk ? .3 : 0) + (a.on !== 1 && x.length === 1 ? .15 : 0) }); } }
    else if (/[aeoáéóíú]$/.test(a.core) && /^[aeoáéóíú]/.test(b.core) && !/[^\p{L}]/u.test(T[a.ti].w) && isV(split(T[a.ti].w).syl[b.i].text.replace(/^h/, '')[0])) moves.push({ k: k + 1, d: -1, c: (/[íú]/.test(a.core + b.core) ? 1.5 : .9) });
  }
  for (let k = 0; k < U.length; k++) if (/^[iuü][aeoáéó]|^[iu][iuíú]/.test(U[k].core)) moves.push({ k, d: 1, c: (STRETCH.test(T[U[k].ti].w) ? .8 : 1.3) + (U[k].on ? 0 : .4), split: true });
  const count = () => { let c = 0, last = -1; for (const s of U) { if (!s.tie) c += 1 + (s.wide ? 1 : 0); if (s.on || last < 0) s.on && (last = c); } const end = T.at(-1).w, e = split(end), k = lex.user.has(end) ? lex.beats(end).findLastIndex(x => x === 1) : e.stress; return last < 0 || k < 0 ? (e.syl.length ? c : 0) : last + 1; };
  let c = count(), cost = 0; const own = c;
  if (want && c !== want) { const d = Math.sign(want - c), M = moves.filter(m => m.d === d).sort((a, b) => a.c - b.c); for (const m of M) { if (c === want) break; const u = U[m.k], was = [u.tie, u.wide]; if (m.split) u.wide = true; else u.tie = m.d < 0; const now = count(); if (now === c) { [u.tie, u.wide] = was; continue; } c = now; cost += m.c; } if (c !== want) return want === 14 ? halves(T, lex) || read(T, lex, 0) : read(T, lex, 0); }
  const at = []; let p = 0; for (const s of U) { if (!s.tie) p += 1 + (s.wide ? 1 : 0); s.p = p; if (s.on === 1 && at.at(-1) !== p) at.push(p); }
  return { tokens: T, syl: U, count: c, own, cost, at, beats: U.map(s => s.on === 1 ? 's' : 'w').join(''), shaky: U.map(s => s.open) };
}
/** An alexandrine: two halves of seven, each with an ending of its own. */
function halves(T, lex) {
  let best = null; for (let i = 1; i < T.length; i++) { const a = read(T.slice(0, i), lex, 7), b = read(T.slice(i), lex, 7); if (a?.count !== 7 || b?.count !== 7) continue; const c = a.cost + b.cost + (lex.beats(T[i - 1].w).includes(1) ? 0 : 1.5); if (!best || c < best.cost) best = { a, b, cost: c, i }; }
  if (!best || best.cost > 2.4) return null; const { a, b, i } = best, syl = [...a.syl, ...b.syl.map(u => ({ ...u, ti: u.ti + i, p: u.p + 7 }))];
  return { tokens: T, syl, count: 14, own: a.own + b.own, cost: best.cost, at: [...a.at, ...b.at.map(x => x + 7)], beats: a.beats + b.beats, shaky: [...a.shaky, ...b.shaky] };
}
const NAMES = { 4: 'tetrasílabos', 5: 'pentasílabos', 6: 'hexasílabos', 7: 'heptasílabos', 8: 'octosílabos', 9: 'eneasílabos', 10: 'decasílabos', 11: 'endecasílabos', 12: 'dodecasílabos', 14: 'alejandrinos' };
export const metreName = n => NAMES[n] || `versos de ${n} sílabas`;
/** The classic beat of an eleven-syllable line, or null. */
export const eleven = r => { if (r.count !== 11) return null; const h = x => r.at.includes(x); return h(6) ? (h(1) ? 'enfático' : h(2) ? 'heroico' : h(3) ? 'melódico' : 'a maiore') : h(4) && (h(8) || h(7)) ? 'sáfico' : null; };

/** Finds the count or counts a poem keeps, then reads each line in their light. */
export function scanPoem(lines, lex) {
  const L = lines.filter(l => tokenise(l).length), solo = L.map(l => scanLine(l, lex)), n = solo.length || 1, tally = {};
  // an alexandrine is two halves of seven, each with its own ending
  const near = (l, r, k) => r.count === k ? { r, c: 0 } : Math.abs(r.count - k) > 3 ? null : (x => x.count === k ? { r: x, c: x.cost } : null)(scanLine(l, lex, k));
  for (let k = 4; k <= 16; k++) tally[k] = solo.reduce((a, r, i) => { const x = near(L[i], r, k); return a + (x ? Math.max(0, 1 - x.c * .45) : 0); }, 0) / n;
  const top = Object.entries(tally).map(([k, v]) => [+k, v]).sort((a, b) => b[1] - a[1]), [k, share] = top[0] || [0, 0]; let keep = [];
  const both = x => solo.filter(r => r.count === x).length; if (both(7) && both(11) && both(7) + both(11) === solo.length) keep = [11, 7]; else if (share > .72) keep = [k]; else { const has = x => solo.filter(r => r.count === x).length / n; const mix = tally[11] > .25 && tally[7] > .2; if (mix && L.every((l, i) => near(l, solo[i], 11) || near(l, solo[i], 7)) && has(11) + has(7) > .6) keep = [11, 7]; }
  const rows = L.map((l, i) => { if (!keep.length) return solo[i]; const o = keep.map(x => near(l, solo[i], x)).filter(Boolean).sort((a, b) => a.c - b.c)[0]; return o && o.c < 2.6 ? o.r : solo[i]; });
  const free = !keep.length || L.length < 2, off = rows.filter(r => !keep.includes(r.count)).length / n;
  return { metre: free ? 'free' : keep.length > 1 ? 'mixta' : 'regular', keep, score: free ? .3 : +(off * .15 + rows.reduce((a, r) => a + r.cost, 0) / n * .05).toFixed(3), lines: rows, feet: rows.map(r => r.count) };
}

/* ---------- rhyme ---------- */
const sound = s => plain(s).replace(/ch/g, 'X').replace(/h/g, '').replace(/qu/g, 'k').replace(/g(?=[ei])/g, 'j').replace(/gu(?=[ei])/g, 'g').replace(/ü/g, 'u').replace(/c(?=[ei])/g, 'z').replace(/c/g, 'k').replace(/v/g, 'b').replace(/ll/g, 'y').replace(/x/g, 'ks').replace(/X/g, 'ch').replace(/y$/, 'i');
const keyCache = new Map();
/** {full, loose, vowels}: exact ending, the same with s and z alike, and the vowels alone. */
export function rhymeKey(w) {
  let r = keyCache.get(w); if (r) return r; const { syl, stress } = split(w); if (!syl[stress].core) return null;
  const s = syl[stress], word = syl.map(x => x.text).join(''), from = s.a + s.text.indexOf(s.core), c = s.core; let o = [...c].findIndex(x => TILDE.includes(x)); if (o < 0) o = [...c].findIndex(x => STRONG.includes(x)); if (o < 0) o = c.length - 1;
  const full = sound(word.slice(from + o)), pick = x => { const y = [...plain(x)]; return y.find(z => 'aeo'.includes(z)) || y.at(-1).replace('y', 'i'); }, last = syl.length - 1;
  const tail = pick(syl[last].core.replace('y', 'i')), vowels = pick(plain(c[o])) + (last > stress ? ({ i: 'e', u: 'o' }[tail] || tail) : '');
  r = { full, loose: full.replace(/z/g, 's'), vowels }; if (keyCache.size > 60000) keyCache.clear(); keyCache.set(w, r); return r;
}
function letters(keys, back) { const g = keys.map((k, i) => { for (let j = i - 1; j >= Math.max(0, i - back); j--) if (k && keys[j] === k) return j; return -1; }), id = []; g.forEach((j, i) => id[i] = j < 0 ? i : id[j]); const n = {}; id.forEach(x => n[x] = (n[x] || 0) + 1); const m = {}; let c = 0; return id.map(x => n[x] < 2 ? 'x' : (m[x] ??= String.fromCharCode(97 + Math.min(25, c++)))).join(''); }
/** Letters for the whole poem. Full rhyme first; if there is almost none, rhyme by vowels. */
export function scheme(ends) {
  const full = letters(ends.map(w => w && rhymeKey(w)?.loose), 9), share = s => [...s].filter(c => c !== 'x').length / (s.length || 1); if (share(full) >= .4 || ends.length < 3) return { s: full, by: 'consonante' };
  // vowel rhyme counts only when one pair of vowels keeps coming back
  const v = ends.map(w => w && rhymeKey(w)?.vowels), n = {}; v.forEach(k => k && (n[k] = (n[k] || 0) + 1)); const [k, c] = Object.entries(n).sort((a, b) => b[1] - a[1])[0] || ['', 0];
  const even = v.filter((x, i) => i % 2 && x === k).length / Math.max(1, Math.floor(ends.length / 2)); return c > 1 && even > .7 ? { s: v.map(x => x === k ? 'a' : 'x').join(''), by: 'asonante' } : { s: full, by: 'consonante' };
}

/* ---------- labels ---------- */
export const TOPICS = {
  love: 'amor amores amar amante amantes amada amado beso besos corazón enamorado querer quiero pasión cariño ternura labios deseo adoro cupido',
  death: 'muerte muerto muerta muertos morir muere tumba sepulcro cadáver luto ataúd cenizas ceniza fúnebre sepultura difunto mortal mortaja',
  nature: 'árbol árboles hoja hojas flor flores rosa rosas ave aves pájaro río arroyo fuente monte montes prado selva bosque jardín abeja ruiseñor lirio clavel verde campo',
  sea: 'mar mares océano ola olas onda ondas nave naves barco vela velas playa puerto marinero marea espuma tempestad orilla náufrago',
  war: 'guerra guerras batalla espada espadas soldado soldados lucha pelea ejército bandera victoria enemigo sangre lanza escudo cañón marte guerrero acero',
  faith: 'dios señor cielo cielos alma oración santo santa ángel ángeles cristo pecado gracia divino divina altar iglesia cruz virgen eterno',
  time: 'tiempo hora horas año años edad viejo vejez juventud pasado memoria ayer mañana olvido eternidad instante recuerdo recuerdos siglo siglos',
  night: 'noche noches luna estrella estrellas oscuridad oscuro oscura sueño sueños dormir sombra sombras tinieblas crepúsculo lucero',
  seasons: 'primavera verano otoño invierno nieve hielo escarcha abril mayo enero diciembre lluvia viento frío',
  home: 'casa hogar madre padre hijo hijos hija niño niña niños cuna hermano hermana esposa esposo abuela abuelo cocina',
  politics: 'rey reyes libertad libre tirano esclavo esclavos nación patria ley corona pueblo trono derechos cadenas imperio',
  work: 'arado trabajo labor labrador trigo martillo fragua molino pan yunque hoz obrero sudor siega',
  city: 'ciudad calle calles plaza muchedumbre tren fábrica humo ventana taberna mercado puente farol',
  comic: 'risa reír burla necio tonto gato cerdo vino gordo narices nariz bufón',
};
const TOPIC = new Map(); for (const [t, ws] of Object.entries(TOPICS)) for (const w of ws.split(' ')) TOPIC.set(w, t);
function topics(T) { const c = {}; let n = 0; for (const l of T) for (const t of l) { n++; const k = TOPIC.get(t.w); if (k) c[k] = (c[k] || 0) + 1; } return Object.entries(c).map(([t, k]) => [t, k / n]).filter(([t, r]) => r > .012 && c[t] > 1).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, r]) => ({ topic: t, weight: +r.toFixed(3) })); }

/** The same labels as the English classify(), decided by Spanish rules. */
export function classify(poem, lex, scan = null) {
  const st = poem.stanzas.filter(s => s.length), lines = st.flat().filter(l => tokenise(l).length), N = lines.length; scan ??= scanPoem(lines, lex);
  const T = lines.map(tokenise), R = scheme(T.map(t => t.at(-1).w)), s = R.s, dens = [...s].filter(c => c !== 'x').length / (N || 1), k = scan.keep.length === 1 ? scan.keep[0] : 0, m = scan.metre, sizes = st.map(x => x.length), all = z => sizes.every(x => x === z), rel = x => { const o = {}; let c = 0; return [...x].map(y => y === 'x' ? 'x' : (o[y] ??= String.fromCharCode(97 + c++))).join(''); };
  const parts = []; let q = 0; for (const z of sizes) { parts.push(rel(s.slice(q, q + z))); q += z; } const most = p => parts.filter(x => p.test(x)).length / (parts.length || 1);
  const pairs = (() => { let a = 0, b = 0; for (let i = 0; i + 1 < N; i += 2) { b++; a += s[i] !== 'x' && s[i] === s[i + 1]; } return b ? a / b : 0; })(), full = R.by === 'consonante';
  const form = N === 14 && (k > 8) && dens > .7 ? (k === 14 ? 'soneto alejandrino' : /^(.)(.)\1\2(.)(.)\3\4.*(.)\5$/.test(s) && s[12] === s[13] ? 'soneto inglés' : 'soneto')
    : N === 3 && scan.feet.join() === '5,7,5' ? 'haiku' : N >= 8 && R.by === 'asonante' && k === 8 ? 'romance' : N >= 8 && R.by === 'asonante' && k && k < 8 ? 'romancillo' : N >= 8 && R.by === 'asonante' && k === 11 ? 'romance heroico'
    : all(10) && most(/^abbaaccddc$/) > .5 ? 'décimas' : all(5) && m === 'mixta' && most(/^ababb$/) > .5 ? 'liras' : all(8) && most(/^abababcc$/) > .5 ? 'octavas reales' : N > 6 && /^ab[ax]bcb/.test(s) && k > 8 ? 'tercetos encadenados'
    : all(4) && most(/^abba$/) > .5 ? (k > 8 ? 'cuartetos' : 'redondillas') : all(4) && most(/^abab$/) > .5 ? (k > 8 ? 'serventesios' : 'cuartetas') : all(4) && k === 8 && most(/^xaxa$/) > .5 ? 'coplas' : pairs > .65 && full ? 'pareados'
    : m === 'mixta' && dens >= .4 ? 'silva' : m !== 'free' && dens < .25 && N >= 8 ? 'versos sueltos' : m === 'free' && dens < .4 ? 'verso libre' : m === 'free' ? 'verso libre con rima' : dens < .25 ? 'versos medidos sin rima' : 'versos medidos con rima';
  return { metre: { family: m, feet: k, name: k ? metreName(k) : m === 'mixta' ? 'endecasílabos y heptasílabos' : 'sin medida fija', steadiness: m === 'free' ? 0 : +(scan.feet.filter(f => scan.keep.includes(f)).length / N).toFixed(2), score: scan.score }, rhyme: { stanza: s.slice(0, 14), density: +dens.toFixed(2), by: R.by }, form: { name: form, why: '' }, stanza: { count: st.length, size: all(sizes[0]) ? sizes[0] : 0, lines: N, refrain: false }, topics: topics(T), scan };
}

/* ---------- habits ---------- */
export const TRAITS = ['lineLength', 'lineVariety', 'runOn', 'midPause', 'alliteration', 'innerRhyme', 'opening', 'stanzaSize', 'wordLength', 'sapphic', 'sharpEnds', 'dactyls', 'stressed', 'exclaim', 'question'];
export const TRAIT_WORDS = { lineLength: ['versos cortos', 'versos largos'], lineVariety: ['versos de medida pareja', 'versos de medida cambiante'], runOn: ['versos que cierran con pausa', 'encabalgamientos'], midPause: ['pocas pausas dentro del verso', 'pausas dentro del verso'], alliteration: ['poca aliteración', 'aliteración'], innerRhyme: ['pocos ecos entre palabras', 'ecos entre palabras cercanas'], opening: ['comienzos variados', 'versos que empiezan igual'], stanzaSize: ['estrofas breves', 'estrofas largas'], wordLength: ['palabras breves', 'palabras largas'], sapphic: ['pocos versos sáficos', 'cadencia sáfica'], sharpEnds: ['pocos finales agudos', 'finales agudos'], dactyls: ['pocas esdrújulas', 'gusto por las esdrújulas'], stressed: ['pocos acentos por verso', 'versos cargados de acentos'], exclaim: ['poca exclamación', 'exclamaciones'], question: ['pocas preguntas', 'preguntas'] };
export const QUIET = ['alliteration', 'innerRhyme', 'opening', 'midPause', 'sapphic', 'sharpEnds', 'dactyls', 'exclaim', 'question', 'stanzaSize'];
export function voice(poem, lex, scan, { maxLines = 60 } = {}) {
  const st = poem.stanzas.filter(s => s.length), L = st.flat().filter(l => tokenise(l).length).slice(0, maxLines), n = L.length || 1, R = scan.lines.slice(0, L.length), tk = R.map(r => r.tokens), mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), c = R.map(r => r.count), m = mean(c), words = tk.flat(), big = tk.map(t => t.filter(w => !LIGHT.has(w.w)));
  let al = 0, ap = 0, ec = 0, ep = 0; for (const b of big) for (let i = 1; i < b.length; i++) { ap++; const x = b[i].w, y = b[i - 1].w; al += /^[^aeiouáéíóúh]/.test(x) && x[0] === y[0] && x !== y; ep++; const p = rhymeKey(x), q = rhymeKey(y); ec += x !== y && !!p && p.vowels.length > 1 && p.vowels === q?.vowels; }
  const first = tk.map(t => t[0]?.w); let op = 0; first.forEach((w, i) => op += i > 0 && first.slice(Math.max(0, i - 3), i).includes(w)); const e11 = R.filter(r => r.count === 11), r = x => +x.toFixed(3);
  return { traits: { lineLength: r(Math.log(1 + m)), lineVariety: r(Math.sqrt(mean(c.map(x => (x - m) ** 2))) / (m || 1)), runOn: r(mean(L.slice(0, -1).map(l => +!/[,.;:!?…—–-]["'»’”)]*\s*$/.test(l)))), midPause: r(mean(tk.map(t => t.filter((w, i) => i && w.brk).length))), alliteration: r(al / (ap || 1)), innerRhyme: r(ec / (ep || 1)), opening: r(op / Math.max(1, n - 1)), stanzaSize: r(Math.log(1 + mean(st.map(s => s.length)))), wordLength: r(mean(words.map(w => w.w.length))), sapphic: r(e11.filter(x => eleven(x) === 'sáfico').length / (e11.length || 1)), sharpEnds: r(mean(tk.map(t => +(kind(t.at(-1).w) === 'aguda')))), dactyls: r(mean(words.map(w => +(kind(w.w) === 'esdrújula')))), stressed: r(mean(R.map(x => x.at.length / x.count))), exclaim: r(mean(L.map(l => +/[!¡]/.test(l)))), question: r(mean(L.map(l => +/[?¿]/.test(l)))) } };
}
