import { getBin } from './_extra.js';

// Images envoyées par le propriétaire : photo de fond de l'accueil (par défaut : photo Wikimedia) et logo (?k=logo)
const DEFAUT = 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent('Policiers municipaux, Strasbourg - avril 2014.jpg') + '?width=1600';
export default async function handler(req, res) {
  const logo = req.query?.k === 'logo';
  const f = await getBin(logo ? 'logo.img' : 'fond.img');
  if (req.query?.info !== undefined) { res.setHeader('Content-Type', 'application/json'); res.setHeader('Cache-Control', 'no-store'); return res.end(JSON.stringify({ custom: !!f })); }
  if (!f) {
    if (logo) { res.statusCode = 404; res.setHeader('Cache-Control', 'no-store'); return res.end(); }
    res.statusCode = 302; res.setHeader('Location', DEFAUT); res.setHeader('Cache-Control', 'public, max-age=60'); return res.end();
  }
  res.setHeader('Content-Type', f.type);
  res.setHeader('Cache-Control', req.query?.v ? 'public, max-age=31536000, immutable' : 'public, max-age=120');
  res.end(f.buf);
}
