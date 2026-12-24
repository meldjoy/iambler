// SPDX-License-Identifier: AGPL-3.0-or-later
// Which poetic forms could this draft become? Compares line lengths, rhymes and repeated lines with a list of known patterns.
// It names patterns only. It never proposes words.
import { scanLine, tokenise } from './scansion.mjs';
import { rhymes, scheme } from './rhyme.mjs';
import * as es from './spanish.mjs';

const flat = s => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{M} ]/gu, '').replace(/ +/g, ' ').trim();
/*
  rhyme     one or more patterns; 'x' is free. Upper-case letters are whole lines that return (A1 = a refrain that also rhymes a).
  stanza    lines per stanza; 0 means one block. more: the pattern repeats, stanza after stanza, with new rhymes each time.
  meter     English: family and feet per line, one number or a cycle.   syl: syllables per line, one number, a cycle or a set of choices.
*/
const F = (id, name, about, o) => ({ id, name, about, ...o }), I5 = { meter: 'iambic', feet: [5] }, I4 = { meter: 'iambic', feet: [4] };
export const FORMS = {
  en: [
    F('shakespearean', 'Shakespearean sonnet', 'Three quatrains and a closing couplet.', { ...I5, rhyme: ['ababcdcdefefgg'], lines: 14, breaks: [4, 8, 12], prior: .06 }),
    F('petrarchan', 'Petrarchan sonnet', 'An eight-line opening on two rhymes, then a turn into six lines.', { ...I5, rhyme: ['abbaabbacdecde', 'abbaabbacdcdcd', 'abbaabbacdedce', 'abbaabbacddcee', 'abbaabbacdcdee', 'abbaabbacddece', 'abbaabbacdceed', 'abbaabbaccdeed', 'abbaabbacddccd', 'abbaabbacdecec', 'abbaaccadedeff', 'abbaaccadefdef', 'abbacddceffegg', 'abbacddcefefgg'], lines: 14, breaks: [4, 8, 11, 12], prior: .05 }),
    F('spenseriansonnet', 'Spenserian sonnet', 'Quatrains linked by a shared rhyme, closed by a couplet.', { ...I5, rhyme: ['ababbcbccdcdee'], lines: 14, breaks: [4, 8, 12] }),
    F('sonnet', 'sonnet with its own rhymes', 'Fourteen rhymed pentameter lines that follow no standard pattern.', { ...I5, own: true, rhyme: ['xxxxxxxxxxxxxx'], lines: 14, loose: true, breaks: [], prior: -.1 }),
    F('villanelle', 'villanelle', 'Two rhymes throughout. Lines 1 and 3 return in turn and close the poem together.', { rhyme: ['AbCabAabCabAabCabAC'], refrainRhyme: 'a', lines: 19, breaks: [3, 6, 9, 12, 15] }),
    F('triolet', 'triolet', 'Eight lines. The first returns twice and the second once.', { rhyme: ['ABaAabAB'], refrainRhyme: 'ab', lines: 8, breaks: [2, 4, 6] }),
    F('limerick', 'limerick', 'Five galloping lines, the middle two short.', { meter: 'anapestic', feet: [3, 3, 2, 2, 3], rhyme: ['aabba'], stanza: 5, more: true, prior: .04 }),
    F('haiku', 'haiku', 'Three lines of 5, 7 and 5 syllables, unrhymed.', { syl: [5, 7, 5], rhyme: ['xxx'], lines: 3, breaks: [] }),
    F('tanka', 'tanka', 'Five lines of 5, 7, 5, 7 and 7 syllables, unrhymed.', { syl: [5, 7, 5, 7, 7], rhyme: ['xxxxx'], lines: 5, breaks: [3] }),
    F('cinquain', 'American cinquain', 'Five lines of 2, 4, 6, 8 and 2 syllables.', { syl: [2, 4, 6, 8, 2], rhyme: ['xxxxx'], lines: 5, breaks: [] }),
    F('ballad', 'ballad stanza', 'Four beats, then three. The second and fourth lines rhyme.', { meter: 'iambic', feet: [4, 3], rhyme: ['xaxa', 'abab'], stanza: 4, more: true, prior: .05 }),
    F('memoriam', 'In Memoriam stanza', 'Four-beat quatrains with the rhyme folded inside.', { ...I4, rhyme: ['abba'], stanza: 4, more: true }),
    F('elegiac', 'elegiac stanza', 'Pentameter quatrains with alternating rhymes.', { ...I5, rhyme: ['abab'], stanza: 4, more: true }),
    F('longmeter', 'long meter', 'Four-beat quatrains rhymed in alternation or on the even lines.', { ...I4, rhyme: ['abab', 'xaxa'], stanza: 4, more: true }),
    F('rubaiyat', 'rubaiyat stanza', 'Pentameter quatrains with the third line left open.', { ...I5, rhyme: ['aaxa'], stanza: 4, more: true }),
    F('royal', 'rhyme royal', 'Seven pentameter lines.', { ...I5, rhyme: ['ababbcc'], stanza: 7, more: true }),
    F('ottava', 'ottava rima', 'Eight pentameter lines, closed by a couplet.', { ...I5, rhyme: ['abababcc'], stanza: 8, more: true }),
    F('spenserian', 'Spenserian stanza', 'Eight pentameter lines and a longer ninth.', { meter: 'iambic', feet: [5, 5, 5, 5, 5, 5, 5, 5, 6], rhyme: ['ababbcbcc'], stanza: 9, more: true }),
    F('terza', 'terza rima', 'Tercets that hand their middle rhyme on to the next.', { ...I5, chain: true, stanza: 3, more: true }),
    F('heroic', 'heroic couplets', 'Pentameter lines rhymed in pairs.', { ...I5, rhyme: ['aa'], stanza: 2, loose: true, more: true, prior: .04 }),
    F('tetracouplet', 'four-beat couplets', 'Four-beat lines rhymed in pairs.', { ...I4, rhyme: ['aa'], stanza: 2, loose: true, more: true }),
    F('blank', 'blank verse', 'Steady pentameter without rhyme.', { ...I5, unrhymed: true, rhyme: ['x'], stanza: 1, loose: true, more: true }),
    F('sestina', 'sestina', 'Six end words return in a fixed order through six stanzas, then close in three lines.', { ends: true, lines: 39, breaks: [6, 12, 18, 24, 30, 36] }),
    F('pantoum', 'pantoum', 'Lines 2 and 4 of each quatrain return as lines 1 and 3 of the next.', { pantoum: true, stanza: 4, more: true }),
  ],
  es: [
    F('soneto', 'soneto', 'Dos cuartetos y dos tercetos de endecasílabos.', { syl: [11], rhyme: ['abbaabbacdecde', 'abbaabbacdcdcd', 'abbaabbacdedce', 'abbaabbacdcede', 'abbaabbaccdeed', 'abbaabbacdceed', 'abbaabbaccdccd', 'abbaabbacdecde', 'ababababcdecde', 'ababababccdeed', 'ababababcdcdcd', 'abbacddceefggf', 'abbacddcefgefg', 'abbacddceffegg', 'ababcdcdeefggf', 'ababcdcdefgefg', 'abbacddcefefef', 'ababcdcdefefef'], lines: 14, breaks: [4, 8, 11], prior: .06 }),
    F('sonetoingles', 'soneto inglés', 'Tres serventesios y un pareado final.', { syl: [11], rhyme: ['ababcdcdefefgg'], lines: 14, breaks: [4, 8, 12] }),
    F('sonetoalejandrino', 'soneto alejandrino', 'Catorce alejandrinos en cuartetos y tercetos.', { syl: [14], rhyme: ['abbaabbacdecde', 'abbaabbaccdeed', 'abbaabbacdcdcd', 'abbacddceefggf', 'ababababccdeed', 'ababcdcdeefggf', 'abbacddcefgefg', 'ababcdcdefgefg'], lines: 14, breaks: [4, 8, 11] }),
    F('sonetolibre', 'soneto de rima libre', 'Catorce endecasílabos rimados con un esquema propio.', { syl: [11], own: true, rhyme: ['xxxxxxxxxxxxxx'], lines: 14, loose: true, breaks: [], prior: -.1 }),
    F('romance', 'romance', 'Octosílabos con la misma rima asonante en los versos pares.', { syl: [8], rhyme: ['xa'], assonant: true, same: true, stanza: 4, loose: true, more: true, prior: .05 }),
    F('romancillo', 'romancillo', 'Versos de seis o siete sílabas con asonancia en los pares.', { syl: [[6, 7]], one: true, rhyme: ['xa'], assonant: true, same: true, stanza: 4, loose: true, more: true }),
    F('redondilla', 'redondillas', 'Cuatro octosílabos con rima abrazada.', { syl: [8], rhyme: ['abba'], stanza: 4, more: true }),
    F('cuarteta', 'cuartetas', 'Cuatro octosílabos con rima alterna.', { syl: [8], rhyme: ['abab'], stanza: 4, more: true }),
    F('copla', 'copla', 'Cuatro octosílabos; riman el segundo y el cuarto, a menudo en asonante.', { syl: [8], rhyme: ['xaxa'], assonant: true, stanza: 4, more: true }),
    F('seguidilla', 'seguidilla', 'Versos de 7, 5, 7 y 5 sílabas; riman los cortos.', { syl: [7, 5, 7, 5], rhyme: ['xaxa'], assonant: true, stanza: 4, more: true }),
    F('decima', 'décima espinela', 'Diez octosílabos con rima abbaaccddc.', { syl: [8], rhyme: ['abbaaccddc'], stanza: 10, more: true }),
    F('quintilla', 'quintillas', 'Cinco octosílabos con dos rimas.', { syl: [8], rhyme: ['ababa', 'abbab', 'abaab', 'aabab', 'aabba'], stanza: 5, more: true }),
    F('lira', 'lira', 'Cinco versos de 7, 11, 7, 7 y 11 sílabas.', { syl: [7, 11, 7, 7, 11], rhyme: ['ababb'], stanza: 5, more: true }),
    F('octava', 'octava real', 'Ocho endecasílabos cerrados por un pareado.', { syl: [11], rhyme: ['abababcc'], stanza: 8, more: true }),
    F('cuarteto', 'cuartetos', 'Cuatro endecasílabos con rima abrazada.', { syl: [11], rhyme: ['abba'], stanza: 4, more: true }),
    F('serventesio', 'serventesios', 'Cuatro endecasílabos con rima alterna.', { syl: [11], rhyme: ['abab'], stanza: 4, more: true }),
    F('tercetos', 'tercetos encadenados', 'Endecasílabos en tercetos que se pasan la rima central.', { syl: [11], chain: true, stanza: 3, more: true }),
    F('pareados', 'pareados', 'Versos de la misma medida que riman de dos en dos.', { syl: [[8, 11, 14]], one: true, rhyme: ['aa'], stanza: 2, loose: true, more: true }),
    F('silva', 'silva', 'Endecasílabos y heptasílabos mezclados, con rima libre.', { syl: [[7, 11]], mixed: true, rhyme: ['x'], stanza: 1, loose: true, more: true }),
    F('blanco', 'endecasílabos blancos', 'Endecasílabos sin rima.', { syl: [11], unrhymed: true, rhyme: ['x'], stanza: 1, loose: true, more: true }),
    F('haiku-es', 'haiku', 'Tres versos de 5, 7 y 5 sílabas, sin rima.', { syl: [5, 7, 5], rhyme: ['xxx'], lines: 3, breaks: [] }),
    F('tanka-es', 'tanka', 'Cinco versos de 5, 7, 5, 7 y 7 sílabas, sin rima.', { syl: [5, 7, 5, 7, 7], rhyme: ['xxxxx'], lines: 5, breaks: [3] }),
  ],
};
// How a sentence names each form, then its Wikipedia articles, best first.
const SAID = {
  en: { shakespearean: ["a Shakespearean sonnet", "Sonnet"], petrarchan: ["a Petrarchan sonnet", "Petrarchan sonnet"], spenseriansonnet: ["a Spenserian sonnet", "Spenserian sonnet"], sonnet: ["a sonnet with its own rhymes", "Sonnet"], villanelle: ["a villanelle", "Villanelle"], triolet: ["a triolet", "Triolet"], limerick: ["a limerick", "Limerick (poetry)"], haiku: ["a haiku", "Haiku"], tanka: ["a tanka", "Tanka", "Waka (poetry)"], cinquain: ["an American cinquain", "Cinquain"], ballad: ["ballad stanzas", "Ballad stanza"], memoriam: ["In Memoriam stanzas", "In Memoriam stanza", "Quatrain"], elegiac: ["elegiac stanzas", "Elegiac stanza", "Quatrain"], longmeter: ["long meter", "Long metre"], rubaiyat: ["rubaiyat stanzas", "Ruba'i"], royal: ["rhyme royal", "Rhyme royal"], ottava: ["ottava rima", "Ottava rima"], spenserian: ["Spenserian stanzas", "Spenserian stanza"], terza: ["terza rima", "Terza rima"], heroic: ["heroic couplets", "Heroic couplet", "Couplet"], tetracouplet: ["four-beat couplets", "Couplet"], blank: ["blank verse", "Blank verse"], sestina: ["a sestina", "Sestina"], pantoum: ["a pantoum", "Pantoum"] },
  es: { soneto: ["un soneto", "Soneto"], sonetoingles: ["un soneto inglés", "Soneto inglés", "Soneto"], sonetoalejandrino: ["un soneto alejandrino", "Alejandrino"], sonetolibre: ["un soneto de rima libre", "Soneto"], romance: ["un romance", "Romance (poesía)", "Romance (poema)", "Romancero"], romancillo: ["un romancillo", "Romancillo"], redondilla: ["redondillas", "Redondilla"], cuarteta: ["cuartetas", "Cuarteta"], copla: ["una copla", "Copla"], seguidilla: ["una seguidilla", "Seguidilla (poesía)"], decima: ["una décima", "Décima"], quintilla: ["quintillas", "Quintilla"], lira: ["una lira", "Lira (poesía)"], octava: ["una octava real", "Octava real"], cuarteto: ["cuartetos", "Cuarteto (poesía)"], serventesio: ["serventesios", "Serventesio"], tercetos: ["tercetos encadenados", "Tercetos encadenados", "Terceto encadenado", "Terceto"], pareados: ["pareados", "Pareado"], silva: ["una silva", "Silva (estrofa)"], blanco: ["endecasílabos blancos", "Verso blanco"], "haiku-es": ["un haiku", "Haiku"], "tanka-es": ["un tanka", "Tanka (poesía)", "Tanka"] },
};
// {0} is the form.
const LINES = {
  en: { start: 'This could become {0}.', seems: 'This is reading like {0}.', done: 'This reads like {0}, start to finish.', other: 'This could also become {0}.', left: ['One more line to go.', 'Two more lines to go.', 'Three more lines to go.'] },
  es: { start: 'Esto podría convertirse en {0}.', seems: 'Esto se lee como {0}.', done: 'Esto se lee como {0}, de principio a fin.', other: 'Esto también podría convertirse en {0}.', left: ['Falta un verso.', 'Faltan dos versos.', 'Faltan tres versos.'] },
};
// Coaching for writers who have picked a form, by line of the poem or stanza, counted from 0. About the form, never about words to use.
const NOTES = {
  en: {
    shakespearean: { 8: "Many of these sonnets shift their thought around here.", 12: "The closing couplet often answers, sums up or overturns the rest." },
    petrarchan: { 8: "This is the turn. The last six lines usually answer the first eight." },
    spenseriansonnet: { 12: "The closing couplet is a good place to land the thought." },
    villanelle: { 0: "This whole line returns as lines 6, 12 and 18, so give it some weight.", 2: "This whole line returns as lines 9, 15 and 19.", 18: "Both refrains now stand side by side." },
    triolet: { 0: "This whole line returns as lines 4 and 7.", 1: "This whole line returns as line 8." },
    limerick: { 0: "Limericks often open by introducing someone.", 2: "Two short lines now. Let the pace pick up.", 4: "Back to the long line and the first rhyme, for the punch line." },
    haiku: { 0: "Many haiku start from one thing seen or heard.", 1: "Haiku often set two images side by side. The break between them can fall before or after this line." },
    tanka: { 3: "Many tanka turn here, from the scene to a feeling." },
    cinquain: { 4: "After the longest line, a drop to just two syllables." },
    ballad: { 0: "Ballads tend to tell a story, and to start in the middle of it." },
    memoriam: { 3: "The first rhyme comes home here, after waiting two lines." },
    rubaiyat: { 2: "This line is free to go its own way." },
    royal: { 5: "A couplet closes the stanza." },
    ottava: { 6: "A couplet closes the stanza. It is a favorite spot for a twist." },
    spenserian: { 8: "One beat longer than the others, to slow the stanza down." },
    terza: { 1: "This ending becomes the main rhyme of your next tercet." },
    blank: { 0: "Sentences are free to run past the end of the line." },
    sestina: { 0: "The last words of these first six lines return in every stanza, so choose ones you will want to meet again.", 1: "This last word returns in every stanza.", 2: "This last word returns in every stanza.", 3: "This last word returns in every stanza.", 4: "This last word returns in every stanza.", 5: "This last word returns in every stanza." },
    pantoum: { 1: "This whole line returns to open your next stanza.", 3: "This whole line returns as the third line of your next stanza." },
  },
  es: {
    soneto: { 8: "Aquí empiezan los tercetos. Muchos sonetos dan un giro en este punto.", 13: "El último verso suele cerrar todo el poema." },
    sonetoingles: { 12: "El pareado final suele responder a lo anterior o darle la vuelta." },
    sonetoalejandrino: { 0: "Cada verso se parte en dos mitades de siete sílabas.", 8: "Aquí empiezan los tercetos. Muchos sonetos dan un giro en este punto." },
    romance: { 1: "Las vocales de este final volverán en todos los versos pares." },
    romancillo: { 1: "Las vocales de este final volverán en todos los versos pares." },
    redondilla: { 3: "La primera rima vuelve a casa." },
    copla: { 0: "Este verso queda suelto: no tiene que rimar." },
    seguidilla: { 0: "Este verso queda suelto: no tiene que rimar." },
    decima: { 3: "Es buen sitio para una pausa: la décima suele respirar tras el cuarto verso.", 9: "El último verso remata la décima." },
    octava: { 6: "Un pareado cierra la octava. Buen sitio para una sorpresa." },
    tercetos: { 1: "Este final será la rima principal del terceto siguiente." },
    silva: { 0: "Mezcla versos de siete y de once, y rima donde quieras." },
    blanco: { 0: "Sin rima, la frase puede seguir más allá del final del verso." },
    "haiku-es": { 0: "Muchos haikus parten de algo visto u oído.", 1: "El haiku suele poner dos imágenes juntas. El corte puede caer antes o después de este verso." },
    "tanka-es": { 3: "Muchos tankas giran aquí, de la escena al sentimiento." },
  },
};
for (const l of ['en', 'es']) for (const f of FORMS[l]) { [f.said, ...f.wiki] = SAID[l][f.id]; f.notes = NOTES[l][f.id] || {}; }
/** One line about form f, no surer than the evidence. x comes from tone(). */
export function say(lang, f, x) {
  const L = LINES[lang], k = { nearly: 'seems', near: 'start' }[x.is] || x.is; return L[k].replace('{0}', f.said) + (x.left ? ' ' + L.left[x.left - 1] : '');
}
/** The coach's note on line i of form f, if it has one. A stanza form repeats its notes, except the opening one. */
export const note = (f, i) => f.lines ? f.notes[i] || '' : i && !(i % f.stanza) && !f.pantoum && f.id !== 'limerick' ? '' : f.notes[i % f.stanza] || (f.stanza < 3 ? f.notes[i] || '' : '');
const SONNETS = { en: ['shakespearean', 'petrarchan', 'spenseriansonnet', 'sonnet'], es: ['soneto', 'sonetoingles', 'sonetoalejandrino', 'sonetolibre'] };
/** Forms close enough to stand in when nobody wrote the one asked for: one kind of sonnet for another. */
export const kin = (lang, id) => SONNETS[lang].includes(id) ? SONNETS[lang].filter(x => x !== id) : [];
/** The lines of another poem in form f, N lines long, that match line i of a draft: {from, to, at}, counted from 0. */
export function passage(f, i, N) {
  if (f.lines) { if (i >= N) return null; const b = [0, ...spaces(f), f.lines].sort((x, y) => x - y), k = b.findLastIndex(x => x <= i); return { from: b[k], to: Math.min(N, b[k + 1] ?? N), at: i }; }
  const size = f.stanza < 3 ? 4 : f.stanza, block = Math.floor(i / size), last = Math.max(0, Math.floor(N / size) - 1), at = Math.min(block, last) * size + i % size; if (at >= N) return null;
  let from = at - i % size, to = Math.min(N, from + size); if (size > 5) { from = Math.max(from, Math.min(at - 1, to - 4)); to = Math.min(to, from + 4); } return { from, to, at };
}
/** The beats a line of this length usually has: 'wswswswsws'. Empty when only syllables count. */
export const beatsFor = w => w.feet ? (w.meter === 'iambic' ? 'ws' : 'wws').repeat(w.feet) : '';
export const formById = (lang, id) => FORMS[lang].find(f => f.id === id) || null;

