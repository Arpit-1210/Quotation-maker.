/* Price list and Settings */
import { $, esc, copy, uid, options, toast, busy } from './util.js';
import { S, sb, signOut, isOwner, putDocs, dropDocs, stages, load } from './store.js';
import { img, tile, editPhoto, forgetPhotos } from './photo.js';
import { UNITS, RATES, STATES, STATE_NAMES, newProfile, gstOk, FIRST, DISPATCHED, DELIVERED, LOST, MIDDLE } from './calc.js';

const lock = () => (isOwner() ? '' : '<p class="hint">Only the owner can change this.</p>');

export function itemsView(root) {
  let list = copy(S.items), gone = [];
  const dis = isOwner() ? '' : 'disabled';
  root.innerHTML = `<div class="head"><h1>Price list</h1>${isOwner() ? '<div class="acts"><button id="iadd">Add item</button><button id="isave" class="go">Save list</button></div>' : ''}</div><p class="hint">Type an item's name in a quotation and its photo, unit, rate and GST fill in. To add it by scanning, put the text of its QR in QR code.</p>${lock()}<div id="il"></div>`;
  const draw = () => { $('#il').innerHTML = list.length ? list.map((i, n) => { const f = (k, l, x = '') => `<label>${l}<input id="l${n}-${k}" data-n="${n}" data-f="${k}" value="${esc(i[k])}" ${x} ${dis}></label>`; return `<div class="irow">${isOwner() ? tile(i.img, `data-ph="${n}"`, i.desc || 'item') : `<span class="ph">${img(i.img)}</span>`}${f('desc', 'Item')}${f('code', 'QR code')}${f('hsn', 'HSN/SAC')}<label>Unit<select id="l${n}-u" data-n="${n}" data-f="unit" ${dis}>${options(UNITS, i.unit)}</select></label>${f('rate', 'Rate ₹', 'type="number" min="0" step="any"')}<label>GST %<select id="l${n}-g" data-n="${n}" data-f="gst" ${dis}>${options(RATES, i.gst)}</select></label>${isOwner() ? `<button data-x="${n}" aria-label="Remove item">×</button>` : ''}</div>`; }).join('') : '<div class="empty"><h2>No items yet</h2><p>Add the products you quote most often.</p></div>'; };
  draw();
  $('#il').oninput = (e) => { const d = e.target.dataset; if (d.n) list[d.n][d.f] = e.target.value; };
  $('#il').onclick = (e) => { const ph = e.target.closest('button[data-ph]'); if (ph) { const i = list[ph.dataset.ph]; return editPhoto(i.img, (id) => { i.img = id; if ($('#il')) { draw(); toast('Photo ' + (id ? 'added' : 'removed') + '. Press Save list to keep this change.'); } }); } const n = e.target.dataset.x; if (n == null) return; gone.push(list.splice(n, 1)[0].id); draw(); toast('Removed. Press Save list to keep this change.'); };
  if (!isOwner()) return;
  $('#iadd').onclick = () => { list.push({ id: uid(), code: '', desc: '', hsn: '', unit: 'pcs', rate: '', gst: 18 }); draw(); $(`#l${list.length - 1}-desc`).focus(); };
  $('#isave').onclick = (e) => busy(e.currentTarget, async () => { list = list.filter((i) => i.desc.trim()); const seen = new Set(); for (const i of list) { i.code = (i.code || '').trim(); const k = i.code.toLowerCase(); if (k && seen.has(k)) return toast(`QR code ${i.code} is on two items. Each product needs its own.`); seen.add(k); } await putDocs('item', list); await dropDocs('item', gone); gone = []; S.items = copy(list); draw(); toast('Price list saved'); });
}

