# PROJE MAKALESİ: DrivePulse – Ajan Tabanlı (Agentic AI) ve Çok Modlu Yeni Nesil Araç Kiralama Ekosistemi

**Kurum:** T.C. Bartın Üniversitesi – Bartın Meslek Yüksekokulu  
**Bölüm / Program:** Elektronik ve Otomasyon Bölümü / Yapay Zekâ Operatörlüğü Programı  
**Ders:** Yapay Zekâ Destekli Yazılım Geliştirme Süreçleri  
**Danışman Öğretim Elemanı:** Öğr. Gör. Celal DEMİR  
**Proje Adı:** DrivePulse  

---

## 1. Yönetici Özeti ve Projenin Kapsamı
Geleneksel araç kiralama (rent a car) platformları, dijitalleşmeye rağmen kullanıcıya yalnızca statik veritabanı filtreleme araçları sunmakta; operasyonel lojistik süreçlerini ve kiralama sonrası teknik destek mekanizmalarını manuel iş gücüne bırakmaktadır. **DrivePulse** projesi; **Büyük Dil Modelleri (LLM)**, **Çok Modlu Yapay Zeka (Multimodal AI)** ve **Dinamik Rota Optimizasyonu** teknolojilerini hibrit bir kullanıcı deneyimi (Hybrid UX) mimarisiyle birleştiren yeni nesil bir mobilite platformu geliştirmeyi amaçlamaktadır.

DrivePulse, kullanıcının kiralama öncesi doğal dil ile senaryo bazlı araç seçiminden, sürüş sırasındaki anlık arıza/ikaz teşhisine (aracın nabzını tutma) ve şehirler arası filo dengelemesine (Split-Trip) kadar tüm yaşam döngüsünü otonom yapay zeka ajanları (AI Agents) üzerinden yönetir.

---

## 2. Problem Tanımı
Mevcut araç kiralama sektöründeki dijital platformlar incelendiğinde, hem son kullanıcıyı (B2C) hem de filo işletmelerini (B2B) doğrudan etkileyen dört temel yapısal problem tespit edilmiştir:

1. **Teknik Bilgi Bariyeri ve Yanlış Araç Seçimi:** Kullanıcıların büyük çoğunluğu litre cinsinden bagaj hacmi, yerden yükseklik (aks mesafesi) veya motor tork değerleri gibi teknik parametrelere hakim değildir. Bu durum, kullanıcının seyahat senaryosuna (örneğin kamp ekipmanı taşıma veya engebeli arazi sürüşü) uygun olmayan araç kiralamasına ve memnuniyetsizliğe yol açmaktadır.
2. **Filo Dengesizliği ve Lojistik Maliyetler:** Tek yönlü kiralamalar sonucunda araçların belirli merkezlerde yığılması, kiralama şirketleri için yüksek çekici ve transfer personeli maliyetleri doğurmaktadır. Bu operasyonel yük, son kullanıcıya yüksek "tek yön ücreti" olarak yansıtılmaktadır.
3. **Kiralama Esnasındaki Teknik Belirsizlik ve Panik:** Seyir halindeyken gösterge panelinde yanan bilinmeyen bir ikaz ışığı veya motordan gelen anormal bir ses, sürücülerde güvenlik endişesi yaratmakta; çağrı merkezlerinin gereksiz meşgul edilmesine veya basit bir uyarının büyük motor arızalarına dönüşmesine neden olmaktadır.
4. **Parçalı ve Pasif Kullanıcı Deneyimi:** Mevcut uygulamalar kiralama işlemi tamamlandıktan sonra pasif bir sözleşme görüntüleme ekranına dönüşmekte, sürüş boyunca kullanıcıya proaktif bir dijital yol arkadaşlığı sunamamaktadır.

---

## 3. Çözüm Mimarisi ve 15 Fazlı Sistem Akışı
DrivePulse, tüm özellikleri tek bir sohbet penceresine hapseden geleneksel bot yaklaşımlarının aksine, **Hibrit Arayüz** ve **Merkezi Yönlendirici Ajan (Orchestrator Agent)** mimarisi üzerine inşa edilmiştir.

