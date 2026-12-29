# Faz 9: 🌟 AI Modülü 1 — Gösterge Paneli İkaz Işığı Görüntü Tanıma (Vision AI)

**Faz Amacı:** Kullanıcının kiralık aracın gösterge panelinde yanan uyarı ışığının fotoğrafını çekerek veya galeriden yükleyerek; yapay zekâ ile ışığın anlamını, aciliyet derecesini ve yapması gerekenleri saniyeler içinde öğrenmesini sağlamak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 9.1: Akıllı Kamera ve Kadraj Rehberi Arayüzü**
  - `expo-camera` kullanarak gösterge panelindeki ikaz ışığını ortalamaya yardımcı olan neon çerçeveli (viewfinder) özel kamera ekranı ve flaş kontrolü.
- [x] **Görev 9.2: İstemci Tarafı Görsel Sıkıştırma (Performans Optimizasyonu)**
  - Çekilen fotoğrafın Gemini API'ye gönderilmeden önce `expo-image-manipulator` ile maksimum `1024px` genişliğe ve `%80` JPEG kalitesine düşürülerek milisaniyeler içinde yüklenmeye hazır hale getirilmesi.
- [x] **Görev 9.3: Güvenli Gemini 2.5 Flash Vision Entegrasyonu**
  - Supabase Edge Function üzerinden `gemini-2.5-flash` modeline görsel + aktif kiralanan aracın marka/model/teknik verilerinin gönderilmesi.
  - Yapay zekâdan **yapılandırılmış JSON** formatında yanıt alınması: `{ "light_name": "...", "urgency": "low|medium|critical", "explanation": "...", "immediate_action": "...", "needed_service_type": "gas_station|tire_shop|mechanic|tow_truck" }`.
- [x] **Görev 9.4: Panik Azaltıcı Sonuç Ekranı (UX)**
  - Aciliyet seviyesine göre renk değiştiren (Yeşil: Güvenli, Sarı: Dikkat, Kırmızı: Hemen Durun) net ve sakinleştirici sonuç kartlarının tasarlanması.

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
Herhangi bir araç ikaz ışığı fotoğrafı okutulduğunda, sistem 3-4 saniye içinde doğru ikaz lambasını tanımalı, aracın kendi teknik verilerine göre (örn. 34 PSI lastik basıncı) net talimat vermelidir.