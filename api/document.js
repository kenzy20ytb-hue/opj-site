import { load } from './_lib.js';

// Document de présentation : texte personnalisé par le propriétaire, sinon le document d'origine
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
export function render(text) {
  let n = 0; const toc = [], out = [];
  for (const raw of String(text).split(/\r?\n/)) {
    const l = raw.trim(); if (!l) continue;
    if (l.startsWith('## ')) { const id = 'c' + ++n; toc.push(`<a href="#${id}">${esc(l.slice(3))}</a>`); out.push(`<h2 id="${id}">${esc(l.slice(3))}</h2>`); }
    else if (l.startsWith('### ')) out.push(`<h3>${esc(l.slice(4))}</h3>`);
    else if (l.startsWith('! ')) out.push(`<p class="warn">${esc(l.slice(2))}</p>`);
    else if (l.startsWith('# ')) out.push(`<h1>${esc(l.slice(2))}</h1>`);
    else out.push(`<p>${esc(l)}</p>`);
  }
  return { toc: toc.join(''), body: out.join('\n') };
}
export default async function handler(req, res) {
  const d = await load('doc.json');
  if (!d?.text) { res.statusCode = 302; res.setHeader('Location', '/doc-defaut'); res.setHeader('Cache-Control', 'no-store'); return res.end(); }
  const { toc, body } = render(d.text);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(`<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Document de présentation</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@700;800&family=Source+Sans+3:wght@400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/app.css">
<link rel="stylesheet" href="/assets/extra.css">
<style>
.lay{display:grid;grid-template-columns:240px minmax(0,1fr);gap:40px;align-items:start}
.toc{position:sticky;top:76px;display:grid;gap:2px;font-size:14.5px;max-height:calc(100vh - 100px);overflow:auto}
.toc a{color:var(--mut);text-decoration:none;padding:5px 8px;border-radius:6px}.toc a:hover{background:var(--bg2);color:var(--ink)}
@media(max-width:860px){.lay{grid-template-columns:minmax(0,1fr)}.toc{display:none}}
</style>
</head>
<body>
<header class="bar" id="bar"></header>
<main class="wrap">
  <div class="lay">
    <nav class="toc" aria-label="Sommaire">${toc}</nav>
    <article id="cours" class="cours">
${body}
    </article>
  </div>
</main>
<script src="/assets/app.js"></script>
<script>{ PA.api('/api/me').then(me => PA.bar(document.getElementById('bar'), me)).catch(() => PA.bar(document.getElementById('bar'), null)); }</script>
</body>
</html>`);
}
