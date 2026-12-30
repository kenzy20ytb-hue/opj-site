import { guard, json, body, save, load, paths, loadAll, audit, who, webhook, missingEnv, baseUrl, ids, REDIS, redis, blobPaths, blobLoad, remove } from '../_lib.js';
import { getCfg, score, putBin, delBin, getBank, getSite, SITE, blobGetBin } from '../_extra.js';
import { BANK as BANK0, PTS_RED } from '../_questions.js';

const E = process.env;
const STALE = 3 * 3600e3;
const byKey = async (prefix, cut) => Object.fromEntries(await Promise.all((await paths(prefix)).map(async p => [p.slice(cut, -5), await load(p)])));

async function collect() {
  const [cfg, started, results, voids, grants, grades] = await Promise.all([
    getCfg(), loadAll('started/'), loadAll('results/'), byKey('voids/', 6), byKey('grants/', 7), byKey('grades/', 7)
  ]);
  const res = Object.fromEntries(results.map(r => [r.aid, r]));
  const now = Date.now(), per = {};
  const rows = started.map(a => {
    const r = res[a.aid], v = voids[a.aid], g = grades[a.aid];
    const sc = r ? score(r, g) : null;
    const status = v ? 'annulee' : r ? (sc.final ? 'corrigee' : 'a_corriger') : (now - a.at > STALE ? 'interrompue' : 'en_cours');
    if (!v) per[a.uid] = (per[a.uid] || 0) + 1;
    return {
      aid: a.aid, uid: a.uid, user: a.user, ident: a.ident || null, at: a.at, endedAt: r?.endedAt || null, status,
      qcm: r ? `${r.okQ} / ${r.nQ}` : null, note: sc?.final ? sc.note : null, admis: sc?.final ? sc.admis : null,
      sorties: r?.sorties ?? null, voidReason: v?.reason || null
    };
  }).sort((x, y) => y.at - x.at);
  for (const r of rows) r.attempts = { used: per[r.uid] || 0, allowed: cfg.maxAttempts + (grants[r.uid]?.n || 0) };
  return { cfg, rows };
}

// Tests formateurs : enregistrés à part (préfixe tests/), jamais comptés dans les statistiques
async function testRows() {
  const [started, results, grades] = await Promise.all([loadAll('tests/started/'), loadAll('tests/results/'), byKey('grades/', 7)]);
  const res = Object.fromEntries(results.map(r => [r.aid, r]));
  const now = Date.now();
  return started.map(a => {
    const r = res[a.aid], g = grades[a.aid];
    const sc = r ? score(r, g) : null;
    const status = r ? (sc.final ? 'corrigee' : 'a_corriger') : (now - a.at > STALE ? 'interrompue' : 'en_cours');
    return {
      aid: a.aid, uid: a.uid, user: a.user, ident: a.ident || null, at: a.at, endedAt: r?.endedAt || null, status, test: true,
      qcm: r ? `${r.okQ} / ${r.nQ}` : null, note: sc?.final ? sc.note : null, admis: sc?.final ? sc.admis : null, sorties: r?.sorties ?? null
    };
  }).sort((x, y) => y.at - x.at);
}

async function overview(req, res, s) {
  const [{ cfg, rows }, bk, tests] = await Promise.all([collect(), getBank(), testRows()]);
  const auditLog = (await loadAll('audit/')).sort((a, b) => b.t - a.t).slice(0, 150);
  const fin = rows.filter(r => r.status === 'corrigee');
  json(res, 200, {
    me: who(s), owner: ids(E.OWNER_IDS).includes(s.id), cfg, rows, tests, audit: auditLog, missing: missingEnv(), webhook: !!E.DISCORD_WEBHOOK_URL,
    bank: { qcm: bk.QCM.length, red: bk.RED.length, ptsRed: PTS_RED, custom: bk.custom },
    stats: {
      candidats: new Set(rows.map(r => r.uid)).size,
      aCorriger: rows.filter(r => r.status === 'a_corriger').length,
      corrigees: fin.length,
      enCours: rows.filter(r => r.status === 'en_cours').length,
      reussite: fin.length ? Math.round(fin.filter(r => r.admis).length / fin.length * 100) : null,
      moyenne: fin.length ? Math.round(fin.reduce((t, r) => t + r.note, 0) / fin.length * 10) / 10 : null,
      incidents: rows.reduce((t, r) => t + (r.sorties || 0), 0)
    }
  });
}

