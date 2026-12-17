# GAMEVAULT Backend (Supabase / PostgreSQL)

Bu klasör, GAMEVAULT'u cihaz-içi SQLite'tan **gerçek çok kullanıcılı** sunucuya taşımak için üretim veritabanı şemasını ve güvenlik kurallarını içerir.

## Neden?

Uygulama şu an (site + APK) tüm özellikleri **gerçek yazılım** olarak çalıştırıyor, ancak veriler cihaz/tarayıcı içinde saklanıyor. "Herkesin aynı veriyi gördüğü gerçek site" için sunucu veritabanı şart. Supabase projesi **senin hesabınla** açılmalı; anahtarlar sende kalır.

## Kurulum (5 dakika)

1. https://supabase.com → **New project** (ücretsiz plan yeterli).
2. **SQL Editor** → `supabase/migrations/0001_init.sql` içeriğini yapıştır → **Run**.
3. Aynı yerde `supabase/seed.sql` içeriğini yapıştır → **Run** (oyun kataloğu + ayarlar; demo kullanıcı/ilan YOK).
4. **Project Settings → API** → `Project URL` ve `anon public` key'i kopyala.
5. `src/lib/gv-config.js` içindeki `url` ve `anonKey` alanlarına yaz (veya bana ver, uygulamayı bağlayayım).

## Yönetici yapma

Siteye kayıt ol, sonra SQL Editor'de:

```sql
update public.profiles set role = 'admin' where username = 'SENIN_KULLANICI_ADIN';
```

## Güvenlik

- Tüm tablolarda **RLS açık**; kullanıcı sadece kendi verisini yazabilir.
- **Bakiye/emanet** istemciden doğrudan değiştirilemez; sadece `escrow_buy`, `escrow_release`, `escrow_refund` fonksiyonlarıyla (sunucu tarafı) yönetilir.
- `service_role` anahtarı **asla** istemciye/APK'ya konmaz.
- Gerçek ödeme sağlayıcısı (iyzico/Stripe) webhook'u sunucuda doğrulanır; ödeme doğrulanmadan bakiye artmaz.

## Gerçek para / reklam bağlamak için gerekenler

- **Ödeme:** iyzico veya Stripe merchant/API anahtarı + webhook uç noktası.
- **Reklam:** AdMob App ID + reklam birimi ID'leri.
- **Yayın:** Vercel/benzeri hesap veya kendi sunucun.

Bu üçü sende olduğunda site+APK'yı canlıya bağlarım.
