// SPDX-License-Identifier: AGPL-3.0-or-later
// What a poem sounds like when it is not in a steady meter. Every number here has a plain meaning, no model.
import { scanLine, tokenise } from './scansion.mjs';
const SMALL = new Set('a an the of to and in at by for from with on as or but nor than if that is was are am be been were his her its my thy your our their he she it we they you i me him them us so not no all what when where who which this these those there then have has had do did will would shall can could may'.split(' '));
export const TRACE = { minSyllables: 8, maxCost: 0.05 };

/** The longest stretch of a line that falls into a clear meter, or null. A whole line counts too. */
export function trace(text, lex, { minSyllables = TRACE.minSyllables, maxCost = TRACE.maxCost } = {}) {
  const T = tokenise(text); if (T.length < 2) return null;
  const len = T.map(t => lex.patterns(t.w)[0].s.length); let best = null;
  for (let i = 0; i < T.length; i++) { let n = 0;
    for (let j = i; j < T.length; j++) { n += len[j]; if (n < minSyllables || n <= (best?.syllables || 0) || n > 16) continue;
      const span = T.slice(i, j + 1).map(t => t.text).join(' '), r = scanLine(span, lex, { limit: 1 }).readings[0];
      if (r && r.feet >= 3 - (r.metre === 'anapestic' || r.metre === 'dactylic') && r.costPerSyllable <= maxCost) best = { from: i, to: j, text: span, metre: r.metre, feet: r.feet, beats: r.beats, syllables: r.beats.length, whole: i === 0 && j === T.length - 1 };
    } }
  return best;
}

export const TRAITS = ['lineLength', 'lineVariety', 'runOn', 'midPause', 'alliteration', 'innerRhyme', 'opening', 'stanzaSize', 'wordLength', 'traceShare', 'pentameter', 'tripleTime'];
export const TRAIT_WORDS = {
  lineLength: ['short lines', 'long lines'], lineVariety: ['even line lengths', 'line lengths that swing'], runOn: ['lines that stop at the break', 'lines that run on past the break'],
  midPause: ['few pauses inside the line', 'pauses inside the line'], alliteration: ['little alliteration', 'alliteration'], innerRhyme: ['little echo between words', 'sounds that echo between nearby words'],
  opening: ['varied openings', 'lines that open the same way'], stanzaSize: ['small stanzas', 'long unbroken stanzas'], wordLength: ['short plain words', 'longer words'],
  traceShare: ['few traces of meter', 'phrases that slip into meter'], pentameter: ['little pentameter', 'an iambic pentameter undertow'], tripleTime: ['little triple rhythm', 'a galloping triple rhythm'] };

/** poem: {stanzas:[[line]]} -> {traits:{...}, traces:[{line,...}]} */
export function voice(poem, lex, rhymeTable, { maxLines = 60 } = {}) {
  const st = poem.stanzas.filter(s => s.length), L = st.flat().slice(0, maxLines), n = L.length, tk = L.map(tokenise);
  const syl = tk.map(t => t.reduce((a, w) => a + lex.patterns(w.w)[0].s.length, 0)), mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1), m = mean(syl);
  const words = tk.flat(), big = tk.map(t => t.filter(w => !SMALL.has(w.w)));
  let al = 0, ap = 0; for (const b of big) for (let i = 1; i < b.length; i++) { ap++; al += /^[^aeiou']/.test(b[i].w) && b[i].w[0] === b[i - 1].w[0] && b[i].w !== b[i - 1].w; }
  let ir = 0, ip = 0; for (let i = 0; i < n; i++) { const near = [...big[i], ...(big[i + 1] || [])], end = tk[i].at(-1); for (let a = 0; a < big[i].length; a++) { ip++; const k = rhymeTable?.get(big[i][a].w); if (k && near.some((w, b) => b > a && w.w !== big[i][a].w && rhymeTable.get(w.w) === k && !(big[i][a] === end && w === tk[i + 1]?.at(-1)))) ir++; } }
  const first = tk.map(t => t[0]?.w); let op = 0; first.forEach((w, i) => op += i > 0 && first.slice(Math.max(0, i - 3), i).includes(w));
  const traces = []; let tr = 0, five = 0, tri = 0; L.forEach((l, i) => { const x = trace(l, lex); if (!x) return; tr += x.syllables; if (x.metre === 'iambic' && x.feet >= 5) five++; if (x.metre === 'anapestic' || x.metre === 'dactylic') tri++; traces.push({ line: i, ...x }); });
  const r = x => +x.toFixed(3);
  return { traits: {
    lineLength: r(Math.log(1 + m)), lineVariety: r(Math.sqrt(mean(syl.map(s => (s - m) ** 2))) / (m || 1)), runOn: r(mean(L.slice(0, -1).map(l => +!/[,.;:!?—–-]["'’”)]*\s*$/.test(l)))),
    midPause: r(mean(tk.map(t => t.filter((w, i) => i && w.brk).length))), alliteration: r(al / (ap || 1)), innerRhyme: r(ir / (ip || 1)), opening: r(op / Math.max(1, n - 1)), stanzaSize: r(Math.log(1 + mean(st.map(s => s.length)))),
    wordLength: r(mean(words.map(w => w.w.length))), traceShare: r(tr / (syl.reduce((a, b) => a + b, 0) || 1)), pentameter: r(five / n), tripleTime: r(tri / n) }, traces };
}
/** stats: {trait:[mean, sd]} -> bounded z-scores */
export const standardise = (t, stats, traits = TRAITS) => traits.map(k => Math.max(-3, Math.min(3, (t[k] - stats[k][0]) / (stats[k][1] || 1))));
/** Traits both share and that are unusual, in words. */
export const QUIET = ['alliteration', 'innerRhyme', 'traceShare', 'pentameter', 'tripleTime', 'opening', 'midPause'];
export function shared(a, b, k = 3, { traits = TRAITS, says = TRAIT_WORDS, quiet = QUIET } = {}) { return traits.map((t, i) => ({ t, s: a[i] * b[i] > 0 ? Math.min(Math.abs(a[i]), Math.abs(b[i])) - 0.4 * Math.abs(a[i] - b[i]) : 0, hi: a[i] > 0, quiet: a[i] < 0 && quiet.includes(t) })).filter(x => x.s > .35 && !x.quiet)   // an absence is a weak reason, so it is counted but not shown
    .sort((x, y) => y.s - x.s).slice(0, k).map(x => says[x.t][+x.hi]); }