let pid = null;
export function settingsView(root) {
  const P = copy(S.profiles); if (!P.some((p) => p.id === pid)) pid = P[0].id;
  const cur = () => P.find((p) => p.id === pid);
  const f = (k, l, x = '') => `<label>${l}<input data-p="${k}" id="p-${k}" ${x}></label>`;
  root.innerHTML = `<div class="head"><h1>Settings</h1></div>${lock()}
   <fieldset ${isOwner() ? '' : 'disabled'}><legend>Businesses</legend><div class="chips" id="pt"></div><div class="g2" id="pf">${f('name', 'Business name')}${f('prefix', 'Number prefix', 'maxlength="10"')}<label class="w">Address<textarea data-p="addr" id="p-addr" rows="2"></textarea></label>${f('phone', 'Phone')}${f('email', 'Email')}${f('gst', 'GSTIN', 'maxlength="15"')}<label>State<select data-p="state" id="p-state">${options(STATE_NAMES)}</select></label><label class="w">Bank and UPI details, printed as typed<textarea data-p="bank" id="p-bank" rows="3"></textarea></label><label class="w">Default terms, one per line<textarea data-p="terms" id="p-terms" rows="4"></textarea></label>${f('color', 'Colour on the quotation', 'type="color"')}<label>Logo (PNG or JPG)<input type="file" id="p-logo" accept="image/png,image/jpeg"></label></div><div class="acts"><button id="nologo">Remove logo</button><button class="go" id="psave">Save businesses</button></div></fieldset>
   <fieldset ${isOwner() ? '' : 'disabled'}><legend>Process stages</legend><p class="hint">Every quotation starts at ${FIRST} and ends with ${DISPATCHED}, then ${DELIVERED}. Write the stages between them, one per line.</p><label>Stages in between<textarea id="mid" rows="6">${esc(S.middle.join('\n'))}</textarea></label><div class="acts"><button class="go" id="msave">Save stages</button></div></fieldset>
   ${sb ? `<p class="hint">Signed in as ${esc(S.me.email)}</p><button id="sout">Sign out</button>` : ''}`;
  if ($('#sout')) $('#sout').onclick = async () => { await forgetPhotos(); await signOut(); location.reload(); };
  const draw = () => { $('#pt').innerHTML = P.map((p) => `<button data-id="${esc(p.id)}" aria-pressed="${p.id === pid}">${esc(p.name) || 'New business'}</button>`).join('') + '<button data-id="+">Add business</button>'; root.querySelectorAll('[data-p]').forEach((e) => { e.value = cur()[e.dataset.p] || (e.type === 'color' ? '#7a1745' : ''); }); $('#nologo').hidden = !cur().logo; };
  draw();
  $('#pt').onclick = (e) => { const id = e.target.dataset.id; if (!id) return; if (id === '+') { const p = newProfile(uid(), '', 'QT', '#7a1745', 'Jharkhand', ''); P.push(p); pid = p.id; } else pid = id; draw(); };
  $('#pf').oninput = (e) => { const k = e.target.dataset.p; if (!k) return; const p = cur(); p[k] = k === 'gst' ? e.target.value.toUpperCase().trim() : e.target.value; if (k === 'gst' && STATES[p.gst.slice(0, 2)]) $('#p-state').value = p.state = STATES[p.gst.slice(0, 2)]; };
  $('#p-logo').onchange = (e) => { const file = e.target.files[0]; if (!file) return; const r = new FileReader(); r.onload = () => { const i = new Image(); i.onerror = () => toast('That image could not be read.'); i.onload = () => { const k = Math.min(1, 360 / i.width, 160 / i.height), c = document.createElement('canvas'); c.width = Math.max(1, i.width * k); c.height = Math.max(1, i.height * k); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); cur().logo = c.toDataURL('image/png'); if ($('#nologo')) $('#nologo').hidden = false; toast('Logo added. Press Save businesses to keep it.'); }; i.src = r.result; }; r.readAsDataURL(file); e.target.value = ''; };
  $('#nologo').onclick = () => { cur().logo = ''; draw(); toast('Logo removed. Press Save businesses to keep this change.'); };
  $('#psave').onclick = (e) => busy(e.currentTarget, async () => { const keep = P.filter((p) => p.name.trim()); if (!keep.length) return toast('Add the business name.'); await putDocs('profile', keep); await load(); const bad = keep.find((p) => !gstOk(p.gst)); toast(bad ? `Saved, but check the GSTIN of ${bad.name}` : 'Businesses saved'); });
  $('#msave').onclick = (e) => busy(e.currentTarget, async () => { const fixed = [FIRST, DISPATCHED, DELIVERED, LOST].map((s) => s.toLowerCase()), seen = new Set(); const m = $('#mid').value.split('\n').map((s) => s.trim()).filter((s) => { const k = s.toLowerCase(); if (!s || fixed.includes(k) || seen.has(k)) return false; seen.add(k); return true; }); await putDocs('setting', [{ id: 'stages', middle: m }]); S.middle = m; $('#mid').value = m.join('\n'); toast('Stages saved: ' + stages().join(', ')); });
}
