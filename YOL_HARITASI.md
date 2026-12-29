# 🚗 DrivePulse — Akıllı & Premium Araç Kiralama Ekosistemi

**Geliştirici:** Şeyma (Yapay Zekâ Operatörlüğü)  
**Vizyon:** Kullanıcılara modern, lüks ve güvenilir bir araç kiralama deneyimi sunarken; yolculuk sırasındaki olası panik anlarını **Multimodal Yapay Zekâ (Görüntü & Ses Analizi)** ve **Konum Tabanlı Akıllı Yönlendirme** ile çözen yeni nesil mobil uygulama.

---

## 🛠️ Teknoloji Yığını (Tech Stack & Sabit Sürümler)

Bağlam tutarlılığı ve sürüm çakışmalarını önlemek amacıyla projede aşağıdaki kararlı sürümler kullanılacaktır:

* **Mobil Uygulama (Frontend):** React Native `0.76.5` + Expo SDK `52.0.0` (TypeScript `5.6.3`)
* **Navigasyon:** Expo Router `4.0.0` (Dosya tabanlı modern yönlendirme)
* **Tasarım & UI Sistemi:** NativeWind `4.1.23` (Tailwind CSS `3.4.15`) + Lucide React Native `0.468.0` + React Native Reanimated `3.16.1`
* **Durum Yönetimi (State):** Zustand `5.0.2` (Hafif ve yüksek performanslı)
* **Backend & Veritabanı (BaaS):** Supabase (PostgreSQL `15.6`, Auth, Storage, Edge Functions)
* **Yapay Zekâ Motoru:** Google Gemini API (`gemini-2.5-flash` — Gösterge paneli ikaz ışığı görsel analizi ve motor sesi akustik analizi için multimodal model)
* **Harita & Konum Servisleri:** `react-native-maps` `1.18.0` + `expo-location` `18.0.4` + Google Places API (En yakın benzinlik, lastikçi, yetkili servis yönlendirmesi için)
* **Ses Kayıt & Kamera:** `expo-camera` `16.0.10` + `expo-av` `15.0.1`

---

## 🎨 Tasarım Dili (Premium & Otomotiv Estetiği)

* **Renk Paleti:**
  * **Arka Plan (Primary Dark):** `#0A0D14` (Derin Gece Karası / Asfalt Siyahı)
  * **Kart & Yüzey (Surface):** `#131824` (Metalik Antrasit)
  * **Vurgu Rengi (Primary Accent):** `#00E5FF` (Elektrik Camgöbeği — Teknoloji ve AI vurgusu)
  * **İkincil Vurgu (Luxury Gold/Amber):** `#F59E0B` (Premium üyelik ve uyarı bildirimleri)
  * **Metin:** `#F8FAFC` (Saf Beyaz) ve `#94A3B8` (Gümüş Gri)
* **Tipografi:** `Plus Jakarta Sans` (Başlıklar - Modern ve sportif) & `Inter` (Okunabilir gövde metinleri)

---

## ⚖️ Dört Temel İlke (Her Fazda Öncelik Sırası)

Bu ilkeler yol haritasının tamamında geçerlidir. Oturumda otomatik uygulanan kopyaları `.cursor/rules/` içindedir. Okunabilir özet: `yapay_zeka_geli_tirme_kurallar.md`.

### (i) Güvenlik
* `GEMINI_API_KEY`, `SUPABASE_ANON_KEY` ve `GOOGLE_MAPS_API_KEY` istemci koduna yazılmaz. Hassas AI ve harita çağrıları Supabase Edge Functions üzerinden gider; istemci yalnızca `.env` içindeki anon anahtarı kullanır.
* `profiles`, `bookings`, `favorites` ve `ai_diagnostics` tablolarında **RLS** açıktır. Kullanıcı yalnız kendi `auth.uid()` kayıtlarını okur ve yazar. `cars` herkese açıktır (yalnızca SELECT).
* Form, kamera görseli ve ses kaydı işlenmeden önce `Zod` ile format ve boyut kontrolünden geçer. Kart verisi veritabanına yazılmaz; ödeme simülasyondur.

