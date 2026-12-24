/* Product photos. A photo never changes once stored: replacing one makes a new id, so old quotations keep theirs. */
import { $, esc, uid, toast } from './util.js';
import { sb } from './store.js';

const BUCKET = 'qm-photos', ready = new Map(), loading = new Map();
const disk = async () => { try { return await caches.open('qm-photos'); } catch { return null; } };
const read = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('That photo could not be read.')); r.readAsDataURL(blob); });

/* the photo as a data: URL, from memory, then this device, then Supabase */
export function photo(id) {
  if (ready.has(id)) return Promise.resolve(ready.get(id));
  if (!loading.has(id)) loading.set(id, (async () => {
    try {
      let url;
      if (!sb) { url = localStorage.getItem('qm-img-' + id); if (!url) throw new Error('Photo not found'); }
      else {
        const c = await disk(), key = '/qm-photo/' + id; let blob = await (await c?.match(key))?.blob();
        if (!blob) { const { data, error } = await sb.storage.from(BUCKET).download(id + '.jpg'); if (error) throw error; blob = data; await c?.put(key, new Response(blob)).catch(() => {}); }
        url = await read(new Blob([blob], { type: 'image/jpeg' }));
      }
      ready.set(id, url); return url;
    } finally { loading.delete(id); }
  })());
  return loading.get(id);
}
export const forgetPhotos = async () => { ready.clear(); try { await caches.delete('qm-photos'); } catch { /* not available */ } };

async function shrink(file) {
  const src = URL.createObjectURL(file);
  try {
    const i = new Image(); i.src = src; try { await i.decode(); } catch { throw new Error('That photo could not be read. Use a JPG or PNG.'); }
    const k = Math.min(1, 640 / Math.max(i.naturalWidth, i.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(i.naturalWidth * k)); c.height = Math.max(1, Math.round(i.naturalHeight * k));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('That photo could not be read.'))), 'image/jpeg', 0.82));
  } finally { URL.revokeObjectURL(src); }
}
async function store(file) {
  const blob = await shrink(file), id = uid(), url = await read(blob);
  if (sb) {
    const { error } = await sb.storage.from(BUCKET).upload(id + '.jpg', blob, { contentType: 'image/jpeg' });
    if (error) throw new Error(/bucket not found/i.test(error.message) ? 'Photo storage is not set up yet. Run sql/photos.sql in Supabase.' : 'Photo not saved. ' + error.message);
  } else localStorage.setItem('qm-img-' + id, url);
  ready.set(id, url); return id;
}

/* open the phone's camera / gallery or a file picker */
export function pick(done) {
  const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*';
  f.onchange = async () => { if (!f.files[0]) return; toast('Saving photo…'); try { const id = await store(f.files[0]); $('#toast').hidden = true; done(id); } catch (e) { toast(e.message); } };
  f.click();
}

export const img = (id, cls = '') => (id ? `<img class="${cls}" alt="" data-img="${esc(id)}"${ready.has(id) ? ` src="${ready.get(id)}"` : ''}>` : '');
export const tile = (id, attrs, label = 'item') => `<button type="button" class="ph" ${attrs} aria-label="${id ? 'Change' : 'Add'} photo of ${esc(label)}">${img(id) || '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.4"/></svg>'}</button>`;

/* tap a photo tile: add one, or see it large with Change and Remove */
export function editPhoto(id, done) {
  if (!id) return pick(done);
  const d = $('#dlg'); d.innerHTML = `<div class="scan">${img(id, 'shot')}<div class="acts"><button id="ph-x" class="danger">Remove</button><button id="ph-c">Change</button><button id="ph-k" class="go">Close</button></div></div>`;
  $('#ph-k').onclick = () => d.close(); $('#ph-x').onclick = () => { d.close(); done(''); }; $('#ph-c').onclick = () => { d.close(); pick(done); }; d.showModal();
}

/* fill in photos as they come on screen */
const see = new IntersectionObserver((es) => es.forEach((e) => { if (!e.isIntersecting) return; see.unobserve(e.target); photo(e.target.dataset.img).then((u) => { e.target.src = u; }, () => { e.target.alt = 'Photo not loaded'; }); }), { rootMargin: '300px' });
new MutationObserver(() => document.querySelectorAll('img[data-img]:not([src]):not([data-w])').forEach((i) => { i.dataset.w = 1; see.observe(i); })).observe(document.documentElement, { childList: true, subtree: true });
