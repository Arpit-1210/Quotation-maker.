import { num, r2, day, uid } from './util.js';

export const STATES = { '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand', '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', 10: 'Bihar', 11: 'Sikkim', 12: 'Arunachal Pradesh', 13: 'Nagaland', 14: 'Manipur', 15: 'Mizoram', 16: 'Tripura', 17: 'Meghalaya', 18: 'Assam', 19: 'West Bengal', 20: 'Jharkhand', 21: 'Odisha', 22: 'Chhattisgarh', 23: 'Madhya Pradesh', 24: 'Gujarat', 26: 'Dadra and Nagar Haveli and Daman and Diu', 27: 'Maharashtra', 29: 'Karnataka', 30: 'Goa', 31: 'Lakshadweep', 32: 'Kerala', 33: 'Tamil Nadu', 34: 'Puducherry', 35: 'Andaman and Nicobar Islands', 36: 'Telangana', 37: 'Andhra Pradesh', 38: 'Ladakh' };
export const STATE_NAMES = Object.values(STATES).sort();
export const UNITS = ['pcs', 'set', 'sq ft', 'r ft', 'metre', 'kg', 'box', 'day', 'job'];
export const RATES = [0, 3, 5, 12, 18, 28, 40];
export const gstOk = (g) => !g || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(g);

/* First stage and the last two are fixed. The ones between can be changed in Settings. */
export const FIRST = 'Quoted', DISPATCHED = 'Dispatched', DELIVERED = 'Delivered', LOST = 'Lost';
export const MIDDLE = ['Confirmed', 'Moulding', 'Finishing', 'Packing'];

const TERMS = 'Prices are valid until the date shown above.\nDelivery time starts after the advance is received.\nBalance is payable before dispatch.';
export const newProfile = (id, name, prefix, color, state = 'Jharkhand', addr = 'Ranchi, Jharkhand') => ({ id, name, prefix, color, state, addr, phone: '', email: '', gst: '', bank: '', terms: TERMS, logo: '' });
export const DEFAULT_PROFILES = [newProfile('propskart', 'Propskart', 'PK', '#7a1745'), newProfile('urbanpebbles', 'Urban Pebbles', 'UP', '#1f5f78')];

export const newLine = (o = {}) => ({ desc: '', hsn: '', qty: 1, unit: 'pcs', rate: '', disc: '', gst: 18, ...o });
export const newQuote = (p) => ({ id: uid(), prof: p.id, no: '', autoNo: true, date: day(), valid: day(15), subject: '', cust: { name: '', phone: '', addr: '', gst: '', state: p.state }, gst: true, items: [newLine()], disc: '', discType: '%', freight: '', freightGst: 18, adv: 50, terms: p.terms });

export function nextNo(prefix, quotes) {
  const pre = (prefix || 'QT') + '-'; let m = 0;
  for (const x of quotes) if (x.no.startsWith(pre)) { const n = parseInt(x.no.slice(pre.length), 10); if (n > m) m = n; }
  return pre + String(m + 1).padStart(3, '0');
}

export function calc(q, sellerState) {
  const L = q.items.map((i) => r2(num(i.qty) * num(i.rate) * (1 - Math.min(num(i.disc), 100) / 100)));
  const sub = r2(L.reduce((a, b) => a + b, 0));
  const disc = Math.min(sub, r2(q.discType === '%' ? sub * Math.min(num(q.disc), 100) / 100 : num(q.disc)));
  const fr = r2(num(q.freight)), by = {}, inter = !!q.cust.state && !!sellerState && q.cust.state !== sellerState;
  q.items.forEach((i, n) => { const g = num(i.gst); by[g] = (by[g] || 0) + (sub ? L[n] * (sub - disc) / sub : 0); });
  if (fr) { const g = num(q.freightGst); by[g] = (by[g] || 0) + fr; }
  const tax = [];
  if (q.gst) for (const g of Object.keys(by).map(Number).sort((a, b) => a - b)) {
    if (!g || !by[g]) continue; const b = r2(by[g]);
    if (inter) tax.push([`IGST ${g}%`, r2(b * g / 100)]);
    else { const h = r2(b * g / 200); tax.push([`CGST ${g / 2}%`, h], [`SGST ${g / 2}%`, h]); }
  }
  const raw = r2(sub - disc + fr + tax.reduce((a, t) => a + t[1], 0)), total = Math.round(raw);
  return { L, sub, disc, fr, tax, round: r2(total - raw), total, adv: Math.round(total * Math.min(num(q.adv), 100) / 100) };
}

const W = 'Zero One Two Three Four Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen'.split(' '), T = '  Twenty Thirty Forty Fifty Sixty Seventy Eighty Ninety'.split(' ');
function words(n) {
  if (n < 20) return W[n]; if (n < 100) return T[n / 10 | 0] + (n % 10 ? ' ' + W[n % 10] : '');
  for (const [v, w] of [[1e7, 'Crore'], [1e5, 'Lakh'], [1e3, 'Thousand'], [100, 'Hundred']]) if (n >= v) return words(Math.floor(n / v)) + ' ' + w + (n % v ? ' ' + words(n % v) : '');
}
export const inWords = (n) => `Rupees ${words(n)} only`;
