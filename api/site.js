import { getSite } from './_extra.js';

// Réglages publics d'apparence (nom, couleurs, logo) lus par toutes les pages
export default async function handler(req, res) {
  const s = await getSite();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ name: s.name, sub: s.sub, heroTitle: s.heroTitle, heroText: s.heroText, color: s.color, logoV: s.logoV || null }));
}
