/* Live product list under an item name while typing */
import { esc, num, money } from './util.js';
import { img } from './photo.js';
import { search, mark } from './products.js';

export function suggest(box, pool, onPick) {
  let el = null, input = null, hits = [], at = -1;
  const close = () => { el?.remove(); el = null; hits = []; at = -1; if (input) { input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); } };
  const paint = () => { [...el.children].forEach((c, n) => c.setAttribute('aria-selected', n === at)); if (at >= 0) { el.children[at].scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', 'sg' + at); } };
  const open = (t) => {
    input = t; hits = t.value.trim() ? search(pool(), t.value).slice(0, 60) : []; at = -1; if (!hits.length) return close();
    if (!el || el.parentNode !== t.closest('.it')) { el?.remove(); el = document.createElement('div'); el.className = 'sug'; el.id = 'sug'; el.setAttribute('role', 'listbox'); t.closest('.it').append(el); }
    el.innerHTML = hits.map((p, n) => `<div role="option" id="sg${n}" data-n="${n}"><span class="ph">${img(p.img)}</span><span><b>${mark(p.desc, t.value)}</b><small>${[p.code && mark(p.code, t.value), !p.listed && 'from a past quotation'].filter(Boolean).join(', ')}</small></span><em>${num(p.rate) ? `₹${money(num(p.rate), 0)}/${esc(p.unit)}` : ''}</em></div>`).join('');
    el.scrollTop = 0; t.setAttribute('aria-expanded', 'true'); paint();
  };
  const choose = (n) => { const p = hits[n], line = +input.dataset.i; close(); if (p) onPick(line, p); };
  const name = (t) => t.dataset?.f === 'desc';
  box.addEventListener('input', (e) => { if (name(e.target)) open(e.target); });
  box.addEventListener('focusout', (e) => { if (name(e.target)) close(); });
  box.addEventListener('pointerdown', (e) => { if (e.target.closest('.sug') && e.pointerType === 'mouse') e.preventDefault(); });
  box.addEventListener('mousedown', (e) => { if (e.target.closest('.sug')) e.preventDefault(); });
  box.addEventListener('click', (e) => { const o = e.target.closest('.sug [data-n]'); if (o) { e.stopPropagation(); choose(+o.dataset.n); } }, true);
  box.addEventListener('keydown', (e) => {
    if (!el || !name(e.target)) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); at = (at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + hits.length) % hits.length; paint(); }
    else if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); choose(Math.max(at, 0)); }
    else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
}
