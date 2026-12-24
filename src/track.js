/* Moving a quotation along the process, plus the All quotations, Process and Detail screens */
import { $, esc, rs, nice, when, age, daysIn, day, toast, busy } from './util.js';
import { S, stages, boardStages, nextStage, move, moves, removeQuote, isOwner, profile } from './store.js';
import { DISPATCHED, DELIVERED, LOST, FIRST } from './calc.js';
import { sheet, pdf, whatsapp } from './paper.js';

const ASK = {
  [DISPATCHED]: [['date', 'Dispatch date', 'date'], ['transporter', 'Transporter'], ['vehicle', 'Vehicle number'], ['lr', 'LR / bilty number']],
  [DELIVERED]: [['date', 'Delivery date', 'date'], ['receiver', 'Received by']],
};
const LABEL = { date: 'Date', transporter: 'Transporter', vehicle: 'Vehicle', lr: 'LR / bilty', receiver: 'Received by' };

/* Plain stages move in one tap with Undo. Dispatch, delivery and lost ask for details first. */
export async function send(row, to, done) {
  if (!to || to === row.stage) return;
  const from = row.stage;
  if (!ASK[to] && to !== LOST) {
    await move(row, to); done();
    return toast(`${row.no} moved to ${to}`, 'Undo', async () => { try { await move(row, from, 'Undo'); done(); } catch (e) { toast(e.message); } });
  }
  const d = $('#dlg');
  d.innerHTML = `<form method="dialog"><h2>${to === LOST ? 'Mark as lost' : `Move to ${esc(to)}`}</h2><p>${esc(row.no)}, ${esc(row.customer)}</p>
    ${(ASK[to] || []).map(([k, l, t]) => `<label>${l}<input id="m-${k}" type="${t || 'text'}" value="${t === 'date' ? day() : ''}" ${t === 'date' ? `max="${day()}"` : ''}></label>`).join('')}
    <label>${to === LOST ? 'Reason' : 'Note'} (optional)<textarea id="m-note" rows="2"></textarea></label>
    <div class="acts"><button type="button" id="m-no">Cancel</button><button type="submit" class="go" id="m-yes">${to === LOST ? 'Mark as lost' : 'Move'}</button></div></form>`;
  $('#m-no').onclick = () => d.close();
  $('form', d).onsubmit = (e) => { e.preventDefault(); busy($('#m-yes'), async () => {
    const det = {}; for (const [k] of ASK[to] || []) { const v = $('#m-' + k).value.trim(); if (v) det[k] = v; }
    await move(row, to, $('#m-note').value.trim(), det); d.close(); done(); toast(to === LOST ? `${row.no} marked as lost` : `${row.no} moved to ${to}`);
  }); };
  d.showModal();
}

const hue = (s) => { if (s === LOST) return 'lost'; const a = boardStages(), i = a.indexOf(s); return i === 0 ? 's0' : s === DELIVERED ? 'done' : s === DISPATCHED ? 'out' : 'mid'; };
export const pill = (s) => `<span class="pill ${hue(s)}">${esc(s)}</span>`;
const progress = (s) => { const a = boardStages(), i = a.indexOf(s); return `<span class="dots" aria-hidden="true">${a.map((_, n) => `<i class="${s !== LOST && n <= i ? 'on' : ''}"></i>`).join('')}</span>`; };
const expired = (r) => r.stage === FIRST && r.data.valid && r.data.valid < day();

