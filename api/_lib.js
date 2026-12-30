import crypto from 'node:crypto';

const E = process.env;

export const CFG_DEFAULT = {
  open: false,        // épreuve ouverte aux candidats
  tQcm: 60,           // secondes par QCM
  tRed: 300,          // secondes par mise en situation rédigée
  maxAttempts: 1,     // tentatives par candidat
  maxSorties: 3,      // sorties de page avant arrêt
  seuil: 70,          // % pour être admis
  shuffle: true       // ordre des QCM tiré au sort
};

export const REQUIRED_ENV = ['DISCORD_CLIENT_ID', 'DISCORD_CLIENT_SECRET', 'DISCORD_GUILD_ID', 'DISCORD_CANDIDATE_ROLE_IDS', 'DISCORD_STAFF_ROLE_IDS', 'SESSION_SECRET', 'BLOB_READ_WRITE_TOKEN'];
export const missingEnv = () => REQUIRED_ENV.filter(k => !E[k] && !(k === 'BLOB_READ_WRITE_TOKEN' && (E.LOCAL_STORE || E.KV_REST_API_URL || E.UPSTASH_REDIS_REST_URL || E.STORAGE_KV_REST_API_URL || E.STORAGE_UPSTASH_REDIS_REST_URL)));

/* ---------- chiffrement (sessions + jetons d'examen) ---------- */
const key = () => crypto.createHash('sha256').update('pa:' + (E.SESSION_SECRET || '')).digest();
export function seal(obj) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
}
export function unseal(s) {
  try {
    const b = Buffer.from(String(s), 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
    d.setAuthTag(b.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
  } catch { return null; }
}
export const rid = () => crypto.randomUUID();

/* ---------- HTTP ---------- */
export function json(res, code, obj) {
  res.statusCode = code;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}
export function redirect(res, to) { res.statusCode = 302; res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store'); res.end(); }
export function cookies(req) {
  const o = {};
  for (const p of (req.headers.cookie || '').split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }
  return o;
}
export function setCookie(res, name, val, maxAge) {
  const c = `${name}=${encodeURIComponent(val)}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
  const prev = res.getHeader('Set-Cookie');
  res.setHeader('Set-Cookie', prev ? [].concat(prev, c) : c);
}
export function baseUrl(req) {
  if (E.PUBLIC_URL) return E.PUBLIC_URL.replace(/\/$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return 'https://' + host;
}
export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  let raw = '';
  for await (const ch of req) raw += ch;
  try { return JSON.parse(raw || '{}'); } catch { return {}; }
}
export function session(req) {
  const s = unseal(cookies(req).pa_sess || '');
  if (!s || s.k !== 'sess' || s.exp < Date.now()) return null;
  return s;
}
/** role: 'any' | 'cand' (candidat ou staff) | 'staff' ; POST exige l'en-tête anti-CSRF */
export function guard(req, res, role = 'any', method = 'GET') {
  if (req.method !== method) { json(res, 405, { error: 'Méthode non autorisée' }); return null; }
  if (method !== 'GET' && req.headers['x-pa'] !== '1') { json(res, 403, { error: 'Requête refusée' }); return null; }
  const s = session(req);
  if (!s) { json(res, 401, { error: 'Session expirée, reconnectez-vous.' }); return null; }
  if (role === 'staff' && !s.staff) { json(res, 403, { error: 'Accès réservé au staff.' }); return null; }
  if (role === 'cand' && !s.cand && !s.staff) { json(res, 403, { error: 'Vous n’avez pas le rôle candidat.' }); return null; }
  return s;
}
export const ids = v => String(v || '').split(/[\s,;]+/).filter(Boolean);
export const who = s => ({ id: s.id, username: s.username, name: s.name, avatar: s.avatar });

/* ---------- stockage : Redis (Upstash) en priorité, sinon Vercel Blob privé, ou dossier local pour les tests ---------- */
let blobMod;
const B = async () => (blobMod ||= await import('@vercel/blob'));
const L = E.LOCAL_STORE;
const RURL = E.KV_REST_API_URL || E.UPSTASH_REDIS_REST_URL || E.STORAGE_KV_REST_API_URL || E.STORAGE_UPSTASH_REDIS_REST_URL;
const RTOK = E.KV_REST_API_TOKEN || E.UPSTASH_REDIS_REST_TOKEN || E.STORAGE_KV_REST_API_TOKEN || E.STORAGE_UPSTASH_REDIS_REST_TOKEN;
export const REDIS = !!(RURL && RTOK) && !L;
export async function redis(cmds) {
  const r = await fetch(RURL.replace(/\/$/, '') + '/pipeline', { method: 'POST', headers: { Authorization: 'Bearer ' + RTOK, 'Content-Type': 'application/json' }, body: JSON.stringify(cmds) });
  if (!r.ok) throw new Error('Redis ' + r.status);
  const out = await r.json();
  for (const x of out) if (x.error) throw new Error('Redis: ' + x.error);
  return out.map(x => x.result);
}
const K = p => 'pa:' + p, IDX = 'pa:idx';

export async function save(path, obj, overwrite = false) {
  const data = JSON.stringify(obj);
  if (REDIS) {
    const [ok] = await redis([overwrite ? ['SET', K(path), data] : ['SET', K(path), data, 'NX'], ['SADD', IDX, path]]);
    if (ok !== 'OK') throw new Error('exists');
    return;
  }
  if (L) {
    const fs = await import('node:fs/promises'); const p = (await import('node:path')).join(L, path);
    await fs.mkdir((await import('node:path')).dirname(p), { recursive: true });
    await fs.writeFile(p, data, { flag: overwrite ? 'w' : 'wx' });
    return;
  }
  const { put } = await B();
  await put(path, data, { access: 'private', addRandomSuffix: false, allowOverwrite: overwrite, contentType: 'application/json' });
}
export async function blobLoad(path) {
  const { get } = await B();
  const r = await get(path, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  return JSON.parse(await new Response(r.stream).text());
}
export async function load(path) {
  try {
    if (REDIS) { const [v] = await redis([['GET', K(path)]]); return v ? JSON.parse(v) : null; }
    if (L) { const fs = await import('node:fs/promises'); return JSON.parse(await fs.readFile((await import('node:path')).join(L, path), 'utf8')); }
    return await blobLoad(path);
  } catch { return null; }
}
export async function blobPaths(prefix) {
  const { list } = await B();
  const out = []; let cursor;
  do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs.map(b => b.pathname)); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  return out;
}
export async function paths(prefix) {
  if (REDIS) { const [all] = await redis([['SMEMBERS', IDX]]); return (all || []).filter(p => p.startsWith(prefix)).sort(); }
  if (L) {
    const fs = await import('node:fs/promises'); const P = await import('node:path');
    const root = P.join(L, prefix); const out = [];
    const walk = async d => { let es = []; try { es = await fs.readdir(d, { withFileTypes: true }); } catch { return; } for (const e of es) { const f = P.join(d, e.name); if (e.isDirectory()) await walk(f); else out.push(P.relative(L, f).split(P.sep).join('/')); } };
    await walk(root); return out;
  }
  return blobPaths(prefix);
}
async function loadMany(ps) {
  if (!ps.length) return [];
  if (REDIS) { const [vs] = await redis([['MGET', ...ps.map(K)]]); return vs.map(v => { try { return v ? JSON.parse(v) : null; } catch { return null; } }); }
  return Promise.all(ps.map(load));
}
export const loadAll = async prefix => (await loadMany(await paths(prefix))).filter(Boolean);

/* ---------- configuration et tentatives ---------- */
export async function getCfg() { return { ...CFG_DEFAULT, ...((await load('config.json')) || {}) }; }

export async function usage(uid, cfg) {
  const [started, results, voids, grants] = await Promise.all([
    loadAll(`started/${uid}/`), loadAll(`results/${uid}/`), paths('voids/'), load(`grants/${uid}.json`)
  ]);
  const voided = new Set(voids.map(p => p.slice(6, -5)));
  const done = new Set(results.map(r => r.aid));
  const counted = started.filter(a => !voided.has(a.aid));
  const allowed = cfg.maxAttempts + (grants?.n || 0);
  const history = started.sort((a, b) => a.at - b.at).map(a => ({ at: a.at, status: voided.has(a.aid) ? 'annulee' : done.has(a.aid) ? 'terminee' : 'interrompue' }));
  return { used: counted.length, allowed, history };
}

export async function audit(s, action, detail) {
  const t = Date.now();
  try { await save(`audit/${t}-${rid().slice(0, 8)}.json`, { t, by: who(s), action, detail }); } catch {}
}

/* ---------- webhook Discord ---------- */
export async function webhook(payload) {
  if (!E.DISCORD_WEBHOOK_URL) return false;
  try {
    const r = await fetch(E.DISCORD_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ allowed_mentions: { parse: [] }, ...payload }) });
    return r.ok;
  } catch { return false; }
}

/* ---------- calcul de la note (QCM automatique + rédactions corrigées par le staff) ---------- */
export function score(r, g) {
  const pts = g?.pts || {};
  const red = r.details.filter(d => d.id.startsWith('r')).reduce((t, d) => t + (d.s === 'rep' ? Math.max(0, Math.min(r.ptsRed, Number(pts[d.id]) || 0)) : 0), 0);
  const max = r.nQ + r.nR * r.ptsRed, total = r.okQ + red;
  const pct = max ? Math.round(total / max * 100) : 0;
  return { qcm: r.okQ, red, total, max, pct, note: max ? Math.round(total / max * 200) / 10 : 0, admis: pct >= r.seuil, final: !!g?.final };
}

/* suppression d'un document JSON (utilisée pour les tests formateurs uniquement) */
export async function remove(path) {
  if (REDIS) { await redis([['DEL', K(path)], ['SREM', IDX, path]]); return; }
  if (L) { const fs = await import('node:fs/promises'); await fs.rm((await import('node:path')).join(L, path), { force: true }); return; }
  const { del } = await B();
  await del(path);
}
