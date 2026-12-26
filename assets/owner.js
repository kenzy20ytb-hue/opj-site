/* Espace propriétaire : apparence, questions, document. Le serveur refuse ces modifications à tout autre compte. */
window.OWNER = (() => {
  const { esc, api } = PA;
  const L = 'ABCDEFGHIJ';
  const msg = (el, t, ok) => { el.textContent = t; el.style.color = ok === false ? 'var(--ko)' : ''; };

  // redimensionne une image côté navigateur avant l'envoi
  function pick(input, max, type, cb) {
    input.onchange = () => {
      const f = input.files[0]; if (!f) return;
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        cb(cv.toDataURL(type, 0.85)); URL.revokeObjectURL(img.src);
      };
      img.onerror = () => cb(null);
      img.src = URL.createObjectURL(f);
    };
  }

  /* ---------- Apparence ---------- */
  async function perso(el) {
    const s = await (await fetch('/api/site', { cache: 'no-store' })).json();
    const imgCard = (k, title, help, prev) => `<div class="card" style="margin-top:22px;max-width:760px">
      <h2 style="font-size:20px;margin-bottom:6px">${title}</h2><p class="note" style="margin-top:0">${help}</p>
      ${prev}
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-top:10px">
        <label class="btn sec" style="cursor:pointer">Choisir une image<input type="file" id="${k}f" accept="image/jpeg,image/png,image/webp" hidden></label>
        <button class="btn" id="${k}s" disabled>Enregistrer</button>
        <button class="btn sec" id="${k}r">Image par défaut</button>
        <span class="note" id="${k}m"></span></div></div>`;
    el.innerHTML = `<div class="head"><h1>Apparence du site</h1></div>
    <p class="alert info" style="max-width:760px">Ces réglages ne sont visibles et modifiables que par vous (propriétaire). Utilisez un logo et un nom qui vous appartiennent : pas de logo ni de nom d’un organisme public réel.</p>
    <form class="form" id="sf">
      <div class="field"><label for="s_name">Nom du site</label><input type="text" id="s_name" maxlength="60" value="${esc(s.name)}"></div>
      <div class="field"><label for="s_sub">Sous-titre</label><input type="text" id="s_sub" maxlength="80" value="${esc(s.sub)}"></div>
      <div class="field full"><label for="s_ht">Titre de l’accueil</label><input type="text" id="s_ht" maxlength="120" value="${esc(s.heroTitle)}"></div>
      <div class="field full"><label for="s_hx">Texte de l’accueil</label><textarea id="s_hx" maxlength="400">${esc(s.heroText)}</textarea></div>
      <div class="field"><label for="s_c">Couleur principale</label><input type="color" id="s_c" value="${esc(s.color)}" style="height:46px;padding:4px"></div>
      <div class="full" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn">Enregistrer</button><button class="btn sec" type="button" id="s_r">Textes et couleur par défaut</button><span class="note" id="s_m"></span></div>
    </form>
    ${imgCard('lg', 'Logo', 'Affiché en haut à gauche de toutes les pages. Image carrée de préférence (PNG transparent idéal).',
      `<div style="display:flex;align-items:center;gap:14px;background:var(--blued);color:#fff;border-radius:10px;padding:12px 16px"><img id="lgp" alt="" style="width:48px;height:48px;object-fit:contain;${s.logoV ? '' : 'display:none'}" ${s.logoV ? `src="/api/fond?k=logo&v=${s.logoV}"` : ''}><b id="lgn">${s.logoV ? '' : 'Écusson par défaut'}</b></div>`)}
    ${imgCard('fd', 'Photo de fond de l’accueil', 'Image affichée derrière le titre de la page d’accueil. Elle est redimensionnée automatiquement.',
      `<img id="fdp" alt="" src="/api/fond?t=${Date.now()}" style="width:100%;aspect-ratio:16/7;object-fit:cover;border-radius:10px;background:var(--bg2);display:block">`)}
    <div class="card" style="margin-top:22px;max-width:760px"><h2 style="font-size:20px;margin-bottom:6px">Anciennes données</h2>
      <p class="note" style="margin-top:0">Récupère les copies, notes, réglages, questions, logo et photo de l’ancienne base. Rien n’est écrasé : ce qui existe déjà dans la nouvelle base est conservé. Vous pouvez relancer l’import sans risque.</p>
      <button class="btn" id="mig">Importer les anciennes données</button> <span class="note" id="migm"></span></div>`;
    const $ = id => el.querySelector('#' + id);
    $('s_c').oninput = e => { PA.site = { ...PA.site, color: e.target.value }; };
    $('sf').onsubmit = async e => {
      e.preventDefault(); msg($('s_m'), 'Enregistrement…');
      try { await api('/api/admin/site', { name: $('s_name').value, sub: $('s_sub').value, heroTitle: $('s_ht').value, heroText: $('s_hx').value, color: $('s_c').value }); msg($('s_m'), 'Enregistré. Rechargement…'); setTimeout(() => location.reload(), 600); }
      catch (x) { msg($('s_m'), x.message, false); }
    };
    $('mig').onclick = async () => { $('mig').disabled = true; msg($('migm'), 'Import en cours… (jusqu’à une minute)'); try { const x = await api('/api/admin/migrate', {}); msg($('migm'), `Terminé : ${x.n} fichier(s) importé(s), ${x.skip} déjà présent(s)${x.err ? `, ${x.err} erreur(s)` : ''}.`); } catch (x) { msg($('migm'), x.message, false); } $('mig').disabled = false; };
    $('s_r').onclick = async () => { try { await api('/api/admin/site', { reset: true }); location.reload(); } catch (x) { msg($('s_m'), x.message, false); } };
    for (const [k, route, max, type] of [['lg', 'logo', 256, 'image/png'], ['fd', 'fond', 1600, 'image/jpeg']]) {
      let data = null;
      pick($(k + 'f'), max, type, d => {
        if (!d) return msg($(k + 'm'), 'Image illisible.', false);
        data = d; $(k + 's').disabled = false; msg($(k + 'm'), 'Aperçu : cliquez sur Enregistrer.');
        const p = $(k + 'p'); p.src = d; p.style.display = ''; if (k === 'lg') $('lgn').textContent = '';
      });
      $(k + 's').onclick = async () => {
        $(k + 's').disabled = true; msg($(k + 'm'), 'Envoi…');
        try { await api('/api/admin/' + route, { data }); msg($(k + 'm'), 'Image enregistrée.'); if (k === 'lg') setTimeout(() => location.reload(), 500); }
        catch (x) { msg($(k + 'm'), x.message, false); $(k + 's').disabled = false; }
      };
      $(k + 'r').onclick = async () => {
        msg($(k + 'm'), 'Réinitialisation…');
        try { await api('/api/admin/' + route, { reset: true }); location.reload(); } catch (x) { msg($(k + 'm'), x.message, false); }
      };
    }
  }

  /* ---------- Questions ---------- */
  let B = null, SET = 1;
  async function questions(el) {
    if (!B || B.set !== SET) B = await api(`/api/admin/bank?set=${SET}`);
    const qc = (x, k) => `<div class="card qe" data-k="${k}" style="margin:0 0 14px">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><b>QCM ${k + 1}</b>
        <span style="display:flex;gap:6px"><button type="button" class="btn sec sm" data-up="q${k}" ${k ? '' : 'disabled'} aria-label="Monter">↑</button><button type="button" class="btn sec sm" data-del="q${k}">Supprimer</button></span></div>
      <div class="field"><label>Question</label><textarea data-f="q" maxlength="500" style="min-height:60px">${esc(x.q)}</textarea></div>
      <div class="field"><label>Propositions (une par ligne, A, B, C…)</label><textarea data-f="o" style="min-height:110px">${esc(x.o.join('\n'))}</textarea></div>
      <div class="form" style="max-width:none">
        <div class="field"><label>Bonnes réponses (lettres, ex. A, C)</label><input type="text" data-f="a" value="${esc(x.a.map(i => L[i]).join(', '))}"></div>
        <div class="field"><label>Image (nom Wikimedia Commons ou lien https, facultatif)</label><input type="text" data-f="img" value="${esc(x.img || '')}"></div>
      </div>
      <label class="switch" style="font-weight:600;font-size:15px"><input type="checkbox" data-f="fixed" ${x.fixed ? 'checked' : ''} style="width:18px;height:18px"> Garder l’ordre des propositions (pas de mélange)</label>
      <input type="hidden" data-f="id" value="${esc(x.id)}"><input type="hidden" data-f="alt" value="${esc(x.alt || '')}"></div>`;
    const rc = (x, k) => `<div class="card re" data-k="${k}" style="margin:0 0 14px">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:center"><b>Mise en situation ${k + 1}</b>
        <span style="display:flex;gap:6px"><button type="button" class="btn sec sm" data-up="r${k}" ${k ? '' : 'disabled'} aria-label="Monter">↑</button><button type="button" class="btn sec sm" data-del="r${k}">Supprimer</button></span></div>
      <div class="field"><label>Titre</label><input type="text" data-f="t" maxlength="120" value="${esc(x.t)}"></div>
      <div class="field"><label>Contexte</label><textarea data-f="c" maxlength="2000">${esc(x.c)}</textarea></div>
      <div class="field"><label>Consigne</label><textarea data-f="q" maxlength="600" style="min-height:60px">${esc(x.q)}</textarea></div>
      <div class="field"><label>Modèle de document (tablette du candidat)</label><select data-f="doc"><option value="" ${!x.doc ? 'selected' : ''}>Aucun : zone de texte libre</option><option value="pvi" ${x.doc === 'pvi' ? 'selected' : ''}>Procès-verbal d’infraction</option><option value="mad" ${x.doc === 'mad' ? 'selected' : ''}>Rapport de mise à disposition</option><option value="audition" ${x.doc === 'audition' ? 'selected' : ''}>Procès-verbal d’audition</option><option value="gav" ${x.doc === 'gav' ? 'selected' : ''}>Procès-verbal de garde à vue</option></select></div>
      <div class="field"><label>Éléments attendus pour la correction (un par ligne)</label><textarea data-f="att">${esc(x.att.join('\n'))}</textarea></div>
      <input type="hidden" data-f="id" value="${esc(x.id)}"></div>`;
    const setOpts = `${[1, 2, 3, 4].map(n => `<option value="${n}" ${n === SET ? 'selected' : ''}>Questionnaire ${n}${n === 1 ? ' (d’origine)' : ''}</option>`).join('')}`;
    el.innerHTML = `<div class="head"><h1>Questions de l’épreuve</h1><span class="chip">${B.custom ? 'Questions personnalisées' : 'Questions d’origine'}</span></div>
      <div class="form" style="max-width:none"><div class="field"><label>Questionnaire à modifier</label><select id="qset">${setOpts}</select></div></div>
      <div class="card" style="margin:0 0 20px"><b>Attribuer un questionnaire à un candidat</b>
        <div class="form" style="max-width:none"><div class="field"><label>Identifiant Discord du candidat</label><input type="text" id="au"></div>
        <div class="field"><label>Questionnaire</label><select id="an">${setOpts}</select></div></div>
        <button type="button" class="btn sec" id="ab">Attribuer</button> <span class="note" id="am"></span></div>
      <p class="note" style="max-width:760px;margin-top:0">Les modifications s’appliquent aux prochaines épreuves. Les copies déjà rendues gardent les questions telles qu’elles étaient. Barème : 1 point par QCM, ${B.ptsRed} points par mise en situation.</p>
      <h2 style="font-size:22px;margin:20px 0 12px">QCM (${B.qcm.length})</h2><div id="ql">${B.qcm.map(qc).join('')}</div>
      <button type="button" class="btn sec" id="qa">+ Ajouter un QCM</button>
      <h2 style="font-size:22px;margin:30px 0 12px">Mises en situation (${B.red.length})</h2><div id="rl">${B.red.map(rc).join('')}</div>
      <button type="button" class="btn sec" id="ra">+ Ajouter une mise en situation</button>
      <div class="sticky" style="margin-top:20px"><button class="btn" id="bs">Enregistrer les questions</button><button class="btn sec" id="br">Revenir aux questions d’origine</button><span class="note" id="bm"></span></div>`;
    const read = () => {
      const qcm = [...el.querySelectorAll('.qe')].map(c => {
        const g = f => c.querySelector(`[data-f="${f}"]`);
        const o = g('o').value.split('\n').map(v => v.trim()).filter(Boolean);
        const a = [...new Set(g('a').value.toUpperCase().match(/[A-J]/g) || [])].map(l => L.indexOf(l));
        return { id: g('id').value, q: g('q').value, o, a, img: g('img').value.trim(), alt: g('alt').value, fixed: g('fixed').checked };
      });
      const red = [...el.querySelectorAll('.re')].map(c => {
        const g = f => c.querySelector(`[data-f="${f}"]`).value;
        return { id: g('id'), t: g('t'), c: g('c'), q: g('q'), att: g('att').split('\n').map(v => v.trim()).filter(Boolean), doc: g('doc') || null };
      });
      return { qcm, red };
    };
    const redraw = () => { const y = scrollY; questions(el).then(() => scrollTo(0, y)); };
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
      const d = b.dataset.del, t = d[0] === 'q' ? 'qcm' : 'red', k = +d.slice(1);
      if (!confirmDel(b)) return;
      const cur = read(); cur[t].splice(k, 1); B = { ...B, ...cur }; redraw();
    });
    el.querySelectorAll('[data-up]').forEach(b => b.onclick = () => {
      const d = b.dataset.up, t = d[0] === 'q' ? 'qcm' : 'red', k = +d.slice(1);
      const cur = read(); [cur[t][k - 1], cur[t][k]] = [cur[t][k], cur[t][k - 1]]; B = { ...B, ...cur }; redraw();
    });
    el.querySelector('#qa').onclick = () => { const cur = read(); cur.qcm.push({ id: '', q: '', o: ['', '', '', ''], a: [] }); B = { ...B, ...cur }; questions(el).then(() => el.querySelector('.qe:last-of-type textarea')?.focus()); };
    el.querySelector('#ra').onclick = () => { const cur = read(); cur.red.push({ id: '', t: '', c: '', q: '', att: [] }); B = { ...B, ...cur }; questions(el).then(() => el.querySelector('.re:last-of-type input')?.focus()); };
    el.querySelector('#qset').onchange = e => { SET = +e.target.value; B = null; questions(el); };
    el.querySelector('#ab').onclick = async () => {
      const am = el.querySelector('#am');
      try { await api('/api/admin/assign', { uid: el.querySelector('#au').value, n: +el.querySelector('#an').value }); msg(am, 'Questionnaire attribué.'); }
      catch (x) { msg(am, x.message, false); }
    };
    const m = el.querySelector('#bm');
    el.querySelector('#bs').onclick = async () => {
      const cur = read();
      const bad = cur.qcm.findIndex(x => x.a.some(i => i >= x.o.length));
      if (bad >= 0) return msg(m, `QCM ${bad + 1} : une bonne réponse désigne une proposition qui n’existe pas.`, false);
      msg(m, 'Enregistrement…');
      try { B = await api('/api/admin/bank-save', { ...cur, set: SET }); await questions(el); msg(el.querySelector('#bm'), 'Questions enregistrées.'); }
      catch (x) { B = { ...B, ...cur }; msg(m, x.message, false); }
    };
    el.querySelector('#br').onclick = async b => {
      if (!confirmDel(b.target, 'Confirmer le retour aux questions d’origine')) return;
      try { B = await api('/api/admin/bank-save', { reset: true, set: SET }); await questions(el); msg(el.querySelector('#bm'), 'Questions d’origine rétablies.'); }
      catch (x) { msg(m, x.message, false); }
    };
  }
  // double clic de confirmation, sans boîte de dialogue du navigateur
  function confirmDel(b, label = 'Confirmer la suppression') {
    if (b.dataset.armed) return true;
    b.dataset.armed = '1'; const t = b.textContent; b.textContent = label;
    setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = t; } }, 3000);
    return false;
  }

  /* ---------- Document ---------- */
  function toText(html) {
    const d = new DOMParser().parseFromString(html, 'text/html').getElementById('cours');
    if (!d) return '';
    const inl = n => [...n.childNodes].map(c => c.nodeType === 3 ? c.textContent : /^(STRONG|B)$/.test(c.nodeName) ? `**${c.textContent}**` : c.textContent).join('').replace(/\s+/g, ' ').trim();
    return [...d.children].map(n => n.nodeName === 'H1' ? '# ' + inl(n) : n.nodeName === 'H2' ? '## ' + inl(n) : n.nodeName === 'H3' ? '### ' + inl(n) : n.classList.contains('warn') ? '! ' + inl(n) : n.classList.contains('note') ? '' : inl(n)).filter(Boolean).join('\n\n');
  }
  async function documentTab(el) {
    const cur = await api('/api/admin/doc');
    const text = cur.text ?? toText(await (await fetch('/doc-defaut', { cache: 'no-store' })).text());
    el.innerHTML = `<div class="head"><h1>Document de présentation</h1><span class="chip">${cur.text ? 'Document personnalisé' : 'Document d’origine'}</span></div>
      <p class="note" style="max-width:760px;margin-top:0">Montré au candidat avant l’épreuve. Une ligne = un paragraphe. <code>## </code> en début de ligne = titre de chapitre (ajouté au sommaire), <code>### </code> = sous-titre, <code>! </code> = encadré important, <code>**texte**</code> = gras.</p>
      <textarea id="dt2" style="min-height:60vh;font:15px/1.5 ui-monospace,Menlo,Consolas,monospace">${esc(text)}</textarea>
      <div class="sticky"><button class="btn" id="ds">Enregistrer le document</button><a class="btn sec" href="/document" target="_blank" rel="noopener">Voir le document</a><button class="btn sec" id="dr">Revenir au document d’origine</button><span class="note" id="dm"></span></div>`;
    const m = el.querySelector('#dm');
    el.querySelector('#ds').onclick = async () => { msg(m, 'Enregistrement…'); try { await api('/api/admin/doc-save', { text: el.querySelector('#dt2').value }); msg(m, 'Document enregistré.'); el.querySelector('.chip').textContent = 'Document personnalisé'; } catch (x) { msg(m, x.message, false); } };
    el.querySelector('#dr').onclick = async e => { if (!confirmDel(e.target, 'Confirmer le retour à l’original')) return; try { await api('/api/admin/doc-save', { reset: true }); await documentTab(el); msg(el.querySelector('#dm'), 'Document d’origine rétabli.'); } catch (x) { msg(m, x.message, false); } };
  }

  async function render(tab, el) {
    try { await ({ perso, questions, document: documentTab }[tab])(el); }
    catch (e) { el.innerHTML = `<p class="alert">${esc(e.message)}</p>`; }
  }
  return { render, TABS: [['perso', 'Apparence'], ['questions', 'Questions'], ['document', 'Document']] };
})();
