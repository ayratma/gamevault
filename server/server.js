'use strict';
/* GAMEVAULT — gerçek sunucu (Node.js + SQLite, harici bağımlılık yok)
   Çalıştır: node server.js
   Varsayılan: 0.0.0.0:8090 — aynı Wi-Fi'daki her cihaz ve telefonun kendisi erişebilir. */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.GV_PORT || 8090);
const HOST = process.env.GV_HOST || '0.0.0.0';
const ROOT = __dirname;
const SITE_DIR = process.env.GV_SITE || (fs.existsSync(path.join(ROOT, '..', 'web')) ? path.join(ROOT, '..', 'web') : '/workspace/gamevault-site');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = path.join(ROOT, 'data');
const ROBLOX_CLIENT_ID = process.env.ROBLOX_CLIENT_ID || '';
const ROBLOX_CLIENT_SECRET = process.env.ROBLOX_CLIENT_SECRET || '';
const ROBLOX_REDIRECT_URI = process.env.ROBLOX_REDIRECT_URI || '';
const ROBLOX_OAUTH = !!(ROBLOX_CLIENT_ID && ROBLOX_CLIENT_SECRET && ROBLOX_REDIRECT_URI);
const rbStates = new Map();
async function rbJson(url, opts) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(url, Object.assign({}, opts, { signal: ctl.signal }));
    const txt = await r.text();
    let data; try { data = JSON.parse(txt); } catch (e) { data = { raw: txt }; }
    if (!r.ok) throw new Error((data && data.error && (data.error.message || data.error)) || ('Roblox API hatası (' + r.status + ')'));
    return data;
  } finally { clearTimeout(timer); }
}
async function rbResolve(username) {
  const u = String(username || '').trim();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(u)) throw new Error('Geçerli bir Roblox kullanıcı adı gir (3-20 karakter; harf, rakam, alt çizgi).');
  const d = await rbJson('https://users.roblox.com/v1/usernames/users', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usernames: [u], excludeBannedUsers: true }) });
  const x = d && d.data && d.data[0];
  if (!x) throw new Error('Roblox hesabı bulunamadı.');
  return { id: Number(x.id), name: String(x.name || u), display: String(x.displayName || x.name || u) };
}
function rbAvatarUrl(id) { return 'https://www.roblox.com/headshot-thumbnail/image?userId=' + encodeURIComponent(id) + '&width=150&height=150&format=png'; }
function rbSaveLink(uid, r, verified) {
  const now = Date.now();
  const code = 'GV_' + crypto.randomBytes(3).toString('hex').toUpperCase();
  db.prepare('UPDATE users SET roblox_id=?, roblox_username=?, roblox_display=?, roblox_avatar=?, roblox_verified=?, roblox_code=?, roblox_linked_at=? WHERE id=?')
    .run(r.id, r.name, r.display, r.avatar || rbAvatarUrl(r.id), verified ? 1 : 0, verified ? '' : code, now, uid);
  return verified ? '' : code;
}
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'gamevault.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

