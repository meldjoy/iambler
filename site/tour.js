// SPDX-License-Identifier: AGPL-3.0-or-later
// A short walk through the page. It opens only when asked for, changes nothing in the poem, and closes with Escape.
const $ = id => document.getElementById(id);
/** Each stop: what to light up (first one found that is on the page), a title and a sentence or two. */
const STOPS = [
  { at: () => rows(0, 2), title: 'Hear the beat', text: 'Write here. A bar over a syllable is a strong beat, a dot is a light one. If you hear a word another way, tap its mark to flip it.' },
  { at: () => rows(0, 5, 26, 62), title: 'Read the margins', text: 'Line numbers are on the left. On the right are the syllables in each line, and a letter for lines that rhyme with each other.' },
  { at: () => [$('aim')?.closest('p')], title: 'Name your form, or don’t', text: 'Leave this on “whatever comes” to write freely. Pick a sonnet, a haiku or any other form, and Iambler will coach you toward it line by line.' },
  { at: () => [$('forms')], title: 'See what it is becoming', text: 'As your lines take shape, forms they could become appear here. When you are being coached, press any note to go straight to that line.' },
  { at: () => [$('word')], title: 'Look into a word', text: 'Put your cursor in a word to see its stress, synonyms and rhymes. They come from dictionaries, and nothing goes into your poem unless you press it.' },
  { at: () => [$('go')?.closest('.row')], title: 'Find your poets', text: 'With three lines or more, walk back through time to poets whose lines move the way yours do. Keep the ones you like, and lines of theirs can join your coaching.' },
  { at: () => [$('open'), $('new')], title: 'Your poems stay with you', text: 'Poems are saved in this browser, on this device. Open “Your poems” to go back to one or to download a backup.' },
];
function rows(a, b, left = 6, right = 6) { const L = [...document.querySelectorAll('#front>div')].filter(d => d.querySelector('i')).slice(a, b); return L.length ? Object.assign(L, { left, right }) : [$('sheet')]; }

export function tour(t, el) {
  let i = 0; const before = document.activeElement, hole = el('div', { className: 'hole' }), h = el('h2', { id: 'tourh', tabIndex: -1 }), p = el('p', { id: 'tourp' }), n = el('span', { className: 'key' }),
    back = el('button', { tx: 'Back', onclick: () => go(i - 1) }), next = el('button', { className: 'on', onclick: () => i === STOPS.length - 1 ? d.close() : go(i + 1) }), end = el('button', { className: 'quiet', tx: 'End tour', onclick: () => d.close() }),
    card = el('div', { className: 'card' }, h, p, el('div', { className: 'row' }, n, end, back, next)), d = el('dialog', { id: 'tour', aria: { labelledby: 'tourh', describedby: 'tourp' } }, hole, card);
  function place() {
    const E = STOPS[i].at().filter(x => x && x.getClientRects().length), R = E.map(x => x.getBoundingClientRect()), W = innerWidth, H = innerHeight, pad = 6; if (!R.length) { hole.style.cssText = 'left:50%;top:50%;width:0;height:0'; card.style.cssText = `left:${(W - card.offsetWidth) / 2}px;top:${(H - card.offsetHeight) / 2}px`; return; }
    const A = STOPS[i].at(), l = Math.max(4, Math.min(...R.map(r => r.left)) - (A.left ?? pad)), r = Math.min(W - 4, Math.max(...R.map(r => r.right)) + (A.right ?? pad)), top = Math.max(4, Math.min(...R.map(r => r.top)) - pad), b = Math.min(H - 4, Math.max(...R.map(r => r.bottom)) + pad), cw = card.offsetWidth, ch = card.offsetHeight;
    Object.assign(hole.style, { left: l + 'px', top: top + 'px', width: Math.max(0, r - l) + 'px', height: Math.max(0, b - top) + 'px' });
    const y = b + 12 + ch < H ? b + 12 : top - 12 - ch > 0 ? top - 12 - ch : H - ch - 12; Object.assign(card.style, { left: Math.max(12, Math.min(W - cw - 12, l)) + 'px', top: Math.max(12, y) + 'px' });
  }
  function go(k) {
    i = Math.max(0, Math.min(STOPS.length - 1, k)); const s = STOPS[i]; h.textContent = t(s.title); p.textContent = t(s.text); n.textContent = t('{0} of {1}', i + 1, STOPS.length); back.hidden = !i; end.hidden = i === STOPS.length - 1; next.textContent = t(i === STOPS.length - 1 ? 'Start writing' : 'Next');
    const f = s.at().find(x => x); f?.scrollIntoView({ block: innerWidth < 861 ? 'start' : 'nearest' }); if (innerWidth < 861) scrollBy(0, -70); place(); h.focus({ preventScroll: true });
  }
  const move = () => place(); d.addEventListener('keydown', e => { if (e.key === 'ArrowRight' && i < STOPS.length - 1) go(i + 1); else if (e.key === 'ArrowLeft' && i) go(i - 1); });
  d.addEventListener('close', () => { removeEventListener('resize', move); removeEventListener('scroll', move, true); const last = i === STOPS.length - 1; d.remove(); if (last) { $('text').scrollIntoView({ block: 'nearest' }); $('text').focus({ preventScroll: true }); } else before?.focus?.({ preventScroll: true }); });
  document.body.append(d); d.showModal(); addEventListener('resize', move); addEventListener('scroll', move, true); go(0);
}
