# Faz 7: Rezervasyon Oluşturma Akışı ve Güvenli Ödeme Simülasyonu

**Faz Amacı:** Kullanıcının kiralama özetini onaylayıp güvenli bir ödeme adımıyla rezervasyonunu tamamlamasını sağlamak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 7.1: Rezervasyon Özet ve Ek Hizmetler Ekranı**
  - Seçilen araç, alış/teslim tarihleri ve sürücü bilgilerinin tek ekranda özetlenmesi.
  - İsteğe bağlı ek paketlerin (Tam Kasko Güvencesi, Ek Sürücü, Bebek Koltuğu) toplam fiyata anlık eklenmesi.
- [x] **Görev 7.2: İnteraktif Kredi Kartı ve Ödeme Formu**
  - Kart numarası girildikçe üst kısımda anlık güncellenen 3D/cam efektli sanal kredi kartı önizlemesi.
  - Kart numarası (Luhn algoritması format kontrolü), son kullanma tarihi ve CVV için `Zod` doğrulaması. *(Güvenlik kuralı gereği gerçek kart verisi veritabanında saklanmaz, yalnızca simülasyon onayı alınır).*
- [x] **Görev 7.3: Atomik Rezervasyon Kaydı ve Onay Ekranı**
  - Ödeme onaylandığında `bookings` tablosuna `active` durumunda kayıt oluşturulması.
  - Başarılı işlem sonrası animasyonlu onay ekranı ve rezervasyon referans kodunun (PNR) üretilmesi.

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
Kullanıcı ödeme formunu doldurup onayladığında veritabanında yeni rezervasyon oluşmalı ve kullanıcı ana sayfaya veya rezervasyonlarım ekranına yönlendirilmelidir.