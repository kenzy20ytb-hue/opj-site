import { session, json, usage, missingEnv, who, ids } from './_lib.js';
import { getCfg, getBank } from './_extra.js';

export default async function handler(req, res) {
  const s = session(req);
  if (!s) return json(res, 200, { auth: false, configured: missingEnv().length === 0 });
  const [cfg, bank] = await Promise.all([getCfg(), getBank()]);
  const u = await usage(s.id, cfg);
  json(res, 200, {
    auth: true, user: who(s), staff: s.staff, cand: s.cand, owner: ids(process.env.OWNER_IDS).includes(s.id), apero: s.id === '929490549084405840',
    exam: {
      open: cfg.open, nQcm: bank.QCM.length, nRed: bank.RED.length, tQcm: cfg.tQcm, tRed: cfg.tRed, tProc: cfg.tProc, maxSorties: cfg.maxSorties,
      used: u.used, allowed: u.allowed, history: u.history,
      test: !!s.staff,
      canStart: !!s.staff || (cfg.open && u.used < u.allowed && !!s.cand)
    }
  });
}
