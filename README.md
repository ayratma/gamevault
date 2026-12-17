# GAMEVAULT

Oyun topluluğu, rehber, turnuva ve pazar platformu — web sitesi + Android uygulaması.

## Klasör yapısı

| Klasör | İçerik |
| --- | --- |
| `android/` | Android (WebView) uygulaması — `android/app/src/main/assets/app/` içinde site ile aynı SPA |
| `web/` | Statik web sitesi + `/download` sayfası |
| `backend/` | Supabase (PostgreSQL) şeması, RLS güvenlik kuralları, emanet fonksiyonları, seed |
| `server/` | Node.js + SQLite geliştirme sunucusu (gerçek sunucu API'si) |
| `.github/workflows/` | GitHub Actions: APK derleme + sürüm (release) yükleme |

## Geliştirme

```bash
# Android (JDK 17 + Android SDK gerekli)
cd android && ./gradlew assembleDebug

# Yerel sunucu
cd server && GV_PORT=8090 node server.js

# Web sitesi (statik)
cd web && python3 -m http.server 8080
```

## Sürüm çıkarma (GitHub Releases)

1. Repo → **Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64`: `release.jks` dosyasının base64'ü
   - `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`
   - Variable `GV_SERVER_URL`: yayınlanan HTTPS adresi (örn. `https://gamevault.example.com/`)
2. Tag at:
   ```bash
   git tag v1.0.0 && git push origin v1.0.0
   ```
3. Actions imzalı APK'yı derler ve **Releases** sayfasına ekler.

## Güvenlik notları

- `release.jks`, şifreler ve `.env` **asla** repoya eklenmez.
- Üretim APK'sı HTTPS adresine bağlanmalı (`GV_SERVER_URL`), `usesCleartextTraffic` yayın öncesi kapatılmalıdır.
- Varsayılan yönetici hesabı (`team@gamevault.local`) yayın öncesi değiştirilmeli/kaldırılmalıdır.
- Gerçek çok kullanıcılı veri için `backend/` içindeki Supabase şeması kullanılır; RLS tüm tablolarda açıktır.
- Çalıntı hesap ve kullanım şartlarına aykırı satış yasaktır.
