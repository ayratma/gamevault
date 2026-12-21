/* Uzak köprü: aynı `Android` API'sini gerçek sunucuya (HTTP) bağlar.
   Senkron XHR kullanır; böylece SPA kodu (app.js) hiç değişmeden sunucuyla çalışır. */
(function () {
  "use strict";
  var TOKEN_KEY = "gv_token";

  function post(route, body) {
    var x = new XMLHttpRequest();
    x.open("POST", "/api/" + route, false);
    x.setRequestHeader("content-type", "application/json");
    var t = localStorage.getItem(TOKEN_KEY);
    if (t) x.setRequestHeader("authorization", "Bearer " + t);
    try { x.send(JSON.stringify(body || {})); } catch (e) { return ""; }
    return x.responseText;
  }
  function keepToken(text) {
    try { var o = JSON.parse(text); if (o && o.token) localStorage.setItem(TOKEN_KEY, o.token); } catch (e) {}
  }
  function args(a) { try { return JSON.parse(a == null || a === "" ? "[]" : a); } catch (e) { return []; } }

  window.__GVWEB = true;
  window.Android = {
    q: function (sql, a) { return post("q", { sql: sql, args: args(a) }) || "[]"; },
    run: function (sql, a) { return post("run", { sql: sql, args: args(a) }) || '{"ok":false}'; },
    batch: function (s) { var stmts; try { stmts = JSON.parse(s); } catch (e) { stmts = []; } return post("batch", { stmts: stmts }) || '{"ok":false}'; },
    register: function (u, e, p, ro) { var r = post("register", { username: u, email: e, password: p, roblox_username: ro }); keepToken(r); return r; },
    login: function (i, p) { var r = post("login", { identifier: i, password: p }); keepToken(r); return r; },
    logout: function () { var r = post("logout", {}); localStorage.removeItem(TOKEN_KEY); return r || '{"ok":true}'; },
    me: function () { return post("me", {}) || "null"; },
    guest: function () { return '{"ok":true,"uid":1}'; },
    toast: function () {},
    level: function (xp) { return post("level", { xp: xp }) || "1"; },
    grantXp: function (uid, amount) { return post("xp", { uid: uid, amount: amount }) || '{"ok":false}'; },
    changePass: function (id, oldPass, newPass) { return post("pass", { identifier: id, oldPass: oldPass, newPass: newPass }) || '{"ok":false}'; },
    notify: function (uid, type, text) { return post("notify", { uid: uid, type: type, text: text }) || '{"ok":false}'; }
  };

  var s = document.createElement("script");
  s.src = "app.js";
  document.body.appendChild(s);
})();
