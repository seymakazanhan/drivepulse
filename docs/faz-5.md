# Faz 5: Araç Detay Ekranı, Teknik Özellikler ve Favoriler Mekanizması

**Faz Amacı:** Seçilen aracın tüm teknik donanımını, kiralama koşullarını ve görsellerini prestijli bir sunumla göstermek; kullanıcıların beğendikleri araçları favorilerine eklemesini sağlamak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 5.1: Yüksek Çözünürlüklü Araç Galeri Alanı**
  - Aracın dış ve iç mekan fotoğrafları arasında yumuşak geçiş sağlayan görsel karuseli (Carousel) ve sayfa göstergesi (Pagination dots).
- [x] **Görev 5.2: Teknik Özellikler ve Donanım Izgarası (Spec Grid)**
  - Beygir gücü, yakıt tüketimi, vites, koltuk sayısı, bagaj hacmi ve tavsiye edilen lastik basıncı (PSI) gibi verilerin cam efektli (`GlassCard`) kutucuklarda ikonlarla sergilenmesi.
- [x] **Görev 5.3: İyimser Güncellemeli (Optimistic UI) Favoriler Sistemi**
  - Sağ üst köşedeki kalp ikonuna tıklandığında sunucu yanıtını beklemeden arayüzün anında güncellenmesi ve arka planda Supabase `favorites` tablosuna kayıt atılması.
  - Profil altından erişilebilecek **"Favori Araçlarım"** ekranının oluşturulması.
- [x] **Görev 5.4: Sabit Alt Rezervasyon Çubuğu (Sticky Footer)**
  - Ekranın altında sabit duran, günlük kiralama ücretini net gösteren ve kullanıcıyı tarih seçimine yönlendiren `"Tarih Seç ve Kirala"` aksiyon barı.

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
Araç detayları eksiksiz görüntülenebilmeli, favoriye ekleme/çıkarma işlemi uygulama kapatılıp açılsa dahi veritabanında kalıcı olmalı ve Favoriler sekmesinde listelenmelidir.