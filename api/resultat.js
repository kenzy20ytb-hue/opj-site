import { json } from './_lib.js';

// Les candidats ne voient jamais leur correction : seuls les formateurs la consultent (espace /admin).
export default async function handler(req, res) {
  return json(res, 200, { results: [] });
}