### (ii) Performans ve Hız
* Araç listeleri `ScrollView` ile değil, `@shopify/flash-list` veya optimize `FlatList` ile çizilir.
* Yüksek çözünürlüklü araç görselleri `expo-image` ile önbelleğe alınır.
* Gemini'ye giden görseller en fazla `1024px` genişlik ve `%80` JPEG kalitesindedir. Ses dosyası gönderilmeden önce boyut kontrolünden geçer.

### (iii) Kullanıcı Deneyimi (UX)
* AI Tercüman ana sayfadan **tek dokunuşla** açılır.
* Sonuç ekranı üç karttır: **Aciliyet** (Yeşil / Sarı / Kırmızı), **Ne anlama geldiği**, **Hemen ne yapılması gerektiği**.
* Ağ isteklerinde skeleton, hata durumunda çözüm odaklı Türkçe bildirim kullanılır.

### (iv) Front-End Tasarım Kalitesi
* Varsayılan tema koyudur: arka plan `#0A0D14`, yüzey `#131824`, vurgu `#00E5FF`.
* Kartlarda ince metalik kenarlık (`border-slate-800`), cam efekti (`backdrop-blur`), `Reanimated` geçişleri ve `8px` grid vardır.
* İkonlar yalnızca `lucide-react-native` kütüphanesinden gelir.

---

## 🗺️ Token Dostu Faz Haritası (12 Aşamalı Geliştirme Planı)

Her faz ayrı bir TODO dosyasıdır. Böylece asistana tek seferde tüm proje değil, yalnız o fazın bağlamı verilir.

> **Mentor Notu:** Her aşamada bağlama (context) **yalnızca** ilgili faz dosyasını (`docs/faz-1.md` … `docs/faz-12.md`) ve `.cursor/rules/` kural dosyalarını ekle. Bir fazdaki tüm `[ ]` kutucukları `[x]` olmadan bir sonraki faza geçilmez.

1. **[Faz 1 (`docs/faz-1.md`)]:** Geliştirme Ortamı Kurulumu, Proje İskeleti ve Tasarım Sistemi (Design Tokens)
2. **[Faz 2 (`docs/faz-2.md`)]:** Veritabanı Mimarisi (Supabase) ve Güvenlik Politikaları (RLS)
3. **[Faz 3 (`docs/faz-3.md`)]:** Kullanıcı Kimlik Doğrulama (Kayıt, Giriş, Oturum Yönetimi)
4. **[Faz 4 (`docs/faz-4.md`)]:** Ana Sayfa, Premium Araç Vitrini ve Kategori Filtreleme Sistemi
5. **[Faz 5 (`docs/faz-5.md`)]:** Araç Detay Ekranı, Teknik Özellikler ve Favoriler Mekanizması
6. **[Faz 6 (`docs/faz-6.md`)]:** Akıllı Tarih/Saat Seçici ve Dinamik Fiyat Hesaplama Motoru
7. **[Faz 7 (`docs/faz-7.md`)]:** Rezervasyon Oluşturma Akışı ve Güvenli Ödeme Simülasyonu
8. **[Faz 8 (`docs/faz-8.md`)]:** Kullanıcı Profili, Aktif ve Geçmiş Rezervasyon Yönetimi
9. **[Faz 9 (`docs/faz-9.md`)]:** 🌟 *AI Modülü 1:* Gösterge Paneli İkaz Işığı Görüntü Tanıma (Vision AI)
10. **[Faz 10 (`docs/faz-10.md`)]:** 🌟 *AI Modülü 2:* Motor Sesi Kaydı ve Akustik Arıza Analizi (Audio AI)
11. **[Faz 11 (`docs/faz-11.md`)]:** 🌟 *AI Modülü 3:* Konum Tabanlı Acil Durum ve Servis Yönlendirme (GPS + Araç Verisi)
12. **[Faz 12 (`docs/faz-12.md`)]:** İletişim/Destek Merkezi, Performans Optimizasyonu ve Yayına Hazırlık