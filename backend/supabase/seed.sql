-- GAMEVAULT — başlangıç verisi (oyun kataloğu + başarımlar + site ayarları)
-- Kullanıcı/ilan/rehber/gönderi DEMO verisi YOKTUR; onları gerçek kullanıcılar ekler.

insert into public.games (slug, name, description, platform, category, tags, color, rating) values
('roblox','Roblox','Roblox, milyonlarca oyun ve deneyim sunan küresel bir oyun platformudur.','PC / Mobil / Konsol','Platform','Roblox,Oyun,Platform','#DC2626',4.5),
('blox-fruits','Blox Fruits','Roblox evreninde meyve güçleri, kılıçlar ve savaş stilleri üzerine kurulu macera oyunu.','Roblox','Macera','Meyve,Kılıç,Haki','#F59E0B',4.7),
('minecraft','Minecraft','Bloklarla inşa etme, hayatta kalma ve keşif oyunu.','PC / Mobil / Konsol','Hayatta Kalma','Inşa,Redstone,Survival','#16A34A',4.9),
('fortnite','Fortnite','Battle Royale, yaratıcı mod ve canlı etkinliklerle bilinen oyun.','PC / Mobil / Konsol','Battle Royale','BR,Build,Skin','#8B5CF6',4.4),
('pubg-mobile','PUBG Mobile','Mobil Battle Royale deneyimi.','Mobil','Battle Royale','BR,Mobil,TPS','#EAB308',4.3),
('free-fire','Free Fire','Hızlı tempolu mobil Battle Royale oyunu.','Mobil','Battle Royale','BR,Mobil,Aksiyon','#F97316',4.2),
('gta-v','GTA V','Açık dünya, hikaye ve çevrimiçi oyun modu.','PC / Konsol','Açık Dünya','Hikaye,RP,Aksiyon','#0EA5E9',4.8),
('valorant','Valorant','Taktiksel 5v5 nişancı oyunu.','PC','FPS','Taktik,5v5,Ajan','#EF4444',4.6),
('counter-strike-2','Counter-Strike 2','Klasik taktiksel nişancı serisinin yeni nesili.','PC','FPS','Taktik,5v5,CS','#F59E0B',4.6),
('league-of-legends','League of Legends','MOBA türünün en bilinen oyunlarından biri.','PC','MOBA','MOBA,5v5,Şampiyon','#3B82F6',4.5),
('mobile-legends','Mobile Legends','Mobil MOBA oyunu.','Mobil','MOBA','MOBA,Mobil,5v5','#22C55E',4.3),
('call-of-duty','Call of Duty','Modern savaş temalı nişancı serisi.','PC / Mobil / Konsol','FPS','Savaş,BR,MP','#A3A3A3',4.4),
('genshin-impact','Genshin Impact','Açık dünya rol yapma oyunu.','PC / Mobil / Konsol','RPG','Anime,RPG,Keşif','#06B6D4',4.6),
('stumble-guys','Stumble Guys','Engelli yarışma ve komedi temalı çok oyunculu oyun.','Mobil / PC','Party','Yarışma,Party,Eğlence','#EC4899',4.1),
('brawl-stars','Brawl Stars','3v3 ve battle royale modlarıyla hızlı mobil arena oyunu.','Mobil','Arena','Brawl,3v3,Mobil','#F59E0B',4.4),
('clash-royale','Clash Royale','Kart ve kule savunma stratejisi oyunu.','Mobil','Strateji','Kart,Kule,Mobil','#3B82F6',4.2),
('clash-of-clans','Clash of Clans','Klan kur, köyünü geliştir, savaş.','Mobil','Strateji','Klan,Köy,Savaş','#22C55E',4.5),
('among-us','Among Us','Sosyal çıkarım ve dedektiflik oyunu.','PC / Mobil','Party','Sosyal,Dedektif,Mobil','#EF4444',4.0),
('rocket-league','Rocket League','Araçlarla futbol temalı rekabetçi oyun.','PC / Konsol','Spor','Araç,Futbol,Rekabet','#0EA5E9',4.6),
('apex-legends','Apex Legends','Kahraman tabanlı battle royale nişancı oyunu.','PC / Konsol','Battle Royale','BR,FPS,Kahraman','#F97316',4.4),
('dota-2','Dota 2','Derin stratejiye sahip 5v5 MOBA.','PC','MOBA','MOBA,5v5,Strateji','#DC2626',4.3),
('overwatch-2','Overwatch 2','Takım tabanlı kahraman nişancı oyunu.','PC / Konsol','FPS','Kahraman,FPS,Takım','#F59E0B',4.1),
('rainbow-six-siege','Rainbow Six Siege','Taktiksel rehine kurtarma nişancı oyunu.','PC / Konsol','FPS','Taktik,FPS,Rehine','#A3A3A3',4.4),
('ea-sports-fc','EA Sports FC','Futbol simülasyonu.','PC / Konsol','Spor','Futbol,Spor,Kariyer','#16A34A',4.0),
('roblox-bedwars','BedWars','Roblox üzerinde takım savaşı ve yatak koruma oyunu.','Roblox','Arena','Roblox,Yatak,Savaş','#8B5CF6',4.6),
('roblox-adopt-me','Adopt Me','Roblox evcil hayvan ve takas oyunu.','Roblox','Simülasyon','Roblox,Evcil,Takas','#EC4899',4.3)
on conflict (slug) do nothing;

insert into public.achievements (name, description, icon, xp) values
('İlk Adım','İlk gönderini paylaş.','star',50),
('Rehber Yazarı','Bir rehber yayınla.','book',100),
('Turnuva Oyuncusu','Bir turnuvaya katıl.','trophy',100),
('Sosyal','Bir kullanıcıyı takip et.','users',50)
on conflict do nothing;

insert into public.settings (key, value) values
('site_name','GAMEVAULT'),
('announce',''),
('contact',''),
('maintenance','0')
on conflict (key) do nothing;

-- Bir kullanıcıyı yönetici yapmak için (önce kayıt olmuş olmalı):
-- update public.profiles set role = 'admin' where username = 'SENIN_KULLANICI_ADIN';
