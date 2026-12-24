// SPDX-License-Identifier: AGPL-3.0-or-later
// Iambler scansion engine. Original implementation, no dependencies, no model.
// Runs unchanged in the browser and in Node.
//
// A Lexicon answers two questions about a word:
//   patterns(word) -> array of stress strings ('010', '1', ...), likeliest first
//   odds(word)     -> 0..1, how often this one-syllable word takes a beat in verse
// scanLine() lays foot templates over the line and returns ranked readings.

export const COST = {
  lexStrongInWeak: 3.0,   // main stress of a long word forced into an off-beat: reMEMber said wrong
  lexSecondInWeak: 0.7,
  lexWeakInStrong: 1.02,   // unstressed syllable of a long word promoted to a beat
  lexWeakEdge: 0.36,       // same, but both neighbours are weak too: "TEMperATE" is routine
  mono: 0.77,              // scales with how unusual the reading is for that little word
  inversionFree: 0.58,    // first foot, or after punctuation
  inversion: 4.0,
  extraWeak: 0.88,         // anapest inside iambs, or dactyl inside trochees
  missingWeak: 0.6,       // iamb inside anapests
  headless: 0.5,          // iambic line that starts on the beat
  feminine: 0.6,         // extra weak syllable at the end
  catalexis: 0.2,         // trochaic or dactylic line that stops on the beat
  variant: 0.24,           // each step down the pronunciation list
  elision: 1.2,
  prior: { iambic: 0, trochaic: 0.4, anapestic: 0.5, dactylic: 1.5 },  // for a line seen alone
};

const FUNCTION_WORDS = {
  0.08: 'a an the',
  0.2: 'of to and in at by for from with on as or but nor than if that is was are am be been were his her its my thy your our their he she it we they you i me him them us thee ye th o\'er',
  0.35: 'shall will would should could can may might must do did does have has had hath doth when where while who whom whose which what this these those some so not no such there here then thou how why upon into till ere yet though through',
  0.5: 'all more most now one each both ere up down out off much own too',
};
const DEFAULT_ODDS = new Map();
for (const [p, ws] of Object.entries(FUNCTION_WORDS)) for (const w of ws.split(' ')) DEFAULT_ODDS.set(w, +p);

export function normalise(w) {
  return w.toLowerCase().replace(/[\u2018\u2019\u02bc]/g, "'").replace(/^[^\p{L}']+|[^\p{L}']+$/gu, '');
}

/** Rough syllable and stress guess for a word no dictionary has. */
export function guess(word) {
  let w = word.replace(/[^\p{L}]/gu, '').toLowerCase();
  if (!w) return '1';
  w = w.replace(/^y(?=[aeiou])/, 'j').replace(/qu/g, 'kw');
  let n = (w.replace(/(?<=[^aeiouyl])e$|(?<=[^aeiouydt])ed$|(?<=[^aeiouyscxzhg])es$/, '').match(/[aeiouyàâäéèêëîïôöùûüœæ]+/g) || ['a']).length;
  if (/[^aeiouy]les?$/.test(w)) n = Math.max(n, 2);
  n = Math.max(1, n);
  if (n === 1) return '1';
  const p = Array(n).fill('0');
  if (/(tion|sion|ic|ity|ian|ious|eous|ial)s?$/.test(w)) p[Math.max(0, n - 2 - (/ity$/.test(w) ? 1 : 0))] = '1';
  else if (n === 2) p[/^(a|be|de|re|un|en|em|in|dis|for|with|ex|per|pre|pro|con|com)[^aeiou]/.test(w) && !/(er|y|le|ing|en)$/.test(w) ? 1 : 0] = '1';
  else p[/^(un|re|be|de|en|dis)/.test(w) ? 1 : 0] = '1';
  return p.join('');
}

