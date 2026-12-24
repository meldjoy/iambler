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
// What Iambler says once a form is clear. One line per form, about its own shape; never a suggestion for the poem's words.
const CHEER = {
  en: {
    shakespearean: "Quatrains, alternating rhymes, five steady beats. This is heading for a Shakespearean sonnet.",
    petrarchan: "Your rhymes are folding inward, the way a Petrarchan sonnet opens.",
    spenseriansonnet: "Each quatrain is handing a rhyme to the next. That is how a Spenserian sonnet links up.",
    sonnet: "It has the size of a sonnet, with a rhyme pattern all your own.",
    villanelle: "Your lines are starting to come back around. Is a villanelle in the making?",
    triolet: "That first line has returned already. A triolet likes to do that.",
    limerick: "Hear that gallop? You seem to be writing a limerick!",
    haiku: "Five, then seven. A haiku may be taking shape.",
    tanka: "Past the haiku and still counting. This looks like a tanka.",
    cinquain: "Each line is a little longer than the last. An American cinquain grows just like that.",
    ballad: "Four beats, then three. You could sing this: it moves in ballad stanzas.",
    memoriam: "An outer rhyme is holding an inner one. These are In Memoriam stanzas.",
    elegiac: "Long, even lines with crossing rhymes. You are in elegiac stanzas.",
    longmeter: "Four beats a line, over and over, like a hymn. This is long meter.",
    rubaiyat: "Three lines agree and one goes its own way. That is a rubaiyat stanza.",
    royal: "Alternating rhymes, with a pair to close each seven lines. This has the shape of rhyme royal.",
    ottava: "Three rounds of alternating rhyme, then a couplet to land on. This is ottava rima.",
    spenserian: "Eight even lines, then a longer one to finish. You are building Spenserian stanzas.",
    terza: "Each tercet leaves a rhyme for the next to pick up. This is terza rima.",
    heroic: "Five beats, and the rhymes arrive in pairs. You are writing heroic couplets.",
    tetracouplet: "Quick lines, rhymes side by side. You have four-beat couplets going.",
    blank: "No rhyme, but the beat is steady as walking. This is blank verse.",
    sestina: "The same six words keep finding their way back. You may be deep in a sestina.",
    pantoum: "Lines from one stanza are turning up in the next. A pantoum is weaving itself.",
  },
  es: {
    soneto: "Endecasílabos y rimas que se responden: esto va camino de ser un soneto.",
    sonetoingles: "Rimas alternas, cuarteto tras cuarteto: suena a soneto inglés.",
    sonetoalejandrino: "Versos largos, partidos en dos: aquí asoma un soneto alejandrino.",
    sonetolibre: "Tiene el tamaño de un soneto y una rima muy tuya.",
    romance: "Ocho sílabas y el mismo eco en los versos pares: esto camina como un romance.",
    romancillo: "Versos breves con un eco que vuelve: tienes entre manos un romancillo.",
    redondilla: "La primera rima abraza a la segunda: son redondillas.",
    cuarteta: "Las rimas se turnan, ligeras: estás escribiendo cuartetas.",
    copla: "Cuatro versos que se podrían cantar: aquí hay una copla.",
    seguidilla: "Siete, cinco, siete, cinco: ese vaivén es de seguidilla.",
    decima: "Las rimas se abren y se cierran como en una décima. ¿Llegarás a diez versos?",
    quintilla: "Cinco versos y solo dos rimas: van saliendo quintillas.",
    lira: "Versos cortos y largos que se dan la mano: parece una lira.",
    octava: "Tres vueltas de rimas alternas y un pareado para cerrar: es una octava real.",
    cuarteto: "Endecasílabos con la rima abrazada: son cuartetos.",
    serventesio: "Endecasílabos que alternan sus rimas: son serventesios.",
    tercetos: "Cada terceto le deja una rima al siguiente: los estás encadenando.",
    pareados: "Las rimas llegan de dos en dos: estás escribiendo pareados.",
    silva: "Onces y sietes mezclados a tu aire: esto se mueve como una silva.",
    blanco: "Sin rima, pero con un pulso firme: son endecasílabos blancos.",
    "haiku-es": "Cinco, siete... Puede que venga un haiku.",
    "tanka-es": "Más allá del haiku, y sigues contando: parece un tanka.",
  },
};
// {0} is the form. One of each set is used, chosen by the form, so the sentence holds still while someone types.
const LINES = {
  en: {
    start: ['This could be the start of {0}.', 'There is a hint of {0} here.', 'Keep going and this might turn into {0}.', 'So far, this could grow into {0}.'],
    left: [['One more line to go.', 'Just one line left.', 'One line from the end.'], ['Two more lines to go.', 'Only two lines left.', 'Two lines from the end.'], ['Three more lines to go.', 'Only three lines left.', 'Three lines from the end.']],
    done: ['You have written {0}!', 'There it is: {0}, start to finish.', 'That is {0}, complete!', 'Look at that. You wrote {0}.'],
    other: ['It could also become {0}.', 'Or it might turn into {0}.', 'It leaves room for {0}, too.'],
  },
  es: {
    start: ['Esto podría convertirse en {0}.', 'Aquí se adivina algo: tal vez {0}.', 'Si sigues, quizá te salga esto: {0}.', 'Por ahora, apunta a {0}.'],
    left: [['Falta un verso.', 'Solo queda un verso.', 'Estás a un verso del final.'], ['Faltan dos versos.', 'Solo quedan dos versos.', 'Estás a dos versos del final.'], ['Faltan tres versos.', 'Solo quedan tres versos.', 'Estás a tres versos del final.']],
    done: ['¡Has escrito {0}!', 'Ahí está: {0}, de principio a fin.', '¡Listo! Te ha salido {0}.', 'Mira lo que has hecho: {0}.'],
    other: ['También podría acabar en {0}.', 'O quizá se convierta en {0}.', 'También hay sitio para {0}.'],
  },
};
for (const l of ['en', 'es']) for (const f of FORMS[l]) { [f.said, ...f.wiki] = SAID[l][f.id]; f.cheer = CHEER[l][f.id]; }
/** One friendly line about form f, no surer than the evidence. x comes from tone(). */
export function say(lang, f, x) {
  const L = LINES[lang], i = FORMS[lang].findIndex(g => g.id === f.id), pick = a => a[i % a.length].replace('{0}', f.said);
  return x.is === 'done' ? pick(L.done) : x.is === 'seems' ? f.cheer : x.is === 'nearly' ? `${f.cheer} ${pick(L.left[x.left - 1])}` : x.is === 'near' ? `${pick(L.start)} ${pick(L.left[x.left - 1])}` : x.is === 'other' ? pick(L.other) : pick(L.start);
}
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
/** How sure to sound about suggestion r: 'done', 'nearly' or 'near' (with how many lines are left), 'seems' or 'start'. */
export function tone(r, all) {
  const f = r.f, others = all.filter(x => x !== r), lead = others.length ? r.score - Math.max(...others.map(x => x.score)) : 1;
  const alone = ['limerick', 'lira', 'decima'].includes(f.id);   // one stanza of these is a poem
  if (r.whole && (f.lines || alone && r.n === f.stanza)) return { is: 'done' };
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
