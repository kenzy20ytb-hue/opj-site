// Faux serveur du logiciel Cheops, pour le site d'examen : aucune donnée n'est envoyée ailleurs.
// Chaque appel (fetch vers https://<ressource>/<module>:<action>) est intercepté ici et répond avec des données fictives.
(function () {
  const realFetch = window.fetch.bind(window);
  const log = (...a) => console.info('[tablette]', ...a);
  window.fetch = function (url, opts) {
    const u = String(url);
    const m = u.match(/^https:\/\/[^/]+\/([a-z]+):([A-Za-z]+)$/);
    if (!m) return realFetch(url, opts);
    const body = (() => { try { return JSON.parse(opts?.body || '{}'); } catch { return {}; } })();
    log(m[1] + ':' + m[2], body);
    const payload = { success: true, message: 'OK (examen)' };
    return Promise.resolve(new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  };
  // Ouverture de la tablette (le jeu envoie normalement ce message) : identité fictive du candidat.
  const open = () => setTimeout(() => window.postMessage({ action: 'open', firstName: 'Test', lastName: 'Candidat', grade: 'Brigadier', service: 'Police municipale', role: '', canVerbalize: true }, '*'), 150);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', open); else open();
})();
