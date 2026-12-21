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
fs.mkdirSync(DATA_DIR, { recursive: true });

const db = new DatabaseSync(path.join(DATA_DIR, 'gamevault.db'));
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

const sha = (s) => crypto.createHash('sha256').update(String(s)).digest('hex');

/* ---------------- şema ---------------- */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, email TEXT UNIQUE, pass TEXT, role TEXT DEFAULT 'user', xp INTEGER DEFAULT 0, bio TEXT DEFAULT '', avatar TEXT DEFAULT '#DC2626', status TEXT DEFAULT 'active', created_at INTEGER);
CREATE TABLE IF NOT EXISTS games(id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE, name TEXT, description TEXT, platform TEXT, category TEXT, tags TEXT, cover TEXT, color TEXT, rating REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS listings(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, game_id INTEGER, title TEXT, description TEXT, price REAL, category TEXT, delivery TEXT, status TEXT DEFAULT 'active', image TEXT, created_at INTEGER);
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
CREATE TABLE IF NOT EXISTS transactions(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, listing_id INTEGER, amount REAL, status TEXT DEFAULT 'pending', created_at INTEGER);
CREATE TABLE IF NOT EXISTS admin_logs(id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id INTEGER, action TEXT, detail TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS favorites(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, UNIQUE(user_id,target_type,target_id));
CREATE TABLE IF NOT EXISTS news(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS clans(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, description TEXT, owner_id INTEGER, created_at INTEGER);
CREATE TABLE IF NOT EXISTS clan_members(id INTEGER PRIMARY KEY AUTOINCREMENT, clan_id INTEGER, user_id INTEGER, UNIQUE(clan_id,user_id));
CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY, value TEXT);
CREATE TABLE IF NOT EXISTS wallet(user_id INTEGER PRIMARY KEY, balance REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS orders(id INTEGER PRIMARY KEY AUTOINCREMENT, listing_id INTEGER, buyer_id INTEGER, seller_id INTEGER, amount REAL, status TEXT DEFAULT 'escrow', created_at INTEGER);
CREATE TABLE IF NOT EXISTS error_logs(id INTEGER PRIMARY KEY AUTOINCREMENT, message TEXT, stack TEXT, url TEXT, user_id INTEGER, created_at INTEGER);
CREATE TABLE IF NOT EXISTS trade_listings(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, item_have TEXT, item_want TEXT, rarity TEXT, description TEXT, status TEXT DEFAULT 'open', created_at INTEGER);
CREATE TABLE IF NOT EXISTS trade_offers(id INTEGER PRIMARY KEY AUTOINCREMENT, trade_id INTEGER, from_id INTEGER, to_id INTEGER, give_item TEXT, want_item TEXT, note TEXT, status TEXT DEFAULT 'pending', created_at INTEGER);
CREATE TABLE IF NOT EXISTS trade_messages(id INTEGER PRIMARY KEY AUTOINCREMENT, offer_id INTEGER, from_id INTEGER, to_id INTEGER, text TEXT, created_at INTEGER);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user_id INTEGER, created_at INTEGER);
`;
db.exec(SCHEMA);

/* ---------------- seed (demo içerik YOK) ---------------- */
const GAMES = [
 ['roblox','Roblox','Roblox, milyonlarca oyun ve deneyim sunan küresel bir oyun platformudur.','PC / Mobil / Konsol','Platform','Roblox,Oyun,Platform','#DC2626',4.5],
 ['blox-fruits','Blox Fruits','Roblox evreninde meyve güçleri, kılıçlar ve savaş stilleri üzerine kurulu macera oyunu.','Roblox','Macera','Meyve,Kılıç,Haki','#F59E0B',4.7],
 ['minecraft','Minecraft','Bloklarla inşa etme, hayatta kalma ve keşif oyunu.','PC / Mobil / Konsol','Hayatta Kalma','Inşa,Redstone,Survival','#16A34A',4.9],
 ['fortnite','Fortnite','Battle Royale, yaratıcı mod ve canlı etkinliklerle bilinen oyun.','PC / Mobil / Konsol','Battle Royale','BR,Build,Skin','#8B5CF6',4.4],
 ['pubg-mobile','PUBG Mobile','Mobil Battle Royale deneyimi.','Mobil','Battle Royale','BR,Mobil,TPS','#EAB308',4.3],
 ['free-fire','Free Fire','Hızlı tempolu mobil Battle Royale oyunu.','Mobil','Battle Royale','BR,Mobil,Aksiyon','#F97316',4.2],
 ['gta-v','GTA V','Açık dünya, hikaye ve çevrimiçi oyun modu.','PC / Konsol','Açık Dünya','Hikaye,RP,Aksiyon','#0EA5E9',4.8],
 ['valorant','Valorant','Taktiksel 5v5 nişancı oyunu.','PC','FPS','Taktik,5v5,Ajan','#EF4444',4.6],
 ['counter-strike-2','Counter-Strike 2','Klasik taktiksel nişancı serisinin yeni nesili.','PC','FPS','Taktik,5v5,CS','#F59E0B',4.6],
 ['league-of-legends','League of Legends','MOBA türünün en bilinen oyunlarından biri.','PC','MOBA','MOBA,5v5,Şampiyon','#3B82F6',4.5],
 ['mobile-legends','Mobile Legends','Mobil MOBA oyunu.','Mobil','MOBA','MOBA,Mobil,5v5','#22C55E',4.3],
 ['call-of-duty','Call of Duty','Modern savaş temalı nişancı serisi.','PC / Mobil / Konsol','FPS','Savaş,BR,MP','#A3A3A3',4.4],
 ['genshin-impact','Genshin Impact','Açık dünya rol yapma oyunu.','PC / Mobil / Konsol','RPG','Anime,RPG,Keşif','#06B6D4',4.6],
 ['stumble-guys','Stumble Guys','Engelli yarışma ve komedi temalı çok oyunculu oyun.','Mobil / PC','Party','Yarışma,Party,Eğlence','#EC4899',4.1],
 ['brawl-stars','Brawl Stars','3v3 ve battle royale modlarıyla hızlı mobil arena oyunu.','Mobil','Arena','Brawl,3v3,Mobil','#F59E0B',4.4],
 ['clash-royale','Clash Royale','Kart ve kule savunma stratejisi oyunu.','Mobil','Strateji','Kart,Kule,Mobil','#3B82F6',4.2],
 ['clash-of-clans','Clash of Clans','Klan kur, köyünü geliştir, savaş.','Mobil','Strateji','Klan,Köy,Savaş','#22C55E',4.5],
 ['among-us','Among Us','Sosyal çıkarım ve dedektiflik oyunu.','PC / Mobil','Party','Sosyal,Dedektif,Mobil','#EF4444',4.0],
 ['rocket-league','Rocket League','Araçlarla futbol temalı rekabetçi oyun.','PC / Konsol','Spor','Araç,Futbol,Rekabet','#0EA5E9',4.6],
 ['apex-legends','Apex Legends','Kahraman tabanlı battle royale nişancı oyunu.','PC / Konsol','Battle Royale','BR,FPS,Kahraman','#F97316',4.4],
 ['dota-2','Dota 2','Derin stratejiye sahip 5v5 MOBA.','PC','MOBA','MOBA,5v5,Strateji','#DC2626',4.3],
 ['overwatch-2','Overwatch 2','Takım tabanlı kahraman nişancı oyunu.','PC / Konsol','FPS','Kahraman,FPS,Takım','#F59E0B',4.1],
 ['rainbow-six-siege','Rainbow Six Siege','Taktiksel rehine kurtarma nişancı oyunu.','PC / Konsol','FPS','Taktik,FPS,Rehine','#A3A3A3',4.4],
 ['ea-sports-fc','EA Sports FC','Futbol simülasyonu.','PC / Konsol','Spor','Futbol,Spor,Kariyer','#16A34A',4.0],
 ['roblox-bedwars','BedWars','Roblox üzerinde takım savaşı ve yatak koruma oyunu.','Roblox','Arena','Roblox,Yatak,Savaş','#8B5CF6',4.6],
 ['roblox-adopt-me','Adopt Me','Roblox evcil hayvan ve takas oyunu.','Roblox','Simülasyon','Roblox,Evcil,Takas','#EC4899',4.3],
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
  const ach = [['İlk Adım','İlk gönderini paylaş.','star',50],['Rehber Yazarı','Bir rehber yayınla.','book',100],['Turnuva Oyuncusu','Bir turnuvaya katıl.','trophy',100],['Sosyal','Bir kullanıcıyı takip et.','users',50]];
  if (!db.prepare('SELECT id FROM achievements LIMIT 1').get()) for (const a of ach) db.prepare('INSERT INTO achievements(name,description,icon,xp) VALUES(?,?,?,?)').run(a[0],a[1],a[2],a[3]);
  db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('site_name','GAMEVAULT')").run();
  db.prepare("INSERT OR IGNORE INTO settings(key,value) VALUES('maintenance','0')").run();
}
seed();

/* ---------------- yardımcılar ---------------- */
function level(xp) { const t = [0,100,250,500,1000,2000,3500,5000]; let l = 1; for (let i=0;i<t.length;i++) if (xp >= t[i]) l = i+1; return Math.min(l,10); }
function userObj(id) {
  const r = db.prepare('SELECT id,username,email,role,xp,bio,avatar,status,created_at FROM users WHERE id=?').get(id);
  if (!r) return null;
  return { id:r.id, username:r.username, email:r.email, role:r.role, xp:r.xp, bio:r.bio, avatar:r.avatar, status:r.status, created_at:r.created_at, level: level(r.xp), ok: true };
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
    try {
      const { username, email, password } = body;
      if (!username || username.trim().length < 3) return send(err('Kullanıcı adı en az 3 karakter olmalı.'));
      if (!email || !email.includes('@')) return send(err('Geçerli bir e-posta girin.'));
      if (!password || password.length < 6) return send(err('Şifre en az 6 karakter olmalı.'));
      if (db.prepare('SELECT id FROM users WHERE username=? OR email=?').get(username, email)) return send(err('Bu kullanıcı adı veya e-posta zaten kayıtlı.'));
      const info = db.prepare("INSERT INTO users(username,email,pass,role,xp,bio,avatar,created_at) VALUES(?,?,?,'user',0,'','#DC2626',?)").run(username, email, sha(email + password), Date.now());
      const id = Number(info.lastInsertRowid);
      db.prepare('INSERT OR IGNORE INTO wallet(user_id,balance) VALUES(?,0)').run(id);
      db.prepare('INSERT INTO notifications(user_id,type,text,read,created_at) VALUES(?,?,?,0,?)').run(id, 'sistem', "GAMEVAULT'a hoş geldin! Profilini tamamlamayı unutma.", Date.now());
      const t = newSession(id);
      return send({ ...userObj(id), token: t });
    } catch (e) { return send(err(String(e.message))); }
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
  if (route === 'health') {
    return send({ ok:true, users: db.prepare('SELECT COUNT(*) c FROM users').get().c, games: db.prepare('SELECT COUNT(*) c FROM games').get().c, listings: db.prepare('SELECT COUNT(*) c FROM listings').get().c });
  }
  return send({ ok:false, error:'bilinmeyen uçnokta' }, 404);
}

/* ---------------- AI köprüsü (sunucu tarafı anahtar) ---------------- */
function localAI(q) {
  var t = String(q || '').toLocaleLowerCase('tr');
  var has = function () { for (var i = 0; i < arguments.length; i++) if (t.indexOf(arguments[i]) >= 0) return true; return false; };
  if (!t.trim()) return 'Bir soru yaz; örneğin: "Güvenli takas nasıl çalışır?", "XP nasıl kazanırım?", "İlan nasıl açarım?"';
  if (has('merhaba', 'selam', 'günaydın', 'iyi akşam', 'hey', 'alo')) return 'Merhaba! Ben GAMEVAULT asistanı. Oyunlar, pazar, güvenli takas, XP ve site kullanımı hakkında yardımcı olabilirim.';
  if (has('hata', 'bug', 'çalışmıyor', 'bozuk', 'açılmıyor', 'donuyor', 'no such', 'undefined', 'null', 'sqlite', 'network', 'fetch', 'failed', 'error', 'stack')) {
    var tips = ['Sayfayı yenileyip tekrar dene (uygulamada menüden çıkıp aç).', 'Giriş oturumunun geçerli olduğundan emin ol; gerekliyse çıkış yapıp yeniden giriş yap.', 'İnternet/sunucu bağlantısını kontrol et; uygulama sunucuya ulaşamazsa çevrimdışı moda geçer.', 'Emin değilsen hata metnini yönetici panelindeki İzleme sekmesinden kontrol et.'];
    if (has('no such column', 'no such table')) tips.unshift('Veritabanı şeması eski görünüyor. Uygulamayı güncelle veya yöneticiden tablo/şema güncellemesini iste.');
    if (has('fetch', 'network', 'failed')) tips.unshift('Sunucu adresi (GV_SERVER_URL) erişilebilir mi kontrol et; yerel ağdaysa 8090 portu açık olmalı.');
    if (has('token', 'oturum', '401', '403', 'giriş')) tips.unshift('Oturum süresi dolmuş olabilir: çıkış → yeniden giriş dene.');
    return 'Olası hata analizi:\n• ' + tips.join('\n• ');
  }
  if (has('takas', 'emanet', 'escrow', 'iade', 'itiraz', 'sorun bildir', 'satın alma', 'satın al')) return 'Güvenli takas (emanet):\n1) Alıcı ödemeyi yapar, para emanette tutulur.\n2) Satıcı ürün/hizmeti teslim eder.\n3) Alıcı "Teslim Aldım" derse satıcıya aktarılır (%10 komisyon kesilir).\n4) Teslim edilmezse alıcı "İptal" ile iade alır veya "Sorun Bildir" ile itiraz açar; yönetim Emanet sekmesinden serbest bırakır ya da iade eder.\nAyrıntılar: Cüzdan → Güvenli takas kuralları.';
  if (has('komisyon', 'kesinti', 'ücret', 'ücreti')) return 'Başarılı satışta satıcıdan %10 hizmet bedeli kesilir; alıcıdan ek ücret alınmaz. İade edilen siparişte kesinti yapılmaz.';
  if (has('xp', 'seviye', 'level', 'puan', 'rütbe')) return 'XP kazanma yolları: ilan oluşturma +20, rehber onayı +100, yorum +5, beğeni +2, günlük giriş +10, turnuvaya katılım +100, birini takip +10, klan kurma +25. Seviyen XP arttıkça yükselir.';
  if (has('ilan', 'satış', 'satmak', 'pazar', 'marketplace')) return 'İlan açmak için: Pazar → "+ İlan Oluştur" → başlık, açıklama, fiyat, kategori, oyun ve teslimat yöntemini gir → "İlanı Yayınla". Yayınlamak +20 XP kazandırır. Çalıntı hesap ve yetkisiz satış yasaktır.';
  if (has('rehber', 'guide', 'makale')) return 'Rehber yazmak için: Rehberler → "+ Rehber Yaz" → oyun seç, başlık ve içerik yaz → gönder. Yönetici onayından sonra yayınlanır ve +100 XP kazanırsın.';
  if (has('turnuva', 'tournament')) return 'Turnuvalar sayfasından aktif turnuvaya katılabilirsin; katılım +100 XP verir. Kurallar ve ödül turnuva detayında yazar.';
  if (has('klan', 'clan')) return 'Klanlar sayfasından klan kurabilir (+25 XP) veya mevcut bir klana katılabilirsin.';
  if (has('mesaj', 'sohbet', 'chat')) return 'Mesajlar sayfasında kişi seçerek yazışabilirsin. Sohbet listesi son mesajlara göre güncellenir; okunmamış mesajlar otomatik okundu işaretlenir.';
  if (has('şifre', 'parola', 'password', 'hesap')) return 'Şifre değiştirmek için Ayarlar → Güvenlik bölümünü kullan. Mevcut şifreni bilmiyorsan yöneticiyle iletişime geç.';
  if (has('window', 'pencere', 'bilgisayar', 'pc', 'masaüstü')) return 'Windows sürümü: GitHub Releases sayfasından gamevault-windows.zip dosyasını indir, klasöre çıkar ve GAMEVAULT.bat dosyasını çalıştır. Tarayıcıda yerel sunucu (127.0.0.1:8090) açılır, veriler bilgisayarında saklanır.';
  if (has('android', 'apk', 'telefon', 'mobil', 'kurulum')) return 'Android kurulumu: Releases sayfasından app-release.apk indir, aç ve "bilinmeyen kaynaklara izin ver" uyarısını onayla. Uygulama çevrimdışı da çalışır; sunucu adresi ayarlıysa canlı verileri kullanır.';
  if (has('ödeme', 'para', 'bakiye', 'yükle', 'iyzico', 'stripe', 'kart')) return 'Cüzdan → Bakiye Yükle ile bakiye ekleyebilirsin. Şu an test/sandbox modu etkin: gerçek para çekilmez. Gerçek ödeme için iyzico/Stripe anahtarları sunucuda yapılandırılmalıdır.';
  if (has('güvenlik', 'dolandır', 'çalıntı', 'yasak', 'kural')) return 'Yasaklar: çalıntı hesap, yetkisiz hesap/içerik satışı, dolandırıcılık ve oyun kullanım şartlarına aykırı ilanlar. Tespit edilirse içerik kaldırılır, hesap kapatılır. Alışverişlerini yalnızca emanet sistemi üzerinden yap.';
  if (has('admin', 'yönetici', 'panel', 'moderasyon')) return 'Yönetici panelinde kullanıcılar, içerik/rehber onayı, şikâyetler, emanet işlemleri, canlı hata izleme, işlem kayıtları ve site ayarları bulunur.';
  if (has('ai', 'yapay zeka', 'asistan', 'bot')) return 'Ben GAMEVAULT asistanıyım. API anahtarı tanımlıysa gelişmiş dil modeliyle, tanımlı değilse yerleşik bilgi tabanıyla yanıt veririm. Hata metnini yazarsan olası nedenini ve çözümünü söyleyebilirim.';
  return 'Bunu tam anlayamadım. Şunları deneyebilirsin: "Güvenli takas nasıl çalışır?", "Komisyon ne kadar?", "XP nasıl kazanırım?", "İlan nasıl açarım?", "Hata alıyorum: <hata metni>", "Windows sürümü nasıl kurulur?"';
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
  const sys = 'Sen GAMEVAULT oyun platformunun Türkçe asistanısın. Kısa, net ve güvenli yanıt ver. Çalıntı hesap, yetkisiz hesap/içerik satışı veya dolandırıcılık isteklerini nazikçe reddet. Takas kuralları: %10 satıcı komisyonu, emanet sistemi, teslim onayı ve itiraz süreci.';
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
