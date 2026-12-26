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
    const cb = m[2], D = window.CHEOPS_PVE || {};
    const norm = v => String(v || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let payload = { success: true, message: 'OK (examen)' };
    if (m[1] === 'pve') {
      if (cb === 'getReferentiel') payload = { infractions: D.infractions || [], afdInfractions: [], communes: D.communes || [] };
      if (cb === 'searchCitizens') { const q = norm(body.query); payload = { results: (D.persons || []).filter(p => norm(p.lastname + ' ' + p.firstname).includes(q)) }; }
      if (cb === 'searchVehicles') { const q = norm(body.query).replace(/-/g, ''); payload = { vehicles: (D.vehicles || []).filter(v => norm(v.plate).replace(/-/g, '').includes(q)) }; }
      if (cb === 'getHistory') payload = [];
      if (cb === 'createDossier') {
        const total = (body.infractions || []).reduce((t, i) => t + Number(i.amount || 0), 0);
        const lines = ['PROCÈS-VERBAL ÉLECTRONIQUE', '', 'Date de l’infraction : ' + (body.dateInfraction || '—'), 'Commune : ' + (body.commune || '—'), 'Mode : ' + (body.mode === 'vehicle' ? 'véhicule (titulaire de la carte grise)' : body.mode === 'afd' ? 'amende forfaitaire délictuelle' : 'individu'), 'Contrevenant : ' + (D.persons || []).find(p => p.identifier === body.citizenIdentifier)?.lastname + ' (identifiant ' + body.citizenIdentifier + ')'];
        if (body.vehiclePlate) lines.push('Véhicule : ' + body.vehiclePlate);
        lines.push('', 'Infractions relevées :');
        (body.infractions || []).forEach(i => lines.push('- NATINF ' + i.natinf + ' : ' + i.label + ' (' + i.class + ', ' + i.amount + ' €)'));
        lines.push('', 'Total : ' + total + ' €');
        window.__tabletteRapport = { module: 'pve', text: lines.join('\n') };
        if (window.parent && window.parent !== window) window.parent.postMessage({ source: 'cheops-tablette', ...window.__tabletteRapport }, '*');
        payload = { success: true, autoPaid: false, invoiced: false, totalAmount: total, message: 'Dossier transmis (examen).' };
      }
    }
    return Promise.resolve(new Response(JSON.stringify(payload), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  };
  // Ouverture de la tablette (le jeu envoie normalement ce message) : identité fictive du candidat.
  const open = () => setTimeout(() => window.postMessage({ action: 'open', firstName: 'Test', lastName: 'Candidat', grade: 'Brigadier', service: 'Police municipale', role: '', canVerbalize: true }, '*'), 150);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', open); else open();
})();
