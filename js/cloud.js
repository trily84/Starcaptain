// Online saves. Every player has a copy on this device that always works, and one online that follows them everywhere.
// Two devices never overwrite each other: their progress is combined (see merge).
export const SB = 'https://pztjuavctfjvpcwisofa.supabase.co/rest/v1'; const KEY = 'sb_publishable_F5zNLiEqhukVIwV0KAQxtg_FqTu4E1s'; // public key: it can only call the two save functions
const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } } };
export const local = ls;
export const keyOf = (name) => String(name).trim().replace(/\s+/g, ' ').toLowerCase();
export const tidy = (name) => String(name).trim().replace(/\s+/g, ' ').slice(0, 24);
export const dev = ls.get('sc:dev') || (() => { const d = 'd' + Math.random().toString(36).slice(2, 10); ls.set('sc:dev', d); return d; })();

// ---------- combining two saves ----------
export const LOOK = ['ship', 'paint', 'trim', 'logo', 'name', 'engine', 'drive', 'finish', 'flame', 'parts'];
const arr = (v) => (Array.isArray(v) ? v : []), num = (v) => (Number.isFinite(+v) ? Math.max(0, +v) : 0), uni = (a, b) => [...new Set([...arr(a), ...arr(b)].filter((x) => typeof x === 'string'))];
export function merge(a, b) {
  const o = { v: 1, stamps: uni(a.stamps, b.stamps), own: uni(a.own, b.own), earned: {} };
  // each device only ever adds to its own star count, so the bigger number per device is always the newer one
  for (const m of [a.earned, b.earned]) for (const [k, n] of Object.entries(m && typeof m === 'object' ? m : {}).slice(0, 200)) o.earned[k] = Math.max(o.earned[k] || 0, num(n));
  for (const k of ['mission', 'launched', 'school', 'flew']) o[k] = Math.max(num(a[k]), num(b[k]));
  const n = num(b.lookAt) > num(a.lookAt) ? b : a; o.lookAt = num(n.lookAt); for (const k of LOOK) if (n[k] !== undefined) o[k] = n[k];
  const v = num(b.avAt) > num(a.avAt) ? b : a; if (v.avatar && typeof v.avatar === 'object') { o.avatar = v.avatar; o.avAt = num(v.avAt); if (typeof v.face === 'string') o.face = v.face; }
  const ph = new Map(); for (const p of [...arr(a.photos), ...arr(b.photos)]) if (p && typeof p.u === 'string') ph.set(p.u, { t: num(p.t), u: p.u }); o.photos = [...ph.values()].sort((x, y) => x.t - y.t).slice(-6);
  return o;
}
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort((p, q) => (p[0] < q[0] ? -1 : 1))) : x));

// ---------- talking to the database ----------
// Kids' tablets often block supabase.co, so the site's own address (/db, forwarded by Netlify) goes first.
const routes = /(^|\.)supabase/.test(location.hostname) ? [SB] : ['/db', SB];
export async function call(base, fn, body, keep) {
  const text = JSON.stringify(body), c = new AbortController(), t = setTimeout(() => c.abort(), 10000);
  try { const r = await fetch(`${base}/rpc/${fn}`, { method: 'POST', body: text, signal: c.signal, keepalive: !!keep && text.length < 60000, headers: { apikey: KEY, 'Content-Type': 'application/json' } }); if (!r.ok) throw new Error('save server ' + r.status); return await r.json(); } finally { clearTimeout(t); }
}
async function rpc(fn, body, keep) { let err; for (let i = 0; i < routes.length; i++) { try { return await call(routes[0], fn, body, keep); } catch (e) { err = e; routes.push(routes.shift()); } } throw err; }

// ---------- players on this device ----------
const rk = (k) => 'sc:p:' + k;
export const read = (k) => ls.get(rk(k));
export const players = () => { const o = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('sc:p:')) { const r = ls.get(k); if (r && r.name) o.push({ key: k.slice(5), name: r.name, at: r.at || 0 }); } } } catch {} return o.sort((a, b) => b.at - a.at); };
const mem = {}; // used when the browser refuses to store anything
const get = (k) => read(k) || mem[k], put = (k, r) => { mem[k] = r; ls.set(rk(k), r); };
let state = 'ok'; const tell = (s) => { state = s; dispatchEvent(new CustomEvent('cloud', { detail: s })); };
export const status = () => state;
let onMerge = () => {}; export const setOnMerge = (f) => { onMerge = f; };