### 3.1. Katmanlı Veri Akış Diyagramı
```text
[1. KULLANICI ARAYÜZÜ KATMANI (Hybrid UI)]
   ├── Doğrudan Modül Tetikleme (Akıllı Arama / Fırsat Rotası / Pulse Gösterge Tarayıcı)
   └── Serbest Metin Etkileşimi (DrivePulse Copilot Asistan Penceresi)
                          │
                          ▼ (Ham Veri: Metin / Görüntü / Ses / GPS Konumu)
[2. API GEÇİDİ VE ÖN İŞLEME KATMANI (API Gateway & Pre-processing)]
   ├── Girdi Doğrulama, Güvenlik Kontrolü ve Hız Sınırlama (Rate Limiting)
   └── Veri Normalizasyonu (Görüntü sıkıştırma, ses gürültü azaltma, metin temizleme)
                          │
                          ▼ (Yapılandırılmış İstek Paketi)
[3. MERKEZİ YÖNLENDİRİCİ AJAN (Orchestrator / Router Agent - LLM)]
   ├── Niyet Analizi (Intent Recognition)
   └── Görev Dağıtımı (Task Routing)
         │                        │                        │
         ▼                        ▼                        ▼
[4. UZMANLAŞMIŞ YAPAY ZEKA ALT MODÜLLERİ (Specialized AI Engines)]
   ├── [A] Senaryo Motoru       ├── [B] Rota Optimizasyonu   ├── [C] Multimodal Teşhis
   │   • NLP Parametre Çıkarımı │   • Lojistik Veri Analizi  │   • Görüntü Sınıflandırma
   │   • JSON Filtre Üretimi    │   • Split-Trip Eşleştirme  │   • Akustik Anomali Tespiti
         │                        │                        │
         ▼                        ▼                        ▼
[5. VERİ VE SERVİS KATMANI (Data & External Services)]
   ├── Filo Envanter Veritabanı (Araç teknik özellikleri ve anlık müsaitlik)
   ├── Lojistik ve Dinamik Fiyatlandırma Motoru (Şehirler arası transfer ihtiyacı)
   └── Harita, Konum ve Yol Yardım API'leri (En yakın servis, benzinlik, çekici)
                          │
                          ▼ (İşlenmiş Sonuç ve Aksiyon Önerisi)
[6. YANIT OLUŞTURMA VE DİNAMİK ARAYÜZ ÜRETİMİ (Generative UI Response)]
   └── Kullanıcı ekranına uygun bileşenin basılması (Araç Kartı / Rota Teklifi / Acil Yönlendirme)
```

### 3.2. Sistemin 15 Fazlı Uçtan Uca Çalışma Akışı

* **Faz 1: Hibrit Kullanıcı Arayüzü ve Giriş Katmanı (Hybrid UI Entry)**
  Kullanıcı DrivePulse uygulamasına giriş yaptığında karşısına klasik tarih/lokasyon kutuları yerine niyet odaklı bir arayüz çıkar. Kullanıcı dilerse doğrudan ekranlardaki akıllı modül butonlarını (Akıllı Arama, Fırsat Rotası, Pulse Gösterge Tarayıcı) kullanır, dilerse sağ alt köşedeki DrivePulse Copilot ile serbest metin üzerinden etkileşime geçer.
* **Faz 2: Doğal Dil Tabanlı Senaryo Alımı (Natural Language Input)**
  Ana ekrandaki akıllı arama çubuğunda kullanıcı seyahat planını günlük konuşma diliyle ifade eder *(Örn: "4 arkadaş, büyük çadır ve soğutucu ile Bolu'nun yayla yollarına gideceğiz")*. DrivePulse, kullanıcıyı teknik filtrelerle yormadan ham metin girdisini yakalar.
* **Faz 3: Niyet Analizi ve Yapılandırılmış Veri Dönüşümü (NLP to JSON)**
  Arka plandaki Senaryo Eşleştirme Motoru (LLM), kullanıcının serbest metnini anlamsal olarak ayrıştırır. Metinden yolcu sayısı (`4`), tahmini bagaj hacmi (`>450L`), yol koşulu (`engebeli/arazi`) ve yakıt ekonomisi beklentisini çıkararak veritabanının anlayacağı yapılandırılmış **JSON** formatına dönüştürür.
* **Faz 4: Gerekçeli Araç Eşleştirme ve Öneri Üretimi**
  Sistem, üretilen JSON parametrelerini anlık filo envanteriyle eşleştirir. Kullanıcıya onlarca araç listelemek yerine en uygun 2 veya 3 aracı seçer ve her birinin altına DrivePulse yapay zekası tarafından üretilmiş seçim gerekçesini *(Örn: "520L bagaj hacmi ve yüksek şasi yapısı yayla yolları ve kamp ekipmanlarınız için idealdir")* ekler.
