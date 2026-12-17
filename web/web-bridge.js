/* Web bridge: exposes the same `Android` API the SPA expects,
   backed by real SQLite (sql.js / WASM) persisted to localStorage.
   The Android APK uses the native Bridge.java for the identical API. */
(function () {
  "use strict";

  /* ---- synchronous SHA-256 (hex, lowercase) ---- */
  function sha256(ascii) {
    function rightRotate(v, a) { return (v >>> a) | (v << (32 - a)); }
    var mathPow = Math.pow, maxWord = mathPow(2, 32), result = "", words = [], asciiBitLength = ascii.length * 8;
    var hash = sha256.h = sha256.h || [], k = sha256.k = sha256.k || [], primeCounter = k.length;
    var isComposite = {};
    for (var candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (var i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, .5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    ascii += "\x80";
    while (ascii.length % 64 - 56) ascii += "\x00";
    for (i = 0; i < ascii.length; i++) {
      var j = ascii.charCodeAt(i);
      if (j >> 8) return ""; /* ASCII only */
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = ((asciiBitLength / maxWord) | 0);
    words[words.length] = asciiBitLength;
    for (j = 0; j < words.length;) {
      var w = words.slice(j, j += 16), oldHash = hash;
      hash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2];
        var a = hash[0], e = hash[4];
        var temp1 = hash[7] + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) + k[i] +
          (w[i] = i < 16 ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) +
            w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
        var temp2 = (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        var b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  var DB_KEY = "gv_db_v2", UID_KEY = "gv_uid";
  var db = null;

  function b64encode(bytes) {
    var s = "", c = 0x8000;
    for (var i = 0; i < bytes.length; i += c) s += String.fromCharCode.apply(null, bytes.subarray(i, i + c));
    return btoa(s);
  }
  function b64decode(str) {
    var bin = atob(str), len = bin.length, bytes = new Uint8Array(len);
    for (var i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  var saveTimer = null;
  function save() {
    if (!db) return;
    try { localStorage.setItem(DB_KEY, b64encode(db.export())); } catch (e) { /* quota */ }
  }
  function saveSoon() { clearTimeout(saveTimer); saveTimer = setTimeout(save, 150); }

  var SCHEMA = [
    "CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, email TEXT UNIQUE, pass TEXT, role TEXT DEFAULT 'user', xp INTEGER DEFAULT 0, bio TEXT DEFAULT '', avatar TEXT DEFAULT '#DC2626', status TEXT DEFAULT 'active', created_at INTEGER)",
    "CREATE TABLE games(id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE, name TEXT, description TEXT, platform TEXT, category TEXT, tags TEXT, cover TEXT, color TEXT, rating REAL DEFAULT 0)",
    "CREATE TABLE listings(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, game_id INTEGER, title TEXT, description TEXT, price REAL, category TEXT, delivery TEXT, status TEXT DEFAULT 'active', image TEXT, created_at INTEGER)",
    "CREATE TABLE guides(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, game_id INTEGER, title TEXT, content TEXT, cover TEXT, status TEXT DEFAULT 'pending', views INTEGER DEFAULT 0, created_at INTEGER)",
    "CREATE TABLE posts(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, game_id INTEGER, type TEXT, text TEXT, image TEXT, created_at INTEGER)",
    "CREATE TABLE comments(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, text TEXT, created_at INTEGER)",
    "CREATE TABLE likes(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, UNIQUE(user_id,target_type,target_id))",
    "CREATE TABLE follows(id INTEGER PRIMARY KEY AUTOINCREMENT, follower_id INTEGER, following_id INTEGER, UNIQUE(follower_id,following_id))",
    "CREATE TABLE messages(id INTEGER PRIMARY KEY AUTOINCREMENT, from_id INTEGER, to_id INTEGER, text TEXT, image TEXT, read INTEGER DEFAULT 0, created_at INTEGER)",
    "CREATE TABLE notifications(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, type TEXT, text TEXT, read INTEGER DEFAULT 0, created_at INTEGER)",
    "CREATE TABLE tournaments(id INTEGER PRIMARY KEY AUTOINCREMENT, game_id INTEGER, title TEXT, type TEXT, status TEXT, rules TEXT, prize TEXT, starts_at INTEGER)",
    "CREATE TABLE tournament_players(id INTEGER PRIMARY KEY AUTOINCREMENT, tournament_id INTEGER, user_id INTEGER, team TEXT, UNIQUE(tournament_id,user_id))",
    "CREATE TABLE achievements(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, description TEXT, icon TEXT, xp INTEGER)",
    "CREATE TABLE user_achievements(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, achievement_id INTEGER, created_at INTEGER, UNIQUE(user_id,achievement_id))",
    "CREATE TABLE reports(id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id INTEGER, target_type TEXT, target_id INTEGER, reason TEXT, status TEXT DEFAULT 'open', created_at INTEGER)",
    "CREATE TABLE transactions(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, listing_id INTEGER, amount REAL, status TEXT DEFAULT 'pending', created_at INTEGER)",
    "CREATE TABLE admin_logs(id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id INTEGER, action TEXT, detail TEXT, created_at INTEGER)",
    "CREATE TABLE favorites(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, UNIQUE(user_id,target_type,target_id))",
    "CREATE TABLE news(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, created_at INTEGER)"
  ];

  function seed() {
    var now = Date.now();
    db.run("INSERT INTO users(id,username,email,pass,role,xp,bio,avatar,created_at) VALUES(1,'GameVaultTeam','team@gamevault.local',?,'admin',0,'GAMEVAULT resmi yönetici ekibi.','#DC2626',?)",
      [sha256("team@gamevault.local" + "GvTeam2026!"), now - 864000000]);
    var g = [
      ["roblox", "Roblox", "Roblox, milyonlarca oyun ve deneyim sunan küresel bir oyun platformudur.", "PC / Mobil / Konsol", "Platform", "Roblox,Oyun,Platform", "#DC2626", 4.5],
      ["blox-fruits", "Blox Fruits", "Roblox evreninde meyve güçleri, kılıçlar ve savaş stilleri üzerine kurulu macera oyunu.", "Roblox", "Macera", "Meyve,Kılıç,Haki", "#F59E0B", 4.7],
      ["minecraft", "Minecraft", "Bloklarla inşa etme, hayatta kalma ve keşif oyunu.", "PC / Mobil / Konsol", "Hayatta Kalma", "Inşa,Redstone,Survival", "#16A34A", 4.9],
      ["fortnite", "Fortnite", "Battle Royale, yaratıcı mod ve canlı etkinliklerle bilinen oyun.", "PC / Mobil / Konsol", "Battle Royale", "BR,Build,Skin", "#8B5CF6", 4.4],
      ["pubg-mobile", "PUBG Mobile", "Mobil Battle Royale deneyimi.", "Mobil", "Battle Royale", "BR,Mobil,TPS", "#EAB308", 4.3],
      ["free-fire", "Free Fire", "Hızlı tempolu mobil Battle Royale oyunu.", "Mobil", "Battle Royale", "BR,Mobil,Aksiyon", "#F97316", 4.2],
      ["gta-v", "GTA V", "Açık dünya, hikaye ve çevrimiçi oyun modu.", "PC / Konsol", "Açık Dünya", "Hikaye,RP,Aksiyon", "#0EA5E9", 4.8],
      ["valorant", "Valorant", "Taktiksel 5v5 nişancı oyunu.", "PC", "FPS", "Taktik,5v5,Ajan", "#EF4444", 4.6],
      ["counter-strike-2", "Counter-Strike 2", "Klasik taktiksel nişancı serisinin yeni nesili.", "PC", "FPS", "Taktik,5v5,CS", "#F59E0B", 4.6],
      ["league-of-legends", "League of Legends", "MOBA türünün en bilinen oyunlarından biri.", "PC", "MOBA", "MOBA,5v5,Şampiyon", "#3B82F6", 4.5],
      ["mobile-legends", "Mobile Legends", "Mobil MOBA oyunu.", "Mobil", "MOBA", "MOBA,Mobil,5v5", "#22C55E", 4.3],
      ["call-of-duty", "Call of Duty", "Modern savaş temalı nişancı serisi.", "PC / Mobil / Konsol", "FPS", "Savaş,BR,MP", "#A3A3A3", 4.4],
      ["genshin-impact", "Genshin Impact", "Açık dünya rol yapma oyunu.", "PC / Mobil / Konsol", "RPG", "Anime,RPG,Keşif", "#06B6D4", 4.6],
      ["stumble-guys", "Stumble Guys", "Engelli yarışma ve komedi temalı çok oyunculu oyun.", "Mobil / PC", "Party", "Yarışma,Party,Eğlence", "#EC4899", 4.1]
    ];
    for (var i = 0; i < g.length; i++)
      db.run("INSERT INTO games(slug,name,description,platform,category,tags,cover,color,rating) VALUES(?,?,?,?,?,?,?,?,?)",
        [g[i][0], g[i][1], g[i][2], g[i][3], g[i][4], g[i][5], "", g[i][6], g[i][7]]);
    db.run("INSERT INTO achievements(id,name,description,icon,xp) VALUES(1,'İlk Adım','İlk gönderini paylaş.','star',50)");
    db.run("INSERT INTO achievements(id,name,description,icon,xp) VALUES(2,'Rehber Yazarı','Bir rehber yayınla.','book',100)");
    db.run("INSERT INTO achievements(id,name,description,icon,xp) VALUES(3,'Turnuva Oyuncusu','Bir turnuvaya katıl.','trophy',100)");
    db.run("INSERT INTO achievements(id,name,description,icon,xp) VALUES(4,'Sosyal','Bir kullanıcıyı takip et.','users',50)");
  }

  function parseArgs(a) { try { return JSON.parse(a == null || a === "" ? "[]" : a); } catch (e) { return []; } }

  function q(sql, argsJson) {
    try {
      var args = parseArgs(argsJson);
      var st = db.prepare(sql);
      if (args.length) st.bind(args);
      var out = [];
      while (st.step()) out.push(st.getAsObject());
      st.free();
      return JSON.stringify(out);
    } catch (e) { return "[]"; }
  }
  function run(sql, argsJson) {
    try { var args = parseArgs(argsJson); if (args.length) db.run(sql, args); else db.run(sql); saveSoon(); return JSON.stringify({ ok: true }); }
    catch (e) { return JSON.stringify({ ok: false, error: String(e && e.message || e) }); }
  }
  function batch(stmtsJson) {
    try {
      var stmts = JSON.parse(stmtsJson);
      db.run("BEGIN");
      for (var i = 0; i < stmts.length; i++) {
        var s = stmts[i], a = s.args || [];
        if (a.length) db.run(s.sql, a); else db.run(s.sql);
      }
      db.run("COMMIT"); saveSoon(); return JSON.stringify({ ok: true });
    } catch (e) { try { db.run("ROLLBACK"); } catch (x) { } return JSON.stringify({ ok: false, error: String(e && e.message || e) }); }
  }

  function err(m) { return JSON.stringify({ ok: false, error: m || "Hata" }); }
  function userObj(id) {
    var rows = JSON.parse(q("SELECT id,username,email,role,xp,bio,avatar,status,created_at FROM users WHERE id=?", JSON.stringify([id])));
    var u = rows[0]; if (!u) return null;
    u.level = parseInt(level(u.xp), 10);
    return u;
  }
  function emailOf(id) { var r = JSON.parse(q("SELECT email FROM users WHERE id=?", JSON.stringify([id]))); return r[0] ? r[0].email : ""; }
  function setUid(id) { if (id) localStorage.setItem(UID_KEY, String(id)); }

  function register(u, e, p) {
    try {
      if (!u || u.trim().length < 3) return err("Kullanıcı adı en az 3 karakter olmalı.");
      if (!e || e.indexOf("@") < 0) return err("Geçerli bir e-posta girin.");
      if (!p || p.length < 6) return err("Şifre en az 6 karakter olmalı.");
      var ex = JSON.parse(q("SELECT id FROM users WHERE username=? OR email=?", JSON.stringify([u, e])));
      if (ex.length) return err("Bu kullanıcı adı veya e-posta zaten kayıtlı.");
      db.run("INSERT INTO users(username,email,pass,role,xp,bio,avatar,created_at) VALUES(?,?,?,'user',0,'','#DC2626',?)", [u, e, sha256(e + p), Date.now()]);
      var id = JSON.parse(q("SELECT id FROM users WHERE email=?", JSON.stringify([e])))[0].id;
      setUid(id);
      notify(id, "sistem", "GAMEVAULT'a hoş geldin! Profilini tamamlamayı unutma.");
      return JSON.stringify(userObj(id));
    } catch (x) { return err(String(x && x.message || x)); }
  }
  function login(identifier, password) {
    try {
      var r = JSON.parse(q("SELECT id,pass,status FROM users WHERE email=? OR username=?", JSON.stringify([identifier, identifier])));
      if (!r.length) return err("Kullanıcı veya şifre hatalı.");
      var id = r[0].id, pass = r[0].pass, status = r[0].status;
      if (status !== "active") return err("Bu hesap askıya alınmış.");
      if (pass !== sha256(identifier + password) && pass !== sha256(emailOf(id) + password)) return err("Kullanıcı veya şifre hatalı.");
      setUid(id);
      return JSON.stringify(userObj(id));
    } catch (x) { return err(String(x && x.message || x)); }
  }
  function logout() { localStorage.removeItem(UID_KEY); return JSON.stringify({ ok: true }); }
  function me() { var id = parseInt(localStorage.getItem(UID_KEY) || "0", 10); if (!id) return "null"; var u = userObj(id); return u ? JSON.stringify(u) : "null"; }
  function guest() { return JSON.stringify({ ok: true, uid: 1 }); }
  function level(xp) {
    var t = [0, 100, 250, 500, 1000, 2000, 3500, 5000], l = 1;
    for (var i = 0; i < t.length; i++) if (xp >= t[i]) l = i + 1;
    return String(Math.min(l, 10));
  }
  function grantXp(uid, amount) { try { db.run("UPDATE users SET xp=xp+? WHERE id=?", [amount, uid]); saveSoon(); return JSON.stringify({ ok: true }); } catch (e) { return err(String(e && e.message || e)); } }
  function changePass(identifier, oldPass, newPass) {
    try {
      var r = JSON.parse(q("SELECT id,email,pass FROM users WHERE email=? OR username=?", JSON.stringify([identifier, identifier])));
      if (!r.length) return err("Kullanıcı bulunamadı.");
      var id = r[0].id, email = r[0].email, pass = r[0].pass;
      if (pass !== sha256(email + oldPass) && pass !== sha256(identifier + oldPass)) return err("Mevcut şifre hatalı.");
      if (!newPass || newPass.length < 6) return err("Yeni şifre en az 6 karakter olmalı.");
      db.run("UPDATE users SET pass=? WHERE id=?", [sha256(email + newPass), id]);
      saveSoon(); return JSON.stringify({ ok: true });
    } catch (x) { return err(String(x && x.message || x)); }
  }
  function notify(uid, type, text) {
    try { db.run("INSERT INTO notifications(user_id,type,text,read,created_at) VALUES(?,?,?,0,?)", [uid, type, text, Date.now()]); saveSoon(); return JSON.stringify({ ok: true }); }
    catch (e) { return err(String(e && e.message || e)); }
  }
  function toast(msg) {
    var t = document.getElementById("toast");
    if (t) { t.textContent = msg; t.classList.add("show"); setTimeout(function () { t.classList.remove("show"); }, 2000); }
  }

  function boot() {
    window.__GVWEB = true;
    window.Android = {
      q: q, run: run, batch: batch, register: register, login: login, logout: logout, me: me,
      guest: guest, toast: toast, level: level, grantXp: grantXp, changePass: changePass, notify: notify
    };
    var s = document.createElement("script");
    s.src = "app.js";
    document.body.appendChild(s);
  }

  initSqlJs({ locateFile: function (f) { return "vendor/" + f; } }).then(function (SQL) {
    var saved = localStorage.getItem(DB_KEY);
    if (saved) {
      try { db = new SQL.Database(b64decode(saved)); } catch (e) { db = null; }
    }
    if (!db) {
      db = new SQL.Database();
      SCHEMA.forEach(function (sql) { db.run(sql); });
      seed();
      save();
    }
    boot();
  }).catch(function (e) {
    var el = document.createElement("div");
    el.style.cssText = "padding:20px;color:#fca5a5;font-family:system-ui;background:#111";
    el.textContent = "Veritabanı yüklenemedi: " + (e && e.message || e);
    document.body.appendChild(el);
  });
})();