/** The rule for every line up to n: {r: rhyme label or null, again: line it repeats, end: line whose last word returns}. */
const SEST = [6, 1, 5, 2, 4, 3];
export function plan(f, n, variant = 0) {
  const out = []; n = f.lines || Math.ceil(Math.max(n, 1) / f.stanza) * f.stanza;
  if (f.ends) { let o = [0, 1, 2, 3, 4, 5]; for (let s = 0; s < 6; s++) { for (let i = 0; i < 6; i++) out.push({ r: null, end: s ? o[i] : undefined }); o = SEST.map(k => o[k - 1]); } for (let i = 0; i < 3; i++) out.push({ r: null }); return out; }
  if (f.pantoum) { for (let i = 0; i < n; i++) { const s = Math.floor(i / 4), k = i % 4; out.push(s && k === 0 ? { r: `${s - 1}b`, again: i - 3 } : s && k === 2 ? { r: `${s - 1}b`, again: i - 3 } : { r: `${s}${k % 2 ? 'b' : 'a'}` }); } return out; }
  if (f.chain) { for (let i = 0; i < n; i++) { const s = Math.floor(i / 3); out.push({ r: String(i % 3 === 1 ? s + 1 : s) }); } return out; }
  const p = f.rhyme[variant], first = {};
  for (let i = 0; i < n; i++) { const c = p[i % p.length], s = f.lines || f.same ? 0 : Math.floor(i / p.length); if (c === 'x') { out.push({ r: null }); continue; }
    if (/[A-Z]/.test(c)) { const again = first[c]; first[c] ??= i; out.push({ r: f.refrainRhyme === 'a' ? 'a' : c.toLowerCase(), again }); } else out.push({ r: s + c === '0' + c ? c : s + c }); }
  return out;
}
/** Where a fixed form is usually spaced; a sonnet's last six lines split 3 and 3, or 4 and 2 before a couplet. */
export const spaces = (f, v = 0) => { const p = f.rhyme?.[v] || '', b = f.breaks || []; return b.includes(11) && b.includes(12) ? b.filter(i => i !== (p.at(-1) === p.at(-2) ? 11 : 12)) : b; };
/** The pattern as readers write it: 'ABAB CDCD EFEF GG'. */
export function pattern(f, variant = 0) {
  if (f.ends || f.pantoum) return ''; if (f.chain) return 'aba bcb cdc'; if (f.id === 'villanelle') return 'A1bA2 abA1 abA2 abA1 abA2 abA1A2'; const p = f.rhyme[variant]; if (/^x+$/.test(p)) return ''; if (f.same) return 'xaxa'; if (f.stanza === 2) return 'aa bb cc';
  return f.lines ? [...p].map((c, i) => (i && spaces(f, variant).includes(i) ? ' ' : '') + c).join('') : p;
}
const at = (a, i) => a[i % a.length];
/** Length asked of line i: {feet, meter} or {syl: [choices]}. */
export const wants = (f, i) => f.syl ? { syl: [at(f.syl, i)].flat() } : f.feet ? { meter: f.meter, feet: at(f.feet, i) } : {};

