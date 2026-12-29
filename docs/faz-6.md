# Faz 6: Akıllı Tarih/Saat Seçici ve Dinamik Fiyat Hesaplama Motoru

**Faz Amacı:** Kullanıcıların alış ve teslim tarih/saatlerini kolayca seçebilmelerini sağlamak, seçilen aracın o tarihlerde müsait olup olmadığını kontrol etmek ve toplam kiralama tutarını şeffafça hesaplamak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 6.1: Modern Takvim ve Saat Seçim Arayüzü**
  - Koyu temaya uyumlu aralık seçmeli (Range Picker) takvim bileşeni ile Alış Tarihi ve Teslim Tarihi seçimi.
  - Alış ve teslim saatlerinin (örneğin 30 dakikalık dilimler halinde) kolayca seçilebileceği kaydırıcı (Picker) alan.
- [x] **Görev 6.2: Çakışma Kontrolü (Availability Check)**
  - Seçilen tarih aralığında aracın Supabase `bookings` tablosunda başka bir aktif rezervasyonu olup olmadığının kontrol edilmesi; dolu günlerin takvimde pasif (seçilemez) gösterilmesi.
- [x] **Görev 6.3: Dinamik Fiyat Hesaplama Algoritması**
  - Toplam gün/saat süresinin hesaplanması.
  - Uzun süreli kiralamalar için (örneğin 7 gün ve üzeri `%15` haftalık indirim) otomatik indirim mantığının uygulanması.
  - Günlük ücret, sigorta bedeli, indirim tutarı ve genel toplamın kalem kalem gösterimi.

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
Kullanıcı geçmiş bir tarihi veya aracın dolu olduğu günleri seçememeli; geçerli bir aralık seçtiğinde indirimler dahil toplam tutar hatasız hesaplanmalıdır.