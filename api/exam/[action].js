import { guard, json, body, seal, unseal, save, usage, rid, who, webhook, baseUrl } from '../_lib.js';
import { getCfg, getBank, getAssign } from '../_extra.js';
import { SURVEY, PTS_RED } from '../_questions.js';

const GRACE = 2500;
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clean = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

function perm(b) {
  const idx = b.o.map((_, k) => k);
  if (b.fixed) return idx;
  const dk = idx.filter(k => /^Je ne sais pas/.test(b.o[k]));
  return shuffle(idx.filter(k => !dk.includes(k))).concat(dk);
}
// chaque question est figée dans le jeton au départ : une modification de la banque n'affecte pas une épreuve en cours
const T = (st, it) => (it.type === 'QCM' ? st.cfg.tQcm : it.doc ? (st.cfg.tProc ?? st.cfg.tRed) : st.cfg.tRed);

function present(st) {
  if (st.i >= st.it.length) return { kind: 'survey', q: SURVEY.q, opts: SURVEY.o, n: st.it.length, total: st.it.length };
  const it = st.it[st.i];
  const base = { n: st.i + 1, total: st.it.length, type: it.type, T: T(st, it), left: Math.max(0, st.dl - Date.now()), sorties: st.sorties, maxSorties: st.cfg.maxSorties };
  if (it.type === 'QCM') return { ...base, kind: 'qcm', multi: !!it.m, q: it.q, img: it.img || null, alt: it.alt || '', opts: it.p.map(k => it.o[k]) };
  return { ...base, kind: 'red', t: it.t, c: it.c, q: it.q, max: 3000, doc: it.doc || null };
}
function nextQ(st) {
  st.paused = false;
  if (st.i < st.it.length) st.dl = Date.now() + T(st, st.it[st.i]) * 1000;
  return { state: 'question', token: seal(st), q: present(st) };
}

async function finish(req, st) {
  st.done = true;
  const n = st.it.length;
  for (let k = 0; k < n; k++) if (!st.res[k]) st.res[k] = { s: 'stop' };
  const isQ = k => st.it[k].type === 'QCM';
  const nQ = st.it.filter((_, k) => isQ(k)).length, nR = n - nQ;
  const okQ = st.res.filter((r, k) => isQ(k) && r.s === 'ok').length;
  const end = Date.now();
  const result = {
    aid: st.aid, uid: st.uid, user: st.user, ident: st.ident, startedAt: st.t0, endedAt: end,
    nQ, okQ, nR, ptsRed: PTS_RED, seuil: st.cfg.seuil, sorties: st.sorties, inc: st.inc, survey: st.survey ?? null,
    details: st.it.map((it, k) => ({ id: it.id, p: it.p || null, snap: it, ...st.res[k] }))
  };
  try { await save(`${st.test ? 'tests/' : ''}results/${st.uid}/${st.aid}.json`, { ...result, test: !!st.test }); } catch { return { state: 'done' }; }
  if (st.test) return { state: 'done' };
  const mins = Math.max(1, Math.round((end - st.t0) / 60000));
  await webhook({ embeds: [{
    title: 'Nouvelle copie à corriger',
    url: `${baseUrl(req)}/admin#${st.aid}`,
    color: 0x1d3f9e,
    description: `<@${st.uid}> · ${st.ident.nom} · ${st.ident.grade} · RIO ${st.ident.rio}`,
    fields: [
      { name: 'QCM', value: `${okQ} / ${nQ}`, inline: true },
      { name: 'Rédactions', value: `${st.res.filter((r, k) => !isQ(k) && r.s === 'rep').length} / ${nR} à corriger`, inline: true },
      { name: 'Sorties de page', value: `${st.sorties} / ${st.cfg.maxSorties}`, inline: true },
      { name: 'Durée', value: `${mins} min`, inline: true }
    ],
    timestamp: new Date(end).toISOString()
  }] });
  return { state: 'done' };
}

