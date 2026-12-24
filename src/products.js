/* Every product known to the app (price list + past quotations), and the Products tab built on it */
import { $, esc, num, money, rs, nice } from './util.js';
import { S, stages } from './store.js';
import { DELIVERED, LOST, FIRST } from './calc.js';
import { img } from './photo.js';
import { pill } from './track.js';

const low = (s) => String(s ?? '').trim().toLowerCase();

/* A product is known by its QR code when it has one, otherwise by its name */
export function catalog() {
  const all = new Map(), codeOf = new Map();
  for (const i of S.items) {
    if (!i.desc) continue; const key = low(i.code) ? 'c:' + low(i.code) : 'd:' + low(i.desc);
    if (!codeOf.has(low(i.desc))) codeOf.set(low(i.desc), key);
    all.set(key, { key, desc: i.desc, code: i.code || '', hsn: i.hsn, unit: i.unit, rate: i.rate, gst: i.gst, img: i.img || '', listed: true, uses: [] });
  }
  for (const r of S.quotes) for (const l of r.data.items) { /* newest quotation first */
    if (!low(l.desc)) continue;
    let key = low(l.code) ? 'c:' + low(l.code) : codeOf.get(low(l.desc)) || 'd:' + low(l.desc);
    let p = all.get(key);
    if (!p) { p = { key, desc: l.desc, code: l.code || '', hsn: l.hsn, unit: l.unit, rate: l.rate, gst: l.gst, img: l.img || '', listed: false, uses: [] }; all.set(key, p); if (!codeOf.has(low(l.desc))) codeOf.set(low(l.desc), key); }
    if (!p.img && l.img) p.img = l.img;
    p.uses.push({ row: r, qty: num(l.qty), unit: l.unit, rate: num(l.rate), disc: num(l.disc) });
  }
  return [...all.values()];
}

/* Every typed word must appear. Names that start with it come first, then words that start with it, then anywhere. */
export function search(list, text) {
  const q = low(text), words = q.split(/\s+/).filter(Boolean); if (!words.length) return list;
  const out = [];
  for (const p of list) {
    const name = low(p.desc), hay = name + ' ' + low(p.code); if (!words.every((w) => hay.includes(w))) continue;
    out.push([name.startsWith(q) || low(p.code).startsWith(q) ? 0 : words.every((w) => hay.split(/[^\p{L}\p{N}]+/u).some((t) => t.startsWith(w))) ? 1 : 2, p]);
  }
  return out.sort((a, b) => a[0] - b[0] || b[1].uses.length - a[1].uses.length || a[1].desc.localeCompare(b[1].desc)).map((x) => x[1]);
}
export const mark = (text, q) => {
  const w = low(q).split(/\s+/).filter(Boolean).sort((a, b) => b.length - a.length).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); if (!w.length) return esc(text);
  return String(text).split(new RegExp(`(${w.join('|')})`, 'gi')).map((t, i) => (i % 2 ? `<mark>${esc(t)}</mark>` : esc(t))).join('');
};

const qty = (uses) => { const m = new Map(); uses.forEach((u) => m.set(u.unit, (m.get(u.unit) || 0) + u.qty)); return [...m].map(([u, n]) => `${money(n, Number.isInteger(n) ? 0 : 2)} ${esc(u)}`).join(', ') || '0'; };
const quotesOf = (uses) => new Set(uses.map((u) => u.row.id)).size;

