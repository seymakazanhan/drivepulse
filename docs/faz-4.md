# Faz 4: Ana Sayfa, Premium Araç Vitrini ve Kategori Filtreleme Sistemi

**Faz Amacı:** Kullanıcıların bütçelerine ve ihtiyaçlarına en uygun araçları yüksek performansla listeleyebileceği, kategorize edebileceği ve anlık arama yapabileceği lüks bir ana ekran oluşturmak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 4.1: Üst Bar ve Tek Dokunuşla AI Tercüman Erişimi**
  - Kullanıcı karşılama mesajı, konum bilgisi ve panik anlarında tek dokunuşla erişilebilecek parlak vurguya sahip **"AI Arıza Tercümanı"** hızlı erişim butonunun konumlandırılması.
- [x] **Görev 4.2: Yatay Kategori Seçici (Category Pills)**
  - `Tümü`, `Ekonomik`, `SUV`, `Lüks`, `Elektrikli` kategorilerinin modern hap (pill) butonlar ve Lucide ikonları ile tasarlanması.
- [x] **Görev 4.3: Performanslı Araç Listeleme (`FlashList`)**
  - Standart `ScrollView` yerine `@shopify/flash-list` kullanılarak 60 FPS akıcılıkta araç listeleme yapısının kurulması.
  - Araç görsellerinin `expo-image` ile önbelleğe alınarak (cache) anında yüklenmesi ve veri çekilirken şık `Skeleton` yükleme ekranlarının gösterilmesi.
- [x] **Görev 4.4: Canlı Arama ve Gelişmiş Filtreleme Modalı**
  - Marka/model adına göre anlık arama çubuğu (Debounce optimizasyonu ile gereksiz sorguları önleyerek).
  - Fiyat aralığı (Slider), vites tipi (Otomatik/Manuel) ve yakıt tipine göre filtreleme alt penceresinin (Bottom Sheet) kodlanması.

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
Kullanıcı ana sayfada araçları akıcı bir şekilde kaydırabilmeli, kategorilere tıkladığında veya fiyat filtresi uyguladığında liste milisaniyeler içinde güncellenmelidir.