async function start(req, res, s) {
  const b = await body(req);
  const ident = { nom: clean(b.nom, 80), grade: clean(b.grade, 60), rio: clean(b.rio, 40) };
  if (!ident.nom || !ident.grade || !ident.rio) return json(res, 400, { error: 'Renseignez votre nom et prénom, votre grade et votre RIO.' });
  const cfg = await getCfg();
  // Mode test : les formateurs passent l'épreuve hors statistiques (rien n'est compté, pas de notification Discord)
  const test = !!s.staff;
  if (!test) {
    if (!cfg.open) return json(res, 403, { error: 'L’épreuve est actuellement fermée.' });
    const u = await usage(s.id, cfg);
    if (u.used >= u.allowed) return json(res, 403, { error: 'Vous avez utilisé toutes vos tentatives.' });
  }
  const { QCM, RED } = await getBank(await getAssign(s.id));
  const items = (cfg.shuffle ? shuffle(QCM) : QCM).concat(RED);
  if (!items.length) return json(res, 503, { error: 'Aucune question n’est configurée pour le moment.' });
  const aid = rid(), t0 = Date.now();
  await save(`${test ? 'tests/' : ''}started/${s.id}/${aid}.json`, { aid, uid: s.id, user: who(s), ident, at: t0, n: items.length, cfg, test });
  const st = {
    k: 'exam', aid, uid: s.id, user: who(s), ident, t0, test,
    cfg: { tQcm: cfg.tQcm, tRed: cfg.tRed, tProc: cfg.tProc, maxSorties: cfg.maxSorties, seuil: cfg.seuil },
    it: items.map(x => (x.type === 'QCM'
      ? { id: x.id, type: 'QCM', q: x.q, o: x.o, a: x.a, m: !!x.m, img: x.img || null, alt: x.alt || '', p: perm(x) }
      : { id: x.id, type: 'Rédaction', t: x.t, c: x.c, q: x.q, att: x.att, doc: x.doc || null })),
    i: 0, res: [], sorties: 0, inc: [], paused: false, done: false
  };
  json(res, 200, nextQ(st));
}

function open(res, s, b) {
  const st = unseal(b.token);
  if (!st || st.k !== 'exam' || st.uid !== s.id) { json(res, 400, { error: 'Jeton d’épreuve invalide.' }); return null; }
  if (st.done) { json(res, 200, { state: 'done' }); return null; }
  return st;
}
const paused = (res, st) => json(res, 200, { state: 'paused', reason: st.why, token: seal(st), sorties: st.sorties, maxSorties: st.cfg.maxSorties });

async function answer(req, res, s) {
  const b = await body(req);
  const st = open(res, s, b); if (!st) return;
  if (st.paused) return paused(res, st);

  if (st.i >= st.it.length) {
    if (b.incident) return json(res, 200, { state: 'question', token: seal(st), q: present(st) });
    st.survey = Number.isInteger(b.choice) && SURVEY.o[b.choice] ? SURVEY.o[b.choice] : null;
    return json(res, 200, await finish(req, st));
  }

  const i = st.i, it = st.it[i];
  if (b.incident) {
    st.sorties++;
    st.inc.push({ t: Date.now(), type: String(b.incident).slice(0, 80), q: i + 1 });
    st.res[i] = { s: 'sortie' };
    if (st.sorties >= st.cfg.maxSorties) return json(res, 200, { ...(await finish(req, st)), stopped: true });
    st.paused = true; st.why = 'sortie';
    return paused(res, st);
  }
  if (b.timeout || Date.now() > st.dl + GRACE) {
    st.res[i] = { s: 'temps' };
    st.paused = true; st.why = 'temps';
    return paused(res, st);
  }

  if (it.type === 'QCM') {
    const raw = it.m ? (Array.isArray(b.choices) ? b.choices : []) : (Number.isInteger(b.choice) ? [b.choice] : []);
    const shown = [...new Set(raw.filter(c => Number.isInteger(c) && c >= 0 && c < it.p.length))];
    if (!shown.length) return json(res, 400, { error: 'Choisissez au moins une réponse.' });
    const chosen = shown.map(c => it.p[c]).sort((x, y) => x - y);
    const good = it.a.slice().sort((x, y) => x - y);
    st.res[i] = { s: chosen.join() === good.join() ? 'ok' : 'ko', c: chosen };
  } else {
    st.res[i] = { s: 'rep', text: String(b.text ?? '').slice(0, 3000) };
  }
  st.i++;
  json(res, 200, nextQ(st));
}

async function resume(req, res, s) {
  const b = await body(req);
  const st = open(res, s, b); if (!st) return;
  if (!st.paused) return json(res, 200, { state: 'question', token: seal(st), q: present(st) });
  st.i++;
  json(res, 200, nextQ(st));
}

export default async function handler(req, res) {
  const a = req.query?.action;
  const s = guard(req, res, 'cand', 'POST'); if (!s) return;
  try {
    if (a === 'start') return await start(req, res, s);
    if (a === 'answer') return await answer(req, res, s);
    if (a === 'resume') return await resume(req, res, s);
    json(res, 404, { error: 'Introuvable' });
  } catch (e) {
    console.error(e);
    json(res, 500, { error: 'Erreur serveur, réessayez.' });
  }
}
