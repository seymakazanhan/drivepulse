# Faz 3: Kullanıcı Kimlik Doğrulama (Kayıt, Giriş, Oturum Yönetimi)

**Faz Amacı:** Kullanıcıların DrivePulse ekosistemine güvenli, hızlı ve modern bir arayüzle kayıt olmalarını, giriş yapmalarını ve oturumlarının kalıcı olmasını sağlamak.

### 📋 Yapılacaklar Listesi (TODO)

- [x] **Görev 3.1: Form Doğrulama (Validation) Şemaları**
  - `Zod` kütüphanesi ile e-posta formatı, güçlü şifre kuralları ve telefon numarası doğrulama şemalarının yazılması.
- [x] **Görev 3.2: Premium Giriş (Login) Ekranı**
  - Koyu temalı, otomotiv silüetli arka plana sahip şık giriş arayüzünün tasarlanması.
  - Hata mesajlarının kullanıcı dostu gösterimi ve yükleniyor (loading) durumu.
- [x] **Görev 3.3: Kayıt Ol (Register) ve Profil Tetikleyicisi**
  - Yeni kullanıcı kayıt olduğunda Supabase Auth üzerinden hesabın açılması ve otomatik olarak `profiles` tablosuna kullanıcı kaydının oluşturulması (PostgreSQL Trigger).
- [x] **Görev 3.4: Oturum Yönetimi ve Korumalı Rotalar (Auth Guard)**
  - `Zustand` ile oturum durumunun (`session`, `user`) global olarak yönetilmesi.
  - Giriş yapmamış kullanıcının rezervasyon veya AI Arıza Tercümanı gibi ekranlara geçmeden önce yönlendirilmesi.

### ✅ Faz Tamamlanma Kriteri (Definition of Done)
Yeni bir kullanıcı kayıt olabilmeli, çıkış yapabilmeli, tekrar giriş yapabilmeli ve uygulamayı kapatıp açtığında oturumu açık kalmalıdır.