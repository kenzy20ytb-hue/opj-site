import { load, REDIS, redis } from './_lib.js';

export const CFG = { open: false, tQcm: 60, tRed: 300, tProc: 300, maxAttempts: 1, maxSorties: 3, seuil: 70, shuffle: true };
export async function getCfg() {
  const c = (await load('config.json')) || {};
  const o = { ...CFG };
  for (const k of Object.keys(CFG)) if (c[k] !== undefined) o[k] = c[k];
  // procédures : tant qu'elles n'ont pas de temps réglé, elles gardent celui des mises en situation
  if (c.tProc === undefined) o.tProc = o.tRed;
  return o;
}

// Note : 1 point par QCM + points des rédactions donnés par le staff
export function score(r, g) {
  const pts = g?.pts || {};
  const red = r.details.filter(d => d.id.startsWith('r')).reduce((t, d) => t + (d.s === 'rep' ? Math.max(0, Math.min(r.ptsRed, Number(pts[d.id]) || 0)) : 0), 0);
  const max = r.nQ + r.nR * r.ptsRed, total = r.okQ + red;
  const pct = max ? Math.round(total / max * 100) : 0;
  return { qcm: r.okQ, red, total, max, pct, note: max ? Math.round(total / max * 200) / 10 : 0, admis: pct >= r.seuil, final: !!g?.final };
}

// Fichiers binaires (logo, photo de fond) : Redis, sinon Vercel Blob privé, ou dossier local pour les tests
const L = process.env.LOCAL_STORE;
const BK = p => 'pa:bin:' + p;
export async function putBin(path, buf, type) {
  if (REDIS) { await redis([['SET', BK(path), JSON.stringify({ type, b64: Buffer.from(buf).toString('base64') })]]); return; }
  if (L) { const fs = await import('node:fs/promises'); await fs.mkdir(L, { recursive: true }); await fs.writeFile(`${L}/${path}`, buf); await fs.writeFile(`${L}/${path}.type`, type); return; }
  const { put } = await import('@vercel/blob');
  await put(path, buf, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: type });
}
export async function blobGetBin(path) {
  const { get } = await import('@vercel/blob');
  const r = await get(path, { access: 'private', useCache: false });
  if (!r || r.statusCode !== 200 || !r.stream) return null;
  return { buf: Buffer.from(await new Response(r.stream).arrayBuffer()), type: r.blob.contentType || 'image/jpeg' };
}
export async function getBin(path) {
  try {
    if (REDIS) { const [v] = await redis([['GET', BK(path)]]); if (!v) return null; const o = JSON.parse(v); return { buf: Buffer.from(o.b64, 'base64'), type: o.type }; }
    if (L) { const fs = await import('node:fs/promises'); return { buf: await fs.readFile(`${L}/${path}`), type: await fs.readFile(`${L}/${path}.type`, 'utf8') }; }
    return await blobGetBin(path);
  } catch { return null; }
}
export async function delBin(path) {
  try {
    if (REDIS) { await redis([['DEL', BK(path)]]); return; }
    if (L) { const fs = await import('node:fs/promises'); await fs.rm(`${L}/${path}`, { force: true }); return; }
    const { del } = await import('@vercel/blob'); await del(path);
  } catch {}
}

/* ---------- personnalisation (propriétaire) ---------- */
import { QCM as QCM0, RED as RED0 } from './_questions.js';
export const SITE = { name: 'Centre d’examen OPJ', sub: 'Concours police municipale', heroTitle: 'Concours OPJ de la police municipale', heroText: 'QCM et mises en situation rédigées, chronométrés et surveillés. Connectez-vous avec le compte Discord inscrit sur le serveur pour accéder à votre épreuve.', color: '#1d3f9e' };
export async function getSite() { return { ...SITE, ...((await load('site.json')) || {}) }; }
// Questionnaires : 1 = original (bank.json, ou code par défaut), 2 à 4 = bank2.json à bank4.json
export const NB_SETS = 4;
import { SEED_SETS } from './_sets.js';
// Les banques enregistrées ne gardent pas forcément le modèle de document (tablette) :
// on le reprend des questions d'origine par identifiant, et on ajoute les mises en situation à tablette manquantes.
const DOC0 = Object.fromEntries(RED0.filter(d => d.doc).map(d => [d.id, d.doc]));
function withDocs(list) {
  const have = new Set(list.map(x => x.id));
  const fixed = list.map(x => (x.doc || !DOC0[x.id] ? x : { ...x, doc: DOC0[x.id] }));
  return fixed.concat(RED0.filter(d => d.doc && !have.has(d.id)));
}
export async function getBank(n = 1) {
  const set = Number(n) > 1 ? Math.min(Number(n), NB_SETS) : 1;
  const c = await load(set === 1 ? 'bank.json' : `bank${set}.json`);
  if (set > 1) {
    const seed = c ? null : SEED_SETS[set];
    const QCM = ((c?.qcm || seed || [])).map(x => ({ ...x, type: 'QCM' }));
    const RED = ((c?.red?.length ? withDocs(c.red) : RED0)).map(x => ({ ...x, type: 'Rédaction' }));
    return { QCM, RED, BANK: Object.fromEntries([...QCM, ...RED].map(x => [x.id, x])), custom: !!c, set };
  }
  const QCM = ((c?.qcm || c?.red) ? (c.qcm || []) : QCM0).map(x => ({ ...x, type: 'QCM' }));
  const RED = ((c?.qcm || c?.red) ? withDocs(c.red || []) : RED0).map(x => ({ ...x, type: 'Rédaction' }));
  return { QCM, RED, BANK: Object.fromEntries([...QCM, ...RED].map(x => [x.id, x])), custom: !!(c?.qcm || c?.red), set: 1 };
}
export async function getAssign(uid) {
  const a = await load(`assign/${uid}.json`);
  return Number(a?.n) > 1 ? Math.min(Number(a.n), NB_SETS) : 1;
}