/** What the forms are compared with. lines: text of each written line; gaps: indexes of lines that follow a blank line. */
export function measure(text, lang, lex, table) {
  const lines = [], gaps = []; let blank = false; for (const l of text.split('\n')) { if (!tokenise(l).length) { if (lines.length) blank = true; continue; } if (blank) gaps.push(lines.length); blank = false; lines.push(l); }
  const ends = lines.map(l => tokenise(l).at(-1).w), same = lines.map(flat), memo = new Map(), once = (k, f) => { if (!memo.has(k)) memo.set(k, f()); return memo.get(k); };
  const counts = lines.map(l => lang === 'es' ? null : tokenise(l).reduce((a, t) => { const p = lex.patterns(t.w), n = p.map(x => x.s.length); return [a[0] + Math.min(...n), a[1] + Math.max(...n), a[2] + n[0]]; }, [0, 0, 0]));
  return { lines, gaps, ends, lang, same, counts,
    /** Syllables in line i, read plainly. */
    count: i => lang === 'es' ? es.scanLine(lines[i], lex).count : counts[i][2],
    /** 0 to 1: how well line i keeps the length asked. */
    fit(i, w) {
      if (w.syl) return Math.max(...w.syl.map(k => once(`${i}s${k}`, () => {
        if (lang === 'es') { const r = es.scanLine(lines[i], lex, k); return r.count === k ? Math.max(.4, 1 - r.cost * .22) : Math.abs(r.count - k) === 1 ? .2 : 0; }
        const [lo, hi, n] = counts[i]; return n === k ? 1 : k >= lo && k <= hi ? .8 : Math.abs(n - k) === 1 ? .2 : 0; })));
      if (w.feet) return once(`${i}${w.meter}${w.feet}`, () => {
        const sisters = w.meter === 'iambic' ? ['iambic'] : ['anapestic', 'dactylic']; let c = 9, n = 1; for (const m of sisters) { const r = scanLine(lines[i], lex, { metres: [m], feet: w.feet, limit: 1 }).readings[0]; if (r) { const x = (r.cost - (m === 'anapestic' ? .5 : m === 'dactylic' ? 1.5 : 0)) / r.beats.length; if (x < c) { c = x; n = r.beats.length; } } }
        return n < 1 || c === 9 ? 0 : Math.max(0, Math.min(1, 1.35 - c * 2.6)); });
      return 1;
    },
    /** 1 full rhyme, about .5 a near one, 0 none. */
    rhyme(i, j, loose) { return once(`${Math.min(i, j)}r${Math.max(i, j)}${loose ? 'l' : ''}`, () => {
      const a = ends[i], b = ends[j]; if (a === b) return .9;
      if (lang === 'es') { const x = es.rhymeKey(a), y = es.rhymeKey(b); if (!x || !y) return 0; return x.loose === y.loose ? 1 : x.vowels === y.vowels ? (loose ? 1 : .45) : 0; }
      const s = rhymes(b, a, table); return s >= .8 ? 1 : scheme([a, b], table, .8, true) === 'aa' ? 1 : a.length > 3 && b.length > 3 && a.slice(-3) === b.slice(-3) ? Math.max(s, .5) : s; }); },   // brain and again rhyme for the eye
  };
}

