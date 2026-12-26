import { missingEnv, seal, unseal, cookies, setCookie, redirect, baseUrl, rid, ids } from '../_lib.js';

const E = process.env;

function login(req, res) {
  if (missingEnv().length) return redirect(res, '/?error=config');
  const state = rid();
  setCookie(res, 'pa_state', seal({ k: 'state', v: state, exp: Date.now() + 600000 }), 600);
  const p = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID,
    response_type: 'code',
    redirect_uri: baseUrl(req) + '/api/auth/callback',
    scope: 'identify guilds.members.read',
    state
  });
  redirect(res, 'https://discord.com/oauth2/authorize?' + p);
}


const API = 'https://discord.com/api/v10';

async function callback(req, res) {
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const st = unseal(cookies(req).pa_state || '');
  setCookie(res, 'pa_state', '', 0);
  if (q.error) return redirect(res, '/?error=denied');
  if (!q.code || !st || st.k !== 'state' || st.v !== q.state || st.exp < Date.now()) return redirect(res, '/?error=state');

  try {
    const tk = await fetch(API + '/oauth2/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: E.DISCORD_CLIENT_ID, client_secret: E.DISCORD_CLIENT_SECRET,
        grant_type: 'authorization_code', code: q.code, redirect_uri: baseUrl(req) + '/api/auth/callback'
      })
    });
    if (!tk.ok) {
      const t = await tk.text();
      console.error('Discord token', tk.status, t.slice(0, 300));
      return redirect(res, '/?error=token');
    }
    const { access_token } = await tk.json();
    const H = { Authorization: 'Bearer ' + access_token };

    const [ur, mr] = await Promise.all([
      fetch(API + '/users/@me', { headers: H }),
      fetch(`${API}/users/@me/guilds/${E.DISCORD_GUILD_ID}/member`, { headers: H })
    ]);
    if (!ur.ok) { console.error('Discord /users/@me', ur.status); return redirect(res, '/?error=token'); }
    const u = await ur.json();
    if (!mr.ok) { console.error('Discord member', mr.status, (await mr.text()).slice(0, 200)); return redirect(res, '/?error=guild'); }
    const m = await mr.json();

    const roles = new Set(m.roles || []);
    const staff = ids(E.OWNER_IDS).includes(u.id) || ids(E.DISCORD_STAFF_ROLE_IDS).some(r => roles.has(r));
    const cand = ids(E.DISCORD_CANDIDATE_ROLE_IDS).some(r => roles.has(r));
    if (!staff && !cand) return redirect(res, '/?error=role');

    const avatar = m.avatar
      ? `https://cdn.discordapp.com/guilds/${E.DISCORD_GUILD_ID}/users/${u.id}/avatars/${m.avatar}.png?size=128`
      : u.avatar ? `https://cdn.discordapp.com/avatars/${u.id}/${u.avatar}.png?size=128`
      : `https://cdn.discordapp.com/embed/avatars/${Number(BigInt(u.id) >> 22n) % 6}.png`;

    const sess = {
      k: 'sess', id: u.id, username: u.username,
      name: m.nick || u.global_name || u.username, avatar,
      staff, cand, exp: Date.now() + 4 * 3600e3
    };
    setCookie(res, 'pa_sess', seal(sess), 4 * 3600);
    redirect(res, staff ? '/admin' : '/');
  } catch (e) {
    console.error('Callback', e);
    redirect(res, '/?error=token');
  }
}

function logout(req, res) {
  setCookie(res, 'pa_sess', '', 0);
  redirect(res, '/');
}

export default function handler(req, res) {
  const a = (req.query && req.query.action) || req.url.split('?')[0].split('/').pop();
  if (a === 'login') return login(req, res);
  if (a === 'callback') return callback(req, res);
  if (a === 'logout') return logout(req, res);
  res.statusCode = 404; res.end();
}
