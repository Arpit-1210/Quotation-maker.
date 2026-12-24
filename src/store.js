/* One interface, two back ends: Supabase when the env vars are set, this browser otherwise (for local testing). */
import { createClient } from '@supabase/supabase-js';
import { DEFAULT_PROFILES, MIDDLE, FIRST, DISPATCHED, DELIVERED, LOST } from './calc.js';
import { copy } from './util.js';

const url = import.meta.env.VITE_SUPABASE_URL, key = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const sb = url && key ? createClient(url, key) : null;
export const S = { me: null, quotes: [], items: [], profiles: copy(DEFAULT_PROFILES), middle: [...MIDDLE] };
export const isOwner = () => S.me?.role === 'owner';
export const stages = () => [FIRST, ...S.middle, DISPATCHED, DELIVERED];
/* Stages renamed or removed in Settings still show while a quotation sits in them */
export const boardStages = () => { const s = stages(); for (const q of S.quotes) if (q.stage !== LOST && !s.includes(q.stage)) s.splice(-2, 0, q.stage); return s; };
export const nextStage = (s) => { const a = stages(), i = a.indexOf(s); return s === LOST ? null : i < 0 ? a[1] : a[i + 1] || null; };
export const profile = (id) => S.profiles.find((p) => p.id === id) || S.profiles[0];

const ls = { get: (k) => { try { return JSON.parse(localStorage.getItem('qm-' + k)) || []; } catch { return []; } }, set: (k, v) => localStorage.setItem('qm-' + k, JSON.stringify(v)) };
const ok = ({ data, error }) => { if (error) throw Object.assign(new Error(/fetch|network/i.test(error.message) ? 'No internet. Check the connection and try again.' : error.message), { code: error.code }); return data; };
async function all(make) { const out = []; for (let i = 0; ; i += 1000) { const d = ok(await make().range(i, i + 999)); out.push(...d); if (d.length < 1000) return out; } }

export async function session() {
  if (!sb) { S.me = { email: 'This browser', role: 'owner' }; return true; }
  const { data } = await sb.auth.getSession(); if (!data.session) return false;
  const me = ok(await sb.from('qm_users').select('email,role').eq('user_id', data.session.user.id).maybeSingle());
  if (!me) { await sb.auth.signOut({ scope: 'local' }); throw new Error('This login does not have access to quotations.'); }
  S.me = me; return true;
}
export async function signIn(email, password) {
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw new Error(/invalid login/i.test(error.message) ? 'Wrong email or password' : /api key/i.test(error.message) ? 'The app key is wrong. Check VITE_SUPABASE_ANON_KEY on Render.' : error.message);
}
export async function signOut() { await sb?.auth.signOut({ scope: 'local' }); S.me = null; S.quotes = []; S.items = []; }

export async function load() {
  const [quotes, docs] = sb
    ? await Promise.all([all(() => sb.from('qm_quotes').select('*').order('created_at', { ascending: false }).order('id')), all(() => sb.from('qm_docs').select('*').order('kind').order('id'))])
    : [ls.get('quotes').sort((a, b) => b.created_at.localeCompare(a.created_at)), ls.get('docs')];
  S.quotes = quotes; S.items = docs.filter((d) => d.kind === 'item').map((d) => d.data);
  const saved = docs.filter((d) => d.kind === 'profile').map((d) => d.data);
  S.profiles = [...copy(DEFAULT_PROFILES).map((p) => saved.find((x) => x.id === p.id) || p), ...saved.filter((x) => !DEFAULT_PROFILES.some((p) => p.id === x.id))];
  S.middle = docs.find((d) => d.kind === 'setting' && d.id === 'stages')?.data?.middle || [...MIDDLE];
}

export async function saveQuote(q, total) {
  const data = copy(q); delete data.autoNo;
  if (sb) return ok(await sb.rpc('qm_save', { p_id: q.id, p_no: q.no, p_customer: q.cust.name, p_total: total, p_data: data }));
  const a = ls.get('quotes'); if (a.some((x) => x.no === q.no && x.id !== q.id)) throw Object.assign(new Error('duplicate'), { code: '23505' });
  const now = new Date().toISOString(), old = a.find((x) => x.id === q.id), row = { id: q.id, no: q.no, customer: q.cust.name, total, data, updated_at: now };
  if (old) Object.assign(old, row); else { a.push({ ...row, stage: FIRST, stage_at: now, created_at: now }); ls.set('moves', [...ls.get('moves'), { quote_id: q.id, from_stage: null, to_stage: FIRST, details: {}, by_email: '', moved_at: now }]); }
  ls.set('quotes', a);
}
export async function move(row, to, note = '', details = {}) {
  if (sb) ok(await sb.rpc('qm_move', { p_id: row.id, p_from: row.stage, p_to: to, p_note: note, p_details: details }));
  else {
    const a = ls.get('quotes'), x = a.find((y) => y.id === row.id), now = new Date().toISOString();
    ls.set('moves', [...ls.get('moves'), { quote_id: row.id, from_stage: x.stage, to_stage: to, note, details, by_email: '', moved_at: now }]);
    x.stage = to; x.stage_at = now; ls.set('quotes', a);
  }
  row.stage = to; row.stage_at = new Date().toISOString();
}
export async function moves(id) { return sb ? ok(await sb.from('qm_moves').select('*').eq('quote_id', id).order('moved_at')) : ls.get('moves').filter((m) => m.quote_id === id); }
export async function removeQuote(id) {
  if (sb) { const d = ok(await sb.from('qm_quotes').delete().eq('id', id).select('id')); if (!d.length) throw new Error('Only the owner can delete a quotation.'); }
  else { ls.set('quotes', ls.get('quotes').filter((x) => x.id !== id)); ls.set('moves', ls.get('moves').filter((x) => x.quote_id !== id)); }
  S.quotes = S.quotes.filter((x) => x.id !== id);
}
export async function putDocs(kind, list) {
  const rows = list.map((d) => ({ kind, id: d.id, data: copy(d) })); if (!rows.length) return;
  if (sb) return ok(await sb.from('qm_docs').upsert(rows));
  ls.set('docs', [...ls.get('docs').filter((x) => !rows.some((r) => r.kind === x.kind && r.id === x.id)), ...rows]);
}
export async function dropDocs(kind, ids) {
  if (!ids.length) return;
  if (sb) return ok(await sb.from('qm_docs').delete().eq('kind', kind).in('id', ids));
  ls.set('docs', ls.get('docs').filter((x) => !(x.kind === kind && ids.includes(x.id))));
}
