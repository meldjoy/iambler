// SPDX-License-Identifier: AGPL-3.0-or-later
// Rhyme from pronunciation, spelling as the fallback. Runs in the browser or on the server.
export function rhymeKeyFromPhones(phones) {          // ['HH','AA1','R','T'] -> 'AA R T'
  let k = -1; phones.forEach((p, i) => { if (/[12]$/.test(p)) k = i; });
  if (k < 0) phones.forEach((p, i) => { if (/0$/.test(p)) k = i; });
  return k < 0 ? null : phones.slice(k).map(p => p.replace(/\d/, '')).join(' ');
}
const spell = w => { const m = w.replace(/e$/, '').match(/[aeiouyáéíóúůýěäöüàèìòùâêîôû]+[^aeiouyáéíóúůýěäöüàèìòùâêîôû]*$/); return m ? m[0] : w.slice(-3); };
export function rhymes(a, b, table) {
  if (!a || !b) return 0; if (a === b) return 0.9;
  const x = table.get(a), y = table.get(b);
  if (x && y) { if (x === y) return 1; const v = s => s.split(' ')[0], t = s => s.split(' ').slice(1).join(' '); if (v(x) === v(y) && t(x) && t(y) && t(x).at(-1) === t(y).at(-1)) return .6; if (t(x) && t(x) === t(y)) return .5; }
  return spell(a) === spell(b) && spell(a).length > 1 ? .8 : 0;
}
/** Verse lets a long word rhyme on its last light syllable when two or more follow the stress: Immortality with me. */
const vowel = p => /^[AEIOU]/.test(p), tail = k => { const p = k.split(' '), i = p.findLastIndex(vowel); return p.filter(vowel).length >= 3 ? p.slice(i).join(' ') : null; };
const promoted = (a, b, table) => { const x = table.get(a), y = table.get(b); return !!x && !!y && a !== b && (tail(x) === y || tail(y) === x); };
/** Letters for each line of a stanza: 'abab'. Lines that rhyme with nothing get 'x'. */
export function scheme(ends, table, min = 0.8, promote = false) {   // promote is for showing a draft; the poem index was labeled without it
  const g = []; const lab = ends.map((w, i) => { for (let j = i - 1; j >= Math.max(0, i - 8); j--) if (rhymes(w, ends[j], table) >= min || promote && promoted(w, ends[j], table)) return g[i] = g[j]; return g[i] = i; });
  const n = {}; lab.forEach(l => n[l] = (n[l] || 0) + 1); const m = {}; let c = 0;
  return lab.map(l => n[l] < 2 ? 'x' : (m[l] ??= String.fromCharCode(97 + c++))).join('');
}