const valid = (aid, uid) => /^[\w-]+$/.test(aid || '') && /^\d+$/.test(uid || '');

async function attempt(req, res) {
  const { aid, uid } = req.query;
  if (!valid(aid, uid)) return json(res, 400, { error: 'Paramètres invalides' });
  const pre = req.query.test === '1' ? 'tests/' : '';
  const [r, a, v, g] = await Promise.all([load(`${pre}results/${uid}/${aid}.json`), load(`${pre}started/${uid}/${aid}.json`), load(`voids/${aid}.json`), load(`grades/${aid}.json`)]);
  if (!a) return json(res, 404, { error: 'Tentative introuvable' });
  let out = null;
  if (r) {
    const { BANK } = await getBank();
    out = {
      ...r, score: score(r, g),
      details: r.details.map(d => {
        const b = d.snap || BANK[d.id] || BANK0[d.id];
        if (!b) return { id: d.id, type: d.id.startsWith('r') ? 'Rédaction' : 'QCM', multi: false, q: '(question supprimée de la banque)', opts: [], good: [], chosen: d.c ?? null, t: '(question supprimée)', c: '', att: [], text: d.text ?? null, s: d.s };
        if (b.type === 'QCM') return { id: d.id, type: b.type, multi: !!b.m, q: b.q, img: b.img || null, opts: b.o, good: b.a, chosen: d.c ?? null, s: d.s };
        return { id: d.id, type: b.type, t: b.t, c: b.c, q: b.q, att: b.att, text: d.text ?? null, s: d.s };
      })
    };
  }
  json(res, 200, { started: a, result: out, grade: g, void: v });
}

