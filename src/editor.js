import { $, esc, copy, num, money, rs, day, uid, options, toast, busy } from './util.js';
import { calc, newQuote, newLine, nextNo, STATES, STATE_NAMES, UNITS, RATES, gstOk } from './calc.js';
import { S, profile, saveQuote, load } from './store.js';
import { sheet } from './paper.js';
import { tile, editPhoto } from './photo.js';
import { catalog } from './products.js';
import { suggest } from './suggest.js';
import { scanProducts } from './scan.js';

const KEY = 'qm-draft';
const keep = (q) => { try { q ? localStorage.setItem(KEY, JSON.stringify(q)) : localStorage.removeItem(KEY); } catch { /* private mode */ } };
const kept = () => { try { const q = JSON.parse(localStorage.getItem(KEY)); return q?.cust && Array.isArray(q.items) ? q : null; } catch { return null; } };
const get = (o, k) => k.split('.').reduce((a, b) => a?.[b], o);
const set = (o, k, v) => { const p = k.split('.'), l = p.pop(); p.reduce((a, b) => a[b], o)[l] = v; };

export function editView(root, mode, id) {
  const src = id && S.quotes.find((x) => x.id === id); let q;
  if (id && !src) { location.hash = '#/quotes'; return; }
  const fresh = mode !== 'edit';
  if (mode === 'edit') q = { ...copy(src.data), no: src.no };
  else if (mode === 'copy') q = { ...copy(src.data), id: uid(), autoNo: true, date: day(), valid: day(15) };
  else q = kept() || newQuote(S.profiles[0]);
  if (fresh && q.autoNo) q.no = nextNo(profile(q.prof).prefix, S.quotes);

  const C = new Map(); let pool = catalog();
  [...S.quotes].reverse().forEach((r) => C.set(r.data.cust.name, r.data.cust));
  const dl = (m) => [...m.keys()].map((k) => `<option value="${esc(k)}">`).join('');
  const f = (k, label, attrs = '', cls = '') => `<label class="${cls}">${label}<input data-k="${k}" id="e-${k.replace('.', '-')}" value="${esc(get(q, k))}" ${attrs}></label>`;
  const N = 'type="number" min="0" step="any" inputmode="decimal"';
  root.innerHTML = `<div class="head"><h1>${mode === 'edit' ? 'Edit ' + esc(q.no) : 'New quotation'}</h1>${mode === 'new' ? '<button id="clear">Clear form</button>' : ''}</div>
  <div class="edit"><form id="ef" autocomplete="off">
    <fieldset><legend>Customer</legend><div class="g2">${f('cust.name', 'Name', 'list="dl-c" required')}${f('cust.phone', 'WhatsApp number', 'inputmode="tel"')}<label class="w">Address<textarea data-k="cust.addr" id="e-cust-addr" rows="2">${esc(q.cust.addr)}</textarea></label>${f('cust.gst', 'GSTIN (optional)', 'maxlength="15"')}<label>State<select data-k="cust.state" id="e-cust-state"><option value="">Select state</option>${options(STATE_NAMES, q.cust.state)}</select></label></div></fieldset>
    <fieldset><legend>Quotation</legend><div class="g2"><label>From<select data-k="prof" id="e-prof">${S.profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === profile(q.prof).id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>${f('no', 'Number', 'required')}${f('date', 'Date', 'type="date" required')}${f('valid', 'Valid until', 'type="date"')}${f('subject', 'Subject', 'placeholder="What this is for"', 'w')}</div></fieldset>
    <fieldset><legend>Items</legend><label class="check"><input type="checkbox" data-k="gst" id="e-gst" ${q.gst ? 'checked' : ''}>Charge GST</label><div id="lines"></div><div class="acts"><button type="button" id="add">Add item</button><button type="button" id="scan"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4M8 8h3v3H8zM13 13h3v3h-3zM14 8h2M8 14h2"/></svg>Scan QR</button></div></fieldset>
    <fieldset><legend>Charges and terms</legend><div class="g2"><label>Discount<span class="pair"><input data-k="disc" id="e-disc" ${N} value="${esc(q.disc)}"><select data-k="discType" id="e-dt" aria-label="Discount type"><option value="%">%</option><option value="r" ${q.discType === 'r' ? 'selected' : ''}>₹</option></select></span></label>${f('freight', 'Transport / fitting ₹', N)}<label>GST on transport %<select data-k="freightGst" id="e-fg">${options(RATES, q.freightGst)}</select></label>${f('adv', 'Advance to confirm %', N + ' max="100"')}<label class="w">Terms, one per line<textarea data-k="terms" id="e-terms" rows="4">${esc(q.terms)}</textarea></label></div></fieldset>
    <datalist id="dl-c">${dl(C)}</datalist>
    <div class="savebar"><strong id="tot"></strong><button type="button" id="peek">Preview</button><button class="go" id="save">Save quotation</button></div></form>
  <div class="paperbed" id="prev"></div></div>`;

  const draw = () => {
    const c = calc(q, profile(q.prof).state); c.L.forEach((a, n) => { const e = $('#a' + n); if (e) e.textContent = '₹' + money(a); });
    $('#tot').textContent = rs(c.total); $('#prev').innerHTML = sheet(q); if (mode === 'new') keep(q); return c;
  };
  const lines = () => {
    $('#lines').innerHTML = q.items.map((i, n) => { const g = (k, l, x = '') => `<label>${l}<input id="i${n}-${k}" data-i="${n}" data-f="${k}" value="${esc(i[k])}" ${x}></label>`;
      return `<div class="it"><div class="r1">${tile(i.img, `data-ph="${n}"`, i.desc || 'item')}${g('desc', 'Item', 'role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="sug" placeholder="Type to search" autocomplete="off"')}${g('hsn', 'HSN/SAC')}<button type="button" data-rm="${n}" aria-label="Remove item ${n + 1}">×</button></div><div class="r2">${g('qty', 'Qty', N)}<label>Unit<select id="i${n}-unit" data-i="${n}" data-f="unit">${options(UNITS.includes(i.unit) ? UNITS : [i.unit, ...UNITS], i.unit)}</select></label>${g('rate', 'Rate ₹', N)}${g('disc', 'Disc %', N + ' max="100"')}<label>GST %<select id="i${n}-gst" data-i="${n}" data-f="gst">${options(RATES, i.gst)}</select></label></div><p id="a${n}"></p></div>`; }).join('');
  };
  lines(); draw();

  $('#ef').addEventListener('input', (e) => {
    const t = e.target, v = t.type === 'checkbox' ? t.checked : t.value, k = t.dataset.k;
    if (k) {
      const old = profile(q.prof); set(q, k, v);
      if (k === 'no') q.autoNo = false;
      if (k === 'prof') { const p = profile(v); if (q.autoNo) $('#e-no').value = q.no = nextNo(p.prefix, S.quotes); if (q.terms === old.terms) $('#e-terms').value = q.terms = p.terms; }
      if (k === 'cust.gst') { q.cust.gst = v.toUpperCase().trim(); const s = STATES[q.cust.gst.slice(0, 2)]; if (s) $('#e-cust-state').value = q.cust.state = s; }
      if (k === 'cust.name' && C.has(v)) { q.cust = copy(C.get(v)); for (const x of ['phone', 'addr', 'gst', 'state']) $('#e-cust-' + x).value = q.cust[x] || ''; }
    } else if (t.dataset.i) {
      const n = +t.dataset.i, i = q.items[n]; i[t.dataset.f] = v;
      if (t.dataset.f === 'desc') i.code = '';
    }
    draw();
  });
  const use = (n, p) => {
    const i = q.items[n]; Object.assign(i, { desc: p.desc, code: p.code || '', img: p.img || '', hsn: p.hsn || '', unit: p.unit, rate: p.rate, gst: p.gst });
    lines(); draw(); const f = $(`#i${n}-qty`); f.focus(); f.select?.();
  };
  suggest($('#lines'), () => pool, use);
  /* a full name typed without picking it still brings its rate and photo */
  $('#lines').addEventListener('change', (e) => { const d = e.target.dataset; if (d.f !== 'desc') return; const i = q.items[d.i], p = pool.find((x) => x.desc.toLowerCase() === i.desc.trim().toLowerCase()); if (p && !num(i.rate)) { Object.assign(i, { code: p.code || '', img: p.img || '', hsn: p.hsn || '', unit: p.unit, rate: p.rate, gst: p.gst }); for (const x of ['hsn', 'unit', 'rate', 'gst']) $(`#i${d.i}-${x}`).value = i[x] ?? ''; $(`[data-ph="${d.i}"]`).outerHTML = tile(i.img, `data-ph="${d.i}"`, i.desc); draw(); } });
  $('#e-cust-gst').onchange = (e) => { e.target.value = q.cust.gst; if (!gstOk(q.cust.gst)) toast('That GSTIN does not look right. Please check it.'); };
  $('#lines').onclick = (e) => { const ph = e.target.closest('[data-ph]'); if (ph) { const i = q.items[ph.dataset.ph]; return editPhoto(i.img, (id) => { i.img = id; if ($('#lines')) { lines(); draw(); } }); } const n = e.target.dataset.rm; if (n == null) return; const [x] = q.items.splice(n, 1); if (!q.items.length) q.items.push(newLine()); lines(); draw(); toast('Item removed', 'Undo', () => { if (!$('#lines')) return; q.items.splice(n, 0, x); lines(); draw(); }); };
  $('#add').onclick = () => { q.items.push(newLine({ gst: q.items.at(-1).gst })); lines(); draw(); $(`#i${q.items.length - 1}-desc`).focus(); };
  $('#scan').onclick = () => scanProducts((p) => {
    let i = q.items.find((x) => x.code && x.code === p.code);
    if (i) i.qty = num(i.qty) + 1;
    else { i = newLine({ code: p.code, img: p.img || '', desc: p.desc, hsn: p.hsn || '', unit: p.unit, rate: p.rate, gst: p.gst }); const e = q.items.findIndex((x) => !x.desc.trim() && !num(x.rate)); if (e < 0) q.items.push(i); else q.items[e] = i; }
    pool = catalog(); lines(); draw(); return i.qty;
  });
  if ($('#clear')) $('#clear').onclick = () => { const old = q; keep(null); editView(root, 'new'); toast('Form cleared', 'Undo', () => { if (location.hash !== '#/new') return; keep(old); editView(root, 'new'); }); };
  $('#peek').onclick = () => $('#prev').scrollIntoView({ behavior: 'smooth' });
  $('#ef').onkeydown = (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') e.preventDefault(); };
  $('#ef').onsubmit = (e) => { e.preventDefault(); busy($('#save'), async () => {
    const c = calc(q, profile(q.prof).state); q.cust.name = q.cust.name.trim(); q.no = q.no.trim();
    if (!q.cust.name) return toast('Add the customer name.');
    if (!q.no) return toast('Add the quotation number.');
    if (!q.items.some((i) => i.desc.trim() && num(i.rate))) return toast('Add at least one item with a rate.');
    q.items = q.items.filter((i) => i.desc.trim() || num(i.rate));
    for (let t = 0; ; t++) {
      try { await saveQuote(q, calc(q, profile(q.prof).state).total); break; } catch (x) {
        if (x.code !== '23505') throw x;
        if (!q.autoNo || t > 3) { $('#e-no').focus(); return toast(`${q.no} is already used. Change the number.`); }
        await load(); q.no = nextNo(profile(q.prof).prefix, S.quotes);
      }
    }
    if (mode === 'new') keep(null); await load(); location.hash = '#/q/' + q.id; toast(`${q.no} saved`);
  }); };
}
