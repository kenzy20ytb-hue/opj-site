import { session, json, paths, load } from './_lib.js';
import { score, getBank } from './_extra.js';
import { BANK as BANK0 } from './_questions.js';

// Correction détaillée visible par le candidat, une fois la note finale validée
export default async function handler(req, res) {
  // Correction désactivée pour les candidats : aucune correction n'est renvoyée
  if (true) return json(res, 200, { results: [] });
  const s = session(req);
  if (!s) return json(res, 401, { error: 'Connectez-vous.' });
  const [ps, { BANK }] = await Promise.all([paths(`results/${s.id}/`), getBank()]);
  const out = [];
  for (const p of ps) {
    const r = await load(p); if (!r) continue;
    const [g, v] = await Promise.all([load(`grades/${r.aid}.json`), load(`voids/${r.aid}.json`)]);
    if (!g?.final || g.hide || v) continue;
    const sc = score(r, g), reds = [], errs = [];
    let n = 0;
    for (const d of r.details) {
      const b = d.snap || BANK[d.id] || BANK0[d.id];
      const isQ = b ? b.type === 'QCM' : !d.id.startsWith('r');
      if (isQ) { n++; if (d.s !== 'ok') errs.push({ n, q: b?.q || '', opts: b?.o || [], good: b?.a || [], chosen: d.c || [], s: d.s }); }
      else reds.push({ t: b?.t || '', q: b?.q || '', att: b?.att || [], text: d.text || '', s: d.s, pts: g.pts?.[d.id] ?? 0, com: g.com?.[d.id] || '' });
    }
    out.push({ aid: r.aid, at: r.startedAt, note: sc.note, pct: sc.pct, admis: sc.admis, qcm: sc.qcm, nQ: r.nQ, red: sc.red, maxRed: r.nR * r.ptsRed, ptsRed: r.ptsRed, reds, errs });
  }
  out.sort((a, b) => b.at - a.at);
  json(res, 200, { results: out });
}
