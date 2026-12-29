# Faz 1: Geliştirme Ortamı Kurulumu, Proje İskeleti ve Tasarım Sistemi

**Faz Amacı:** DrivePulse uygulamasının temel klasör yapısını kurmak, sürüm bağımlılıklarını sabitlemek ve tüm uygulamada kullanılacak lüks/premium tasarım dilini (renkler, yazı tipleri, temel buton ve kart bileşenleri) oluşturmak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 1.1: Proje Oluşturma**
  - Expo SDK `52.0.0` ve TypeScript şablonu ile `DrivePulse` projesinin başlatılması (`npx create-expo-app@latest DrivePulse --template blank-typescript`).
- [x] **Görev 1.2: Temel Kütüphanelerin Kurulumu**
  - NativeWind `4.1.23`, Tailwind CSS `3.4.15`, Lucide React Native `0.468.0` ve Expo Router `4.0.0` paketlerinin kurulması.
- [x] **Görev 1.3: Klasör Mimarisinin Oluşturulması**
  - Token dostu ve modüler klasör yapısının oluşturulması:
    - `src/components/ui/` (Butonlar, Kartlar, Inputlar)
    - `src/features/auth/` (Giriş/Kayıt modülü)
    - `src/features/cars/` (Araç listeleme ve detay modülü)
    - `src/features/booking/` (Rezervasyon ve ödeme modülü)
    - `src/features/ai-mechanic/` (Akıllı Arıza Tercümanı modülü)
    - `src/services/` (Supabase ve Gemini API bağlantıları)
- [x] **Görev 1.4: Tasarım Tokenlarının (Design Tokens) Tanımlanması**
  - `tailwind.config.js` içerisine DrivePulse renk paletinin (`#0A0D14` arka plan, `#131824` yüzey, `#00E5FF` elektrik camgöbeği vurgu, `#F59E0B` lüks kehribar) eklenmesi.
  - `Plus Jakarta Sans` ve `Inter` fontlarının yüklenmesi.
- [x] **Görev 1.5: Temel UI Bileşenlerinin (Design System) Kodlanması**
  - `PremiumButton.tsx` (Parlama efektli ana aksiyon butonu)
  - `GlassCard.tsx` (Metalik kenarlıklı koyu tema kart bileşeni)
  - `UrgencyBadge.tsx` (Arıza aciliyet durumları için Yeşil/Sarı/Kırmızı etiket bileşeni)

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
Uygulama emülatörde veya Expo Go'da hatasız açılmalı ve oluşturulan temel UI bileşenleri örnek bir "Hoş Geldiniz" ekranında premium koyu tema ile görüntülenmelidir.