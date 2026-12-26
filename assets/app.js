/* Outils communs aux pages */
new MutationObserver(() => { for (const c of document.querySelectorAll('.stack td:not([data-l])')) { let i = 0, p = c; while ((p = p.previousElementSibling)) i += p.colSpan; c.dataset.l = c.closest('table').rows[0].cells[i]?.textContent || ''; } }).observe(document, { childList: true, subtree: true });
window.PA = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  async function api(path, data) {
    const opt = data === undefined ? { headers: {} } : { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-PA': '1' }, body: JSON.stringify(data) };
    opt.credentials = 'same-origin';
    let r;
    try { r = await fetch(path, opt); } catch { throw new Error('Connexion au serveur impossible. Vérifiez votre réseau.'); }
    let j = {}; try { j = await r.json(); } catch {}
    if (!r.ok) { const e = new Error(j.error || 'Erreur ' + r.status); e.status = r.status; throw e; }
    return j;
  }
  const crest = `<svg viewBox="0 0 34 38" aria-hidden="true"><path d="M17 1 32 6v11c0 9.5-6.3 16.6-15 20C8.3 33.6 2 26.5 2 17V6Z" fill="#fff"/><path d="M17 4.2 29 8.3V17c0 7.8-5 13.8-12 16.8C10 30.8 5 24.8 5 17V8.3Z" fill="#1d3f9e"/><path d="m17 10 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7Z" fill="#fff"/></svg>`;
  // apparence choisie par le propriétaire (nom, couleur, logo)
  let site = null;
  // icône de l'onglet : logo du propriétaire, sinon l'écusson
  function icon(href) {
    let l = document.querySelector('link[rel=icon]');
    if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); }
    l.href = href || 'data:image/svg+xml,' + encodeURIComponent(crest.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  }
  icon(null);
  const brand = () => `${site?.logoV ? `<img class="logo" src="/api/fond?k=logo&v=${site.logoV}" alt="">` : crest}<span><b>${esc(site?.name || 'Centre d’examen OPJ')}</b>${site?.sub ? `<small>${esc(site.sub)}</small>` : site ? '' : '<small>Concours police municipale</small>'}</span>`;
  function applySite() {
    if (!site) return;
    const r = document.documentElement.style, c = site.color;
    if (c && c !== '#1d3f9e') { r.setProperty('--blueb', c); r.setProperty('--blued', `color-mix(in srgb, ${c} 72%, #000)`); r.setProperty('--blue', `light-dark(${c}, color-mix(in srgb, ${c} 45%, #fff))`); }
    document.querySelectorAll('a.brand').forEach(a => a.innerHTML = brand());
    icon(site.logoV ? `/api/fond?k=logo&v=${site.logoV}` : null);
    document.querySelectorAll('[data-site]').forEach(e => { const v = site[e.dataset.site]; if (v != null) e.textContent = v; });
    if (!document.title.includes(site.name)) document.title = document.title.replace(/Centre d['’]examen OPJ/, site.name);
  }
  const ready = fetch('/api/site', { credentials: 'same-origin' }).then(r => r.json()).then(j => { site = j; PA.site = j; applySite(); return j; }).catch(() => null);
  function bar(el, me, extra = '') {
    el.innerHTML = `<a class="brand" href="/">${brand()}</a>
      ${me && me.auth ? `<div class="who">${extra}<img src="${esc(me.user.avatar)}" alt=""><span>${esc(me.user.name)}</span><a href="/api/auth/logout">Déconnexion</a></div>` : ''}`;
  }
  const IMG = n => /^https:\/\//.test(n) ? n : 'https://commons.wikimedia.org/wiki/Special:FilePath/' + encodeURIComponent(n) + '?width=1280';
  const PAGE = n => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(n.replace(/ /g, '_'));
  const credit = n => /^https:\/\//.test(n) ? '' : `<span class="credit">Photo : <a href="${PAGE(n)}" target="_blank" rel="noopener">Wikimedia Commons</a>, CC BY-SA</span>`;
  const date = t => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
  return { esc, api, bar, IMG, credit, date, ready, applySite, site: null };
})();

