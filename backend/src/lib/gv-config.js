-- GAMEVAULT — Supabase bağlanınca istemci tarafı
-- 1) Supabase projesi aç (https://supabase.com) → yeni proje
-- 2) supabase/migrations/0001_init.sql ve supabase/seed.sql dosyalarını SQL Editor'de çalıştır
-- 3) Project Settings → API'den URL ve anon key'i al
-- 4) Aşağıya yaz veya .env dosyasına koy (anon key istemcide olabilir, service_role ASLA istemciye konmaz)
--
-- NOT: Bu dosya gerçek sunucu bağlantısının başlangıç noktasıdır.
-- Uygulamayı bu istemciye bağlamak için URL + anon key gereklidir.

window.GV_SUPABASE = {
  url: "",        // örn: https://xxxx.supabase.co
  anonKey: ""     // örn: eyJhbGciOi...
};