/* ---------------- şema ---------------- */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, email TEXT UNIQUE, pass TEXT, role TEXT DEFAULT 'user', xp INTEGER DEFAULT 0, bio TEXT DEFAULT '', avatar TEXT DEFAULT '#DC2626', status TEXT DEFAULT 'active', created_at INTEGER, roblox_id INTEGER DEFAULT 0, roblox_username TEXT DEFAULT '', roblox_display TEXT DEFAULT '', roblox_avatar TEXT DEFAULT '', roblox_verified INTEGER DEFAULT 0, roblox_code TEXT DEFAULT '', roblox_linked_at INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS games(id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE, name TEXT, description TEXT, platform TEXT, category TEXT, tags TEXT, cover TEXT, color TEXT, rating REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS guides(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, game_id INTEGER, title TEXT, content TEXT, cover TEXT, status TEXT DEFAULT 'pending', views INTEGER DEFAULT 0, created_at INTEGER);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, game_id INTEGER, type TEXT, text TEXT, image TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS comments(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, text TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS likes(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, UNIQUE(user_id,target_type,target_id));
CREATE TABLE IF NOT EXISTS follows(id INTEGER PRIMARY KEY AUTOINCREMENT, follower_id INTEGER, following_id INTEGER, UNIQUE(follower_id,following_id));
CREATE TABLE IF NOT EXISTS blocks(id INTEGER PRIMARY KEY AUTOINCREMENT, blocker_id INTEGER, blocked_id INTEGER, UNIQUE(blocker_id,blocked_id));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY AUTOINCREMENT, from_id INTEGER, to_id INTEGER, text TEXT, image TEXT, read INTEGER DEFAULT 0, created_at INTEGER);
CREATE TABLE IF NOT EXISTS notifications(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, type TEXT, text TEXT, read INTEGER DEFAULT 0, created_at INTEGER);
CREATE TABLE IF NOT EXISTS tournaments(id INTEGER PRIMARY KEY AUTOINCREMENT, game_id INTEGER, title TEXT, type TEXT, status TEXT, rules TEXT, prize TEXT, starts_at INTEGER);
CREATE TABLE IF NOT EXISTS tournament_players(id INTEGER PRIMARY KEY AUTOINCREMENT, tournament_id INTEGER, user_id INTEGER, team TEXT, UNIQUE(tournament_id,user_id));
CREATE TABLE IF NOT EXISTS achievements(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, description TEXT, icon TEXT, xp INTEGER);
CREATE TABLE IF NOT EXISTS user_achievements(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, achievement_id INTEGER, created_at INTEGER, UNIQUE(user_id,achievement_id));
CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id INTEGER, target_type TEXT, target_id INTEGER, reason TEXT, status TEXT DEFAULT 'open', created_at INTEGER);
CREATE TABLE IF NOT EXISTS admin_logs(id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id INTEGER, action TEXT, detail TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS favorites(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, UNIQUE(user_id,target_type,target_id));
CREATE TABLE IF NOT EXISTS news(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS clans(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, description TEXT, owner_id INTEGER, created_at INTEGER);
CREATE TABLE IF NOT EXISTS clan_members(id INTEGER PRIMARY KEY AUTOINCREMENT, clan_id INTEGER, user_id INTEGER, UNIQUE(clan_id,user_id));
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS error_logs(id INTEGER PRIMARY KEY AUTOINCREMENT, message TEXT, stack TEXT, url TEXT, user_id INTEGER, created_at INTEGER);
CREATE TABLE IF NOT EXISTS trade_listings(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, item_have TEXT, item_want TEXT, rarity TEXT, description TEXT, status TEXT DEFAULT 'open', created_at INTEGER);
CREATE TABLE IF NOT EXISTS trade_offers(id INTEGER PRIMARY KEY AUTOINCREMENT, trade_id INTEGER, from_id INTEGER, to_id INTEGER, give_item TEXT, want_item TEXT, note TEXT, status TEXT DEFAULT 'pending', created_at INTEGER);
CREATE TABLE IF NOT EXISTS trade_messages(id INTEGER PRIMARY KEY AUTOINCREMENT, offer_id INTEGER, from_id INTEGER, to_id INTEGER, text TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, created_at INTEGER);
CREATE TABLE IF NOT EXISTS ai_verifications(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, kind TEXT, target TEXT, score INTEGER, verdict TEXT, risk TEXT, reasons TEXT, source TEXT, created_at INTEGER);
`;
db.exec(SCHEMA);
/* eski veritabanları için Roblox alanları */
[['roblox_id','INTEGER DEFAULT 0'],['roblox_username',"TEXT DEFAULT ''"],['roblox_display',"TEXT DEFAULT ''"],['roblox_avatar',"TEXT DEFAULT ''"],['roblox_verified','INTEGER DEFAULT 0'],['roblox_code',"TEXT DEFAULT ''"],['roblox_linked_at','INTEGER DEFAULT 0']].forEach(([c,d])=>{try{db.exec('ALTER TABLE users ADD COLUMN '+c+' '+d)}catch(e){}});

/* ---------------- seed (demo içerik YOK) ---------------- */
const GAMES = [
 ['mm2','Murder Mystery 2','Roblox üzerinde katil, şerif ve masumların oynadığı gizem oyunu; bıçak ve eşya takası.','Roblox','Aksiyon','MM2,Murder Mystery,Roblox,Takas,Bıçak','#7C3AED',4.7]
];
function seed() {
  const now = Date.now();
  if (!db.prepare('SELECT id FROM users WHERE username=?').get('GameVaultTeam')) {
    db.prepare("INSERT INTO users(username,email,pass,role,xp,bio,avatar,created_at) VALUES(?,?,?,'admin',0,?,?,?)")
      .run('GameVaultTeam', 'team@gamevault.local', sha('team@gamevault.local' + 'GvTeam2026!'), 'GAMEVAULT resmi yönetici ekibi.', '#DC2626', now);
  }
  const ins = db.prepare('INSERT OR IGNORE INTO games(slug,name,description,platform,category,tags,cover,color,rating) VALUES(?,?,?,?,?,?,?,?,?)');
  for (const g of GAMES) ins.run(g[0], g[1], g[2], g[3], g[4], g[5], '', g[6], g[7]);
  try {
    db.prepare("DELETE FROM tournament_players WHERE tournament_id IN (SELECT id FROM tournaments WHERE game_id IN (SELECT id FROM games WHERE slug!='mm2'))").run();
    db.prepare("DELETE FROM tournaments WHERE game_id IN (SELECT id FROM games WHERE slug!='mm2')").run();
    db.prepare("DELETE FROM guides WHERE game_id IN (SELECT id FROM games WHERE slug!='mm2')").run();
    db.prepare("UPDATE posts SET game_id=NULL WHERE game_id IN (SELECT id FROM games WHERE slug!='mm2')").run();
    db.prepare("DELETE FROM favorites WHERE target_type='game' AND target_id IN (SELECT id FROM games WHERE slug!='mm2')").run();
    db.prepare("DELETE FROM games WHERE slug!='mm2'").run();
  } catch (e) {}
  const ach = [['İlk Adım','İlk gönderini paylaş.','star',50],['Rehber Yazarı','Bir rehber yayınla.','book',100],['Turnuva Oyuncusu','Bir turnuvaya katıl.','trophy',100],['Sosyal','Bir kullanıcıyı takip et.','users',50]];
  if (!db.prepare('SELECT id FROM achievements LIMIT 1').get()) for (const a of ach) db.prepare('INSERT INTO achievements(name,description,icon,xp) VALUES(?,?,?,?)').run(a[0],a[1],a[2],a[3]);
  db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('site_name','GAMEVAULT')").run();
  db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('maintenance','0')").run();
}
seed();

/* ---------------- yardımcılar ---------------- */
function level(xp) { const t = [0,100,250,500,1000,2000,3500,5000]; let l = 1; for (let i=0;i<t.length;i++) if (xp >= t[i]) l = i+1; return Math.min(l,10); }
function userObj(id) {
  const r = db.prepare('SELECT id,username,email,role,xp,bio,avatar,status,created_at,roblox_id,roblox_username,roblox_display,roblox_avatar,roblox_verified,roblox_linked_at FROM users WHERE id=?').get(id);
  if (!r) return null;
  return { id:r.id, username:r.username, email:r.email, role:r.role, xp:r.xp, bio:r.bio, avatar:r.avatar, status:r.status, created_at:r.created_at, roblox_id:r.roblox_id||0, roblox_username:r.roblox_username||'', roblox_display:r.roblox_display||'', roblox_avatar:r.roblox_avatar||'', roblox_verified:r.roblox_verified||0, roblox_linked_at:r.roblox_linked_at||0, level: level(r.xp), ok: true };
}
const err = (m) => ({ ok:false, error:m || 'Hata' });
function newSession(uid) { const t = crypto.randomBytes(24).toString('hex'); db.prepare('INSERT INTO sessions(token,user_id,created_at) VALUES(?,?,?)').run(t, uid, Date.now()); return t; }
function sessionUser(token) { if (!token) return null; const s = db.prepare('SELECT user_id FROM sessions WHERE token=?').get(token); if (!s) return null; const u = db.prepare('SELECT * FROM users WHERE id=?').get(s.user_id); return u && u.status === 'active' ? u : null; }
function tokenOf(req, body) { const h = req.headers['authorization'] || ''; if (h.startsWith('Bearer ')) return h.slice(7); return (body && body.token) || ''; }

const DANGEROUS = /\b(ATTACH|DETACH|PRAGMA|VACUUM|ALTER|DROP|REINDEX)\b/i;
const ANON_BLOCKED = /\b(pass|sessions|messages|notifications|wallet|orders|admin_logs|transactions|reports|blocks|error_logs)\b/i;
function hasMultiple(sql) { return /;\s*\S/.test(sql.replace(/;\s*$/, '')); }

function runSQL(sql, args, { allowDDL = false } = {}) {
  const st = String(sql || '').trim();
  if (!st || hasMultiple(st) || DANGEROUS.test(st)) throw new Error('İzin verilmeyen SQL');
  if (args && args.length) return db.prepare(st).run(...args);
  if (/^select|^with/i.test(st)) return db.prepare(st).all();
  db.exec(st);
  return { changes: 0 };
}

/* ---------------- API ---------------- */
function api(req, res, route, body) {
  const send = (obj, code = 200) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(typeof obj === 'string' ? obj : JSON.stringify(obj)); };
  const token = tokenOf(req, body);
  const sess = sessionUser(token);

  if (route === 'q') {
    const sql = String(body.sql || '');
    if (!/^\s*(SELECT|WITH)\b/i.test(sql)) return send('[]');
    if (hasMultiple(sql) || /\bsessions\b/i.test(sql)) return send('[]');
    if (!sess && ANON_BLOCKED.test(sql)) return send('[]');
    try { return send(JSON.stringify(db.prepare(sql).all(...(body.args || [])))); } catch (e) { return send('[]'); }
  }
  if (route === 'run') {
    const sql = String(body.sql || '').trim();
    const anonAllowed = /^CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS/i.test(sql) || /^INSERT\s+OR\s+IGNORE\s+INTO\s+games\b/i.test(sql);
    if (!sess && !anonAllowed) return send({ ok:false, error:'Oturum gerekli' });
    try { runSQL(sql, body.args || []); return send({ ok:true }); } catch (e) { return send({ ok:false, error:String(e.message) }); }
  }
  if (route === 'batch') {
    if (!sess) return send({ ok:false, error:'Oturum gerekli' });
    try {
      db.exec('BEGIN');
      for (const s of (body.stmts || [])) runSQL(s.sql, s.args || []);
      db.exec('COMMIT');
      return send({ ok:true });
    } catch (e) { try { db.exec('ROLLBACK'); } catch (_) {} return send({ ok:false, error:String(e.message) }); }
  }
  if (route === 'register') {
    (async () => {
      try {
        const { username, email, password } = body;
        const rbn = String(body.roblox_username || '').trim();
        if (!username || username.trim().length < 3) return send(err('Kullanıcı adı en az 3 karakter olmalı.'));
        if (!email || !email.includes('@')) return send(err('Geçerli bir e-posta girin.'));
        if (!password || password.length < 6) return send(err('Şifre en az 6 karakter olmalı.'));
        if (!/^[A-Za-z0-9_]{3,20}$/.test(rbn)) return send(err('Roblox kullanıcı adı zorunlu (3-20 karakter; harf, rakam, alt çizgi).'));
        if (db.prepare('SELECT id FROM users WHERE username=? OR email=?').get(username, email)) return send(err('Bu kullanıcı adı veya e-posta zaten kayıtlı.'));
        let r = null;
        try { r = await rbResolve(rbn); }
        catch (e) { if (/bulunamadı/.test(e.message)) return send(err('Roblox hesabı bulunamadı. Kullanıcı adını kontrol et.')); }
        if (r && db.prepare('SELECT id FROM users WHERE roblox_id=?').get(r.id)) return send(err('Bu Roblox hesabı başka bir GAMEVAULT hesabına bağlı.'));
        const code = 'GV_' + crypto.randomBytes(3).toString('hex').toUpperCase();
        const now = Date.now();
        const info = db.prepare("INSERT INTO users(username,email,pass,role,xp,bio,avatar,created_at,roblox_id,roblox_username,roblox_display,roblox_avatar,roblox_verified,roblox_code,roblox_linked_at) VALUES(?,?,?,'user',0,'','#DC2626',?,?,?,?,?,0,?,?)")
          .run(username, email, sha(email + password), now, r ? r.id : 0, r ? r.name : rbn, r ? r.display : rbn, r ? rbAvatarUrl(r.id) : '', code, now);
        const id = Number(info.lastInsertRowid);
        db.prepare('INSERT INTO notifications(user_id,type,text,read,created_at) VALUES(?,?,?,0,?)').run(id, 'sistem', "GAMEVAULT'a hoş geldin! Profilini tamamlamayı unutma.", Date.now());
        const t = newSession(id);
        return send({ ...userObj(id), token: t });
      } catch (e) { return send(err(String(e.message))); }
    })();
    return;
  }
  if (route === 'login') {
    try {
      const { identifier, password } = body;
      const u = db.prepare('SELECT * FROM users WHERE email=? OR username=?').get(identifier, identifier);
      if (!u) return send(err('Kullanıcı veya şifre hatalı.'));
      if (u.status !== 'active') return send(err('Bu hesap askıya alınmış.'));
      if (u.pass !== sha(identifier + password) && u.pass !== sha(u.email + password)) return send(err('Kullanıcı veya şifre hatalı.'));
      const t = newSession(u.id);
      return send({ ...userObj(u.id), token: t });
    } catch (e) { return send(err(String(e.message))); }
  }
  if (route === 'logout') {
    if (token) db.prepare('DELETE FROM sessions WHERE token=?').run(token);
    return send({ ok:true });
  }
  if (route === 'me') {
    if (!sess) return send('null');
    return send(JSON.stringify(userObj(sess.id)));
  }
  if (route === 'xp') {
    if (!sess) return send({ ok:false });
    const uid = Number(body.uid);
    if (uid !== sess.id && sess.role !== 'admin') return send({ ok:false });
    db.prepare('UPDATE users SET xp=xp+? WHERE id=?').run(Number(body.amount) || 0, uid);
    return send({ ok:true });
  }
  if (route === 'level') return send(String(level(Number(body.xp) || 0)));
  if (route === 'pass') {
    if (!sess) return send(err('Oturum gerekli'));
    const u = db.prepare('SELECT * FROM users WHERE email=? OR username=?').get(body.identifier, body.identifier);
    if (!u || u.id !== sess.id) return send(err('Kullanıcı bulunamadı.'));
    if (u.pass !== sha(u.email + body.oldPass) && u.pass !== sha(body.identifier + body.oldPass)) return send(err('Mevcut şifre hatalı.'));
    if (!body.newPass || body.newPass.length < 6) return send(err('Yeni şifre en az 6 karakter olmalı.'));
    db.prepare('UPDATE users SET pass=? WHERE id=?').run(sha(u.email + body.newPass), u.id);
    return send({ ok:true });
  }
  if (route === 'notify') {
    if (!sess) return send({ ok:false });
    db.prepare('INSERT INTO notifications(user_id,type,text,read,created_at) VALUES(?,?,?,0,?)').run(Number(body.uid), String(body.type || 'sistem'), String(body.text || ''), Date.now());
    return send({ ok:true });
  }
  if (route === 'log-error') {
    db.prepare('INSERT INTO error_logs(message,stack,url,user_id,created_at) VALUES(?,?,?,?,?)')
      .run(String(body.message || '').slice(0, 500), String(body.stack || '').slice(0, 4000), String(body.url || '').slice(0, 500), Number(body.user_id) || 0, Date.now());
    return send({ ok:true });
  }
  if (route === 'roblox/status') {
    return send({ ok: true, oauth: ROBLOX_OAUTH });
  }
  if (route === 'roblox/resolve') {
    if (!sess) return send(err('Oturum gerekli'));
    (async () => { try { const r = await rbResolve(body.username); send({ ok: true, roblox: { id: r.id, name: r.name, display: r.display, avatar: rbAvatarUrl(r.id) } }); } catch (e) { send(err(e.message)); } })();
    return;
  }
  if (route === 'roblox/link') {
    if (!sess) return send(err('Oturum gerekli'));
    (async () => {
      try {
        const r = await rbResolve(body.username);
        const other = db.prepare('SELECT id FROM users WHERE roblox_id=? AND id!=?').get(r.id, sess.id);
        if (other) return send(err('Bu Roblox hesabı başka bir GAMEVAULT hesabına bağlı.'));
        const code = rbSaveLink(sess.id, r, false);
        send({ ok: true, code, roblox: { id: r.id, name: r.name, display: r.display, avatar: rbAvatarUrl(r.id), verified: 0 } });
      } catch (e) { send(err(e.message)); }
    })();
    return;
  }
  if (route === 'roblox/verify') {
    if (!sess) return send(err('Oturum gerekli'));
    (async () => {
      try {
        const u = db.prepare('SELECT roblox_id,roblox_code,roblox_verified FROM users WHERE id=?').get(sess.id);
        if (!u || !u.roblox_id) return send(err('Önce Roblox hesabını bağla.'));
        if (u.roblox_verified) return send({ ok: true, verified: true });
        if (!u.roblox_code) return send(err('Doğrulama kodu bulunamadı; hesabı yeniden bağla.'));
        const info = await rbJson('https://users.roblox.com/v1/users/' + encodeURIComponent(u.roblox_id));
        if (String(info.description || '').includes(u.roblox_code)) {
          db.prepare('UPDATE users SET roblox_verified=1, roblox_code=? WHERE id=?').run('', sess.id);
          return send({ ok: true, verified: true });
        }
        send(err('Kod Roblox profil açıklamasında bulunamadı. Kodu ekleyip kaydettikten sonra tekrar dene.'));
      } catch (e) { send(err(e.message)); }
    })();
    return;
  }
  if (route === 'roblox/unlink') {
    if (!sess) return send(err('Oturum gerekli'));
    db.prepare("UPDATE users SET roblox_id=0, roblox_username='', roblox_display='', roblox_avatar='', roblox_verified=0, roblox_code='', roblox_linked_at=0 WHERE id=?").run(sess.id);
    return send({ ok: true });
  }
  if (route === 'roblox/start') {
    if (!ROBLOX_OAUTH) return send(err('Roblox OAuth yapılandırılmamış (ROBLOX_CLIENT_ID / SECRET / REDIRECT_URI).'));
    const sess2 = sess || sessionUser(new URL(req.url, 'http://x').searchParams.get('token') || '');
    if (!sess2) return send(err('Oturum gerekli'));
    const st = crypto.randomBytes(16).toString('hex');
    rbStates.set(st, { uid: sess2.id, exp: Date.now() + 600000 });
    const qs = new URLSearchParams({ client_id: ROBLOX_CLIENT_ID, redirect_uri: ROBLOX_REDIRECT_URI, response_type: 'code', scope: 'openid profile', state: st });
    res.writeHead(302, { location: 'https://apis.roblox.com/oauth/v1/authorize?' + qs.toString() });
    return res.end();
  }
  if (route === 'roblox/callback') {
    const qs = new URL(req.url, 'http://x').searchParams;
    const st = rbStates.get(qs.get('state') || '');
    if (st) rbStates.delete(qs.get('state'));
    const fail = (m) => { res.writeHead(400, { 'content-type': 'text/html; charset=utf-8' }); res.end('<meta charset="utf-8"><p>Roblox bağlantısı başarısız: ' + String(m || 'bilinmeyen hata') + '</p><p><a href="/">GAMEVAULT\'a dön</a></p>'); };
    if (!ROBLOX_OAUTH) return fail('OAuth yapılandırılmamış');
    if (!st || st.exp < Date.now()) return fail('Bağlantı süresi doldu, tekrar dene');
    if (qs.get('error')) return fail(qs.get('error'));
    const code = qs.get('code');
    if (!code) return fail('kod yok');
    (async () => {
      try {
        const basic = Buffer.from(ROBLOX_CLIENT_ID + ':' + ROBLOX_CLIENT_SECRET).toString('base64');
        const form = new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: ROBLOX_REDIRECT_URI });
        const tok = await rbJson('https://apis.roblox.com/oauth/v1/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', authorization: 'Basic ' + basic }, body: form.toString() });
        const info = await rbJson('https://apis.roblox.com/oauth/v1/userinfo', { headers: { authorization: 'Bearer ' + tok.access_token } });
        const rid = Number(info.sub);
        const uname = String(info.preferred_username || info.nickname || info.name || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 20);
        if (!rid || !uname) throw new Error('Roblox profili okunamadı');
        const other = db.prepare('SELECT id FROM users WHERE roblox_id=? AND id!=?').get(rid, st.uid);
        if (other) throw new Error('Bu Roblox hesabı başka bir GAMEVAULT hesabına bağlı');
        rbSaveLink(st.uid, { id: rid, name: uname, display: String(info.name || uname), avatar: String(info.picture || rbAvatarUrl(rid)) }, true);
        const origin = new URL(ROBLOX_REDIRECT_URI).origin;
        res.writeHead(302, { location: origin + '/#/settings?roblox=ok' });
        res.end();
      } catch (e) { fail(e.message); }
    })();
    return;
  }
  if (route === 'verify') {
    (async () => {
      try {
        const kind = String(body.kind || '');
        if (kind === 'roblox') {
          if (!sess) return send(err('Oturum gerekli'));
          const u = db.prepare('SELECT roblox_id,roblox_username,roblox_code,roblox_verified FROM users WHERE id=?').get(sess.id);
          if (!u || !u.roblox_id) return send(err('Önce Roblox hesabını bağla.'));
          if (u.roblox_verified) return send({ ok: true, verified: true, score: 100, risk: 'low', reasons: ['Roblox hesabı zaten doğrulanmış.'], source: 'cache' });
          let info;
          try { info = await rbJson('https://users.roblox.com/v1/users/' + encodeURIComponent(u.roblox_id)); }
          catch (e) { return send(err('Roblox profili okunamadı: ' + e.message)); }
          const v = await aiVerify('roblox', { username: u.roblox_username, code: u.roblox_code, description: info.description || '', displayName: info.displayName || '', created: info.created || '' });
          if (v.verified) db.prepare('UPDATE users SET roblox_verified=1, roblox_code=? WHERE id=?').run('', sess.id);
          db.prepare('INSERT INTO ai_verifications(user_id,kind,target,score,verdict,risk,reasons,source,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
            .run(sess.id, 'roblox', '@' + u.roblox_username, v.score, v.verified ? 'verified' : 'rejected', v.risk, JSON.stringify(v.reasons), v.source, Date.now());
          return send({ ok: true, ...v, profile: { displayName: info.displayName || '', description: info.description || '' } });
        }
        if (kind === 'trade') {
          const data = { have: String(body.have || '').slice(0, 120), want: String(body.want || '').slice(0, 120), note: String(body.note || '').slice(0, 600) };
          const v = await aiVerify('trade', data);
          if (sess) db.prepare('INSERT INTO ai_verifications(user_id,kind,target,score,verdict,risk,reasons,source,created_at) VALUES(?,?,?,?,?,?,?,?,?)')
            .run(sess.id, 'trade', (data.have + ' → ' + data.want).slice(0, 160), v.score, v.verified ? 'verified' : 'rejected', v.risk, JSON.stringify(v.reasons), v.source, Date.now());
          return send({ ok: true, ...v });
        }
        send(err('Geçersiz doğrulama türü.'));
      } catch (e) { send(err(String(e.message))); }
    })();
    return;
  }
  if (route === 'health') {
    return send({ ok:true, users: db.prepare('SELECT COUNT(*) c FROM users').get().c, games: db.prepare('SELECT COUNT(*) c FROM games').get().c, trades: db.prepare('SELECT COUNT(*) c FROM trade_listings').get().c });
  }
  return send({ ok:false, error:'bilinmeyen uçnokta' }, 404);
}

/* ---------------- AI köprüsü (sunucu tarafı anahtar) ---------------- */
function localAI(q) {
  var t = String(q || '').toLocaleLowerCase('tr');
  var has = function () { for (var i = 0; i < arguments.length; i++) if (t.indexOf(arguments[i]) >= 0) return true; return false; };
  if (!t.trim()) return 'Bir soru yaz; örneğin: "MM2 değerleri nasıl çalışır?", "XP nasıl kazanırım?", "Takas nasıl yapılır?"';
  if (has('merhaba', 'selam', 'günaydın', 'iyi akşam', 'hey', 'alo')) return 'Merhaba! Ben GAMEVAULT asistanı. MM2 takas, eşya değerleri, XP ve site kullanımı hakkında yardımcı olabilirim. Bu sitede para kullanılmaz; yalnızca eşya takası yapılır.';
  if (has('hata', 'bug', 'çalışmıyor', 'bozuk', 'açılmıyor', 'donuyor', 'no such', 'undefined', 'null', 'sqlite', 'network', 'fetch', 'failed', 'error', 'stack')) {
    var tips = ['Sayfayı yenileyip tekrar dene (uygulamada menüden çıkıp aç).', 'Giriş oturumunun geçerli olduğundan emin ol; gerekliyse çıkış yapıp yeniden giriş yap.', 'İnternet/sunucu bağlantısını kontrol et; uygulama sunucuya ulaşamazsa çevrimdışı moda geçer.', 'Emin değilsen hata metnini yönetici panelindeki İzleme sekmesinden kontrol et.'];
    if (has('no such column', 'no such table')) tips.unshift('Veritabanı şeması eski görünüyor. Uygulamayı güncelle veya yöneticiden tablo/şema güncellemesini iste.');
    if (has('fetch', 'network', 'failed')) tips.unshift('Sunucu adresi (GV_SERVER_URL) erişilebilir mi kontrol et; yerel ağdaysa 8090 portu açık olmalı.');
    if (has('token', 'oturum', '401', '403', 'giriş')) tips.unshift('Oturum süresi dolmuş olabilir: çıkış → yeniden giriş dene.');
    return 'Olası hata analizi:\n• ' + tips.join('\n• ');
  }
  if (has('mm2', 'murder mystery', 'bıçak', 'bicak', 'kılıç', 'kilic', 'godly', 'chroma', 'luger', 'değer', 'deger', 'value', 'fiyat')) return 'MM2 değerleri: MM2 Takas → Değer Listesi sekmesinde 360+ eşyanın güncel topluluk değeri (Supreme Values / MM2Values referansı) listelenir. İlan açarken veya teklif verirken eşya adını listeden seçersen değer otomatik hesaplanır; tekliflerde “Dengeli takas / Sunulan +X değer” karşılaştırması görünür. Değerler yaklaşık referanstır.';
  if (has('takas', 'teklif', 'ilan', 'eşya', 'esya')) return 'MM2 Takas: MM2 Takas sayfasından verdiğin ve istediğin eşyayı yazarak ilan açabilirsin (+15 XP). Bir ilana teklif gönderdiğinde (+5 XP) teklifin altında özel bir sohbet açılır. İlan sahibi teklifi kabul edince iki taraf da “Takası Tamamla” ile takası bitirebilir (+30 XP). Para kullanılmaz; yalnızca eşya değiş tokuş edilir.';
  if (has('para', 'ödeme', 'odeme', 'bakiye', 'yükle', 'yukle', 'iyzico', 'stripe', 'kart', 'cüzdan', 'cuzdan', 'emanet', 'escrow', 'komisyon', 'kesinti', 'ücret', 'ucret', 'satın al', 'satin al', 'satış', 'satis', 'satmak', 'pazar', 'marketplace')) return 'Bu sitede para, cüzdan, emanet, komisyon veya satın alma yoktur. Tüm işlemler MM2 eşya takasıyla yapılır: ilan aç → teklif gönder → sohbette anlaş → takası tamamla.';
  if (has('xp', 'seviye', 'level', 'puan', 'rütbe')) return 'XP kazanma yolları: takas ilanı +15, teklif +5, tamamlanan takas +30, rehber onayı +100, yorum +5, beğeni +2, günlük giriş +10, turnuvaya katılım +100, birini takip +10, klan kurma +25. Seviyen XP arttıkça yükselir.';
  if (has('rehber', 'guide', 'makale')) return 'Rehber yazmak için: Rehberler → "+ Rehber Yaz" → oyun seç, başlık ve içerik yaz → gönder. Yönetici onayından sonra yayınlanır ve +100 XP kazanırsın.';
  if (has('turnuva', 'tournament')) return 'Turnuvalar sayfasından aktif turnuvaya katılabilirsin; katılım +100 XP verir. Kurallar ve ödül turnuva detayında yazar.';
  if (has('klan', 'clan')) return 'Klanlar sayfasından klan kurabilir (+25 XP) veya mevcut bir klana katılabilirsin.';
  if (has('mesaj', 'sohbet', 'chat')) return 'Mesajlar sayfasında kişi seçerek yazışabilirsin. Sohbet listesi son mesajlara göre güncellenir; okunmamış mesajlar otomatik okundu işaretlenir.';
  if (has('şifre', 'parola', 'password', 'hesap')) return 'Şifre değiştirmek için Ayarlar → Güvenlik bölümünü kullan. Mevcut şifreni bilmiyorsan yöneticiyle iletişime geç.';
  if (has('window', 'pencere', 'bilgisayar', 'pc', 'masaüstü')) return 'Windows sürümü: GitHub Releases sayfasından gamevault-windows.zip dosyasını indir, klasöre çıkar ve GAMEVAULT.bat dosyasını çalıştır. Tarayıcıda yerel sunucu (127.0.0.1:8090) açılır, veriler bilgisayarında saklanır.';
  if (has('android', 'apk', 'telefon', 'mobil', 'kurulum')) return 'Android kurulumu: Releases sayfasından app-release.apk indir, aç ve "bilinmeyen kaynaklara izin ver" uyarısını onayla. Uygulama çevrimdışı da çalışır; sunucu adresi ayarlıysa canlı verileri kullanır.';
    if (has('güvenlik', 'dolandır', 'çalıntı', 'yasak', 'kural')) return 'Yasaklar: çalıntı hesap/eşya, dolandırıcılık ve oyun kurallarına aykırı takaslar. Tespit edilirse içerik kaldırılır, hesap kapatılır. Takas öncesi eşya adlarını ve değerleri kontrol et, sohbeti site üzerinden yürüt.';
  if (has('admin', 'yönetici', 'panel', 'moderasyon')) return 'Yönetici panelinde kullanıcılar, içerik/rehber onayı, şikâyetler, canlı hata izleme, işlem kayıtları ve site ayarları bulunur.';
  if (has('ai', 'yapay zeka', 'asistan', 'bot')) return 'Ben GAMEVAULT asistanıyım. API anahtarı tanımlıysa gelişmiş dil modeliyle, tanımlı değilse yerleşik bilgi tabanıyla yanıt veririm. Hata metnini yazarsan olası nedenini ve çözümünü söyleyebilirim.';
  return 'Bunu tam anlayamadım. Şunları deneyebilirsin: "MM2 değerleri nasıl çalışır?", "Takas nasıl yapılır?", "XP nasıl kazanırım?", "Hata alıyorum: <hata metni>", "Windows sürümü nasıl kurulur?"';
}

const AI_SCAM_RE = /(iban|papara|havale|eft|\btl\b|\btry\b|usd|dolar|euro|para|ödeme|odeme|kredi kart|discord\.gg|discord\.com|t\.me|whatsapp|instagram|telegram|bedava|free|robux|bakiye|link|https?:\/\/|şifre|sifre|parola|çalıntı|calinti|steam|satın al|satin al)/i;
function rbNorm(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
function rbCodeMatch(text, code) { const c = rbNorm(code); return !!c && rbNorm(text).includes(c); }
function localVerify(kind, data) {
  if (kind === 'roblox') {
    const code = String(data.code || '').trim();
    const desc = String(data.description || '');
    const disp = String(data.displayName || '');
    const found = !!code && (rbCodeMatch(disp, code) || rbCodeMatch(desc, code));
    let score = found ? 75 : 25;
    const reasons = [];
    if (found) reasons.push('Doğrulama kodu Roblox görünen adında bulundu.');
    else reasons.push('Doğrulama kodu Roblox görünen adında bulunamadı (Görünen Ad: ' + (disp || '-') + ').');
    if (!desc.trim()) reasons.push('Profil açıklaması boş (Roblox API açıklamayı paylaşmıyor olabilir).');
    if (data.created) {
      const days = Math.max(0, Math.floor((Date.now() - new Date(data.created).getTime()) / 86400000));
      if (days >= 30) { score += 15; reasons.push('Roblox hesabı ' + days + ' gündür aktif.'); }
      else { score += Math.floor(days / 2); reasons.push('Roblox hesabı yeni (' + days + ' gün).'); }
    }
    if (AI_SCAM_RE.test(desc)) { score -= 30; reasons.push('Profil açıklamasında dış platform/ödeme sinyali var.'); }
    score = Math.max(0, Math.min(100, score));
    return { verified: found, score, risk: found ? 'low' : 'high', reasons, source: 'local' };
  }
  const text = [data.have, data.want, data.note].map(x => String(x || '')).join(' ');
  let score = 80;
  const reasons = [];
  const bad = text.match(new RegExp(AI_SCAM_RE.source, 'gi')) || [];
  if (bad.length) {
    score -= Math.min(60, 25 * bad.length);
    reasons.push('Şüpheli ifadeler: ' + [...new Set(bad.map(x => x.toLocaleLowerCase('tr')))].slice(0, 5).join(', '));
  }
  if (String(data.note || '').length > 500) { score -= 10; reasons.push('Not çok uzun.'); }
  if (String(data.have || '').trim().length < 2 || String(data.want || '').trim().length < 2) { score -= 20; reasons.push('Eşya adları çok kısa.'); }
  if (!bad.length) reasons.push('Dış platform/ödeme yönlendirmesi yok.');
  reasons.push('İşlem MM2 eşya takası formatında.');
  score = Math.max(0, Math.min(100, score));
  const risk = score >= 70 ? 'low' : score >= 50 ? 'medium' : 'high';
  return { verified: risk !== 'high', score, risk, reasons, source: 'local' };
}
async function aiVerify(kind, data) {
  const local = localVerify(kind, data);
  const key = process.env.GV_AI_API_KEY;
  if (!key) return local;
  try {
    const base = String(process.env.GV_AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const model = process.env.GV_AI_MODEL || 'gpt-4o-mini';
    const sys = 'Sen GAMEVAULT oyun takas platformunun doğrulama motorusun. Sadece geçerli JSON döndür: {"verified":boolean,"score":0-100,"risk":"low|medium|high","reasons":["kısa Türkçe gerekçe"]}. Roblox doğrulamasında kullanıcının görünen adında (displayName) veya profil açıklamasında doğrulama kodu geçiyorsa verified=true olmalı; kod yoksa false. Roblox API açıklama döndürmeyebilir; bu normaldir, görünen ada bak. Takas doğrulamasında dolandırıcılık, dış platform/ödeme yönlendirmesi (IBAN, Papara, Discord, TL, link vb.) varsa risk yüksek ve verified=false olmalı. Sitede para yoktur; sadece MM2 eşya takası geçerlidir.';
    const r = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'authorization': 'Bearer ' + key },
      body: JSON.stringify({ model, messages: [{ role: 'system', content: sys }, { role: 'user', content: JSON.stringify({ kind, data }) }], max_tokens: 400, temperature: 0 })
    });
    const d = await r.json().catch(() => ({}));
    const txt = (d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content) || '';
    const m = txt.match(/\{[\s\S]*\}/);
    const p = m ? JSON.parse(m[0]) : null;
    if (p && typeof p.score === 'number') {
      const score = Math.max(0, Math.min(100, Math.round(p.score)));
      const risk = ['low', 'medium', 'high'].includes(p.risk) ? p.risk : score >= 70 ? 'low' : score >= 50 ? 'medium' : 'high';
      const verified = kind === 'roblox' ? (!!local.verified && risk !== 'high') : (!!p.verified && risk !== 'high');
      const reasons = Array.isArray(p.reasons) ? p.reasons.slice(0, 6).map(String) : local.reasons;
      return { verified, score, risk, reasons, source: 'ai' };
    }
  } catch (e) {}
  return local;
}

async function aiHandler(req, res, body) {
  const send = (o, code=200) => { try { res.writeHead(code, { 'content-type':'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); } catch (_) {} };
  const key = process.env.GV_AI_API_KEY;
  const msgs0 = Array.isArray(body.messages) ? body.messages.filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string').slice(-12) : [];
  if (!key) {
    const lastUser = [...msgs0].reverse().find(m => m.role === 'user');
    return send({ ok:true, offline:true, reply: localAI(lastUser ? lastUser.content : '') });
  }
  const base = String(process.env.GV_AI_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.GV_AI_MODEL || 'gpt-4o-mini';
  const sys = 'Sen GAMEVAULT oyun platformunun Türkçe asistanısın. Kısa, net ve güvenli yanıt ver. Çalıntı hesap, yetkisiz hesap/içerik satışı veya dolandırıcılık isteklerini nazikçe reddet. Sitede para, cüzdan veya emanet yoktur; tüm işlemler MM2 eşya takasıdır (ilan → teklif → sohbet → takası tamamla). Eşya değerleri Değer Listesi\'ndeki topluluk verilerine dayanır.';
  const msgs = msgs0;
  if (!msgs.length) return send({ ok:false, error:'Mesaj gerekli.' }, 400);
  try {
    const r = await fetch(base + '/chat/completions', {
      method:'POST',
      headers:{ 'content-type':'application/json', 'authorization':'Bearer ' + key },
      body: JSON.stringify({ model, messages:[{ role:'system', content: sys }, ...msgs], max_tokens: 700 })
    });
    const d = await r.json().catch(() => ({}));
    const reply = d && d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
    if (!reply) return send({ ok:false, error:(d && d.error && d.error.message) || ('AI yanıt vermedi (HTTP ' + r.status + ')') }, 502);
    return send({ ok:true, reply });
  } catch (e) {
    return send({ ok:false, error:'AI isteği başarısız: ' + e.message }, 502);
  }
}

/* ---------------- statik dosyalar ---------------- */
const MIME = { '.html':'text/html; charset=utf-8', '.js':'application/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.json':'application/json; charset=utf-8', '.wasm':'application/wasm', '.apk':'application/vnd.android.package-archive', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml', '.ico':'image/x-icon' };
function serveFile(res, file) {
  fs.readFile(file, (e, buf) => {
    if (e) { res.writeHead(404, { 'content-type':'text/plain; charset=utf-8' }); return res.end('Bulunamadı'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control':'no-cache' });
    res.end(buf);
  });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = decodeURIComponent(url.pathname);
  if (p.startsWith('/api/')) {
    let raw = '';
    req.on('data', (c) => { raw += c; if (raw.length > 2e6) req.destroy(); });
    req.on('end', () => { let body = {}; try { body = raw ? JSON.parse(raw) : {}; } catch (_) {} const route = p.slice(5); if (route === 'ai') aiHandler(req, res, body); else api(req, res, route, body); });
    return;
  }
  if (p === '/' || p === '/index.html') return serveFile(res, path.join(PUBLIC_DIR, 'index.html'));
  if (p === '/remote-bridge.js') return serveFile(res, path.join(PUBLIC_DIR, 'remote-bridge.js'));
  const safe = path.normalize(p).replace(/^(\.\.[/\\])+/, '');
  const target = path.join(SITE_DIR, safe);
  if (!target.startsWith(SITE_DIR)) { res.writeHead(403); return res.end(); }
  const tryFiles = (dir) => {
    if (fs.existsSync(dir) && fs.statSync(dir).isFile()) return serveFile(res, dir);
    const idx = path.join(dir, 'index.html');
    if (fs.existsSync(idx) && fs.statSync(idx).isFile()) return serveFile(res, idx);
    res.writeHead(404, { 'content-type':'text/plain; charset=utf-8' }); res.end('Bulunamadı');
  };
  tryFiles(target);
});

server.listen(PORT, HOST, () => {
  console.log('GAMEVAULT sunucusu çalışıyor: http://' + HOST + ':' + PORT);
  const nets = os.networkInterfaces();
  for (const k of Object.keys(nets)) for (const n of nets[k]) if (n.family === 'IPv4' && !n.internal) console.log('  LAN: http://' + n.address + ':' + PORT);
});
