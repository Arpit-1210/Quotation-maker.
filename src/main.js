import '@fontsource-variable/anek-latin';
import './style.css';
import { $, esc, toast, busy } from './util.js';
import { S, sb, session, signIn, signOut, load } from './store.js';
import { listView, boardView, detailView } from './track.js';
import { productsView } from './products.js';
import { editView } from './editor.js';
import { forgetPhotos } from './photo.js';
import { itemsView, settingsView } from './setup.js';

const root = $('#root');
const svg = (d) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const NAV = [['quotes', 'Quotations', '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5"/>'], ['process', 'Process', '<circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/><path d="M7.2 12h2.6M14.2 12h2.6"/>'], ['new', 'New', '<path d="M12 5v14M5 12h14"/>'], ['products', 'Products', '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'], ['items', 'Price list', '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>'], ['settings', 'Settings', '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>']];

function login(msg = '') {
  root.innerHTML = `<main class="login"><form><img src="/icon.svg" alt="" width="64" height="64"><h1>Quotation maker</h1><p>From quoted to delivered, in one place.</p><label>Email<input id="u" type="email" autocomplete="username" required></label><label>Password<input id="p" type="password" autocomplete="current-password" required></label><p class="warn" role="alert" id="lm">${esc(msg)}</p><button class="go" id="in">Sign in</button></form></main>`;
  $('form').onsubmit = (e) => { e.preventDefault(); busy($('#in'), async () => { try { await signIn($('#u').value.trim(), $('#p').value); await start(); } catch (x) { if ($('#lm')) $('#lm').textContent = x.message; else toast(x.message); } }); };
}
function shell() {
  root.innerHTML = `<nav><a class="logo" href="#/quotes"><img src="/icon.svg" alt="" width="34" height="34"><b>Quotation maker</b></a>${NAV.map(([k, l, d]) => `<a data-v="${k}" href="#/${k}">${svg(d)}<span>${l}</span></a>`).join('')}<div class="me"><small>${esc(S.me.email)}</small>${sb ? '<button id="out">Sign out</button>' : ''}</div></nav><main id="view"></main>`;
  if ($('#out')) $('#out').onclick = async () => { await forgetPhotos(); await signOut(); login(); };
}
function route() {
  if (!S.me || !$('#view')) return;
  const [, v = 'quotes', id] = location.hash.split('/'), old = $('#view'), view = document.createElement('main');
  view.id = 'view'; old.replaceWith(view); if ($('#dlg').open) $('#dlg').close();
  const on = { q: 'quotes', edit: 'quotes', copy: 'new' }[v] || v;
  document.querySelectorAll('nav [data-v]').forEach((a) => (a.dataset.v === on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  view.className = 'v-' + v;
  if (v === 'process') boardView(view); else if (v === 'new') editView(view, 'new'); else if (v === 'edit' || v === 'copy') editView(view, v, id); else if (v === 'q') detailView(view, id); else if (v === 'products') productsView(view); else if (v === 'items') itemsView(view); else if (v === 'settings') settingsView(view); else listView(view);
  scrollTo(0, 0);
}
async function start() {
  if (!(await session())) return login();
  root.innerHTML = '<p class="wait">Loading quotations…</p>'; await load(); shell();
  if (!sb) toast('Test mode: data stays in this browser until Supabase is connected.');
  route();
}
const boot = () => start().catch((e) => { if (!S.me) return login(e.message); root.innerHTML = `<div class="empty"><h2>Could not load quotations</h2><p>${esc(e.message)}</p><button id="again">Try again</button></div>`; $('#again').onclick = boot; });
addEventListener('hashchange', route);
/* Coming back to the app: pick up what others changed, but never redraw a form someone is filling */
let last = Date.now();
addEventListener('visibilitychange', async () => { if (document.hidden || !S.me || Date.now() - last < 30000) return; last = Date.now(); try { await load(); if (/^#\/(quotes|process|products|q\/)|^$/.test(location.hash) && !$('#dlg').open && document.activeElement?.id !== 'find' && document.activeElement?.id !== 'ps') route(); } catch { /* offline: keep what is on screen */ } });
boot();
