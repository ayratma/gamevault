package com.gamevault.app;

import android.content.Context;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

public class DbHelper extends SQLiteOpenHelper {
    public static final String DB = "gamevault.db";
    public static final int VER = 2;

    public DbHelper(Context c) { super(c, DB, null, VER); }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE users(id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, email TEXT UNIQUE, pass TEXT, role TEXT DEFAULT 'user', xp INTEGER DEFAULT 0, bio TEXT DEFAULT '', avatar TEXT DEFAULT '#DC2626', status TEXT DEFAULT 'active', created_at INTEGER)");
        db.execSQL("CREATE TABLE games(id INTEGER PRIMARY KEY AUTOINCREMENT, slug TEXT UNIQUE, name TEXT, description TEXT, platform TEXT, category TEXT, tags TEXT, cover TEXT, color TEXT, rating REAL DEFAULT 0)");
        db.execSQL("CREATE TABLE listings(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, game_id INTEGER, title TEXT, description TEXT, price REAL, category TEXT, delivery TEXT, status TEXT DEFAULT 'active', image TEXT, created_at INTEGER)");
        db.execSQL("CREATE TABLE guides(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, game_id INTEGER, title TEXT, content TEXT, cover TEXT, status TEXT DEFAULT 'pending', views INTEGER DEFAULT 0, created_at INTEGER)");
        db.execSQL("CREATE TABLE posts(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, game_id INTEGER, type TEXT, text TEXT, image TEXT, created_at INTEGER)");
        db.execSQL("CREATE TABLE comments(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, text TEXT, created_at INTEGER)");
        db.execSQL("CREATE TABLE likes(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, UNIQUE(user_id,target_type,target_id))");
        db.execSQL("CREATE TABLE follows(id INTEGER PRIMARY KEY AUTOINCREMENT, follower_id INTEGER, following_id INTEGER, UNIQUE(follower_id,following_id))");
        db.execSQL("CREATE TABLE messages(id INTEGER PRIMARY KEY AUTOINCREMENT, from_id INTEGER, to_id INTEGER, text TEXT, image TEXT, read INTEGER DEFAULT 0, created_at INTEGER)");
        db.execSQL("CREATE TABLE notifications(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, type TEXT, text TEXT, read INTEGER DEFAULT 0, created_at INTEGER)");
        db.execSQL("CREATE TABLE tournaments(id INTEGER PRIMARY KEY AUTOINCREMENT, game_id INTEGER, title TEXT, type TEXT, status TEXT, rules TEXT, prize TEXT, starts_at INTEGER)");
        db.execSQL("CREATE TABLE tournament_players(id INTEGER PRIMARY KEY AUTOINCREMENT, tournament_id INTEGER, user_id INTEGER, team TEXT, UNIQUE(tournament_id,user_id))");
        db.execSQL("CREATE TABLE achievements(id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT, description TEXT, icon TEXT, xp INTEGER)");
        db.execSQL("CREATE TABLE user_achievements(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, achievement_id INTEGER, created_at INTEGER, UNIQUE(user_id,achievement_id))");
        db.execSQL("CREATE TABLE reports(id INTEGER PRIMARY KEY AUTOINCREMENT, reporter_id INTEGER, target_type TEXT, target_id INTEGER, reason TEXT, status TEXT DEFAULT 'open', created_at INTEGER)");
        db.execSQL("CREATE TABLE transactions(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, listing_id INTEGER, amount REAL, status TEXT DEFAULT 'pending', created_at INTEGER)");
        db.execSQL("CREATE TABLE admin_logs(id INTEGER PRIMARY KEY AUTOINCREMENT, admin_id INTEGER, action TEXT, detail TEXT, created_at INTEGER)");
        db.execSQL("CREATE TABLE favorites(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, target_type TEXT, target_id INTEGER, UNIQUE(user_id,target_type,target_id))");
        db.execSQL("CREATE TABLE news(id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, body TEXT, created_at INTEGER)");
        seed(db);
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int old, int nue) {
        String[] ts = {"users","games","listings","guides","posts","comments","likes","follows","messages","notifications","tournaments","tournament_players","achievements","user_achievements","reports","transactions","admin_logs","favorites","news","clans","clan_members","settings","wallet","orders"};
        for (String t : ts) db.execSQL("DROP TABLE IF EXISTS " + t);
        onCreate(db);
    }

    private void seed(SQLiteDatabase db) {
        long now = System.currentTimeMillis();
        db.execSQL("INSERT INTO users(id,username,email,pass,role,xp,bio,avatar,created_at) VALUES(1,'GameVaultTeam','team@gamevault.local','" + Bridge.sha("team@gamevault.local" + "GvTeam2026!") + "','admin',0,'GAMEVAULT resmi yönetici ekibi.','#DC2626'," + (now - 864000000L) + ")");

        String[][] g = {
            {"roblox","Roblox","Roblox, milyonlarca oyun ve deneyim sunan küresel bir oyun platformudur.","PC / Mobil / Konsol","Platform","Roblox,Oyun,Platform","#DC2626","4.5"},
            {"blox-fruits","Blox Fruits","Roblox evreninde meyve güçleri, kılıçlar ve savaş stilleri üzerine kurulu macera oyunu.","Roblox","Macera","Meyve,Kılıç,Haki","#F59E0B","4.7"},
            {"minecraft","Minecraft","Bloklarla inşa etme, hayatta kalma ve keşif oyunu.","PC / Mobil / Konsol","Hayatta Kalma","Inşa,Redstone,Survival","#16A34A","4.9"},
            {"fortnite","Fortnite","Battle Royale, yaratıcı mod ve canlı etkinliklerle bilinen oyun.","PC / Mobil / Konsol","Battle Royale","BR,Build,Skin","#8B5CF6","4.4"},
            {"pubg-mobile","PUBG Mobile","Mobil Battle Royale deneyimi.","Mobil","Battle Royale","BR,Mobil,TPS","#EAB308","4.3"},
            {"free-fire","Free Fire","Hızlı tempolu mobil Battle Royale oyunu.","Mobil","Battle Royale","BR,Mobil,Aksiyon","#F97316","4.2"},
            {"gta-v","GTA V","Açık dünya, hikaye ve çevrimiçi oyun modu.","PC / Konsol","Açık Dünya","Hikaye,RP,Aksiyon","#0EA5E9","4.8"},
            {"valorant","Valorant","Taktiksel 5v5 nişancı oyunu.","PC","FPS","Taktik,5v5,Ajan","#EF4444","4.6"},
            {"counter-strike-2","Counter-Strike 2","Klasik taktiksel nişancı serisinin yeni nesili.","PC","FPS","Taktik,5v5,CS","#F59E0B","4.6"},
            {"league-of-legends","League of Legends","MOBA türünün en bilinen oyunlarından biri.","PC","MOBA","MOBA,5v5,Şampiyon","#3B82F6","4.5"},
            {"mobile-legends","Mobile Legends","Mobil MOBA oyunu.","Mobil","MOBA","MOBA,Mobil,5v5","#22C55E","4.3"},
            {"call-of-duty","Call of Duty","Modern savaş temalı nişancı serisi.","PC / Mobil / Konsol","FPS","Savaş,BR,MP","#A3A3A3","4.4"},
            {"genshin-impact","Genshin Impact","Açık dünya rol yapma oyunu.","PC / Mobil / Konsol","RPG","Anime,RPG,Keşif","#06B6D4","4.6"},
            {"stumble-guys","Stumble Guys","Engelli yarışma ve komedi temalı çok oyunculu oyun.","Mobil / PC","Party","Yarışma,Party,Eğlence","#EC4899","4.1"}
        };
        for (String[] x : g) db.execSQL("INSERT INTO games(slug,name,description,platform,category,tags,cover,color,rating) VALUES(?,?,?,?,?,?,?,?,?)", x);

        db.execSQL("INSERT INTO achievements(id,name,description,icon,xp) VALUES(1,'İlk Adım','İlk gönderini paylaş.','star',50)");
        db.execSQL("INSERT INTO achievements(id,name,description,icon,xp) VALUES(2,'Rehber Yazarı','Bir rehber yayınla.','book',100)");
        db.execSQL("INSERT INTO achievements(id,name,description,icon,xp) VALUES(3,'Turnuva Oyuncusu','Bir turnuvaya katıl.','trophy',100)");
        db.execSQL("INSERT INTO achievements(id,name,description,icon,xp) VALUES(4,'Sosyal','Bir kullanıcıyı takip et.','users',50)");
    }
}
