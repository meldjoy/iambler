// SPDX-License-Identifier: AGPL-3.0-or-later
// The style taxonomy: five independent axes, each decided by explicit rules, so every label can be explained.
import { scanPoem, tokenise, metreName } from './scansion.mjs';
import { scheme } from './rhyme.mjs';

export const TOPICS = {
  love: 'love lover loved beloved kiss kisses heart hearts darling sweetheart bride wed wooed embrace desire passion lips tender dear',
  death: 'death dead die died dying grave tomb corpse coffin mourn mourning funeral shroud buried bury ghost dust perish slain weep',
  nature: 'tree trees leaf leaves flower flowers rose roses bird birds sing river stream hill hills meadow grass wood woods forest bloom blossom garden bee lark',
  sea: 'sea seas ocean wave waves ship ships sail sails shore sailor tide foam harbour mast deck gull storm mariner deep',
  war: 'war wars battle sword swords soldier soldiers fight fought army drum drums banner victory foe foes blood slaughter spear shield gun guns trench',
  faith: 'god lord heaven soul prayer pray holy angel angels christ saint sin sins grace divine altar church cross blessed psalm eternal',
  time: 'time hour hours years age old youth past memory yesterday tomorrow fade ago eternity moment clock forget remember',
  night: 'night moon stars star dark darkness dream dreams sleep midnight shadow shadows dusk twilight slumber evening',
  seasons: 'spring summer autumn winter snow frost april may june december harvest snowy ice rain wind cold october',
  home: 'home mother father child children baby cradle hearth sister brother son daughter wife husband cottage cradle kitchen',
  politics: 'king kings liberty freedom free tyrant slave slaves nation country law crown people throne rights chains revolt',
  work: 'plough labour toil work field fields farmer corn hammer forge wheel mill bread weary spade reap sheaves shepherd',
  city: 'city street streets town crowd train factory smoke window tavern market bridge lamp pavement',
  comic: 'laugh jest fool funny silly joke merry nonsense hat cat pig beer fat nose',
};
const TOPIC_OF = new Map(); for (const [t, ws] of Object.entries(TOPICS)) for (const w of ws.split(' ')) TOPIC_OF.set(w, t);

export function topics(lines) {
  const c = {}; let n = 0;
  for (const l of lines) for (const t of tokenise(l)) { n++; const k = TOPIC_OF.get(t.w); if (k) c[k] = (c[k] || 0) + 1; }
  return Object.entries(c).map(([t, k]) => [t, k / n]).filter(([t, r]) => r > 0.008 && (n > 120 || c[t] > 1))   // in a short draft one word is not a topic
    .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([t, r]) => ({ topic: t, weight: +r.toFixed(3) }));
}
const cyc = (a, n) => a.length >= n && a.every((x, i) => x === a[i % n]);
const re = (s, p) => new RegExp('^' + p + '$').test(s);