const FITS = [3, 4, 5, 6].map(feet => ({ meter: 'iambic', feet })).concat([2, 3, 4].map(feet => ({ meter: 'anapestic', feet })));
/**
 * The draft as numbers only, for a correction a writer chooses to share. No words.
 * In English a sixth item says how well the line fits each length in FITS, 0 to 9.
 * Per line: syllables, beats ('ws'), then three numbers that say which earlier line it rhymes with, ends on the same word as, or repeats (its own number if none).
 */
export function shapeOfDraft(m, beats) {
  const first = (i, f) => { for (let j = Math.max(0, i - 40); j < i; j++) if (f(i, j)) return j; return i; };
  return { gaps: m.gaps.filter(g => g < 60), lines: m.lines.slice(0, 60).map((_, i) => [m.count(i), beats[i] || '', first(i, (a, b) => a - b < 9 && m.rhyme(a, b, m.lang === 'es') >= .8), first(i, (a, b) => m.ends[a] === m.ends[b]), first(i, (a, b) => m.same[a] === m.same[b]), ...(m.lang === 'en' ? [FITS.map(w => Math.round(m.fit(i, w) * 9)).join('')] : [])]) };
}
/** Rebuilds enough of measure() from a shape to run the form rules on it. Line lengths are judged from the beats, so it is close to the live reading, not equal to it. */
export function fromShape(s, lang) {
  const L = s.lines, root = (i, k) => { let j = i, n = 0; while (L[j][k] !== j && n++ < 60) j = L[j][k]; return j; };
  return { lang, gaps: s.gaps, lines: L, ends: L.map((_, i) => 'e' + root(i, 3)), same: L.map((_, i) => 'l' + root(i, 4)), count: i => L[i][0],
    fit(i, w) { const [n, b] = L[i]; if (w.syl) return Math.max(...w.syl.map(k => n === k ? 1 : Math.abs(n - k) === 1 ? .2 : 0)); if (!w.feet) return 1; const q = FITS.findIndex(x => x.meter === w.meter && x.feet === w.feet); if (L[i][5]?.[q]) return +L[i][5][q] / 9;
      const unit = w.meter === 'iambic' ? 2 : 3, t = beatsFor(w), strong = [...b].filter(c => c === 's').length; if (Math.abs(n - t.length) > (unit === 2 ? 2 : w.feet)) return 0;
      if (unit === 3) return strong === w.feet ? 1 : .3; let best = 0; for (const o of [0, 1]) { let k = 0; for (let j = 0; j < t.length; j++) k += t[j] === b[j - o]; best = Math.max(best, k / t.length); } return Math.max(0, best * 1.4 - .4) * (Math.abs(strong - w.feet) <= 1 ? 1 : .4); },
    rhyme: (i, j) => root(i, 3) === root(j, 3) ? .9 : root(i, 2) === root(j, 2) ? 1 : 0 };
}
/** Compares a measured draft with one form. */
export function against(f, m, n = m.lines.length) {
  if (!n || (f.lines && n > f.lines)) return null;
  let best = null; for (let v = 0; v < (f.rhyme?.length || 1); v++) { const r = one(f, m, n, v); if (!best || r.score > best.score + 1e-6) best = r; } return best;
}
function one(f, m, n, variant) {
  const P = plan(f, n + 1, variant), off = [], fits = []; let hit = 0, due = 0, clash = 0, pairs = 0, back = 0, backs = 0;
  let form = f; if (f.one) { const k = f.syl[0].map(x => [x, Array.from({ length: n }, (_, i) => m.fit(i, { syl: [x] })).reduce((a, b) => a + b, 0)]).sort((a, b) => b[1] - a[1])[0][0]; form = { ...f, syl: [k] }; }
  for (let i = 0; i < n; i++) {
    const s = m.fit(i, wants(form, i)); fits.push(s); if (s < (f.feet ? .25 : .45)) off.push({ line: i, kind: 'length' });
    const p = P[i];
    if (p.again !== undefined) { backs++; const ok = m.same[i] === m.same[p.again] || near(m.same[i], m.same[p.again]); back += ok; if (!ok) off.push({ line: i, kind: 'again', with: p.again }); continue; }
    if (p.end !== undefined) { backs++; const ok = m.ends[i] === m.ends[p.end]; back += ok; if (!ok) off.push({ line: i, kind: 'end', with: p.end }); continue; }
    if (p.r !== null) { let j = i - 1; while (j >= 0 && P[j].r !== p.r) j--; if (j >= 0) { due++; const s = Math.max(m.rhyme(i, j, f.assonant), f.same ? 0 : j > 0 ? (() => { let k = j - 1; while (k >= 0 && P[k].r !== p.r) k--; return k >= 0 ? m.rhyme(i, k, f.assonant) : 0; })() : 0); hit += s; if (s < .45) off.push({ line: i, kind: 'rhyme', with: j }); } }
    // full rhymes the pattern does not ask for
    for (let j = Math.max(0, i - 4); j < i; j++) if (P[j].r !== p.r || p.r === null) { pairs++; if (m.rhyme(i, j) >= .8) clash += p.r === null && P[j].r === null ? f.own ? 0 : f.unrhymed || /^x+$/.test(f.rhyme?.[0] || '') ? 1 : 0 : f.assonant ? .4 : 1; }
  }
  const mean = fits.reduce((a, b) => a + b, 0) / n, good = fits.filter(x => x >= .45).length / n, rh = due ? hit / due : 1, bk = backs ? back / backs : 1;
  const stop = i => f.loose || (f.lines ? f.breaks.includes(i) : i % f.stanza === 0), br = m.gaps.length ? m.gaps.filter(i => i < n && stop(i)).length / Math.max(1, m.gaps.filter(i => i < n).length) : 1;
  const score = (.45 * (mean + good) / 2 + .55 * (due + backs ? (hit + 2 * back) / (due + 2 * backs) : .75)) * (.6 + .4 * br) * Math.max(.4, 1 - (f.unrhymed ? 1.6 : 1.1) * clash / n) * (good < .5 ? .5 : 1);
  return { f: form, id: f.id, variant, score, n, plan: P, off, length: good, rhyme: rh, due, hit, back, backs, breaks: br, clash, whole: f.lines ? n === f.lines : n % f.stanza === 0 };
}
const near = (a, b) => { const x = a.split(' '), y = b.split(' '); return x.length > 2 && y.length > 2 && x.at(-1) === y.at(-1) && x.filter(w => y.includes(w)).length / Math.max(x.length, y.length) >= .6; };