* **Faz 5: Lojistik Veri Tarama ve Filo Dengesizliği Tespiti**
  Kullanıcı A şehrinden B şehrine uzun mesafeli bir kiralama araması yaptığında, DrivePulse Rota Optimizasyon Motoru devreye girer. Algoritma, şirketin lojistik veritabanını tarayarak kullanıcının güzergahı üzerindeki ara şehirlerde bekleyen ve başka bir şubeye transfer edilmesi (repositioning) gereken araçları tespit eder.
* **Faz 6: Böl ve Birleştir (Split-Trip) Akıllı Rota Planlama**
  Eğer güzergah üzerinde transfer ihtiyacı olan bir araç bulunursa, DrivePulse kullanıcıya arama sonuçlarının en üstünde dinamik bir **"Fırsat Rotası"** kartı sunar. Kullanıcıya yolun ilk yarısını X aracıyla gidip ara istasyonda Y aracına geçmesi karşılığında **%30 ila %40 oranında indirim** tanımlanır; böylece şirket çekici maliyetinden kurtulurken kullanıcı ucuza seyahat eder.
* **Faz 7: Dinamik Fiyatlandırma ve Sözleşme Onayı**
  Kullanıcı standart rotayı veya Split-Trip fırsat rotasını seçtiğinde, sistem seçilen araçların anlık müsaitlik durumunu kilitler. Dijital sözleşme ve depozito provizyonu uygulama üzerinden tamamlanarak kiralama durumu **"Aktif Sürüş"** fazına geçirilir.
* **Faz 8: Aktif Kiralama Moduna Geçiş ve DrivePulse Canlı İzleme Aktivasyonu**
  Araç teslim alındığı anda uygulamanın ana ekranı dinamik olarak değişir. Kiralama arama ekranı gizlenir; yerine sürüş güvenliği ve aracın anlık durum takibini merkeze alan, tek dokunuşla kamera ve mikrofon erişimi sunan **"DrivePulse Aktif Yol Asistanı"** paneli yerleşir.
* **Faz 9: Çok Modlu (Multimodal) Veri Toplama (Görüntü ve Ses)**
  Seyir halindeyken araçta bir uyarı ışığı yandığında veya motordan anormal bir ses geldiğinde kullanıcı panik yapmadan tek tuşla Arıza ve İkaz Tercümanı modülünü açar. Sistem, gösterge panelinin yüksek çözünürlüklü fotoğrafını veya motor sesinin 5 saniyelik akustik kaydını toplar.
* **Faz 10: Ön İşleme ve Bağlamsal Zenginleştirme (Pre-processing)**
  Toplanan ham görüntü veya ses verisi API geçidinden geçerken gürültü azaltma ve normalizasyon işlemlerine tabi tutulur. Aynı anda cihaza ait anlık GPS koordinatları, kiralanan aracın marka/model bilgisi ve son bakım geçmişi veri paketine eklenir.
* **Faz 11: Merkezi Yönlendirici Ajan Orkestrasyonu (Router Agent)**
  Eğer kullanıcı ilgili butona basmak yerine DrivePulse Copilot sohbet botuna *"Arabadan garip bir ses geliyor"* veya *"Şu ışık yandı ne yapmalıyım?"* yazarsa, Merkezi Yönlendirici Ajan kullanıcının niyetini tespit eder ve sohbet penceresinin içine doğrudan ilgili kamera/mikrofon arayüz bileşenini (Generative UI) çağırır.
* **Faz 12: Görsel ve Akustik Anomali Teşhisi (Multimodal AI Inference)**
  İşlenmiş veriler uzman yapay zeka modellerine iletilir. Bilgisayarlı görü (Computer Vision) modeli ikaz sembolünü sınıflandırırken; ses işleme modeli frekans analizi yaparak mekanik arıza türünü (kayış sesi, motor teklemesi, balata aşınması vb.) belirler ve soruna **1 ile 10 arasında bir kritik risk skoru** atar.