export class Lexicon {
  /** patterns: {word: '010' | '010,100'}  odds: {word: 0..1} */
  constructor({ patterns = {}, odds = {}, contextOdds = null } = {}) {
    this.p = patterns instanceof Map ? patterns : new Map(Object.entries(patterns));
    this.o = odds instanceof Map ? odds : new Map(Object.entries(odds));
    this.user = new Map();       // the poet's own choices win
    this.contextOdds = contextOdds;
  }
  learn(word, pattern) { this.user.set(normalise(word), pattern); }
  has(w) { return this.p.has(w) || this.p.has(w.replace(/'/g, '')); }
  odds(w) {
    if (this.user.has(w) && this.user.get(w).length === 1) return this.user.get(w) === '1' ? 0.95 : 0.05;
    return this.o.get(w) ?? DEFAULT_ODDS.get(w) ?? 0.85;
  }
  /** [{s:'10', cost}] */
  patterns(w) {
    if (this.user.has(w)) return [{ s: this.user.get(w), cost: 0 }];
    const out = [], seen = new Set();
    const add = (s, cost) => { if (s && !seen.has(s)) { seen.add(s); out.push({ s, cost }); } };
    let known = this.p.get(w);
    let archaicEd = false;
    if (!known && /[ʼ'’]d$/.test(w)) known = this.p.get(w.slice(0, -2) + 'ed') ?? this.p.get(w.slice(0, -2) + 'd') ?? this.p.get(w.slice(0, -2));
    if (!known && w.endsWith("'s")) known = this.p.get(w.slice(0, -2));
    if (!known && /in'$/.test(w)) known = this.p.get(w.slice(0, -1) + 'g');
    if (!known && /èd$/.test(w)) { known = this.p.get(w.replace(/èd$/, 'ed')); archaicEd = true; }
    if (!known && /(eth|est)$/.test(w)) {
      const b = w.replace(/(eth|est)$/, ''); const k = this.p.get(b + 'e') ?? this.p.get(b) ?? this.p.get(b.replace(/i$/, 'y'));
      if (k) { const f = k.split(',')[0]; add(f + '0', 0); add(f, COST.elision); }
    }
    if (!known && w.includes("'")) {            // flow'ry, ev'ry, heav'n: a syllable was squeezed out
      const full = this.p.get(w.replace("'", 'e')) ?? this.p.get(w.replace("'", 'o'));
      if (full) { const f = full.split(',')[0]; const i = f.lastIndexOf('0'); if (i > 0) add(f.slice(0, i) + f.slice(i + 1), 0); }
    }
    if (known) known.split(',').forEach((s, i) => add(archaicEd ? s + '0' : s, i * COST.variant));
    if (!out.length) add(guess(w), 0.3);
    // poetic squeezes and stretches
    const f = out[0].s;
    if (f.length >= 2 && /(ven|vens|wer|wers|ion|ions|ious|eous|ery|ory|ary|ering|iest|ier|ual|uous|iant|ient|ial|ering|ening|io|ia|ius)$/.test(w)) {
      const i = f.lastIndexOf('0'); if (i > 0) add(f.slice(0, i) + f.slice(i + 1), COST.elision);
    }
    if (/[^aeiouytd]ed$/.test(w) && w.length > 4) add(f + '0', COST.elision + 0.3);   // belov-ed
    return out;
  }
}

export function tokenise(line) {
  const out = []; let brk = true;
  for (const m of line.matchAll(/[\p{L}\p{M}'’‘ʼ]+|[^\p{L}\p{M}\s]/gu)) {
    const w = normalise(m[0]);
    if (/\p{L}/u.test(w)) { out.push({ text: m[0], w, brk }); brk = false; }
    else if (/[,.;:!?—–()-]/.test(m[0])) brk = true;
  }
  return out;
}

// feet: [pattern, extra cost, rule]
const FEET = {
  iambic: { beat: 'ws', subs: [['ws', 0], ['sw', 'inv'], ['wws', 'extraWeak'], ['s', 'headless']], tail: ['', 'w'] },
  trochaic: { beat: 'sw', subs: [['sw', 0], ['ws', 'inversion'], ['sww', 'extraWeak'], ['s', 'catalexis']], tail: [''] },
  anapestic: { beat: 'wws', subs: [['wws', 0], ['ws', 'missing'], ['s', 'headless']], tail: ['', 'w'] },
  dactylic: { beat: 'sww', subs: [['sww', 0], ['sw', 'missing'], ['s', 'catalexis']], tail: [''] },
};
export const METRES = Object.keys(FEET);
const FOOT_NAMES = ['', 'monometer', 'dimeter', 'trimeter', 'tetrameter', 'pentameter', 'hexameter', 'heptameter', 'octameter'];
export const metreName = (m, n) => m === 'free' ? 'no fixed meter' : `${m} ${FOOT_NAMES[n] || n + '-foot'}`;

function syllableRows(tokens, choice, lex, ctx) {
  const syl = [];
  tokens.forEach((t, ti) => {
    const s = choice[ti].s;
    for (let i = 0; i < s.length; i++) syl.push({ ti, i, n: s.length, lex: +s[i], brk: i === 0 && t.brk, p: s.length === 1 ? (ctx?.[ti] ?? lex.odds(t.w)) : null });
  });
  for (let k = 0; k < syl.length; k++) {
    const a = syl[k];
    if (a.n === 1) { a.w = COST.mono * a.p * a.p; a.s = COST.mono * (1 - a.p) * (1 - a.p); }
    else if (a.lex === 1) { a.w = COST.lexStrongInWeak; a.s = 0; }
    else if (a.lex === 2) { a.w = COST.lexSecondInWeak; a.s = 0.1; }
    else {
      const soft = x => !x || (x.n === 1 ? x.p < 0.45 : x.lex === 0);
      a.w = 0; a.s = soft(syl[k - 1]) && soft(syl[k + 1]) ? COST.lexWeakEdge : COST.lexWeakInStrong;
    }
  }
  return syl;
}

function fit(syl, metre, base, want) {
  const F = FEET[metre], N = syl.length, K = 9;
  const best = Array.from({ length: N + 1 }, () => Array(K).fill(null));
  best[0][0] = { c: base + COST.prior[metre], pat: '', prev: null };
  for (let i = 0; i < N; i++) for (let k = 0; k < K - 1; k++) {
    const b = best[i][k]; if (!b) continue;
    for (const [pat, rule] of F.subs) {
      const j = i + pat.length; if (j > N) continue;
      let c = b.c;
      if (rule === 'inv') c += k === 0 || syl[i].brk ? COST.inversionFree : COST.inversion;
      else if (rule === 'inversion') c += COST.inversion;
      else if (rule === 'extraWeak') c += COST.extraWeak;
      else if (rule === 'missing') c += k === 0 && metre === 'anapestic' ? 0.35 : j === N && metre === 'dactylic' ? 0.3 : COST.missingWeak;
      else if (rule === 'headless') { if (k) continue; c += COST.headless; }
      else if (rule === 'catalexis') { if (j !== N) continue; c += COST.catalexis; }
      for (let x = 0; x < pat.length; x++) c += syl[i + x][pat[x]];
      const o = best[j][k + 1]; if (!o || c < o.c) best[j][k + 1] = { c, pat, prev: b };
    }
  }
  const res = [];
  for (const tail of F.tail) {
    const e = N - tail.length; if (e <= 0) continue;
    for (let k = 1; k < K; k++) {
      const b = best[e][k]; if (!b || (want && k !== want)) continue;
      let c = b.c + (tail ? COST.feminine + syl[N - 1].w : 0);
      const feet = []; for (let x = b; x.prev; x = x.prev) feet.unshift(x.pat); if (tail) feet.push('(w)');
      res.push({ metre, feet: k, cost: c, footList: feet, beats: feet.join('').replace(/[()]/g, '') });
    }
  }
  return res;
}

/**
 * scanLine(text, lexicon, {metres, feet, context, limit})
 * context: optional per-word odds that override the table.
 */
export function scanLine(text, lex, { metres = METRES, feet = 0, context = null, limit = 3 } = {}) {
  const tokens = tokenise(text);
  if (!tokens.length) return { tokens, readings: [] };
  // beam over pronunciations
  let beam = [{ ch: [], c: 0 }];
  for (const t of tokens) {
    const ps = lex.patterns(t.w).slice(0, 4), nx = [];
    for (const b of beam) for (const p of ps) nx.push({ ch: [...b.ch, p], c: b.c + p.cost });
    nx.sort((a, b) => a.c - b.c); beam = nx.slice(0, 24);
  }
  const all = [];
  for (const b of beam) {
    const syl = syllableRows(tokens, b.ch, lex, context);
    if (syl.length > 26) continue;
    for (const m of metres) for (const r of fit(syl, m, b.c, feet)) {
      r.syl = syl; r.cost = +r.cost.toFixed(3); r.costPerSyllable = r.cost / syl.length; all.push(r);
    }
  }
  all.sort((a, b) => a.cost - b.cost);
  const seen = new Set(), readings = [];
  for (const r of all) { const k = r.metre + r.beats; if (seen.has(k)) continue; seen.add(k); readings.push(r); if (readings.length >= limit) break; }
  if (readings.length) {
    const top = readings[0];
    // A syllable is shaky when flipping it would cost little, or a close runner-up disagrees.
    top.shaky = top.syl.map((s, i) => {
      const other = top.beats[i] === 's' ? s.w : s.s, own = s[top.beats[i]];
      return (s.n === 1 && Math.abs(other - own) < 0.5) ||
        readings.slice(1).some(r => r.cost - top.cost < 0.6 && r.beats.length === top.beats.length && r.beats[i] !== top.beats[i]);
    });
  }
  return { tokens, readings };
}

/** Finds the metre a whole poem shares, then re-reads each line in its light. */
export function scanPoem(lines, lex, { free = 0.19 } = {}) {
  const texts = lines.filter(l => l.trim());
  const per = Object.fromEntries(METRES.map(m => [m, 0]));
  const byMetre = texts.map(t => {
    const row = {};
    for (const m of METRES) { const r = scanLine(t, lex, { metres: [m], limit: 1 }).readings[0]; row[m] = r; per[m] += Math.min(r ? r.cost : 5, 5); }
    return row;
  });
  const nSyl = byMetre.reduce((a, r) => a + (r.iambic?.beats.length || 1), 0) || 1;
  const rank = METRES.map(m => ({ metre: m, score: per[m] / nSyl })).sort((a, b) => a.score - b.score);
  const metre = rank[0]?.score > free ? 'free' : rank[0]?.metre;
  const use = metre === 'free' ? rank[0].metre : metre;
  const rows = byMetre.map((r, i) => ({ text: texts[i], words: tokenise(texts[i]).map(t => t.w), ...(r[use] || {}) }));
  return { metre, score: rank[0]?.score, runnerUp: rank[1], feet: rows.map(r => r.feet || 0), lines: rows };
}