/** Enough to go on? Each kind of form needs its own sign before it is named. */
function enough(r, m) {
  const f = r.f, n = r.n; if (r.length < .7 || r.breaks < .5) return false;
  if (f.ends) return r.backs >= 3 && r.back / r.backs >= .8;
  if (f.pantoum || f.refrainRhyme) return r.back >= 1 && r.back / r.backs >= .7 && r.rhyme >= .6;
  if (f.own) return n >= 12 && r.length >= .8 && m.ends.slice(0, n).filter((_, i) => m.ends.slice(0, n).some((_, j) => j !== i && m.ends[i] !== m.ends[j] && Math.abs(i - j) < 9 && m.rhyme(i, j) >= .8)).length / n >= .6;
  if (f.syl && /^x+$/.test(f.rhyme?.[0] || '') && f.lines) return (r.whole ? r.length === 1 : r.length === 1 && n >= 2) && r.clash === 0;
  if (f.unrhymed) return n >= 6 && r.clash / n < .15 && r.length >= .8;
  if (f.mixed) { const k = i => m.fit(i, { syl: [7] }) > m.fit(i, { syl: [11] }), s = Array.from({ length: n }, (_, i) => k(i)).filter(Boolean).length / n; return n >= 6 && r.length > .85 && s > .15 && s < .85; }
  const need = f.id === 'heroic' || f.id === 'tetracouplet' || f.id === 'pareados' ? n < 4 ? 1 : 1.5 : 1; return r.hit >= need && r.rhyme >= .7;
}
/**
 * Forms the draft could be or become, likeliest first. The last line may still be half written, so it is allowed to miss.
 * Each: {id, f, variant, score, n, plan, off, whole, open: the last line is still in progress}
 */
