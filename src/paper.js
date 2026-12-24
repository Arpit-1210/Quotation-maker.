/* The quotation itself: on-screen sheet, PDF and WhatsApp text */
import { esc, money, num, nice, waLink, toast } from './util.js';
import { calc, inWords } from './calc.js';
import { profile } from './store.js';
import { img, photo } from './photo.js';

const hexOf = (p) => (/^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#7a1745');
const contact = (p) => [p.phone, p.email].filter(Boolean).join('  |  ');
const sums = (c, cur) => [['Subtotal', cur + money(c.sub)], ...(c.disc ? [['Discount', '- ' + cur + money(c.disc)]] : []), ...(c.fr ? [['Transport / fitting', cur + money(c.fr)]] : []), ...c.tax.map((t) => [t[0], cur + money(t[1])]), ...(c.round ? [['Round off', (c.round < 0 ? '- ' : '') + cur + money(Math.abs(c.round))]] : [])];

export function sheet(q) {
  const p = profile(q.prof), c = calc(q, p.state), D = q.items.some((i) => num(i.disc));
  return `<article class="sheet" style="--a:${hexOf(p)}"><div class="top"><div>${/^data:image\/(png|jpeg);/.test(p.logo || '') ? `<img src="${esc(p.logo)}" alt="">` : ''}<h3>${esc(p.name)}</h3><div class="pre">${esc(p.addr)}</div>${contact(p) ? `<div>${esc(contact(p))}</div>` : ''}${p.gst ? `<div>GSTIN: ${esc(p.gst)}</div>` : ''}</div><div class="rt"><h2>Quotation</h2><b>${esc(q.no)}</b><div>Date: ${esc(nice(q.date))}</div>${q.valid ? `<div>Valid until: ${esc(nice(q.valid))}</div>` : ''}</div></div>
  <p><b>To: ${esc(q.cust.name) || 'Customer name'}</b></p><div class="pre">${esc(q.cust.addr)}</div>${q.cust.phone ? `<div>${esc(q.cust.phone)}</div>` : ''}${q.cust.gst ? `<div>GSTIN: ${esc(q.cust.gst)}</div>` : ''}${q.subject ? `<p><b>Subject:</b> ${esc(q.subject)}</p>` : ''}
  <table><thead><tr><th class="opt">#</th><th>Item</th><th class="n">Qty</th><th class="n">Rate</th>${D ? '<th class="n opt">Disc</th>' : ''}${q.gst ? '<th class="n opt">GST</th>' : ''}<th class="n">Amount</th></tr></thead><tbody>${q.items.map((i, n) => `<tr><td class="opt">${n + 1}</td><td>${i.img ? `<div class="wp">${img(i.img, 'pi')}<div>` : ''}${esc(i.desc) || 'Item name'}${i.hsn ? `<small>HSN ${esc(i.hsn)}</small>` : ''}${i.img ? '</div></div>' : ''}</td><td class="n">${esc(i.qty)} ${esc(i.unit)}</td><td class="n">${money(num(i.rate))}</td>${D ? `<td class="n opt">${num(i.disc) ? num(i.disc) + '%' : ''}</td>` : ''}${q.gst ? `<td class="n opt">${num(i.gst)}%</td>` : ''}<td class="n">${money(c.L[n])}</td></tr>`).join('')}</tbody></table>
  <div class="sum">${sums(c, '₹').map((s) => `<div><span>${s[0]}</span><span>${s[1]}</span></div>`).join('')}<div class="big"><span>Total</span><span>₹${money(c.total)}</span></div></div>
  <p><b>In words:</b> ${inWords(c.total)}</p>${c.adv ? `<p><b>Advance to confirm (${num(q.adv)}%):</b> ₹${money(c.adv)}</p>` : ''}${p.bank ? `<p><b>Payment details</b></p><div class="pre">${esc(p.bank)}</div>` : ''}${q.terms ? `<p><b>Terms</b></p><div class="pre">${esc(q.terms)}</div>` : ''}<div class="sign">For ${esc(p.name)}<br><br><br>Authorised signatory</div></article>`;
}

export function whatsapp(q) {
  const p = profile(q.prof), c = calc(q, p.state);
  return waLink(q.cust.phone, `Hello${q.cust.name ? ' ' + q.cust.name : ''},\nPlease find our quotation ${q.no} dated ${nice(q.date)}${q.subject ? ' for ' + q.subject : ''}.\nTotal: ₹${money(c.total, 0)}${c.tax.length ? ' including GST' : ''}${q.valid ? '\nValid until: ' + nice(q.valid) : ''}\n\n${p.name}`);
}

const pt = (s) => String(s ?? '').replace(/₹/g, 'Rs. ').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—−]/g, '-').replace(/×/g, 'x').replace(/…/g, '...');

