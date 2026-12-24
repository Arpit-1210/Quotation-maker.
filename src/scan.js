/* Scan product QR codes with the camera. The camera stays open so several products can be added in one go. */
import { $, esc, uid, num, options, toast, busy } from './util.js';
import { S, isOwner, putDocs } from './store.js';
import { tile, pick } from './photo.js';
import { UNITS, RATES } from './calc.js';

const norm = (s) => String(s ?? '').trim().toLowerCase();
export const byCode = (code) => S.items.find((i) => norm(i.code) && norm(i.code) === norm(code));

async function reader() {
  try {
    if ('BarcodeDetector' in window && (await window.BarcodeDetector.getSupportedFormats()).includes('qr_code')) {
      const d = new window.BarcodeDetector({ formats: ['qr_code'] });
      return async (v) => (await d.detect(v))[0]?.rawValue;
    }
  } catch { /* use the bundled reader */ }
  const jsQR = (await import('jsqr')).default, c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true });
  return async (v) => {
    if (!v.videoWidth) return null;
    const k = Math.min(1, 640 / v.videoWidth); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
    x.drawImage(v, 0, 0, c.width, c.height); const p = x.getImageData(0, 0, c.width, c.height);
    return jsQR(p.data, c.width, c.height, { inversionAttempts: 'dontInvert' })?.data;
  };
}

/* onItem(item) adds the product to the quotation and returns its quantity there */
export function scanProducts(onItem) {
  const d = $('#dlg'); let stream = null, stop = false, paused = false, last = '', seen = 0;
  d.innerHTML = `<div class="scan"><h2>Scan product QR</h2><div class="cam"><video id="s-v" playsinline muted></video><i></i></div><p id="s-msg" role="status">Starting the camera…</p>
    <form id="s-man"><label>Or type the product code<input id="s-code" autocomplete="off"></label><button>Add</button></form>
    <form id="s-new" hidden></form><button class="go" id="s-done" type="button">Done</button></div>`;
  const msg = (t) => { if ($('#s-msg')) $('#s-msg').textContent = t; };
  const add = (i) => { const n = onItem(i); msg(`Added ${i.desc}. Quantity ${n}.`); navigator.vibrate?.(60); };

  const unknown = (code) => {
    paused = true; const f = $('#s-new'); $('#s-man').hidden = true; $('.cam', d).hidden = true; f.hidden = false; msg('This code is not in your price list yet.');
    f.innerHTML = `<div class="np"><span id="n-ph">${tile('', '')}</span><p><b>${esc(code)}</b><small>Tap the camera to add a photo</small></p></div><label>Product name<input id="n-desc" required></label><div class="g2"><label>Rate ₹<input id="n-rate" type="number" min="0" step="any" inputmode="decimal" required></label><label>Unit<select id="n-unit">${options(UNITS, 'pcs')}</select></label><label>HSN/SAC<input id="n-hsn"></label><label>GST %<select id="n-gst">${options(RATES, 18)}</select></label></div>
      ${isOwner() ? '<label class="check"><input type="checkbox" id="n-keep" checked>Remember in price list</label>' : ''}<div class="acts"><button type="button" id="n-no">Skip</button><button class="go" id="n-yes">Add to quotation</button></div>`;
    let pic = ''; const shot = () => { $('#n-ph button').onclick = () => pick((id) => { pic = id; if ($('#n-ph')) { $('#n-ph').innerHTML = tile(id, ''); shot(); } }); }; shot();
    const back = () => { f.hidden = true; f.innerHTML = ''; $('#s-man').hidden = false; $('.cam', d).hidden = false; paused = false; seen = Date.now(); };
    $('#n-no').onclick = () => { back(); msg('Skipped. Scan the next product.'); };
    f.onsubmit = (e) => { e.preventDefault(); busy($('#n-yes'), async () => {
      const i = { id: uid(), code, img: pic, desc: $('#n-desc').value.trim(), hsn: $('#n-hsn').value.trim(), unit: $('#n-unit').value, rate: $('#n-rate').value, gst: $('#n-gst').value };
      if (!i.desc || !num(i.rate)) return toast('Add the product name and rate.');
      if ($('#n-keep')?.checked) { await putDocs('item', [i]); S.items.push(i); }
      if (stop) return; back(); add(i);
    }); };
    $('#n-desc').focus();
  };
  const got = (text) => { const code = String(text).trim(); if (!code) return; const i = byCode(code); if (i) add(i); else unknown(code); };

  $('#s-man').onsubmit = (e) => { e.preventDefault(); const v = $('#s-code').value; $('#s-code').value = ''; got(v); };
  $('#s-done').onclick = () => d.close();
  d.addEventListener('close', () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); d.innerHTML = ''; }, { once: true });
  d.showModal(); $('#s-done').focus();

  (async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('none');
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
      if (stop) return s.getTracks().forEach((t) => t.stop());
      stream = s; const v = $('#s-v'); v.srcObject = s; await v.play(); const read = await reader(); if (stop) return;
      if (!paused) msg('Point the camera at a product QR.');
      const tick = async () => {
        if (stop) return;
        if (!paused) try {
          const t = await read(v);
          /* the same label counts again only after it has left the camera for a moment */
          if (t && !stop && !paused) { const fresh = t !== last || Date.now() - seen > 1500; last = t; seen = Date.now(); if (fresh) got(t); }
        } catch { /* unreadable frame */ }
        setTimeout(tick, 150);
      };
      tick();
    } catch (e) {
      if (stop) return; $('.cam', d).hidden = true;
      msg(e?.name === 'NotAllowedError' ? 'Camera permission is off. Allow it in the browser settings, or type the code.' : 'The camera could not start. Type the code instead.');
    }
  })();
}
