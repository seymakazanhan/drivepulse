# Faz 11: 🌟 AI Modülü 3 — Konum Tabanlı Akıllı Yönlendirme (GPS + Araç Verisi)

**Faz Amacı:** Yapay zekânın tespit ettiği arıza türüne (`needed_service_type`) ve kullanıcının anlık GPS konumuna göre en yakın çözüm noktasını (benzinlik, lastikçi, yetkili servis) haritada gösterip tek tuşla rota oluşturmak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 11.1: Konum İzni ve Anlık Koordinat Tespiti**
  - `expo-location` ile kullanıcının hassas konumunun güvenli şekilde alınması.
- [x] **Görev 11.2: Akıllı Mekan Eşleştirme (Google Places API)**
  - AI teşhisinden dönen ihtiyaca göre dinamik arama yapılması (Örn: Lastik basıncı uyarısı -> en yakın açık akaryakıt istasyonu; Motor harareti -> en yakın yetkili oto servis).
  - Mesafe (`2.1 km`), tahmini varış süresi (`4 dk`) ve açık/kapalı durumunun filtrelenmesi.
- [x] **Görev 11.3: İnteraktif Koyu Tema Harita ve Tek Tuşla Navigasyon**
  - `react-native-maps` üzerinde özel koyu harita stili (Dark Map JSON) uygulanması.
  - Kullanıcıya *"2.1 km ilerideki Shell istasyonuna gidip ön lastiklere 34 PSI hava basmalısınız"* şeklinde bağlamsal yönlendirme kartı sunulması ve **"Yol Tarifi Başlat"** butonuna basıldığında cihazın harita uygulamasına (Google Maps / Apple Maps) rota aktarılması.

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
AI teşhis ekranından "En Yakın Çözüm Noktasını Bul" dendiğinde harita açılmalı, gerçek konum etrafındaki ilgili işletmeler mesafeleriyle listelenmeli ve navigasyon başlatılabilmelidir.