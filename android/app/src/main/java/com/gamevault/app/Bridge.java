package com.gamevault.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.database.CursorWindow;
import android.database.sqlite.SQLiteDatabase;
import android.widget.Toast;
import org.json.JSONArray;
import org.json.JSONObject;
import java.security.MessageDigest;

public class Bridge {
    private final Context ctx;
    private final DbHelper dbh;
    private final SharedPreferences prefs;

    public Bridge(Context c) {
        ctx = c;
        dbh = new DbHelper(c);
        prefs = c.getSharedPreferences("gv_session", Context.MODE_PRIVATE);
        dbh.getWritableDatabase();
    }

    public static String sha(String s) {
        try {
            MessageDigest d = MessageDigest.getInstance("SHA-256");
            byte[] b = d.digest(s.getBytes("UTF-8"));
            StringBuilder out = new StringBuilder();
            for (byte x : b) out.append(String.format("%02x", x));
            return out.toString();
        } catch (Exception e) { return ""; }
    }

    @android.webkit.JavascriptInterface
    public String q(String sql, String argsJson) {
        try {
            JSONArray args = new JSONArray(argsJson == null ? "[]" : argsJson);
            String[] a = new String[args.length()];
            for (int i = 0; i < args.length(); i++) a[i] = args.get(i) == JSONObject.NULL ? null : String.valueOf(args.get(i));
            SQLiteDatabase db = dbh.getReadableDatabase();
            Cursor c = db.rawQuery(sql, a);
            JSONArray res = new JSONArray();
            String[] names = c.getColumnNames();
            while (c.moveToNext()) {
                JSONObject o = new JSONObject();
                for (String n : names) {
                    int i = c.getColumnIndex(n);
                    if (i < 0) continue;
                    if (c.isNull(i)) o.put(n, JSONObject.NULL);
                    else if (c.getType(i) == 1) o.put(n, c.getLong(i));
                    else if (c.getType(i) == 2) o.put(n, c.getDouble(i));
                    else o.put(n, c.getString(i));
                }
                res.put(o);
            }
            c.close();
            return res.toString();
        } catch (Exception e) { return "[]"; }
    }

    @android.webkit.JavascriptInterface
    public String run(String sql, String argsJson) {
        try {
            JSONArray args = new JSONArray(argsJson == null ? "[]" : argsJson);
            Object[] a = new Object[args.length()];
            for (int i = 0; i < args.length(); i++) {
                Object v = args.get(i);
                a[i] = v == JSONObject.NULL ? null : String.valueOf(v);
            }
            SQLiteDatabase db = dbh.getWritableDatabase();
            db.execSQL(sql, a);
            JSONObject o = new JSONObject();
            o.put("ok", true);
            return o.toString();
        } catch (Exception e) {
            try { JSONObject o = new JSONObject(); o.put("ok", false); o.put("error", e.getMessage()); return o.toString(); }
            catch (Exception x) { return "{\"ok\":false}"; }
        }
    }

    @android.webkit.JavascriptInterface
    public String batch(String stmtsJson) {
        SQLiteDatabase db = dbh.getWritableDatabase();
        db.beginTransaction();
        try {
            JSONArray stmts = new JSONArray(stmtsJson);
            for (int s = 0; s < stmts.length(); s++) {
                JSONObject st = stmts.getJSONObject(s);
                JSONArray args = st.optJSONArray("args") == null ? new JSONArray() : st.getJSONArray("args");
                Object[] a = new Object[args.length()];
                for (int i = 0; i < args.length(); i++) a[i] = String.valueOf(args.get(i));
                db.execSQL(st.getString("sql"), a);
            }
            db.setTransactionSuccessful();
            return "{\"ok\":true}";
        } catch (Exception e) {
            return "{\"ok\":false,\"error\":" + JSONObject.quote(String.valueOf(e.getMessage())) + "}";
        } finally { db.endTransaction(); }
    }

    @android.webkit.JavascriptInterface
    public String register(String username, String email, String password, String roblox) {
        try {
            if (username == null || username.trim().length() < 3) return err("Kullanıcı adı en az 3 karakter olmalı.");
            if (email == null || !email.contains("@")) return err("Geçerli bir e-posta girin.");
            if (password == null || password.length() < 6) return err("Şifre en az 6 karakter olmalı.");
            String rbn = roblox == null ? "" : roblox.trim();
            if (!rbn.matches("[A-Za-z0-9_]{3,20}")) return err("Roblox kullanıcı adı zorunlu (3-20 karakter; harf, rakam, alt çizgi).");
            SQLiteDatabase db = dbh.getWritableDatabase();
            Cursor c = db.rawQuery("SELECT id FROM users WHERE username=? OR email=?", new String[]{username, email});
            if (c.moveToNext()) { c.close(); return err("Bu kullanıcı adı veya e-posta zaten kayıtlı."); }
            c.close();
            String code = "GV_" + java.util.UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
            long now = System.currentTimeMillis();
            db.execSQL("INSERT INTO users(username,email,pass,role,xp,bio,avatar,created_at,roblox_username,roblox_display,roblox_code,roblox_linked_at) VALUES(?,?,?,'user',0,'','#DC2626',?,?,?,?,?)",
                    new Object[]{username, email, sha(email + password), now, rbn, rbn, code, now});
            Cursor c2 = db.rawQuery("SELECT id FROM users WHERE email=?", new String[]{email});
            long id = c2.moveToNext() ? c2.getLong(0) : 0;
            c2.close();
            prefs.edit().putLong("uid", id).apply();
            notify(id, "sistem", "GAMEVAULT'a hoş geldin! Profilini tamamlamayı unutma.");
            return user(id).toString();
        } catch (Exception e) { return err(e.getMessage()); }
    }

