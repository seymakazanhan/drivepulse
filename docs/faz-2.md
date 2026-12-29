# Faz 2: Veritabanı Mimarisi (Supabase) ve Güvenlik Politikaları

**Faz Amacı:** Araçlar, kullanıcı profilleri, rezervasyonlar ve yapay zekâ arıza analiz geçmişi için ölçeklenebilir PostgreSQL veritabanını kurmak ve veri güvenliğini (RLS) sağlamak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 2.1: Supabase Projesi ve İstemci Bağlantısı**
  - Supabase üzerinde projenin oluşturulması ve `.env` dosyası ile güvenli bağlantı kurulması (`src/services/supabase.ts`).
- [x] **Görev 2.2: Veritabanı Tablolarının Tasarımı (SQL)**
  - `profiles`: Kullanıcı adı, ehliyet durumu, telefon, acil durum kişisi.
  - `cars`: Marka, model, yıl, kategori (Ekonomik, SUV, Lüks, Elektrikli), günlük fiyat, yakıt tipi, vites, tavsiye edilen lastik basıncı (PSI - *AI Tercüman için kritik veri!*), motor tipi, görsel URL'leri.
  - `bookings`: Kullanıcı ID, Araç ID, başlangıç/bitiş tarihi, toplam tutar, durum (Aktif, Tamamlandı, İptal).
  - `favorites`: Kullanıcı ID ve Araç ID eşleşmesi.
  - `ai_diagnostics`: Kullanıcının çektiği ikaz ışığı/ses kaydı, AI teşhisi, aciliyet seviyesi, konum koordinatı ve tarih.
- [x] **Görev 2.3: Satır Bazlı Güvenlik (Row Level Security - RLS)**
  - `cars` tablosunun herkese okunabilir (SELECT) yapılması.
  - `bookings`, `favorites` ve `ai_diagnostics` tablolarında kullanıcıların yalnızca kendi `auth.uid()` verilerine erişebilmesi için güvenlik kurallarının yazılması.
- [x] **Görev 2.4: Örnek Araç Verilerinin (Seed Data) Eklenmesi**
  - Sistemin test edilebilmesi için farklı kategorilerde (örneğin Tesla Model Y, BMW 520i, Dacia Duster, Renault Clio) en az 8 adet gerçekçi araç verisinin ve teknik detaylarının veritabanına eklenmesi.

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
Tüm tablolar ilişkisel olarak kurulmuş, RLS güvenlik kuralları test edilmiş ve uygulama içinden örnek araç listesi başarıyla çekilebiliyor olmalıdır.