/* ---------- all quotations ---------- */
const F = { q: '', stage: 'All' };
export function listView(root) {
  const open = S.quotes.filter((r) => ![DELIVERED, LOST].includes(r.stage)), sum = (a) => rs(a.reduce((t, r) => t + Number(r.total), 0));
  const waiting = S.quotes.filter((r) => r.stage === FIRST), work = open.filter((r) => r.stage !== FIRST), done = S.quotes.filter((r) => r.stage === DELIVERED);
  root.innerHTML = `<div class="head"><h1>Quotations</h1><a class="btn go" href="#/new">New quotation</a></div>
    <div class="figs"><div class="f0"><span>Waiting for answer</span><b>${sum(waiting)}</b><small>${waiting.length} quoted</small></div><div class="f1"><span>In process</span><b>${sum(work)}</b><small>${work.length} running</small></div><div class="f2"><span>Delivered</span><b>${sum(done)}</b><small>${done.length} finished</small></div></div>
    <div class="tools"><input id="find" type="search" aria-label="Search quotations" placeholder="Search customer, number or item" value="${esc(F.q)}"></div>
    <div class="chips" id="chips"></div><div id="rows"></div>`;
  const draw = () => {
    const names = ['All', ...boardStages(), LOST]; if (!names.includes(F.stage)) F.stage = 'All';
    $('#chips').innerHTML = names.map((s) => `<button data-s="${esc(s)}" aria-pressed="${s === F.stage}">${esc(s)} <b>${s === 'All' ? S.quotes.length : S.quotes.filter((r) => r.stage === s).length}</b></button>`).join('');
    const t = F.q.toLowerCase().split(/\s+/).filter(Boolean);
    const rows = S.quotes.filter((r) => (F.stage === 'All' || r.stage === F.stage) && t.every((w) => [r.no, r.customer, r.data.subject, r.data.cust.phone, profile(r.data.prof).name, ...r.data.items.map((i) => i.desc)].join(' ').toLowerCase().includes(w)));
    $('#rows').innerHTML = rows.length ? rows.map((r) => `<a class="row" href="#/q/${esc(r.id)}"><span class="who"><b>${esc(r.customer)}</b><small>${esc(r.no)}, ${esc(nice(r.data.date))}${r.data.subject ? ', ' + esc(r.data.subject) : ''}</small></span><span class="amt">${rs(r.total)}</span><span class="st">${pill(r.stage)}${expired(r) ? '<small class="warn">Validity over</small>' : `<small>${esc(age(r.stage_at))}</small>`}</span>${progress(r.stage)}</a>`).join('')
      : S.quotes.length ? '<div class="empty"><h2>Nothing matches</h2><p>Try another search or stage.</p></div>' : '<div class="empty"><h2>No quotations yet</h2><p>Make the first one. It will appear here and start its journey at Quoted.</p><a class="btn go" href="#/new">New quotation</a></div>';
  };
  $('#find').oninput = (e) => { F.q = e.target.value; draw(); };
  $('#chips').onclick = (e) => { const b = e.target.closest('button'); if (b) { F.stage = b.dataset.s; draw(); } };
  draw();
}

/* ---------- process board ---------- */
let tab = null;
export function boardView(root) {
  const cols = boardStages(); if (!cols.includes(tab)) tab = cols.find((s) => S.quotes.some((r) => r.stage === s)) || cols[0];
  const cards = (s) => S.quotes.filter((r) => r.stage === s).sort((a, b) => a.stage_at.localeCompare(b.stage_at));
  root.innerHTML = `<div class="head"><h1>Process</h1><p class="hint tip">Drag a card, or press its button, to move it on.</p></div>
    <div class="line" role="group" aria-label="Stages">${cols.map((s) => `<button data-tab="${esc(s)}" aria-pressed="${s === tab}" class="${hue(s)}"><b>${cards(s).length}</b><span>${esc(s)}</span></button>`).join('')}</div>
    <div class="board">${cols.map((s) => { const c = cards(s), n = nextStage(s), show = s === DELIVERED ? c.slice(-30).reverse() : c; return `<section class="col ${s === tab ? 'on' : ''}" data-col="${esc(s)}"><header class="${hue(s)}"><h2>${esc(s)}</h2><span>${c.length}</span><small>${rs(c.reduce((t, r) => t + Number(r.total), 0))}</small></header>
      ${show.map((r) => `<article class="card" draggable="true" data-id="${esc(r.id)}"><a href="#/q/${esc(r.id)}" draggable="false"><b>${esc(r.customer)}</b><small>${esc(r.data.subject || r.data.items[0]?.desc || '')}</small></a><div><strong>${rs(r.total)}</strong><small>${esc(r.no)}, ${esc(age(r.stage_at))}</small></div>${n ? `<button data-next="${esc(r.id)}">Move to ${esc(n)}</button>` : ''}</article>`).join('') || `<p class="none">Nothing in ${esc(s)}</p>`}${c.length > show.length ? `<p class="none">${c.length - show.length} older ones are in Quotations</p>` : ''}</section>`; }).join('')}</div>`;
  const again = () => { if (location.hash === '#/process') boardView(root); };
  const by = (id) => S.quotes.find((r) => r.id === id);
  root.onclick = null;
  $('.line').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; tab = b.dataset.tab; root.querySelectorAll('.col').forEach((c) => c.classList.toggle('on', c.dataset.col === tab)); root.querySelectorAll('.line button').forEach((x) => x.setAttribute('aria-pressed', x === b)); [...root.querySelectorAll('.col')].find((c) => c.dataset.col === tab)?.scrollIntoView({ block: 'nearest', inline: 'center' }); };
  const board = $('.board');
  board.onclick = (e) => { const b = e.target.closest('[data-next]'); if (b) { const r = by(b.dataset.next); busy(b, () => send(r, nextStage(r.stage), again)); } };
  let drag = null;
  board.ondragstart = (e) => { const c = e.target.closest?.('.card'); if (!c) return; drag = c.dataset.id; e.dataTransfer.setData('text/plain', drag); e.dataTransfer.effectAllowed = 'move'; c.classList.add('lift'); };
  board.ondragend = () => { drag = null; board.querySelectorAll('.lift,.over').forEach((x) => x.classList.remove('lift', 'over')); };
  board.ondragover = (e) => { const c = e.target.closest('.col'); if (!drag || !c) return; e.preventDefault(); board.querySelectorAll('.over').forEach((x) => x !== c && x.classList.remove('over')); c.classList.add('over'); };
  board.ondrop = async (e) => { const c = e.target.closest('.col'), r = by(drag); if (!c || !r) return; e.preventDefault(); try { await send(r, c.dataset.col, again); } catch (x) { toast(x.message); } };
}