* **Faz 13: Otonom Karar Mekanizması ve Konum Bazlı Aksiyon**
  DrivePulse, hesaplanan risk skoruna göre iki farklı otonom aksiyon üretir:
  * **Düşük/Orta Risk (Skor 1-6):** Kullanıcıya sorunun ne olduğunu sade bir dille açıklar *(Örn: "Lastik basıncı düşük")* ve Harita API'si üzerinden güzergah üzerindeki en yakın açık benzin istasyonu veya lastikçiye tek tıkla navigasyon başlatır.
  * **Yüksek Risk (Skor 7-10):** Kullanıcıyı aracın kenara çekilmesi konusunda uyarır, sürücü onayıyla birlikte aracın GPS konumunu en yakın anlaşmalı çekiciye iletir ve kullanıcıya en yakın şubeden ikame araç atama sürecini otomatik başlatır.
* **Faz 14: Teslimat, Durum Doğrulama ve Süreç Kapanışı**
  Kiralama süresi dolduğunda veya Split-Trip değişim noktasına ulaşıldığında sistem teslimat kontrol listesini başlatır. Kullanıcının sürüş boyunca bildirdiği teknik uyarılar otomatik olarak filo bakım ekibinin iş emri listesine aktarılır.
* **Faz 15: Sürekli Öğrenme ve Veri Geri Besleme Döngüsü (Feedback Loop)**
  Her kiralama döngüsünde kullanıcıların senaryo bazlı araç önerilerine verdikleri geri bildirimler, Split-Trip kabul oranları ve arıza teşhis doğrulukları anonimleştirilerek veri ambarına kaydedilir. Bu veriler, hem öneri motorunun hem de arıza sınıflandırma modellerinin periyodik olarak iyileştirilmesinde kullanılır.

---

## 4. Hedef Kitle Analizi
DrivePulse, mobilite değer zincirindeki iki ana kullanıcı segmentinin ihtiyaçlarına doğrudan yanıt vermektedir:

| Hedef Segment | Alt Kullanıcı Grupları | Temel İhtiyaç ve Beklentiler |
| :--- | :--- | :--- |
| **Son Kullanıcılar (B2C)** | • Araç teknik detaylarına hakim olmayan sürücüler<br>• Kamp, doğa sporları ve uzun yol gezginleri<br>• Bütçe odaklı seyahat eden öğrenciler ve genç profesyoneller<br>• Yolda teknik aksaklıklarda hızlı dijital destek arayanlar | Karar verme yükünün azaltılması, senaryoya tam uyumlu araç bulma, şehirler arası ulaşımda maliyet avantajı ve arıza anında güvenli rehberlik. |
| **Kurumsal İşletmeler (B2B)** | • Ulusal ve yerel araç kiralama (rent a car) filoları<br>• Filo operasyon ve lojistik yöneticileri<br>• Kurumsal mobilite sağlayıcıları | Şehirler arası boş araç taşıma maliyetlerinin düşürülmesi, çağrı merkezi iş yükünün azaltılması ve erken arıza tespitiyle motor hasarlarının önlenmesi. |

---

## 5. Kazanımlar ve Beklenen Etki
DrivePulse projesinin hayata geçirilmesiyle elde edilecek çok boyutlu kazanımlar aşağıda özetlenmiştir:

* **Operasyonel Maliyet Tasarrufu:** Split-Trip rota optimizasyonu sayesinde tek yön kiralamalardan kaynaklanan araç transfer (çekici/personel) maliyetlerinde **%35'e varan düşüş** hedeflenmektedir.
* **Çağrı Merkezi Verimliliği:** Sık karşılaşılan gösterge ikazlarının ve basit teknik soruların DrivePulse Multimodal AI tarafından otonom olarak çözülmesiyle çağrı merkezi çağrı hacminde **%50 oranında azalma** sağlanır.
* **Proaktif Filo Sağlığı ve Güvenlik:** Kritik motor arızalarının büyümeden tespit edilmesi sayesinde ağır bakım maliyetleri önlenir ve sürücü güvenliği en üst düzeye çıkarılır.
* **Dönüşüm Oranı ve Müşteri Sadakati:** Doğal dil ile saniyeler içinde doğru araca ulaşan kullanıcıların rezervasyon tamamlama (conversion) oranları artar; kiralama boyunca aracın nabzını tutan proaktif asistan deneyimi marka sadakatini güçlendirir.
* **Yapay Zeka Operatörlüğü Katma Değeri:** DrivePulse, büyük dil modellerinin yalnızca metin üreten pasif araçlar olmaktan çıkarılıp; harita, envanter ve lojistik veritabanlarıyla konuşan eylem odaklı ajanlara (Agentic AI) dönüştürülmesi açısından özgün bir mimari referans sunmaktadır.