// petite surprise pour un seul compte, une fois par session
(() => {
  if (/^\/examen/.test(location.pathname)) return;
  try { if (sessionStorage.getItem('pa_apero')) return; } catch {}
  fetch('/api/me', { credentials: 'same-origin' }).then(r => r.json()).then(me => {
    if (!me.apero) return;
    try { sessionStorage.setItem('pa_apero', '1'); } catch {}
    const st = document.createElement('style');
    st.textContent = `
#apero{position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:radial-gradient(circle at 50% 40%,#3b2a06 0%,#0b0f1a 70%);color:#fff;overflow:hidden;animation:apIn .4s ease both;cursor:pointer}
#apero .box{display:flex;align-items:center;gap:clamp(20px,5vw,60px);padding:24px;max-width:1000px;flex-wrap:wrap;justify-content:center}
#apero img{height:min(62vh,440px);filter:drop-shadow(0 30px 40px rgba(0,0,0,.6));transform-origin:50% 90%;animation:apDrop 1.1s cubic-bezier(.2,1.4,.4,1) both,apSway 2.6s ease-in-out 1.1s infinite}
#apero .t{max-width:30ch;text-align:left}
#apero .t b{display:block;font:800 clamp(30px,5vw,56px)/1.05 Archivo,sans-serif;animation:apPop .6s .5s both}
#apero .t span{display:block;font-size:clamp(18px,2.4vw,26px);opacity:.9;margin:14px 0;animation:apPop .6s .9s both}
#apero .t strong{display:block;font:800 clamp(28px,4.6vw,52px)/1.05 Archivo,sans-serif;background:linear-gradient(90deg,#ffd54a,#ff9f1c,#ffd54a);background-size:200% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;animation:apPop .7s 1.3s both,apShine 2.5s linear 2s infinite}
#apero button{margin-top:22px;font:700 18px inherit;padding:12px 26px;border:0;border-radius:40px;background:#ffd54a;color:#1a1300;cursor:pointer;animation:apPop .5s 1.8s both}
#apero i{position:absolute;bottom:-20px;width:10px;height:10px;border-radius:50%;background:rgba(255,213,74,.55);animation:apBub linear infinite}
@keyframes apIn{from{opacity:0}}
@keyframes apDrop{0%{transform:translateY(-120vh) rotate(-40deg)}100%{transform:translateY(0) rotate(-14deg)}}
@keyframes apSway{0%,100%{transform:rotate(-14deg)}50%{transform:rotate(-6deg) translateY(-6px)}}
@keyframes apPop{from{opacity:0;transform:scale(.6) translateY(20px)}}
@keyframes apShine{to{background-position:-200% 0}}
@keyframes apBub{to{transform:translateY(-110vh) translateX(var(--x));opacity:0}}
@keyframes apOut{to{opacity:0;transform:scale(1.05)}}
@media(prefers-reduced-motion:reduce){#apero *{animation:none!important}#apero img{transform:rotate(-12deg)}}`;
    document.head.appendChild(st);
    const d = document.createElement('div'); d.id = 'apero'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'C’est l’heure de l’apéro');
    let bub = ''; for (let i = 0; i < 26; i++) bub += `<i style="left:${Math.random() * 100}%;--x:${(Math.random() * 80 - 40) | 0}px;width:${6 + Math.random() * 12 | 0}px;height:${6 + Math.random() * 12 | 0}px;animation-duration:${4 + Math.random() * 5}s;animation-delay:${Math.random() * 4}s"></i>`;
    d.innerHTML = `${bub}<div class="box"><img src="/assets/apero.webp" alt="Bouteille de pastis"><div class="t"><b>Monsieur Ricard,</b><span>c’est pas l’heure de travailler…</span><strong>c’est l’heure de l’apéro ! 🥂</strong><button type="button">Santé ! 🍹</button></div></div>`;
    const close = () => { d.style.animation = 'apOut .35s ease forwards'; setTimeout(() => d.remove(), 350); document.removeEventListener('keydown', esc); };
    const esc = e => { if (e.key === 'Escape') close(); };
    d.onclick = close; document.addEventListener('keydown', esc);
    document.body.appendChild(d);
  }).catch(() => {});
})();