export async function pdf(q) {
  const p = profile(q.prof), c = calc(q, p.state);
  if (/[^\u0000-\u00ff]/.test(pt([p.name, p.addr, p.bank, q.no, q.subject, q.cust.name, q.cust.addr, q.terms, ...q.items.map((i) => i.desc + i.hsn)].join('')))) return toast('The PDF supports English letters only. Please change the Hindi or special characters.');
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  let missed = 0; const pics = await Promise.all(q.items.map((i) => (i.img ? photo(i.img).catch(() => { missed++; return null; }) : null)));
  const d = new jsPDF({ unit: 'mm', format: 'a4' }), L = 14, R = 196; let y = 16;
  const hex = hexOf(p), a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const font = (s, b) => { d.setFont('helvetica', b ? 'bold' : 'normal'); d.setFontSize(s); };
  const need = (h) => { if (y + h > 280) { d.addPage(); y = 18; } };
  const block = (s, w, size = 9.5, b = false) => { font(size, b); for (const l of d.splitTextToSize(pt(s), w)) { need(5); d.text(l, L, y); y += size * 0.47; } };
  if (p.logo) try { const i = d.getImageProperties(p.logo), k = Math.min(45 / i.width, 16 / i.height); d.addImage(p.logo, i.fileType, L, y - 4, i.width * k, i.height * k); y += i.height * k + 3; } catch { /* unreadable logo: print without it */ }
  let ry = 18; d.setTextColor(...a); font(20, true); d.text('QUOTATION', R, ry, { align: 'right' }); d.setTextColor(25); font(11, true); d.text(pt(q.no), R, ry += 7, { align: 'right' }); font(9.5); d.text('Date: ' + nice(q.date), R, ry += 5, { align: 'right' }); if (q.valid) d.text('Valid until: ' + nice(q.valid), R, ry += 5, { align: 'right' });
  block(p.name, 110, 15, true); block([p.addr, contact(p), p.gst && 'GSTIN: ' + p.gst].filter(Boolean).join('\n'), 110);
  y = Math.max(y, ry + 4) + 1; d.setDrawColor(...a); d.setLineWidth(0.9); d.line(L, y, R, y); y += 7;
  block('To: ' + q.cust.name, 180, 10.5, true); block([q.cust.addr, q.cust.phone, q.cust.gst && 'GSTIN: ' + q.cust.gst].filter(Boolean).join('\n'), 180);
  if (q.subject) { y += 2; block('Subject: ' + q.subject, 180, 10, true); }
  const D = q.items.some((i) => num(i.disc)), H = q.items.some((i) => i.hsn);
  const cols = [['#', (i, n) => n + 1], ...(pics.some(Boolean) ? [['Photo', () => '']] : []), ['Item', (i) => pt(i.desc)], ...(H ? [['HSN/SAC', (i) => pt(i.hsn)]] : []), ['Qty', (i) => i.qty + ' ' + i.unit], ['Rate (Rs.)', (i) => money(num(i.rate))], ...(D ? [['Disc', (i) => (num(i.disc) ? num(i.disc) + '%' : '')]] : []), ...(q.gst ? [['GST', (i) => num(i.gst) + '%']] : []), ['Amount (Rs.)', (i, n) => money(c.L[n])]];
  const cs = { 0: { cellWidth: 9 } }; cols.forEach((x, n) => { if (x[0] === 'Photo') cs[n] = { cellWidth: 25 }; else if (!['#', 'Item', 'HSN/SAC'].includes(x[0])) cs[n] = { halign: 'right' }; });
  autoTable(d, { startY: y + 2, margin: { left: L, right: 14, bottom: 18 }, head: [cols.map((x) => x[0])], body: q.items.map((i, n) => cols.map((x) => x[1](i, n))), theme: 'grid', styles: { font: 'helvetica', fontSize: 9, cellPadding: 2.2, textColor: 25, lineColor: 215, lineWidth: 0.15 }, headStyles: { fillColor: a, textColor: 255 }, columnStyles: cs, rowPageBreak: 'avoid', didDrawCell(h) { const s = h.section === 'body' && cols[h.column.index][0] === 'Photo' && pics[h.row.index]; if (!s) return; try { const m = d.getImageProperties(s), k = Math.min(21 / m.width, 21 / m.height), w = m.width * k, t = m.height * k; d.addImage(s, 'JPEG', h.cell.x + (h.cell.width - w) / 2, h.cell.y + (h.cell.height - t) / 2, w, t, q.items[h.row.index].img, 'FAST'); } catch { missed++; } }, didParseCell(h) { if (h.section === 'body') { h.cell.styles.valign = 'middle'; if (pics[h.row.index]) h.cell.styles.minCellHeight = 25; } if (h.section === 'head' && cs[h.column.index]?.halign) h.cell.styles.halign = 'right'; } });
  y = d.lastAutoTable.finalY + 7; const T = sums(c, 'Rs. '); need(T.length * 5.2 + 14); font(9.5);
  for (const s of T) { d.text(s[0], 122, y); d.text(s[1], R - 2, y, { align: 'right' }); y += 5.2; }
  d.setFillColor(...a); d.rect(119, y - 2.5, R - 119, 9, 'F'); d.setTextColor(255); font(11.5, true); d.text('Total', 122, y + 3.5); d.text('Rs. ' + money(c.total), R - 2, y + 3.5, { align: 'right' }); d.setTextColor(25); y += 14;
  block('In words: ' + inWords(c.total), 180, 9.5, true); if (c.adv) { y += 1; block(`Advance to confirm (${num(q.adv)}%): Rs. ${money(c.adv)}`, 180, 9.5, true); }
  for (const [h, t] of [['Payment details', p.bank], ['Terms', q.terms]]) if (t) { y += 4; need(12); block(h, 180, 10, true); block(t, 180); }
  need(28); y += 6; font(9.5); d.text(pt('For ' + p.name), R, y, { align: 'right' }); d.text('Authorised signatory', R, y + 18, { align: 'right' });
  const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); font(8); d.setTextColor(110); d.text(`${pt(q.no)}   Page ${i} of ${n}`, R, 291, { align: 'right' }); }
  d.save(`Quotation ${q.no} ${q.cust.name}`.replace(/[^\w -]+/g, '-').trim() + '.pdf');
  if (missed) toast('The PDF was made, but a product photo could not be loaded. Check the internet and download it again.');
}