/** poem: {stanzas:[[line]]} -> labels on five axes plus the evidence. scan may be passed in to save work. */
export function classify(poem, lex, rhymeTable, scan = null, lang = 'en') {
  const st = poem.stanzas.filter(s => s.length), lines = st.flat(), N = lines.length;
  scan ??= scanPoem(lines.slice(0, 80), lex);
  const end = l => tokenise(l).at(-1)?.w || '';
  const sch = st.slice(0, 40).map(s => scheme(s.slice(0, 40).map(end), rhymeTable)), whole = scheme(lines.slice(0, 60).map(end), rhymeTable);
  const sizes = st.map(s => s.length), feet = scan.feet, m = scan.metre;
  const cnt = {}; feet.forEach(f => cnt[f] = (cnt[f] || 0) + 1); const mode = +(Object.entries(cnt).sort((a, b) => b[1] - a[1])[0]?.[0] || 0); const steady = (cnt[mode] || 0) / (feet.length || 1);
  const rhymed = [...whole].filter(c => c !== 'x').length / (whole.length || 1);
  const five = mode === 5 && steady > .6, four = mode === 4 && steady > .6;
  const couplets = (() => { let k = 0, t = 0; for (let i = 0; i + 1 < whole.length; i += 2) { t++; k += whole[i] !== 'x' && whole[i] === whole[i + 1]; } return t ? k / t : 0; })();
  const most = p => sch.filter(s => re(s, p)).length / (sch.length || 1);
  const norm = lines.map(l => l.toLowerCase().replace(/[^\p{L} ]/gu, '').trim()); const rep = new Map(); norm.forEach(l => l && rep.set(l, (rep.get(l) || 0) + 1)); const refrain = [...rep.values()].filter(v => v > 1).length;
  const altFeet = (() => { if (N < 8 || sizes.some(s => s % 4)) return 0; let k = 0, t = 0; feet.forEach((f, i) => { t++; k += f === (i % 2 ? 3 : 4); }); return k / t; })();
  let form = null, why = '';
  const set = (f, w) => { if (!form) { form = f; why = w; } };
  if (N === 19 && refrain >= 1 && (sizes.slice(0, 5).every(s => s === 3) || [...rep.values()].some(v => v >= 3))) set('villanelle', '19 lines with repeating refrains');
  if (N === 14 && (mode === 5 || five)) {
    const cl = whole[12] !== 'x' && whole[12] === whole[13]; const oct = whole.slice(0, 8);
    if (re(oct, '(abbaabba|abbaa.ba|a.baabba)')) set('Petrarchan sonnet', 'fourteen lines, octave rhymed abba abba');
    else if (cl) set('Shakespearean sonnet', 'fourteen pentameter lines closed by a couplet'); else if (rhymed > .6) set('sonnet', 'fourteen rhymed pentameter lines');
  }
  if (sizes.every(s => s === 5) && most('aabba') > .5 && m === 'anapestic') set('limerick', 'five lines rhymed aabba in a galloping meter');
  if (sizes.length > 1 && most('ababbcbcc') > .4) set('Spenserian stanza', 'nine lines rhymed ababbcbcc');
  if (most('abababcc') > .5) set('ottava rima', 'eight lines rhymed abababcc');
  if (most('ababbcc') > .5) set('rhyme royal', 'seven lines rhymed ababbcc');
  if (sizes.filter(s => s === 3).length > .7 * sizes.length && N > 6) set(/^(?:aba|xax)bcb/.test(whole) ? 'terza rima' : 'tercets', 'three-line stanzas');
  if (altFeet > .6 && (most('(xaxa|abab)') > .5)) set('ballad meter', 'four beats then three, alternating');
  if (couplets > .65 && five) set('heroic couplets', 'rhymed pairs of pentameters');
  if (couplets > .65 && four) set('tetrameter couplets', 'rhymed pairs of four-beat lines');
  if (couplets > .65) set('couplets', 'rhymed in pairs');
  if (m !== 'free' && five && rhymed < .25 && N >= 8) set('blank verse', 'unrhymed pentameter');
  if (sizes.length > 1 && sizes.filter(s => s === 4).length > .8 * sizes.length) set(most('abba') > .5 ? (four ? 'In Memoriam stanza' : 'enclosed quatrains') : most('abab') > .5 ? 'alternating quatrains' : most('xaxa') > .5 ? 'ballad quatrains' : 'quatrains', 'four-line stanzas');
  if (m === 'free' && rhymed < .25) set('free verse', 'no steady meter and little rhyme');
  if (m !== 'free' && rhymed >= .25) set('metrical, mixed rhyme', 'steady meter with an irregular rhyme scheme');
  set(m === 'free' ? 'loose rhymed verse' : 'metrical, unrhymed', '');
  return {
    metre: { family: m, feet: steady > .5 ? mode : 0, name: m === 'free' ? 'no fixed meter' : steady > .5 ? metreName(m, mode) : `${m}, mixed line lengths`, steadiness: +steady.toFixed(2), score: +scan.score.toFixed(3) },
    rhyme: { stanza: Object.entries(sch.reduce((a, s) => (a[s] = (a[s] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1])[0]?.[0] || '', density: +rhymed.toFixed(2) },
    form: { name: form, why }, stanza: { count: st.length, size: sizes.every(s => s === sizes[0]) ? sizes[0] : 0, lines: N, refrain: refrain > 0 },
    topics: lang === 'en' ? topics(lines) : [],   // the topic word lists are English only
  };
}
