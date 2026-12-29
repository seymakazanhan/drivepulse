# DrivePulse Kullanma Kılavuzu

Bu kılavuz DrivePulse uygulamasını kurmak, çalıştırmak ve uçtan uca kullanmak içindir. Hem son kullanıcı akışını hem de yerel geliştirme adımlarını kapsar.

DrivePulse; araç kiralama, ehliyet onayı, rezervasyon, teslim tutanağı, yol yardımı ve yapay zekâ destekli arıza tercümanını tek uygulamada toplar.

---

## İçindekiler

1. [Uygulama ne işe yarar](#1-uygulama-ne-işe-yarar)
2. [Kimler kullanır](#2-kimler-kullanır)
3. [Gereksinimler](#3-gereksinimler)
4. [Kurulum ve çalıştırma](#4-kurulum-ve-çalıştırma)
5. [Ortam değişkenleri](#5-ortam-değişkenleri)
6. [Hesap açma ve giriş](#6-hesap-açma-ve-giriş)
7. [Ana sayfa ve araç seçimi](#7-ana-sayfa-ve-araç-seçimi)
8. [Ehliyet ve kimlik onayı](#8-ehliyet-ve-kimlik-onayı)
9. [Tarih seçimi ve rezervasyon](#9-tarih-seçimi-ve-rezervasyon)
10. [Ödeme](#10-ödeme)
11. [Rezervasyonlarım](#11-rezervasyonlarım)
12. [AI Arıza Tercümanı](#12-ai-arıza-tercümanı)
13. [Yakındaki çözüm noktası](#13-yakındaki-çözüm-noktası)
14. [Destek, SSS ve yasal metinler](#14-destek-sss-ve-yasal-metinler)
15. [Profil, güvenlik ve hesap silme](#15-profil-güvenlik-ve-hesap-silme)
16. [Araç sahibi paneli](#16-araç-sahibi-paneli)
17. [Yönetim paneli](#17-yönetim-paneli)
18. [Kiralama kuralları ve ücretler](#18-kiralama-kuralları-ve-ücretler)
19. [Sık karşılaşılan durumlar](#19-sık-karşılaşılan-durumlar)
20. [Geliştirici komutları](#20-geliştirici-komutları)
21. [Klasör yapısı](#21-klasör-yapısı)
22. [Güvenlik notları](#22-güvenlik-notları)

---

## 1. Uygulama ne işe yarar

DrivePulse ile şunları yaparsın:

- Filodaki araçları ara, filtrele ve incele.
- Ehliyetini yükle; yönetici onayından sonra kirala.
- Tarih, saat, ek paket ve teslim şeklini seç.
- Ödemeyi tamamla ve PNR ile rezervasyonu takip et.
- Aktif kiralamada gösterge ışığını veya motor sesini AI Arıza Tercümanı ile yorumlat.
- Teşhis sonucuna göre en yakın benzinlik, lastikçi veya servise yönlen.
- Teslim tutanağı, yol yardım kaydı ve destek talebi oluştur.
- Kendi aracını ilan olarak gönder; yönetici onayından sonra vitrine çıksın.

Uygulama koyu temadır. Ana dil Türkçedir. Web, Android ve iOS hedeflenir.

---

## 2. Kimler kullanır

| Rol | Ne yapar |
| --- | --- |
| Ziyaretçi | Araç listesini, detayı, SSS ve yasal metinleri görür. Rezervasyon ve AI için giriş gerekir. |
| Kullanıcı | Profil, ehliyet, kiralama, favori, teşhis, destek ve araç ilanı işlemlerini yapar. |
| Personel | Rezervasyonları ve ehliyet kayıtlarını görüntüler. Onay yazamaz. |
| Süper yönetici | Filo, ilan onayı, ehliyet onayı, destek, SSS, kullanıcı, rezervasyon ve işlem kayıtlarını yönetir. |

Yönetim paneli adresi ortam dosyasındaki `EXPO_PUBLIC_ADMIN_PATH` değerinden gelir. Eski `/admin` yolu kapalıdır.

---

## 3. Gereksinimler

- Node.js 22 veya üzeri (`--experimental-strip-types` yerel API için gerekir)
- npm
- Windows (yerel Postgres paketi bu ortam için hazırdır)
- İsteğe bağlı: Expo Go veya Android / iOS emülatör
- AI teşhis için `GEMINI_API_KEY`
- Harita için `GOOGLE_MAPS_API_KEY` (sunucu) ve gerekirse `EXPO_PUBLIC_GOOGLE_MAPS_SDK_KEY` (yalnız native harita SDK)
- Canlı ödeme için iyzico sandbox anahtarları

Yerel yığın şu adreslerde çalışır:

| Servis | Adres |
| --- | --- |
| Uygulama (web) | `http://localhost:8081` |
| API kapısı | `http://127.0.0.1:54321` |
| Postgres | `127.0.0.1:54322` |
| PostgREST | `127.0.0.1:54323` |

---

## 4. Kurulum ve çalıştırma

### 4.1 Bağımlılıkları yükle

Proje klasöründe:

```bash
npm install
```

### 4.2 Ortam dosyasını hazırla

`.env.example` dosyasını kopyalayıp `.env` yap. `.env` Git'e eklenmez.

Yerel veritabanı ilk açılışta `.env` içine yerel API adresini ve anon anahtarını yazar. Gemini, harita ve iyzico anahtarlarını sen eklersin.

### 4.3 Yerel veritabanını başlat

Ayrı bir terminalde:

```bash
npm run db:local
```

Bu komut:

- gömülü Postgres'i ayağa kaldırır
- migrasyonları uygular
- PostgREST ve API kapısını başlatır
- hazır olunca `READY yerel veritabanı ayakta.` yazar

Bu terminal açık kalmalıdır.

### 4.4 Uygulamayı başlat

İkinci terminalde web için:

```bash
npm run web
```

Tarayıcıda `http://localhost:8081` açılır.

Telefon veya emülatör için:

```bash
npm start
```

Ardından Expo Go ile QR kodu okut veya `a` / `i` ile Android / iOS aç.

### 4.5 İlk kontrol

1. Ana sayfada araç kartları görünmeli.
2. **AI Arıza Tercümanı** girişi istemeli.
3. Kayıt olduktan sonra girişte 6 haneli kod istenmeli.

Yerel geliştirmede doğrulama kodu e-postaya gitmez. Kod, bu bilgisayardaki `.local/otp-inbox.json` dosyasına şifreli yazılır. Kod 5 dakika geçerlidir. `.local/` klasörü Git'e eklenmez.

---

## 5. Ortam değişkenleri

`.env.example` içindeki alanlar:

| Değişken | Nerede okunur | Açıklama |
| --- | --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | İstemci | API adresi. Yerelde `http://127.0.0.1:54321` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | İstemci | Yalnız anon anahtar |
| `EXPO_PUBLIC_ADMIN_PATH` | İstemci | Yönetim paneli yolu. Tahmin edilmesi zor bir değer seç |
| `EXPO_PUBLIC_WEB_URL` | İstemci | Web dönüş adresi |
| `EXPO_PUBLIC_GOOGLE_MAPS_SDK_KEY` | Native harita | Yalnız native SDK için |
| `GEMINI_API_KEY` | Sunucu | AI teşhis. `EXPO_PUBLIC_` öneki kullanma |
| `GOOGLE_MAPS_API_KEY` | Sunucu | Yakındaki yerler. İstemciye yazılmaz |
| `KPS_MODE` | Sunucu | `mock` biçim kontrolü, `live` resmi uç |
| `KPS_ENDPOINT` / `KPS_USERNAME` / `KPS_PASSWORD` | Sunucu | Canlı KPS için |
| `IYZICO_API_KEY` / `IYZICO_SECRET_KEY` | Sunucu | Ödeme formu |
| `IYZICO_BASE_URL` | Sunucu | Varsayılan sandbox adresi |
| `IYZICO_CALLBACK_BASE` | Sunucu | Ödeme dönüş adresi |

Gemini, harita sunucu anahtarı ve iyzico sırları istemci koduna yazılmaz. Bu çağrılar API kapısı veya Edge Function üzerinden gider.

---

## 6. Hesap açma ve giriş

### 6.1 Kayıt

1. Ana sayfada sağ üstteki hesap simgesine dokun.
2. **Kayıt ol** seç.
3. Ad soyad, e-posta, telefon ve şifre yaz.
4. KVKK Aydınlatma Metni ve Üyelik Sözleşmesi'ni onayla.
5. İstersen pazarlama iznini işaretle.
6. **Kayıt ol** de.

Kurallar:

- Telefon `5` ile başlayan 10 hanedir.
- Şifre en az 8 karakterdir; küçük harf, büyük harf ve rakam içerir.
- Yasal onay olmadan hesap açılmaz.

Kayıt bitince giriş yapıp doğrulama kodunu yazman istenir.

### 6.2 Giriş

1. E-posta ve şifreyi yaz.
2. **Giriş yap** de.
3. Gelen 6 haneli kodu yaz.
4. **Kodu onayla** de.

Kod gelmezse **Kodu yeniden iste** ile yeni kod al. Kod 5 dakika sonra geçersiz olur.

### 6.3 Şifremi unuttum

1. Giriş ekranında **Şifremi unuttum** seç.
2. E-postanı yaz.
3. Gelen kod ile yeni şifreyi belirle.

Yerelde yenileme kodu da `.local/otp-inbox.json` dosyasına yazılır.

### 6.4 Çıkış

Hesap panelinden **Çıkış yap** de.

Rezervasyon, profil, favori, teşhis geçmişi ve AI Arıza Tercümanı oturum ister.

---

## 7. Ana sayfa ve araç seçimi

Ana sayfada:

- Saatine göre selamlama ve alış şehri (İstanbul) görünür.
- Mercan renkli **AI Arıza Tercümanı** düğmesi tek dokunuşla açılır.
- Can simidi **İletişim ve SSS** ekranını açar.
- Personel veya yöneticiysen kalkan simgesi yönetim paneline gider.

### 7.1 Arama ve filtre

- Arama kutusuna marka veya model yaz. Arama kısa bir beklemeden sonra çalışır.
- Kategoriler: **Tümü**, **Ekonomik**, **SUV**, **Lüks**, **Elektrikli**.
- **Filtreler** ile fiyat aralığı, vites, yakıt, alış / iade noktası ve tarih seçilir.
- Alış noktaları: İstanbul Merkez, Sabiha Gökçen, İstanbul Havalimanı, Ankara Esenboğa.
- Tarih seçilirse o aralıkta dolu araçlar listeden düşer.

Sonuç yoksa **Filtreyi temizle** ile başa dön.

### 7.2 Araç detayı

Karta dokununca galeri, teknik özellikler, günlük ücret, alış noktası ve kiralama koşulları açılır.

- Kalp ile favoriye ekle.
- **Bu araç hakkında sor** ile destek ekranına geç.
- **Tarih Seç ve Kirala** ile takvime git.

Favoriler hesap panelindeki **Favori Araçlarım** listesinde durur.

---

## 8. Ehliyet ve kimlik onayı

Kiralama için ehliyetinin **geçerli** olması gerekir. Onay sırası şöyledir.

### 8.1 Profil bilgileri

Hesap → **Profilim**:

- Ad soyad ve telefon
- T.C. kimlik no (11 hane, geçerli kontrol basamağı)
- Ehliyet belge no (harf + 6 rakam, örnek: `AA123456`)
- Geçerlilik tarihi (`GG.AA.YYYY`)
- Ehliyet ön yüz fotoğrafı
- Acil durum kişisi adı ve telefonu

Kaydınca ehliyet **incelemede** olur.

### 8.2 Belge fotoğrafları

Hesap → **Kimlik ve ehliyet**:

1. Ehliyet ön yüz
2. Ehliyet arka yüz
3. Kimlik fotoğrafı

Kamera veya galeriden seç. Fotoğraf net olsun. Kaydet.

Belgeler herkese açık adreste durmaz. Yalnız sen ve yönetici görebilir.

### 8.3 Yönetici incelemesi

Süper yönetici **Ehliyet onayı** ekranında fotoğrafı, belge numarasını ve tarihi karşılaştırır. Gerekirse **KPS ile Tekrar Doğrula** çalıştırır. Fotoğraf yoksa onay verilmez.

Onaydan sonra profilde **Ehliyet geçerli** yazar. Reddedilirse durum **eksik bilgi** olur; belgeleri düzeltip yeniden gönderirsin.

Yerel `KPS_MODE=mock` iken KPS yalnız biçim kontrolüdür. Resmi kayıt yerine geçmez.

---

## 9. Tarih seçimi ve rezervasyon

1. Araç detayında **Tarih Seç ve Kirala** de.
2. Takvimden alış ve teslim gününü seç.
3. Alış ve teslim saatini seç.
4. Fiyat dökümünü kontrol et.
5. Özet ekranına geç.

Takvim kuralları:

- Geçmiş gün seçilemez.
- En fazla bir yıl sonrası seçilir.
- Saatler 08:00–20:00 arası, 30 dakikalık dilimlerdir.
- Dolu gün ve dolu saat seçilemez; nedeni ekranda yazar.
- Teslim, alıştan sonra olmalıdır.

Özet ekranında:

- **Gel al**: aracı teslim noktasından alırsın.
- **Ayağına gelsin**: adres yazarsın; teslim ücreti eklenir. Adres mahalle ve sokakla birlikte en az 10 karakter olmalıdır.
- Ek paket seçebilirsin.
- Varsa kupon kodunu uygulayabilirsin.
- Kiralama koşulları ve ön bilgilendirmeyi onaylaman gerekir.

Kiralama, ehliyet geçerli değilse durur. Ekranda profilinden belge göndermen istenir.

Ödeme öncesi e-postana 6 haneli kod gider. Kodu onaylayınca rezervasyon oluşur ve ödeme formu açılır.

---

## 10. Ödeme

Ödeme iyzico formu ile yapılır. Kart numarası DrivePulse veritabanına yazılmaz.

1. Doğrulama kodunu onayla.
2. Açılan ödeme formunu tamamla.
3. Başarılıysa onay ekranında PNR görünür.

Ödeme yarıda kalırsa **Ödeme tamamlanamadı** ekranı açılır. Kartından çekim olmadıysa tarih seçip yeniden dene.

iyzico anahtarları yoksa form açılmaz. `.env` dosyasına sandbox anahtarlarını ekle.

Onay ekranındaki PNR'yi sakla. Rezervasyonlarım listesinde de görünür.

---

## 11. Rezervasyonlarım

Hesap → **Rezervasyonlarım**. Üç sekme vardır: **Aktif**, **Geçmiş**, **İptal**.

Kartta araç, tarih, tutar, teslim şekli ve PNR durur.

| Durum | Ne yapabilirsin |
| --- | --- |
| Henüz başlamadı | İptal et, teslim tutanağı, yol yardım |
| Kiralamadasın | AI Arıza Tercümanı, teslim tutanağı, yol yardım |
| Süre doldu / tamamlandı | Teslim tutanağı, iletişim |
| İptal | Yalnız kayıt görünür |

Aktif kiralamada **Bu araç için AI Arıza Tercümanını başlat** kısayolu vardır. Marka, model ve lastik basıncı otomatik taşınır.

### 11.1 İptal

Yalnız henüz başlamamış kiralama iptal edilir. **Rezervasyonu iptal et** → **İptali onayla**.

Koşul metni: alıştan 24 saat öncesine kadar ücretsiz iptal. Daha geç iptalde 1 günlük ücret kesilir.

### 11.2 Teslim tutanağı

Alış veya iade seç. En fazla 3 fotoğraf ve kısa not ekle. Mevcut çizik ve hasarları çek. Fotoğraflar rezervasyona bağlanır.

### 11.3 Yol yardım

Kaza veya arıza seç. İstersen not ve konum ekle. **Yol yardımını ara** `0850 455 12 12` hattını açar. Arama için konum gerekmez.

---

## 12. AI Arıza Tercümanı

Ana sayfadaki mercan düğme veya aktif rezervasyon kısayolu ile açılır. Giriş gerekir.

Tercüman, süren bir kiralamanın lastik basıncına göre konuşur. Aktif kiralama yoksa rezervasyonlarına yönlendirilirsin.

### 12.1 Gösterge ışığı

1. **Işık** modunu seç.
2. Gösterge panelini kadraja al veya galeriden seç.
3. Fotoğraf uygulamada küçültülür (en fazla 1024 piksel genişlik, yüzde 80 JPEG).
4. Sonuç gelene kadar iskelet görünür. İstersen **İsteği iptal et**.

### 12.2 Motor sesi

1. **Ses** modunu seç.
2. 10–15 saniye kayıt al.
3. Kayıt boyutu kontrol edilir; büyük dosya gönderilmez.

### 12.3 Sonuç kartları

Sonuç üç karttır, sade Türkçe ile yazılır:

1. **Aciliyet**
   - Yeşil: güvenli, sürüşe devam edebilirsin; ilk uygun anda kontrol ettir.
   - Sarı: dikkat, bugün içinde ilgilen.
   - Kırmızı: hemen dur, aracı güvenli yere çek.
2. **Ne anlama geldiği**
3. **Hemen ne yapılması gerektiği**

Ardından **En Yakın Çözüm Noktasını Bul** ve **Raporu destek ekibine ilet** kullanılabilir.

Teşhisler **Teşhis geçmişi** ekranında saklanır. Kayıt için ödenmiş, sana ait ve süren bir kiralama gerekir.

Gemini anahtarı yoksa teşhis alınamaz. Anahtarı `.env` içine `GEMINI_API_KEY` olarak ekle, yerel API'yi yeniden başlat.

---

## 13. Yakındaki çözüm noktası

Teşhis sonucundan **En Yakın Çözüm Noktasını Bul** de.

1. Konum izni iste.
2. Uygulama lastik, yakıt veya servis ihtiyacına göre yakındaki noktayı listeler.
3. Bir yer seç.
4. **Yol Tarifi Başlat** harita uygulamasını açar.

Lastik uyarısında metin, aracın önerilen PSI değerini de söyler. Konum izni yoksa ayarlardan izin vermen istenir.

---

## 14. Destek, SSS ve yasal metinler

**İletişim ve SSS** ekranında:

- Sık sorulan soruları açıp kapatırsın.
- Giriş yaptıysan soru yazarsın. Sık gelenler yönetici tarafından SSS'ye eklenir.
- Yol yardım hattını ararsın.
- Son teşhis raporunu destek ekibine iletirsin.

Yasal metinler hesap panelindeki **Ayarlar ve yasal metinler** altındadır:

- KVKK Aydınlatma Metni
- Açık Rıza Metni
- Üyelik ve Kullanım Sözleşmesi
- Kiralama Koşulları ve Mesafeli Satış / Ön Bilgilendirme Sözleşmesi

KVKK başvurusu İletişim ekranından yazılır. Yol yardım hattı acil destek içindir.

---

## 15. Profil, güvenlik ve hesap silme

### 15.1 Profil

Profil kaydı ehliyet incelemesini başlatır. Belge numarası, tarih veya kimlik değişirse KPS durumu yeniden beklemeye alınır.

### 15.2 Güvenlik ve oturumlar

Hesap → **Güvenlik ve oturumlar**:

- Açık oturumları görürsün.
- Kullanmadığın oturumu kapatırsın.
- Hesabı silmek için e-posta veya SMS kodu istersin, kodu yazıp silmeyi onaylarsın.

Hesap silme geri alınamaz.

---

## 16. Araç sahibi paneli

Hesap → **Araçlarını kiraya ver**.

### 16.1 Tek araç ekle

**Araç ekle** ile form açılır:

- Marka, model, yıl (2015–2030)
- Kategori, günlük ücret, yakıt, vites
- Lastik basıncı (28–50 PSI)
- Motor, beygir, koltuk, bagaj
- Elektrikli ise menzil; diğerlerinde tüketim
- En az 1, en fazla 3 fotoğraf

Gönderince ilan **Onay bekliyor** olur. Yönetici onaylayınca vitrinde görünür.

### 16.2 Toplu ekleme

**Toplu araç ekle** ekranına CSV yapıştır. En fazla 15 satır. Örnek başlık:

```text
marka;model;yil;kategori;gunluk_ucret;yakit;vites;lastik_psi;motor;beygir;tuketim;menzil;koltuk;bagaj
```

Her satıra fotoğraf eklemeden ilan tamamlanmaz.

### 16.3 İlan durumları

| Durum | Anlamı |
| --- | --- |
| Onay bekliyor | Yönetici inceliyor |
| Yayında | Müşteri listesinde |
| Yayından alındı | Kapalı; yeniden açınca tekrar onaya gider |
| Reddedildi | Notu oku, düzelt, yeniden gönder |

---

## 17. Yönetim paneli

Personel veya süper yönetici hesabıyla giriş yap. Ana sayfadaki kalkan veya hesap panelindeki **Yönetim** ile aç.

Yönetim yolu `.env` içindeki `EXPO_PUBLIC_ADMIN_PATH` değeridir. Örnek: `http://localhost:8081/<senin-yonetim-yolun>`.

### 17.1 Personel

- Ehliyet kayıtlarını görüntüler
- Rezervasyonları izler

### 17.2 Süper yönetici

| Bölüm | İş |
| --- | --- |
| Filo | Araç ekle, güncelle, listeden kaldır |
| İlan onayı | Sahip ilanını yayına al veya reddet |
| Ehliyet onayı | Belgeyi incele, KPS çalıştır, geçerli say veya eksik bilgiye al |
| Destek kutusu | Talebi yanıtla ve kapat |
| Sık sorulanlar | Gelen soruları SSS'ye ekle |
| Kullanıcılar | Profil ve ehliyet durumunu gör |
| Rezervasyonlar | Kiralamaları izle, tamamla veya iptal et |
| İşlem kayıtları | Fiyat, iptal, durum ve ehliyet değişikliklerini izle |

Ehliyet onayında fotoğraf yoksa **Geçerli say** kapalıdır. KPS sonucu `VERIFIED` olmadan geçerli sayılamaz.

---

## 18. Kiralama kuralları ve ücretler

- Süre yukarı yuvarlanarak tam güne faturalanır.
- Sigorta, araç bedelinin yüzde 10'udur ve indirime girmez.
- 7 gün ve üzerinde araç bedeline yüzde 15 haftalık indirim uygulanır.
- Günlük 250 km dahildir. Üzeri her kilometre 12 TL'dir.
- Depozito kartta provizyon olarak tutulur. Hasarsız iadede çözülür.

Depozito tutarları:

| Kategori | Depozito |
| --- | --- |
| Ekonomik | 5.000 TL |
| SUV | 8.000 TL |
| Elektrikli | 10.000 TL |
| Lüks | 15.000 TL |

Ek paketler:

| Paket | Ücret |
| --- | --- |
| Tam Kasko Güvencesi | 220 TL / gün |
| Ek Sürücü | 150 TL / gün |
| Mini Hasar Sigortası | 90 TL / gün |
| Bebek Koltuğu | 180 TL (bir kez) |
| Kar Zinciri | 120 TL (bir kez) |
| Adrese teslim | 450 TL |

Örnek kuponlar (yerel veri):

| Kod | Etki |
| --- | --- |
| `YAZ2026` | Araç bedeline yüzde 10 |
| `HOSGELDIN` | 500 TL |
| `BITTI` | Süresi dolmuş deneme kodu |

---

## 19. Sık karşılaşılan durumlar

### Araç listesi gelmiyor

`npm run db:local` çalışıyor olsun. Uygulama `127.0.0.1:54321` kapısına gider. Kapı kapalıysa ekranda bağlantı uyarısı çıkar. Kapıyı açıp **Yeniden dene**.

### Giriş kodu e-postada yok

Yerel geliştirmede kod e-postaya düşmez. `.local/otp-inbox.json` dosyasına bak. Kod 5 dakikada dolar.

### Oturum kapandı

Yeniden giriş yap. Web'de oturum tarayıcı sekmesine bağlıdır.

### Kiralama ehliyet istiyor

Profil ve kimlik belgelerini tamamla. Yönetici **Ehliyet geçerli** yapana kadar ödeme açılmaz.

### AI teşhis alınamadı

Aktif ve ödenmiş kiralama olsun. Gemini anahtarı tanımlı olsun. Fotoğraf net olsun. Ses kaydı 10–15 saniye olsun.

### Ödeme formu açılmadı

iyzico sandbox anahtarlarını `.env` dosyasına ekle ve API kapısını yeniden başlat.

### Yönetim paneli bulunamadı

`/admin` kapalıdır. `.env` içindeki `EXPO_PUBLIC_ADMIN_PATH` değerini kullan. Hesabın personel veya süper yönetici olmalıdır.

### Harita veya konum çalışmıyor

Konum iznini aç. Sunucu tarafında `GOOGLE_MAPS_API_KEY` tanımlı olsun. Native harita için ayrıca SDK anahtarı gerekir.

---

## 20. Geliştirici komutları

| Komut | Ne yapar |
| --- | --- |
| `npm run db:local` | Yerel Postgres, PostgREST ve API kapısını başlatır |
| `npm run web` | Web uygulamasını açar |
| `npm start` | Expo geliştirme sunucusunu açar |
| `npm run typecheck` | TypeScript kontrolü |
| `npm run db:verify` | Faz 2 veritabanı doğrulaması |
| `npm run auth:verify` | Kimlik doğrulama testleri |
| `npm run catalog:verify` | Katalog testleri |
| `npm run detail:verify` | Araç detay testleri |
| `npm run schedule:verify` | Tarih ve fiyat testleri |
| `npm run checkout:verify` | Rezervasyon testleri |
| `npm run account:verify` | Hesap ve ehliyet testleri |
| `npm run vision:verify` | Görüntü teşhis testleri |
| `npm run audio:verify` | Ses teşhis testleri |
| `npm run places:verify` | Konum yönlendirme testleri |
| `npm run release:verify` | Yayın hazırlık testleri |

Doğrulama komutları yerel veritabanı ayaktayken çalışır.

Önizleme paketi için `eas.json` içinde `preview` profili vardır. Bulut APK / IPA için Expo oturumu gerekir.

---

## 21. Klasör yapısı

```text
app/                 Expo Router ekranları
src/features/        İş kuralları ve ekran bileşenleri
src/components/ui/   Ortak arayüz parçaları
src/services/        API istemcisi ve tipler
scripts/             Yerel veritabanı, kapı ve doğrulama
supabase/migrations/ Şema, RLS ve tohum veri
supabase/functions/  Edge Function kaynakları
docs/                Faz notları ve bu kılavuz
.local/              Yerel veri (Git'e eklenmez)
.env                 Gizli ortam değerleri (Git'e eklenmez)
```

---

## 22. Güvenlik notları

- `.env`, `.local/` ve anahtar içeren dosyaları GitHub'a yükleme.
- İstemci yalnız anon anahtarı okur.
- Gemini, harita ve iyzico sırları sunucuda kalır.
- `profiles`, `bookings`, `favorites` ve `ai_diagnostics` satırları kullanıcıya kilitlidir.
- Kimlik fotoğrafları korumalı uç üzerinden okunur.
- Kart numarası kaydedilmez.
- Form, fotoğraf ve ses gönderilmeden önce biçim ve boyut kontrolünden geçer.
- Yönetim yolu tahmin edilmesi zor tutulur.

Bu kılavuzdaki örnek kuponlar ve yerel adresler geliştirme içindir. Canlıya alırken anahtarları, yönetim yolunu ve KPS / iyzico ayarlarını kendi ortamına göre güncelle.
