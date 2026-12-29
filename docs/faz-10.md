# Faz 10: 🌟 AI Modülü 2 — Motor Sesi Kaydı ve Akustik Arıza Analizi (Audio AI)

**Faz Amacı:** Gösterge panelinde ışık yanmasa dahi motordan veya yürüyen aksamdan gelen anormal seslerin kaydedilerek Multimodal Gemini AI tarafından analiz edilmesini sağlamak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 10.1: Ses Kayıt Stüdyosu ve Canlı Ses Dalgası (Waveform) Arayüzü**
  - `expo-av` kullanarak mikrofon izni alınması ve yüksek kaliteli ses kaydı başlatılması.
  - Kayıt sırasında kullanıcının ses seviyesini görebileceği dinamik, elektrik camgöbeği renginde ses dalgası animasyonu ve 10-15 saniyelik akıllı sayaç.
- [x] **Görev 10.2: Ses Dosyası Optimizasyonu ve AI Analiz Hattı**
  - Kaydedilen ses dosyasının (`m4a`/`wav`) boyut kontrolünden geçirilip güvenli Edge Function aracılığıyla `gemini-2.5-flash` modeline iletilmesi.
  - AI prompt mühendisliği ile sesin karakteristik özelliklerinin (ıslık sesi, metalik sürtünme, kayış cıyaklaması, düzensiz rölanti) aracın yakıt ve motor tipine göre analiz edilmesi.
- [x] **Görev 10.3: Birleşik Teşhis Raporu ve Güven Skoru**
  - Yapay zekânın olası arıza kaynaklarını olasılık yüzdeleriyle sunması ve sürüşe devam edilip edilemeyeceğine dair net güvenlik uyarısı vermesi.

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
Kullanıcı 10 saniyelik bir ses kaydı alıp gönderdiğinde, AI ses içeriğini yorumlayarak olası mekanik durumu ve aciliyet yönlendirmesini ekranda gösterebilmelidir.