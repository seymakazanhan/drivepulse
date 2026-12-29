# DrivePulse

DrivePulse, araç kiralama ile yolculuk sırasındaki arıza anını aynı uygulamada toplayan bir mobil / web projesidir. Kullanıcı filodan araç seçer, ehliyet onayından sonra rezervasyon yapar; aktif kiralamada gösterge ışığını veya motor sesini AI Arıza Tercümanı ile yorumlatır.

Ayrıntılı kullanım için:
- **[Kullanma Kılavuzu (PDF)](docs/KULLANMA_KILAVUZU.pdf)**
- [Kullanma Kılavuzu (Markdown)](docs/KULLANMA_KILAVUZU.md)
- [Proje makalesi](drivepulse_proje_makalesi.md)

## Özellikler

- Araç vitrini, arama, kategori ve tarih filtresi
- Ehliyet / kimlik yükleme ve yönetici onayı
- Tarih seçimi, ek paket, kupon ve iyzico ödeme formu
- Rezervasyon takibi, iptal, teslim tutanağı ve yol yardımı
- AI Arıza Tercümanı: ikaz ışığı ve motor sesi
- Konuma göre en yakın benzinlik, lastikçi veya servis
- Araç sahibi ilanı ve yönetim paneli

## Hızlı başlangıç

Gereksinim: Node.js 22+ ve npm.

```bash
npm install
```

`.env.example` dosyasını `.env` olarak kopyala. Yerel API için ayrı terminalde:

```bash
npm run db:local
```

`READY yerel veritabanı ayakta.` yazısını görünce ikinci terminalde:

```bash
npm run web
```

Uygulama: [http://localhost:8081](http://localhost:8081)

Yerel giriş kodu e-postaya gitmez; `.local/otp-inbox.json` dosyasına yazılır. Bu klasör ve `.env` Git'e eklenmez.

## Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm run db:local` | Yerel veritabanı ve API kapısı |
| `npm run web` | Web uygulaması |
| `npm start` | Expo geliştirme sunucusu |
| `npm run typecheck` | TypeScript kontrolü |

Diğer doğrulama komutları ve ekran ekran kullanım [PDF kılavuzda](docs/KULLANMA_KILAVUZU.pdf) yer alır.

## Güvenlik

- Gemini, harita ve iyzico anahtarları istemci koduna yazılmaz.
- İstemci yalnız `.env` içindeki anon anahtarı okur.
- Kullanıcı verisi RLS ile kendi satırına kilitlenir.
- Kart numarası veritabanına kaydedilmez.

## Lisans ve görseller

Filo fotoğraflarının bir kısmı Wikimedia Commons kaynaklıdır. Kaynak, araç detayında belirtilir.