/* ---------- notification Discord détaillée de la note finale ---------- */
const cut = (t, n) => { t = String(t ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
const frn = n => String(n).replace('.', ',');
const LET = 'ABCDEFGHIJ';
const STAT = { temps: 'Annulée : temps dépassé', sortie: 'Annulée : sortie de page', stop: 'Non traitée : épreuve arrêtée' };
function chunks(lines, max = 3800) {
  const out = []; let cur = '';
  for (const l of lines) { if (cur && cur.length + l.length + 2 > max) { out.push(cur); cur = ''; } cur += (cur ? '\n\n' : '') + l; }
  if (cur) out.push(cur);
  return out;
}
async function sendDetails(req, r, g, sc, name) {
  const { BANK } = await getBank();
  const url = `${baseUrl(req)}/admin#${r.aid}`, color = sc.admis ? 0x17703f : 0xb3202f;
  const red = [], qcm = [];
  let nq = 0;
  for (const d of r.details) {
    const b = d.snap || BANK[d.id] || BANK0[d.id];
    const isQ = b ? b.type === 'QCM' : !d.id.startsWith('r');
    if (isQ) {
      nq++;
      if (d.s === 'ok') continue;
      const q = b ? cut(b.q, 160) : '(question supprimée)';
      const opt = i => b ? `${LET[i]}. ${cut(b.o[i], 70)}` : LET[i];
      const lines = [`**${nq}.** ${q}`];
      if (STAT[d.s]) lines.push(`⏱️ ${STAT[d.s]}`);
      else lines.push(`❌ Réponse : ${(d.c || []).map(opt).join(' · ') || '—'}`);
      if (b) lines.push(`✅ Attendu : ${b.a.map(opt).join(' · ')}`);
      qcm.push(lines.join('\n'));
    } else {
      const pts = g.pts?.[d.id] ?? 0, com = g.com?.[d.id];
      const lines = [`**${b ? cut(b.t, 120) : d.id}** — **${frn(pts)} / ${r.ptsRed}**`];
      if (d.s !== 'rep') lines.push(`_${STAT[d.s] || 'Pas de réponse'}_`);
      else if (!String(d.text || '').trim()) lines.push('_Réponse vide_');
      if (com) lines.push(`📝 ${cut(com, 700)}`);
      red.push(lines.join('\n'));
    }
  }
  const send = (title, description) => webhook({ embeds: [{ title: cut(title, 250), url, color, description }] });
  const rp = chunks(red);
  for (let i = 0; i < rp.length; i++) await send(`Mises en situation · ${name}${rp.length > 1 ? ` (${i + 1}/${rp.length})` : ''}`, rp[i]);
  if (!qcm.length) await send(`QCM · ${name}`, `✅ Aucune erreur : ${r.okQ} / ${r.nQ}`);
  else {
    const qp = chunks(qcm);
    for (let i = 0; i < qp.length; i++) await send(`Erreurs au QCM · ${name} · ${r.nQ - r.okQ} erreur${r.nQ - r.okQ > 1 ? 's' : ''}${qp.length > 1 ? ` (${i + 1}/${qp.length})` : ''}`, qp[i]);
  }
}

async function notify(req, r, g, sc, name, by) {
  await webhook({ embeds: [{
    title: sc.admis ? 'Concours réussi' : 'Concours non réussi',
    url: `${baseUrl(req)}/admin#${r.aid}`,
    color: sc.admis ? 0x17703f : 0xb3202f,
    description: `<@${r.uid}> · ${name}${r.ident ? ` · ${r.ident.grade} · RIO ${r.ident.rio}` : ''}`,
    fields: [
      { name: 'Note finale', value: `${String(sc.note).replace('.', ',')} / 20 (${sc.pct} %)`, inline: true },
      { name: 'QCM', value: `${sc.qcm} / ${r.nQ}`, inline: true },
      { name: 'Rédactions', value: `${String(sc.red).replace('.', ',')} / ${r.nR * r.ptsRed}`, inline: true },
      { name: 'Corrigé par', value: by || '—', inline: true }
    ],
    timestamp: new Date().toISOString()
  }] });
  try { await sendDetails(req, r, g, sc, name); } catch (e) { console.error(e); }
}
async function resend(req, res, s) {
  const b = await body(req);
  if (!valid(b.aid, b.uid)) return json(res, 400, { error: 'Paramètres invalides' });
  const [r, g] = await Promise.all([load(`results/${b.uid}/${b.aid}.json`), load(`grades/${b.aid}.json`)]);
  if (!r) return json(res, 404, { error: 'Copie introuvable' });
  if (!g?.final) return json(res, 400, { error: 'Validez d’abord la note finale.' });
  if (!E.DISCORD_WEBHOOK_URL) return json(res, 400, { error: 'Aucun webhook configuré.' });
  const name = r.ident?.nom || r.user.name;
  await notify(req, r, g, score(r, g), name, g.by?.name);
  await audit(s, 'Résultat renvoyé sur Discord', name);
  json(res, 200, { ok: true });
}

// masquer / montrer la correction dans l'espace du candidat
async function visibility(req, res, s) {
  const b = await body(req);
  if (!valid(b.aid, b.uid)) return json(res, 400, { error: 'Paramètres invalides' });
  const [r, g] = await Promise.all([load(`results/${b.uid}/${b.aid}.json`), load(`grades/${b.aid}.json`)]);
  if (!r || !g) return json(res, 404, { error: 'Copie introuvable' });
  g.hide = !!b.hide;
  await save(`grades/${b.aid}.json`, g, true);
  await audit(s, g.hide ? 'Correction masquée au candidat' : 'Correction rendue visible au candidat', r.ident?.nom || r.user.name);
  json(res, 200, { ok: true, hide: g.hide });
}

async function grade(req, res, s) {
  const b = await body(req);
  if (!valid(b.aid, b.uid)) return json(res, 400, { error: 'Paramètres invalides' });
  const pre = b.test ? 'tests/' : '';
  const r = await load(`${pre}results/${b.uid}/${b.aid}.json`);
  if (!r) return json(res, 404, { error: 'Copie introuvable' });
  const prev = await load(`grades/${b.aid}.json`);
  const pts = {}, com = {};
  for (const d of r.details.filter(d => d.id.startsWith('r'))) {
    const n = Math.round(Number(b.pts?.[d.id]) * 2) / 2;
    pts[d.id] = d.s === 'rep' && Number.isFinite(n) ? Math.min(r.ptsRed, Math.max(0, n)) : 0;
    com[d.id] = String(b.com?.[d.id] || '').slice(0, 500);
  }
  const g = { pts, com, final: !!b.final, t: Date.now(), by: who(s), hide: !!prev?.hide };
  await save(`grades/${b.aid}.json`, g, true);
  const sc = score(r, g);
  const name = r.ident?.nom || r.user.name;
  if (g.final) {
    await audit(s, prev?.final ? 'Note finale modifiée' : 'Copie corrigée', `${name} · ${String(sc.note).replace('.', ',')} / 20 · ${sc.admis ? 'Admis' : 'Non admis'}`);
    if (!prev?.final || prev && score(r, prev).note !== sc.note) {
      await notify(req, r, g, sc, name, s.name);
    }
  }
  json(res, 200, { ok: true, score: sc });
}

async function config(req, res, s) {
  const b = await body(req);
  const cur = await getCfg();
  const int = (v, lo, hi, d) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
  const next = {
    open: typeof b.open === 'boolean' ? b.open : cur.open,
    shuffle: typeof b.shuffle === 'boolean' ? b.shuffle : cur.shuffle,
    tQcm: int(b.tQcm, 10, 600, cur.tQcm),
    tRed: int(b.tRed, 30, 1800, cur.tRed),
    tProc: int(b.tProc, 60, 7200, cur.tProc),
    maxAttempts: int(b.maxAttempts, 1, 20, cur.maxAttempts),
    maxSorties: int(b.maxSorties, 1, 20, cur.maxSorties),
    seuil: int(b.seuil, 1, 100, cur.seuil)
  };
  await save('config.json', next, true);
  const changed = Object.keys(next).filter(k => next[k] !== cur[k]).map(k => `${k} : ${cur[k]} → ${next[k]}`);
  if (changed.length) await audit(s, 'Paramètres modifiés', changed.join(' · '));
  json(res, 200, { cfg: next });
}

async function grant(req, res, s) {
  const b = await body(req);
  if (!/^\d+$/.test(b.uid || '')) return json(res, 400, { error: 'Candidat invalide' });
  const g = (await load(`grants/${b.uid}.json`)) || { n: 0, log: [] };
  g.n++; g.log.push({ t: Date.now(), by: who(s), reason: String(b.reason || '').slice(0, 300) });
  await save(`grants/${b.uid}.json`, g, true);
  await audit(s, 'Tentative supplémentaire accordée', `${String(b.name || b.uid).slice(0, 80)}${b.reason ? ' · ' + String(b.reason).slice(0, 200) : ''}`);
  json(res, 200, { ok: true, n: g.n });
}

async function voidAttempt(req, res, s) {
  const b = await body(req);
  if (!/^[\w-]+$/.test(b.aid || '')) return json(res, 400, { error: 'Tentative invalide' });
  const reason = String(b.reason || '').trim().slice(0, 300);
  if (!reason) return json(res, 400, { error: 'Indiquez un motif.' });
  try { await save(`voids/${b.aid}.json`, { t: Date.now(), by: who(s), reason }); }
  catch { return json(res, 409, { error: 'Tentative déjà annulée.' }); }
  await audit(s, 'Tentative annulée', `${String(b.name || '').slice(0, 80)} · ${reason}`);
  json(res, 200, { ok: true });
}

// Suppression d'un test formateur (uniquement les fichiers tests/ et sa correction)
async function testDelete(req, res, s) {
  const b = await body(req);
  if (!valid(b.aid, b.uid)) return json(res, 400, { error: 'Paramètres invalides' });
  const a = await load(`tests/started/${b.uid}/${b.aid}.json`);
  if (!a) return json(res, 404, { error: 'Test introuvable' });
  await Promise.all([
    remove(`tests/started/${b.uid}/${b.aid}.json`).catch(() => {}),
    remove(`tests/results/${b.uid}/${b.aid}.json`).catch(() => {}),
    remove(`grades/${b.aid}.json`).catch(() => {})
  ]);
  await audit(s, 'Test formateur supprimé', String(a.user?.name || b.uid).slice(0, 80));
  json(res, 200, { ok: true });
}

async function exportCsv(req, res) {
  const { rows } = await collect();
  const esc = v => { const t = v == null ? '' : String(v); return /[";\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const d = t => t ? new Date(t).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' }) : '';
  const lab = { a_corriger: 'À corriger', corrigee: 'Corrigée', en_cours: 'En cours', interrompue: 'Interrompue', annulee: 'Annulée' };
  const lines = [['Nom et prénom', 'Grade', 'RIO', 'Pseudo Discord', 'ID Discord', 'Début', 'Fin', 'Statut', 'QCM', 'Note finale /20', 'Résultat', 'Sorties de page', 'Motif d’annulation']]
    .concat(rows.map(r => [r.ident?.nom || r.user.name, r.ident?.grade || '', r.ident?.rio || '', r.user.username, r.uid, d(r.at), d(r.endedAt), lab[r.status], r.qcm || '', r.note == null ? '' : String(r.note).replace('.', ','), r.admis == null ? '' : r.admis ? 'Admis' : 'Non admis', r.sorties ?? '', r.voidReason || '']));
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="resultats-${new Date().toISOString().slice(0, 10)}.csv"`);
  res.setHeader('Cache-Control', 'no-store');
  res.end('﻿' + lines.map(l => l.map(esc).join(';')).join('\r\n'));
}

async function testWebhook(req, res, s) {
  const ok = await webhook({ content: `Test de notification envoyé depuis le panneau d’administration par ${s.name}.` });
  json(res, ok ? 200 : 400, ok ? { ok } : { error: E.DISCORD_WEBHOOK_URL ? 'Discord a refusé le message : vérifiez l’URL du webhook.' : 'Aucun webhook configuré (DISCORD_WEBHOOK_URL).' });
}


/* ---------- personnalisation : propriétaire uniquement ---------- */
const str = (v, n) => String(v ?? '').trim().slice(0, n);
async function site(req, res, s) {
  const b = await body(req), cur = await getSite();
  if (b.reset) { const keep = { logoV: cur.logoV || null }; await save('site.json', keep, true); await audit(s, 'Apparence', 'Textes et couleur par défaut rétablis'); return json(res, 200, { site: { ...SITE, ...keep } }); }
  const next = { ...cur,
    name: str(b.name, 60) || SITE.name, sub: str(b.sub, 80), heroTitle: str(b.heroTitle, 120) || SITE.heroTitle, heroText: str(b.heroText, 400),
    color: /^#[0-9a-f]{6}$/i.test(b.color || '') ? b.color.toLowerCase() : cur.color };
  await save('site.json', next, true);
  await audit(s, 'Apparence modifiée', `${next.name} · couleur ${next.color}`);
  json(res, 200, { site: next });
}

const IMG_RE = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/;
async function image(req, res, s, key, label, max) {
  const b = await body(req);
  const setV = async v => { const cur = (await load('site.json')) || {}; await save('site.json', { ...cur, [key + 'V']: v }, true); };
  if (b.reset) { await delBin(key + '.img'); await setV(null); await audit(s, label, 'Image par défaut rétablie'); return json(res, 200, { ok: true }); }
  const m = IMG_RE.exec(String(b.data || ''));
  if (!m) return json(res, 400, { error: 'Image invalide (JPEG, PNG ou WebP).' });
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > max) return json(res, 400, { error: `Image trop lourde (${Math.round(max / 1e6)} Mo maximum).` });
  await putBin(key + '.img', buf, m[1]);
  await setV(Date.now());
  await audit(s, label, 'Nouvelle image envoyée');
  json(res, 200, { ok: true });
}
const fond = (req, res, s) => image(req, res, s, 'fond', 'Photo de fond', 3e6);
const logo = (req, res, s) => image(req, res, s, 'logo', 'Logo', 1e6);

const setNum = v => Math.min(Math.max(Number(v) || 1, 1), 4);
async function bankGet(req, res, _s, set = setNum(req.query?.set)) {
  const { QCM, RED, custom } = await getBank(set);
  const strip = ({ type, ...x }) => x;
  json(res, 200, { set, custom, qcm: QCM.map(strip), red: RED.map(strip), ptsRed: PTS_RED });
}
function checkBank(b) {
  const errs = [], seen = new Set();
  const id = (v, p, k) => { let x = /^[qr][\w-]{1,30}$/.test(v || '') && v[0] === p && !seen.has(v) ? v : null; if (!x) { let n = k + 1; while (seen.has(p + 'x' + n)) n++; x = p + 'x' + n; } seen.add(x); return x; };
  const imgOk = v => !v || /^https:\/\/[^\s"'<>]{4,500}$/.test(v) || /^[^\/\\<>"]{3,200}\.(jpe?g|png|webp|gif|svg)$/i.test(v);
  const qcm = (Array.isArray(b.qcm) ? b.qcm : []).slice(0, 200).map((x, k) => {
    const n = `QCM ${k + 1}`;
    const q = str(x.q, 500), o = (Array.isArray(x.o) ? x.o : []).map(v => str(v, 300)).filter(Boolean).slice(0, 10);
    const a = [...new Set((Array.isArray(x.a) ? x.a : []).map(Number).filter(i => Number.isInteger(i) && i >= 0 && i < o.length))].sort((p, r) => p - r);
    if (!q) errs.push(`${n} : question vide.`);
    if (o.length < 2) errs.push(`${n} : au moins 2 propositions.`);
    if (!a.length) errs.push(`${n} : indiquez au moins une bonne réponse.`);
    const img = str(x.img, 500);
    if (!imgOk(img)) errs.push(`${n} : image invalide (nom de fichier Wikimedia Commons ou lien https).`);
    const out = { id: id(x.id, 'q', k), q, o, a };
    if (a.length > 1 || x.m) out.m = true;
    if (x.fixed) out.fixed = true;
    if (img) { out.img = img; out.alt = str(x.alt, 200); }
    return out;
  });
  const red = (Array.isArray(b.red) ? b.red : []).slice(0, 50).map((x, k) => {
    const n = `Mise en situation ${k + 1}`;
    const out = { id: id(x.id, 'r', k), t: str(x.t, 120), c: str(x.c, 2000), q: str(x.q, 600), att: (Array.isArray(x.att) ? x.att : []).map(v => str(v, 300)).filter(Boolean).slice(0, 20), doc: ['pvi', 'mad', 'audition', 'gav'].includes(x.doc) ? x.doc : null };
    if (!out.t) errs.push(`${n} : titre vide.`);
    if (!out.q) errs.push(`${n} : consigne vide.`);
    return out;
  });
  if (!qcm.length && !red.length) errs.push('La banque ne peut pas être vide.');
  return { errs, qcm, red };
}
async function bankSave(req, res, s) {
  const b = await body(req);
  const set = setNum(b.set);
  const file = set === 1 ? 'bank.json' : `bank${set}.json`;
  if (b.reset) { await save(file, {}, true); await audit(s, 'Questions', `Questionnaire ${set} : questions d’origine rétablies`); return bankGet(req, res, s, set); }
  const { errs, qcm, red } = checkBank(b);
  if (errs.length) return json(res, 400, { error: errs.slice(0, 6).join(' ') + (errs.length > 6 ? ` (+${errs.length - 6} autres)` : '') });
  await save(file, { qcm, red, t: Date.now() }, true);
  await audit(s, 'Questions modifiées', `Questionnaire ${set} : ${qcm.length} QCM · ${red.length} mises en situation`);
  bankGet(req, res, s, set);
}
async function assignSet(req, res, s) {
  const b = await body(req);
  const uid = String(b.uid || '').replace(/\D/g, '').slice(0, 30);
  if (!uid) return json(res, 400, { error: 'Indiquez l’identifiant Discord du candidat.' });
  const n = setNum(b.n);
  await save(`assign/${uid}.json`, { n, t: Date.now() }, true);
  await audit(s, 'Questionnaire attribué', `Candidat ${uid} : questionnaire ${n}`);
  json(res, 200, { ok: true, uid, n });
}

async function docGet(req, res) { const d = await load('doc.json'); json(res, 200, { text: d?.text || null }); }
async function docSave(req, res, s) {
  const b = await body(req);
  if (b.reset) { await save('doc.json', {}, true); await audit(s, 'Document de présentation', 'Document d’origine rétabli'); return json(res, 200, { ok: true }); }
  const text = String(b.text || '').replace(/\r/g, '').slice(0, 80000);
  if (text.trim().length < 20) return json(res, 400, { error: 'Le document est trop court.' });
  await save('doc.json', { text, t: Date.now() }, true);
  await audit(s, 'Document de présentation modifié', `${text.split('\n').filter(l => l.trim()).length} paragraphes`);
  json(res, 200, { ok: true });
}

// ouverture / fermeture de l'épreuve : autorisée à tous les formateurs
async function openExam(req, res, s) {
  const b = await body(req);
  if (typeof b.open !== 'boolean') return json(res, 400, { error: 'Paramètre invalide' });
  const cur = await getCfg();
  const next = { ...cur, open: b.open };
  await save('config.json', next, true);
  if (cur.open !== b.open) await audit(s, b.open ? 'Épreuve ouverte' : 'Épreuve fermée', '');
  json(res, 200, { cfg: next });
}

// import des données de l'ancienne base (Vercel Blob) vers Redis, sans écraser ce qui existe déjà
async function migrate(req, res, s) {
  if (!REDIS) return json(res, 400, { error: 'La nouvelle base n’est pas encore branchée.' });
  if (!E.BLOB_READ_WRITE_TOKEN) return json(res, 400, { error: 'Ancienne base introuvable.' });
  let ps;
  try { ps = await blobPaths(''); }
  catch { return json(res, 503, { error: 'L’ancienne base est encore bloquée par Vercel. Réessayez après le renouvellement du quota.' }); }
  const [have] = await redis([['SMEMBERS', 'pa:idx']]);
  const H = new Set(have || []);
  let n = 0, skip = 0, err = 0;
  const one = async p => {
    try {
      if (p.endsWith('.img')) {
        const [ex] = await redis([['EXISTS', 'pa:bin:' + p]]);
        if (ex) { skip++; return; }
        const f = await blobGetBin(p);
        if (f) { await putBin(p, f.buf, f.type); n++; } else err++;
        return;
      }
      if (H.has(p)) { skip++; return; }
      const o = await blobLoad(p);
      if (o == null) { err++; return; }
      await save(p, o, true); n++;
    } catch { err++; }
  };
  for (let i = 0; i < ps.length; i += 10) await Promise.all(ps.slice(i, i + 10).map(one));
  await audit(s, 'Anciennes données importées', `${n} fichiers importés · ${skip} déjà présents · ${err} erreurs`);
  json(res, 200, { total: ps.length, n, skip, err });
}

const ROUTES = {
  overview: ['GET', overview], attempt: ['GET', attempt], export: ['GET', exportCsv],
  config: ['POST', config], grant: ['POST', grant], void: ['POST', voidAttempt], grade: ['POST', grade], fond: ['POST', fond], 'test-webhook': ['POST', testWebhook], 'test-delete': ['POST', testDelete],
  open: ['POST', openExam], migrate: ['POST', migrate], resend: ['POST', resend], visibility: ['POST', visibility], site: ['POST', site], logo: ['POST', logo], bank: ['GET', bankGet], 'bank-save': ['POST', bankSave], assign: ['POST', assignSet], doc: ['GET', docGet], 'doc-save': ['POST', docSave]
};

export default async function handler(req, res) {
  const r = ROUTES[req.query?.action];
  if (!r) return json(res, 404, { error: 'Introuvable' });
  const s = guard(req, res, 'staff', r[0]); if (!s) return;
  if (r[0] === 'POST' && !['open', 'test-delete'].includes(req.query.action) && !ids(E.OWNER_IDS).includes(s.id)) return json(res, 403, { error: 'Seul le propriétaire de la plateforme peut faire des modifications.' });
  try { await r[1](req, res, s); }
  catch (e) { console.error(e); json(res, 500, { error: 'Erreur serveur, réessayez.' }); }
}
