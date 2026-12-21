-- GAMEVAULT — başlangıç verisi (oyun kataloğu + başarımlar + site ayarları)
-- Kullanıcı/ilan/rehber/gönderi DEMO verisi YOKTUR; onları gerçek kullanıcılar ekler.

insert into public.games (slug, name, description, platform, category, tags, color, rating) values
('mm2','Murder Mystery 2','Roblox üzerinde katil, şerif ve masumların oynadığı gizem oyunu; bıçak ve eşya takası.','Roblox','Aksiyon','MM2,Murder Mystery,Roblox,Takas,Bıçak','#7C3AED',4.7)
on conflict (slug) do nothing;

delete from public.games where slug <> 'mm2';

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
