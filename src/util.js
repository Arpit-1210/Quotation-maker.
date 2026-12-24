export const $ = (s, r = document) => r.querySelector(s);
export const copy = (o) => JSON.parse(JSON.stringify(o));
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
export const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 ? n : 0; };
export const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
export const money = (n, d = 2) => Number(n).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d });
export const rs = (n) => '₹' + money(n, 0);
export const uid = () => crypto.randomUUID?.() || '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
export const day = (add = 0) => { const d = new Date(); d.setDate(d.getDate() + add); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
export const nice = (s) => { const p = String(s || '').split('-'); return p.length === 3 ? `${+p[2]} ${MON[p[1] - 1]} ${p[0]}` : ''; };
export const when = (iso) => { const d = new Date(iso); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`; };
export const daysIn = (iso) => { const a = new Date(iso), b = new Date(); a.setHours(0, 0, 0, 0); b.setHours(0, 0, 0, 0); return Math.max(0, Math.round((b - a) / 864e5)); };
export const age = (iso) => { const n = daysIn(iso); return n === 0 ? 'Today' : n === 1 ? '1 day' : n + ' days'; };
export const options = (list, sel) => list.map((x) => `<option value="${esc(x)}"${String(x) === String(sel) ? ' selected' : ''}>${esc(x)}</option>`).join('');

let timer;
export function toast(msg, label, fn) {
  const t = $('#toast'); t.textContent = msg;
  if (label) { const b = document.createElement('button'); b.textContent = label; b.onclick = () => { t.hidden = true; fn(); }; t.append(b); }
  t.hidden = false; clearTimeout(timer); timer = setTimeout(() => { t.hidden = true; }, 6000);
}
export const waLink = (phone, text) => { const d = String(phone || '').replace(/\D/g, '').replace(/^0+/, ''); return `https://wa.me/${d.length === 10 ? '91' + d : d}?text=${encodeURIComponent(text)}`; };
export async function busy(btn, fn) { if (btn.disabled) return; btn.disabled = true; try { return await fn(); } catch (e) { toast(e?.message || 'Something went wrong. Please try again.'); } finally { btn.disabled = false; } }