export function suggest(m, { limit = 3 } = {}) {
  const N = m.lines.length, out = []; if (N < 2) return out;
  for (const f of FORMS[m.lang]) {
    let r = against(f, m); if (r && !enough(r, m)) r = null;
    if (!r && N > 2 && !(f.lines && N > f.lines)) { const q = against(f, m, N - 1); if (q && enough(q, m) && !q.whole) r = { ...q, open: true, score: q.score - .08 }; }
    if (r && r.score > (f.own ? .5 : .6)) out.push({ ...r, score: r.score + (f.prior || 0) + (r.whole && f.lines ? .15 : 0) + (r.back ? .1 : 0) });
  }
  if (out.some(r => r.f.lines === 14 && !r.f.own)) out.splice(0, out.length, ...out.filter(r => !r.f.own));
  out.sort((a, b) => b.score - a.score); return out.filter(r => r.score > out[0].score - .22).slice(0, limit);
}
/** Is the whole form there? One limerick, lira or décima is a poem by itself. */
export const finished = r => r.whole && !!(r.f.lines || ['limerick', 'lira', 'decima'].includes(r.id) && r.n === r.f.stanza);
/** How sure to sound about suggestion r: 'done', 'nearly' or 'near' (with how many lines are left), 'seems' or 'start'. */
export function tone(r, all) {
  const f = r.f, others = all.filter(x => x !== r), lead = others.length ? r.score - Math.max(...others.map(x => x.score)) : 1;
  if (finished(r)) return { is: 'done' };
  const left = f.lines ? f.lines - r.n : f.id === 'limerick' && r.n < 5 ? 5 - r.n : 0;
  if (lead < 0) return { is: 'other' };
  if (left && left <= 3 && (r.n / (r.n + left) >= .6) && !r.open) return { is: lead >= .09 ? 'nearly' : 'near', left };
  return { is: (lead >= .09 && (r.n > 3 || f.id === 'limerick')) || r.n >= 8 ? 'seems' : 'start' };
}
/** What the form asks of the next line (index i): its length, and the line it rhymes with or repeats. */
export function next(r, i) {
  const f = r.f; if (f.lines && i >= f.lines) return null; const P = plan(f, i + 1, r.variant), p = P[i]; if (!p) return null; let j = -1; if (p.r !== null && p.again === undefined) { j = i - 1; while (j >= 0 && P[j].r !== p.r) j--; }
  return { line: i, ...wants(f, i), again: p.again, end: p.end, with: j >= 0 ? j : undefined, fresh: p.r !== null && j < 0 && p.again === undefined && P.slice(i + 1).some(x => x.r === p.r), free: p.r === null && p.end === undefined };
}