/* ---------- one quotation ---------- */
export async function detailView(root, id) {
  const r = S.quotes.find((x) => x.id === id);
  if (!r) { root.innerHTML = '<div class="empty"><h2>Quotation not found</h2><p>It may have been deleted.</p><a class="btn" href="#/quotes">All quotations</a></div>'; return; }
  const q = { ...r.data, no: r.no }, st = stages(); if (r.stage !== LOST && !st.includes(r.stage)) st.splice(1, 0, r.stage);
  const at = st.indexOf(r.stage), n = nextStage(r.stage);
  root.innerHTML = `<div class="jour ${r.stage === LOST ? 'dead' : ''}"><a class="back" href="#/quotes">All quotations</a>
      <div class="jh"><div><h1>${esc(r.customer)}</h1><p>${esc(r.no)}${q.subject ? ', ' + esc(q.subject) : ''}</p></div><strong>${rs(r.total)}</strong></div>
      <ol>${st.map((s, i) => `<li class="${i < at ? 'past' : i === at ? 'now' : ''}"><button data-to="${esc(s)}" ${i === at ? 'aria-current="step"' : ''} title="Move to ${esc(s)}"><i></i><span>${esc(s)}</span></button></li>`).join('')}</ol>
      <div class="ja"><p>${r.stage === LOST ? 'This quotation is marked as lost. Tap a stage to bring it back.' : r.stage === DELIVERED ? 'Delivered. This order is complete.' : `Now at ${esc(r.stage)}. Moved ${daysIn(r.stage_at) ? esc(age(r.stage_at)) + ' ago' : 'today'}.`}</p>${n ? `<button class="mv" data-to="${esc(n)}">Move to ${esc(n)}</button>` : ''}</div></div>
    <div class="acts bar"><button id="d-pdf" class="go">Download PDF</button><a class="btn" href="${esc(whatsapp(q))}" target="_blank" rel="noopener">WhatsApp</a><a class="btn" href="#/edit/${esc(id)}">Edit</a><a class="btn" href="#/copy/${esc(id)}">Copy</a>${[LOST, DELIVERED].includes(r.stage) ? '' : '<button id="d-lost">Mark as lost</button>'}${isOwner() ? '<button id="d-del" class="danger">Delete</button>' : ''}</div>
    <div class="two"><div class="paperbed">${sheet(q)}</div><aside><h2>History</h2><ul id="hist"><li>Loading…</li></ul></aside></div>`;
  const ol = $('.jour ol'), now = $('.jour .now'); if (now) ol.scrollLeft = now.offsetLeft - ol.clientWidth / 2 + now.offsetWidth / 2;
  const again = () => { if (location.hash === '#/q/' + id) detailView(root, id); };
  root.querySelectorAll('[data-to]').forEach((b) => { b.onclick = () => busy(b, () => send(r, b.dataset.to, again)); });
  $('#d-pdf').onclick = (e) => busy(e.currentTarget, () => pdf(q));
  if ($('#d-lost')) $('#d-lost').onclick = () => send(r, LOST, again);
  if ($('#d-del')) $('#d-del').onclick = () => {
    const d = $('#dlg'); d.innerHTML = `<form method="dialog"><h2>Delete ${esc(r.no)}?</h2><p>The quotation for ${esc(r.customer)} and its history will be removed. This cannot be undone.</p><div class="acts"><button>Keep it</button><button type="button" class="danger fill" id="x-yes">Delete</button></div></form>`;
    $('#x-yes').onclick = (e) => busy(e.currentTarget, async () => { await removeQuote(id); d.close(); location.hash = '#/quotes'; toast(r.no + ' deleted'); }); d.showModal();
  };
  try {
    const h = await moves(id); if (!$('#hist') || location.hash !== '#/q/' + id) return;
    $('#hist').innerHTML = h.reverse().map((m) => `<li><b>${m.from_stage ? esc(m.to_stage) : 'Quotation made'}</b><small>${esc(when(m.moved_at))}${m.by_email ? ', ' + esc(m.by_email.split('@')[0]) : ''}</small>${Object.entries(m.details || {}).map(([k, v]) => `<div>${esc(LABEL[k] || k)}: ${esc(k === 'date' ? nice(v) : v)}</div>`).join('')}${m.note ? `<div>${esc(m.note)}</div>` : ''}</li>`).join('');
  } catch (e) { if ($('#hist')) $('#hist').innerHTML = `<li>Could not load the history. ${esc(e.message)}</li>`; }
}