const F = { q: '', key: null };
export function productsView(root) {
  const all = catalog().sort((a, b) => quotesOf(b.uses) - quotesOf(a.uses) || a.desc.localeCompare(b.desc));
  if (F.key && !all.some((p) => p.key === F.key)) F.key = null;
  root.innerHTML = `<div class="head"><h1>Products</h1><p class="hint">Search a product to see every quotation it is in.</p></div><input id="ps" type="search" aria-label="Search products" placeholder="Product name or QR code" value="${esc(F.q)}" autocomplete="off"><div id="po"></div>`;
  const row = (r, us) => `<a class="row" href="#/q/${esc(r.id)}"><span class="who"><b>${esc(r.customer)}</b><small>${esc(r.no)}, ${esc(nice(r.data.date))}</small>${us.map((u) => `<small class="use">${u.name ? esc(u.name) + ': ' : ''}${money(u.qty, Number.isInteger(u.qty) ? 0 : 2)} ${esc(u.unit)} at ₹${money(u.rate)}${u.disc ? `, less ${u.disc}%` : ''}</small>`).join('')}</span><span class="amt">${rs(r.total)}</span><span class="st">${pill(r.stage)}</span></a>`;
  const rows = (uses) => { const m = new Map(); uses.forEach((u) => { if (!m.has(u.row)) m.set(u.row, []); m.get(u.row).push(u); }); return [...m].sort((a, b) => b[0].created_at.localeCompare(a[0].created_at)).map(([r, us]) => row(r, us)).join(''); };
  const card = (p, q) => { const n = quotesOf(p.uses); return `<button class="pc" data-key="${esc(p.key)}"><span class="ph">${img(p.img)}</span><span><b>${mark(p.desc, q)}</b><small>${p.code ? mark(p.code, q) + ', ' : ''}${n ? `in ${n} quotation${n > 1 ? 's' : ''}` : 'not quoted yet'}</small></span></button>`; };

  const one = (p) => {
    const live = p.uses.filter((u) => u.row.stage !== LOST), won = live.filter((u) => u.row.stage !== FIRST), run = won.filter((u) => u.row.stage !== DELIVERED), done = live.filter((u) => u.row.stage === DELIVERED);
    const n = quotesOf(p.uses), rates = p.uses.map((u) => u.rate).filter(Boolean), lo = Math.min(...rates), hi = Math.max(...rates), last = p.uses.find((u) => u.rate);
    const ids = new Set(p.uses.map((u) => u.row.id)), pals = all.filter((x) => x.key !== p.key).map((x) => [x, new Set(x.uses.filter((u) => ids.has(u.row.id)).map((u) => u.row.id)).size]).filter((x) => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 8);
    const cust = new Map(); live.forEach((u) => { const k = u.row.customer; if (!cust.has(k)) cust.set(k, []); cust.get(k).push(u); });
    const top = [...cust].sort((a, b) => b[1].reduce((t, u) => t + u.qty, 0) - a[1].reduce((t, u) => t + u.qty, 0)).slice(0, 5);
    const at = stages().map((s) => [s, run.filter((u) => u.row.stage === s)]).filter((x) => x[1].length);
    return `<div class="one"><div class="oh"><span class="ph">${img(p.img)}</span><div><h2>${esc(p.desc)}</h2><p>${[p.code && 'QR code ' + esc(p.code), num(p.rate) && `${p.listed ? 'Price list' : 'Last'} rate ₹${money(num(p.rate))} per ${esc(p.unit)}`].filter(Boolean).join(', ')}</p></div><button id="px">All products</button></div>
      ${n ? `<div class="pfig"><div><span>Quotations</span><b>${n}</b><small>${quotesOf(won)} confirmed</small></div><div><span>In process now</span><b>${qty(run)}</b><small>${at.map(([s, u]) => `${esc(s)} ${qty(u)}`).join(', ') || 'Nothing in process'}</small></div><div><span>Delivered</span><b>${qty(done)}</b><small>in ${quotesOf(done)} order${quotesOf(done) === 1 ? '' : 's'}</small></div><div><span>Rate given</span><b>${rates.length ? (lo === hi ? '₹' + money(lo, 0) : `₹${money(lo, 0)} to ₹${money(hi, 0)}`) : 'None'}</b><small>${last ? `last ₹${money(last.rate, 0)} to ${esc(last.row.customer)}` : ''}</small></div></div>
      <div class="two"><section><h2>Quotations with this product</h2>${rows(p.uses)}</section><aside>${top.length ? `<h2>Top customers</h2><ul class="plain">${top.map(([c, u]) => `<li><span>${esc(c)}</span><b>${qty(u)}</b></li>`).join('')}</ul>` : ''}${pals.length ? `<h2>Quoted together with</h2>${pals.map(([x, k]) => `<button class="pc sm" data-key="${esc(x.key)}"><span class="ph">${img(x.img)}</span><span><b>${esc(x.desc)}</b><small>${k} time${k > 1 ? 's' : ''}</small></span></button>`).join('')}` : ''}</aside></div>` : '<div class="empty"><h2>Not quoted yet</h2><p>This product is in your price list but no quotation has it.</p></div>'}</div>`;
  };
  const draw = () => {
    const p = F.key && all.find((x) => x.key === F.key), out = $('#po');
    if (p) { out.innerHTML = one(p); $('#px').onclick = () => { F.key = null; F.q = ''; $('#ps').value = ''; draw(); }; return; }
    if (!all.length) { out.innerHTML = '<div class="empty"><h2>No products yet</h2><p>Products appear here from your price list and your quotations.</p></div>'; return; }
    const hit = search(all, F.q);
    if (!hit.length) { out.innerHTML = '<div class="empty"><h2>No product matches</h2><p>Try fewer letters or the QR code.</p></div>'; return; }
    const uses = F.q.trim() ? hit.flatMap((x) => x.uses.map((u) => ({ ...u, name: x.desc }))) : [], n = quotesOf(uses);
    out.innerHTML = `<h2 class="ph2">${F.q.trim() ? `${hit.length} product${hit.length > 1 ? 's' : ''}` : 'Most quoted first'}</h2><div class="pg ${F.q.trim() ? 'few' : ''}">${hit.slice(0, 120).map((x) => card(x, F.q)).join('')}</div>${hit.length > 120 ? '<p class="hint">Search to see more products.</p>' : ''}${F.q.trim() ? `<h2 class="ph2">${n ? `${n} quotation${n > 1 ? 's' : ''} with ${hit.length > 1 ? 'these products' : 'this product'}` : 'No quotation has this yet'}</h2>${rows(uses)}` : ''}`;
  };
  $('#ps').oninput = (e) => { F.q = e.target.value; F.key = null; draw(); };
  $('#po').onclick = (e) => { const b = e.target.closest('[data-key]'); if (b) { F.key = b.dataset.key; draw(); scrollTo(0, 0); } };
  draw();
}