/** Look a name up online. Returns the save, null for a new name, or throws when there is no internet. */
export const find = (name) => rpc('starcaptain_load', { p_name: keyOf(name) });
/** Everyone who plays: the online list and this device together, last player first. The last list is kept for when there is no internet. */
export const known = () => { const m = new Map(); for (const p of arr(ls.get('sc:list'))) if (p && typeof p.name === 'string' && p.name.trim()) m.set(keyOf(p.name), { key: keyOf(p.name), name: tidy(p.name), face: p.face, stickers: num(p.stickers), at: Date.parse(p.u) || 0 }); for (const p of players()) { const d = get(p.key).data || {}, o = m.get(p.key); m.set(p.key, { key: p.key, name: p.name, here: true, face: d.face || (o && o.face), stickers: Math.max(arr(d.stamps).length, o ? o.stickers : 0), at: Math.max(p.at, o ? o.at : 0) }); } return [...m.values()].sort((a, b) => b.at - a.at); };
export const refresh = async () => { const l = await rpc('starcaptain_list', {}); if (Array.isArray(l)) ls.set('sc:list', l); };
/** Put a player on this device, combined with what is already here. */
export function adopt(name, remote) {
  const k = keyOf(name), r = get(k) || { name: tidy(name), rev: null, seq: 0, dirty: true, data: merge({}, {}) };
  if (remote) { r.name = remote.name || r.name; r.data = merge(r.data, remote.data || {}); r.rev = remote.rev; r.dirty = canon(r.data) !== canon(merge(remote.data || {}, {})); }
  r.at = Date.now(); put(k, r); if (r.dirty) sync(k); return r;
}
let timer = 0;
export function store(k, data) { const r = get(k); if (!r) return; r.data = merge(data, {}); r.seq = (r.seq || 0) + 1; r.dirty = true; r.at = Date.now(); put(k, r); tell('wait'); clearTimeout(timer); timer = setTimeout(() => sync(k), 1500); }

const busy = new Set();
export async function sync(k, keep) {
  if (busy.has(k)) return; busy.add(k); let ok = false;
  try {
    for (let i = 0; i < 6; i++) {
      const r = get(k); if (!r || !r.dirty) { ok = true; break; }
      const a = await rpc('starcaptain_save', { p_name: k, p_display: r.name, p_data: r.data, p_base: r.rev }, keep), n = get(k);
      if (a.stale) { n.data = merge(n.data, a.data || {}); n.rev = a.rev; n.dirty = true; put(k, n); onMerge(k, n.data); continue; }
      n.rev = a.rev; if (n.seq === r.seq) n.dirty = false; put(k, n);
    }
  } catch { /* no internet: the copy on this device is safe and goes up later */ } finally { busy.delete(k); }
  tell(ok ? 'ok' : 'wait'); return ok;
}
/** Fetch what other devices did, then send what this one did. */
export async function pull(k) {
  try { const a = await find(k), r = get(k); if (a && r && a.rev !== r.rev) { const m = merge(r.data, a.data || {}); r.rev = a.rev; r.dirty = canon(m) !== canon(merge(a.data || {}, {})); r.data = m; put(k, r); onMerge(k, m); } else if (!a && r) { r.rev = null; r.dirty = true; put(k, r); } } catch { tell(get(k)?.dirty ? 'wait' : 'ok'); return; }
  await sync(k);
}
export const flushAll = () => { for (const p of players()) if (get(p.key)?.dirty) sync(p.key); };
addEventListener('online', flushAll); setInterval(flushAll, 30000);

// ---------- progress code from the first version ----------
export function readCode(text) {
  const m = String(text).replace(/\s+/g, '').match(/STAR1:([A-Za-z0-9+/=]+)/); if (!m) return null;
  try { const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0)))); return o && Array.isArray(o.stamps) ? o : null; } catch { return null; }
}
