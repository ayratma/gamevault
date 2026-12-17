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


## AI Asistan ve Canlı İzleme

- Uygulamadaki **AI Asistan** (`#/ai`) ve yönetici panelindeki **İzleme → AI ile Analiz Et** özelliği, `POST /api/ai` ucunu kullanır.
- Sunucuda OpenAI uyumlu bir anahtar tanımlayın (anahtar asla APK/istemciye gömülmez):
  ```bash
  GV_AI_API_KEY=sk-... GV_AI_MODEL=gpt-4o-mini GV_AI_BASE_URL=https://api.openai.com/v1 node server.js
  ```
- Anahtar yoksa AI ucu açıklayıcı bir hata döndürür; uygulamanın geri kalanı çalışmaya devam eder.
- İstemci tarafındaki JavaScript hataları `POST /api/log-error` ile sunucuya yazılır; yönetici **İzleme** sekmesinde görür.
- AI önerileri otomatik olarak kod değiştirmez; düzeltmeler gözden geçirilip commit/tag ile yayınlanır.

## Güvenli Takas (Emanet)

- Alıcının ödemesi **emanette** tutulur; alıcı "Teslim Aldım" diyene kadar satıcıya geçmez.
- Alıcı teslim öncesi iptal edebilir veya "Sorun Bildir" ile **itiraz** açabilir; itirazlar yönetici panelindeki **Emanet** sekmesinden serbest bırakılır ya da iade edilir.
- Başarılı satışta satıcıdan %10 komisyon kesilir. Ayrıntılı kurallar uygulamada `#/trade-terms` sayfasındadır.
- Çalıntı hesap / yetkisiz satış yasaktır.


## Sürüm 1.2 — Masaüstü (Windows) ve yeni özellikler

- **Windows sürümü:** GitHub Releases → `gamevault-windows.zip` indir, klasöre çıkar, `GAMEVAULT.bat` çalıştır. `node.exe` pakete dahildir; tarayıcıda `http://127.0.0.1:8090` açılır, veriler `server/data/gamevault.db` içinde kalır.
- **AI Asistan API anahtarı olmadan:** Sunucuda `GV_AI_API_KEY` yoksa `/api/ai` ve uygulama yerleşik bilgi tabanı ile yanıt verir (takas, komisyon, XP, ilan, hata analizi...). Anahtar varsa gelişmiş model kullanılır.
- **Modern menü:** gruplu kenar çubuğu, mobil alt gezinme çubuğu, çekmece arka planı (scrim) ve otomatik kapanma, bildirim rozetleri, kullanıcı kartı.
- **Komut paleti:** `Ctrl+K` (mobilde ⌘K) ile sayfa/oyun/ilan/rehber/kullanıcı ara.
- Tema (koyu/açık), 6 vurgu rengi, kompakt görünüm, hareketi azaltma; Ayarlar → Görünüm.
- Favoriler sayfası, pazar/oyun sıralama, son gezilen oyunlar, verilerini JSON kopyalama, PWA (manifest + service worker).
- Düzeltme: mobilde menü çekmecesi sayfa değişince kapanmıyordu; artık rota değişiminde, arka plana dokununca ve Esc ile kapanır.

## Güvenlik notları

- `release.jks`, şifreler ve `.env` **asla** repoya eklenmez.
- Üretim APK'sı HTTPS adresine bağlanmalı (`GV_SERVER_URL`), `usesCleartextTraffic` yayın öncesi kapatılmalıdır.
- Varsayılan yönetici hesabı (`team@gamevault.local`) yayın öncesi değiştirilmeli/kaldırılmalıdır.
- Gerçek çok kullanıcılı veri için `backend/` içindeki Supabase şeması kullanılır; RLS tüm tablolarda açıktır.
- Çalıntı hesap ve kullanım şartlarına aykırı satış yasaktır.