    @android.webkit.JavascriptInterface
    public String login(String identifier, String password) {
        try {
            SQLiteDatabase db = dbh.getReadableDatabase();
            Cursor c = db.rawQuery("SELECT id,pass,status FROM users WHERE email=? OR username=?", new String[]{identifier, identifier});
            if (!c.moveToNext()) { c.close(); return err("Kullanıcı veya şifre hatalı."); }
            long id = c.getLong(0);
            String pass = c.getString(1);
            String status = c.getString(2);
            c.close();
            if (!"active".equals(status)) return err("Bu hesap askıya alınmış.");
            if (!pass.equals(sha(identifier + password)) && !pass.equals(sha(emailOf(id) + password))) return err("Kullanıcı veya şifre hatalı.");
            prefs.edit().putLong("uid", id).apply();
            return user(id).toString();
        } catch (Exception e) { return err(e.getMessage()); }
    }

    private String emailOf(long id) {
        Cursor c = dbh.getReadableDatabase().rawQuery("SELECT email FROM users WHERE id=?", new String[]{String.valueOf(id)});
        String e = c.moveToNext() ? c.getString(0) : "";
        c.close();
        return e;
    }

    @android.webkit.JavascriptInterface
    public String logout() {
        prefs.edit().remove("uid").apply();
        return "{\"ok\":true}";
    }

    @android.webkit.JavascriptInterface
    public String me() {
        long id = prefs.getLong("uid", 0);
        if (id == 0) return "null";
        return user(id).toString();
    }

    @android.webkit.JavascriptInterface
    public String guest() {
        return "{\"ok\":true,\"uid\":1}";
    }

    @android.webkit.JavascriptInterface
    public void toast(String msg) {
        Toast.makeText(ctx, msg, Toast.LENGTH_SHORT).show();
    }

    @android.webkit.JavascriptInterface
    public String level(int xp) {
        int[] t = {0,100,250,500,1000,2000,3500,5000};
        int l = 1;
        for (int i = 0; i < t.length; i++) if (xp >= t[i]) l = i + 1;
        return String.valueOf(Math.min(l, 10));
    }

    @android.webkit.JavascriptInterface
    public String grantXp(long uid, int amount) {
        try {
            dbh.getWritableDatabase().execSQL("UPDATE users SET xp=xp+? WHERE id=?", new Object[]{amount, uid});
            return "{\"ok\":true}";
        } catch (Exception e) { return err(e.getMessage()); }
    }

    @android.webkit.JavascriptInterface
    public String changePass(String identifier, String oldPass, String newPass) {
        try {
            SQLiteDatabase db = dbh.getWritableDatabase();
            Cursor c = db.rawQuery("SELECT id,email,pass FROM users WHERE email=? OR username=?", new String[]{identifier, identifier});
            if (!c.moveToNext()) { c.close(); return err("Kullanıcı bulunamadı."); }
            long id = c.getLong(0); String email = c.getString(1); String pass = c.getString(2); c.close();
            if (!pass.equals(sha(email + oldPass)) && !pass.equals(sha(identifier + oldPass))) return err("Mevcut şifre hatalı.");
            if (newPass == null || newPass.length() < 6) return err("Yeni şifre en az 6 karakter olmalı.");
            db.execSQL("UPDATE users SET pass=? WHERE id=?", new Object[]{sha(email + newPass), id});
            return "{\"ok\":true}";
        } catch (Exception e) { return err(e.getMessage()); }
    }

    @android.webkit.JavascriptInterface
    public String notify(long uid, String type, String text) {
        try {
            dbh.getWritableDatabase().execSQL("INSERT INTO notifications(user_id,type,text,read,created_at) VALUES(?,?,?,0,?)",
                    new Object[]{uid, type, text, System.currentTimeMillis()});
            return "{\"ok\":true}";
        } catch (Exception e) { return err(e.getMessage()); }
    }

    private JSONObject user(long id) {
        JSONObject o = new JSONObject();
        try {
            Cursor c = dbh.getReadableDatabase().rawQuery("SELECT id,username,email,role,xp,bio,avatar,status,created_at,roblox_id,roblox_username,roblox_display,roblox_avatar,roblox_verified,roblox_linked_at FROM users WHERE id=?", new String[]{String.valueOf(id)});
            if (c.moveToNext()) {
                o.put("id", c.getLong(0)); o.put("username", c.getString(1)); o.put("email", c.getString(2));
                o.put("role", c.getString(3)); o.put("xp", c.getLong(4)); o.put("bio", c.getString(5));
                o.put("avatar", c.getString(6)); o.put("status", c.getString(7)); o.put("created_at", c.getLong(8));
                o.put("roblox_id", c.getLong(9)); o.put("roblox_username", c.getString(10));
                o.put("roblox_display", c.getString(11)); o.put("roblox_avatar", c.getString(12));
                o.put("roblox_verified", c.getInt(13)); o.put("roblox_linked_at", c.getLong(14));
                o.put("level", Integer.parseInt(level(c.getInt(4))));
            }
            c.close();
        } catch (Exception e) { }
        return o;
    }

    private String err(String m) {
        try { JSONObject o = new JSONObject(); o.put("ok", false); o.put("error", m == null ? "Hata" : m); return o.toString(); }
        catch (Exception e) { return "{\"ok\":false}"; }
    }
}
