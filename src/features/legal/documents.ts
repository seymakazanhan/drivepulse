export const LEGAL_VERSION = "2026-12-28.5";

export const LEGAL_SLUGS = ["kvkk", "acik-riza", "uyelik", "kiralama"] as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[number];

export type LegalSection = {
  heading: string;
  paragraphs: string[];
};

export type LegalDocument = {
  slug: LegalSlug;
  documentId: "kvkk_notice" | "explicit_consent" | "membership" | "rental_terms";
  title: string;
  summary: string;
  sections: LegalSection[];
};

export const LEGAL_DOCUMENTS: LegalDocument[] = [
  {
    slug: "kvkk",
    documentId: "kvkk_notice",
    title: "KVKK Aydınlatma Metni",
    summary: "Kişisel verilerinin hangi amaçla işlendiğini burada okursun.",
    sections: [
      {
        heading: "1. Dayanak ve kapsam",
        paragraphs: [
          "Bu aydınlatma metni, 6698 sayılı Kişisel Verilerin Korunması Kanunu’nun 10. maddesi ile Aydınlatma Yükümlülüğünün Yerine Getirilmesinde Uyulacak Usul ve Esaslar Hakkında Tebliğ uyarınca hazırlanmıştır.",
          "Anayasa’nın 20. maddesi özel hayatın gizliliğini ve kişisel verilerin korunmasını güvence altına alır. DrivePulse, araç kiralama hizmetinde bu güvenceye uygun hareket eder.",
          "Metin; üyelik, ehliyet ve kimlik kontrolü, rezervasyon, ödeme, teslim, yol yardımı, destek ve AI Arıza Tercümanı süreçlerinde işlenen kişisel verileri kapsar.",
        ],
      },
      {
        heading: "2. Veri sorumlusunun kimliği",
        paragraphs: [
          "Veri sorumlusu, DrivePulse araç kiralama uygulamasını işleten gerçek veya tüzel kişidir. Ticaret unvanı, MERSİS numarası, vergi kimlik numarası, açık adres ve KEP adresi, işletmecinin resmi kayıtlarıyla bu metne işlenir.",
          "KVKK başvuruları uygulama içindeki İletişim ekranından yazılı olarak iletilebilir. Yol yardım hattı 0850 455 12 12 acil destek içindir; KVKK başvuru kanalı değildir.",
        ],
      },
      {
        heading: "3. İşlenen kişisel veriler",
        paragraphs: [
          "Kimlik ve iletişim: ad soyad, e-posta adresi, telefon numarası, T.C. kimlik numarası.",
          "Sürücü belgesi ve kimlik belgesi: ehliyet seri numarası, geçerlilik tarihi, ehliyet ön ve arka yüz fotoğrafı, kimlik fotoğrafı, belge inceleme ve doğrulama sonucu.",
          "Müşteri işlem: rezervasyon kodu, seçilen araç, alış ve teslim zamanı, gel-al veya adrese teslim tercihi, teslim adresi, ek paketler, kupon, ücret, iptal ve kiralama durumu.",
          "Ödeme işlem: ödeme durumu, iyzico işlem belirteci, tahsil edilen tutar ve ödeme sonuç kaydı. Kart numarası, son kullanma tarihi ve CVV DrivePulse tarafından alınmaz ve saklanmaz.",
          "Finans: kiralama bedeli, depozito bilgisi ve faturalamaya esas işlem kayıtları. Kart verisi ödeme kuruluşu iyzico’nun formunda işlenir.",
          "Görsel ve işitsel kayıt: ehliyet ve kimlik fotoğrafları, teslim ve iade fotoğrafları, AI Arıza Tercümanı için gönderilen gösterge fotoğrafı ve motor sesi kaydı.",
          "Konum: yol yardımı veya en yakın hizmet noktası istendiğinde ve ilgili kişi paylaşmayı seçtiğinde enlem ve boylam.",
          "İşlem güvenliği: oturum kaydı, cihaz veya tarayıcı bilgisi, IP adresi, işlem zamanı, hız sınırı ve denetim kaydı.",
          "Hukuki işlem ve uyum: KVKK aydınlatma ve sözleşme onayının tarihi, saati, metin sürümü ve onay bağlamı.",
          "Destek ve talep: destek notu, SSS sorusu, arıza veya kaza bildirimi. Kaza bildiriminde sağlık bilgisi yer alırsa bu veri özel nitelikli kişisel veri sayılır.",
          "Acil durum kişisi: ilgili kişinin bildirdiği yakının adı ve telefonu.",
        ],
      },
      {
        heading: "4. Toplama yöntemi",
        paragraphs: [
          "Veriler; kayıt ve profil formları, ehliyet ve kimlik yükleme ekranı, rezervasyon ve ödeme adımı, teslim tutanağı, destek ve yol yardım ekranı, AI Arıza Tercümanı ve uygulama oturumu üzerinden elektronik ortamda toplanır.",
          "Ehliyet doğrulaması için T.C. kimlik numarası ve belge bilgisi, işletmecinin KPS / NVİ kontrol sürecine iletilebilir. Bu sürümde kontrol biçim ve eşleşme testi olarak da çalışabilir.",
          "Ödeme sırasında kart bilgisi doğrudan iyzico Checkout Form’a girilir. DrivePulse yalnızca ödeme sonucunu ve rezervasyonla eşleşen tutarı alır.",
        ],
      },
      {
        heading: "5. İşleme amaçları",
        paragraphs: [
          "Üyelik hesabını açmak, kimliği doğrulamak, iletişimi sağlamak ve hesabı güvenli tutmak.",
          "Sürücünün kiralamaya uygun ehliyete sahip olup olmadığını kontrol etmek ve yönetici incelemesini yürütmek.",
          "Rezervasyonu kurmak, aracı ayırmak, teslim ve iadeyi belgelemek, ücreti tahsil etmek ve iptali yönetmek.",
          "Ödemeyi iyzico üzerinden başlatmak, sonucu doğrulamak ve başarılı ödemeyi rezervasyonla eşleştirmek.",
          "Yol yardımı, kaza veya arıza kaydı, destek talebi ve teşhis raporunu yanıtlamak.",
          "AI Arıza Tercümanı ile gösterge fotoğrafını veya motor sesini işleyerek sade dilde yönlendirme üretmek. Fotoğraf gönderilmeden önce cihazda küçültülür.",
          "Dolandırıcılık, yetkisiz erişim ve kötüye kullanımı önlemek; işlem güvenliğini sağlamak.",
          "Kanuni saklama, uyuşmazlık, denetim ve yetkili kurum taleplerini karşılamak.",
          "Açık rıza verilmişse kampanya ve hizmet duyurusu göndermek. Pazarlama, kiralama hizmetinin şartı değildir.",
        ],
      },
      {
        heading: "6. Hukuki sebepler",
        paragraphs: [
          "Kanun’un 5. maddesi uyarınca veriler; sözleşmenin kurulması veya ifası, veri sorumlusunun hukuki yükümlülüğü, bir hakkın tesisi, kullanılması veya korunması ve ilgili kişinin temel hak ve özgürlüklerine zarar vermemek kaydıyla meşru menfaat sebeplerine dayanılarak işlenebilir.",
          "Açık rıza yalnızca kanunda öngörülen hallerde ve pazarlama iletisi gibi ayrı tercih gereken işlemlerde istenir. Açık rıza kutusu önceden işaretli gelmez.",
          "Özel nitelikli kişisel veri işlenmesi gerekirse Kanun’un 6. maddesindeki şartlar uygulanır. Kaza bildiriminde kişinin veya bir başkasının hayatı ya da beden bütünlüğünün korunması söz konusu olabilir.",
          "Ehliyet ve kimlik belgesi, kiralama sözleşmesinin ifası ve trafik ile kiralama güvenliği için işlenir. Bu belgeler pazarlama amacıyla kullanılmaz.",
        ],
      },
      {
        heading: "7. Aktarım ve alıcı grupları",
        paragraphs: [
          "Kişisel veriler, amaçla sınırlı ve gerekli olduğu ölçüde şu alıcı gruplarına aktarılabilir: barındırma ve veri tabanı hizmeti sağlayıcıları, kimlik doğrulama altyapısı, ödeme kuruluşu iyzico, ehliyet doğrulama hizmeti, harita ve mesafe hizmeti, yapay zekâ teşhis hizmeti, yol yardım ve destek operasyonu.",
          "Yetkili kamu kurum ve kuruluşları ile adli mercilere, kanuni zorunluluk halinde aktarım yapılabilir.",
          "Araç sahibi ilanı söz konusuysa, kiralama ifası için gerekli kimlik ve rezervasyon bilgisi ilgili operasyon birimiyle paylaşılabilir.",
          "Aktarımda veri minimizasyonu uygulanır. Kart numarası, CVV ve ehliyet fotoğrafı pazarlama sağlayıcısına verilmez.",
        ],
      },
      {
        heading: "8. Yurt dışına aktarım",
        paragraphs: [
          "Yapay zekâ teşhisi, harita veya barındırma hizmeti yurt dışında bulunan bir sağlayıcı üzerinden yürürse kişisel veri yurt dışına aktarılmış sayılabilir.",
          "Bu aktarım, Kanun’un 9. maddesindeki yeterlilik kararı, uygun güvenceler veya ilgili kişinin açık rızası gibi hukuka uygun aktarım şartlarından birine dayanır.",
          "Yurt dışı aktarımın alıcı grubu, amacı ve güvencesi değişirse bu metin güncellenir.",
        ],
      },
      {
        heading: "9. Saklama süreleri",
        paragraphs: [
          "Kişisel veriler, işleme amacı için gerekli süre ile ilgili mevzuattaki saklama süreleri boyunca tutulur.",
          "Kiralama sözleşmesi, ödeme ve faturalamaya esas kayıtlar; 6102 sayılı Türk Ticaret Kanunu ve 213 sayılı Vergi Usul Kanunu uyarınca kural olarak on yıl ve beş yıllık süreler dikkate alınarak saklanır.",
          "Onay kayıtları, ispat ve uyuşmazlık süresi boyunca tutulur. Hesap silindiğinde, kanuni saklama zorunluluğu bulunmayan veriler silinir, yok edilir veya anonim hale getirilir.",
          "Ehliyet ve kimlik fotoğrafları, inceleme ve kiralama ilişkisi için gerekli süre sonunda silinir; devam eden uyuşmazlık varsa saklama buna göre uzar.",
          "AI teşhis fotoğrafı ve ses kaydı, teşhisin sunulması ve destek incelemesi için gerekli süreyle sınırlı tutulur.",
        ],
      },
      {
        heading: "10. Veri güvenliği",
        paragraphs: [
          "DrivePulse; yetkisiz erişim, kayıp, değiştirme ve ifşayı önlemek için erişim yetkisi, satır bazlı veri kilidi, şifreli oturum ve işlem kaydı gibi idari ve teknik tedbirleri uygular.",
          "Kart verisi uygulama sunucusuna alınmaz. Ehliyet ve kimlik belgeleri herkese açık adreste tutulmaz.",
          "Kanun’un 12. maddesi uyarınca veri güvenliğine ilişkin yükümlülükler veri sorumlusu tarafından yerine getirilir.",
        ],
      },
      {
        heading: "11. İlgili kişinin hakları",
        paragraphs: [
          "Kanun’un 11. maddesi uyarınca ilgili kişi; kişisel verisinin işlenip işlenmediğini öğrenme, işlenmişse buna ilişkin bilgi talep etme, işleme amacını ve amaca uygun kullanılıp kullanılmadığını öğrenme hakkına sahiptir.",
          "Yurt içinde veya yurt dışında verinin aktarıldığı üçüncü kişileri bilme, eksik veya yanlış işlenmişse düzeltilmesini isteme, Kanun’daki şartlar oluşmuşsa silinmesini veya yok edilmesini isteme hakkı vardır.",
          "Düzeltme, silme veya yok etme işlemlerinin verinin aktarıldığı üçüncü kişilere bildirilmesini isteme, münhasıran otomatik sistemlerle analiz sonucu aleyhe bir sonucun ortaya çıkmasına itiraz etme ve kanuna aykırı işleme nedeniyle zararın giderilmesini talep etme hakkı vardır.",
        ],
      },
      {
        heading: "12. Başvuru usulü",
        paragraphs: [
          "Haklara ilişkin talep, uygulama içindeki İletişim ekranından yazılı olarak iletilebilir. Başvuruda ad soyad, hesap e-postası, talep konusu ve yanıtın iletileceği adres yer almalıdır.",
          "Kimliği doğrulanamayan başvurular işleme alınmayabilir. Başvuru, Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ uyarınca en geç otuz gün içinde sonuçlandırılır.",
          "İşlemin ayrıca bir maliyet gerektirmesi halinde Kurul tarifesindeki ücret istenebilir. Başvuru reddedilir, yanıt yetersiz bulunursa veya süresinde yanıt verilmezse ilgili kişi Kişisel Verileri Koruma Kurulu’na şikâyette bulunabilir.",
        ],
      },
      {
        heading: "13. Güncelleme",
        paragraphs: [
          "Bu metin, işleme faaliyetleri veya mevzuat değiştiğinde güncellenir. Güncel sürüm uygulama içindeki Yasal metinler ekranında yayımlanır.",
          "Sürüm: 2026-12-28.5. Yürürlük tarihi: 28 Aralık 2026.",
        ],
      },
    ],
  },
  {
    slug: "acik-riza",
    documentId: "explicit_consent",
    title: "Açık Rıza Metni",
    summary: "Kampanya ve pazarlama iletisi için isteğe bağlı rıza.",
    sections: [
      {
        heading: "1. Dayanak ve rızanın niteliği",
        paragraphs: [
          "Bu metin, 6698 sayılı Kişisel Verilerin Korunması Kanunu’nun 3. maddesindeki açık rıza tanımı ile 5. maddesi, 6563 sayılı Elektronik Ticaretin Düzenlenmesi Hakkında Kanun ve Ticari İletişim ve Ticari Elektronik İletiler Hakkında Yönetmelik uyarınca hazırlanmıştır.",
          "Anayasa’nın 20. maddesi, kişisel verilerin korunmasını isteme hakkını güvence altına alır. Açık rıza; belirli bir konuya ilişkin, bilgilendirmeye dayanan ve özgür iradeyle açıklanan rızadır.",
          "KVKK Aydınlatma Metni’ni okumak veya üyelik sözleşmesini onaylamak, bu açık rızanın yerine geçmez. Aydınlatma yükümlülüğü ile açık rıza birbirinden ayrıdır.",
        ],
      },
      {
        heading: "2. Veri sorumlusunun kimliği",
        paragraphs: [
          "Veri sorumlusu, DrivePulse araç kiralama uygulamasını işleten gerçek veya tüzel kişidir. Ticaret unvanı, MERSİS numarası, vergi kimlik numarası, açık adres ve KEP adresi, işletmecinin resmi kayıtlarıyla bu metne işlenir.",
          "Açık rızaya ilişkin başvurular uygulama içindeki İletişim ekranından yazılı olarak iletilebilir. Yol yardım hattı 0850 455 12 12 acil destek içindir; rıza geri alma kanalı değildir.",
        ],
      },
      {
        heading: "3. Rızanın konusu",
        paragraphs: [
          "Bu açık rıza, DrivePulse’un kampanya, indirim, kupon, yeni araç, yeni hizmet ve benzeri pazarlama duyurularını sana ticari elektronik ileti olarak gönderebilmesi içindir.",
          "İleti kanalları e-posta, kısa mesaj (SMS) ve uygulama bildirimidir. Rıza, bu kanallardan pazarlama iletisi gönderilmesine ilişkindir.",
          "Rıza belirli bir konuya bağlıdır. Genel, belirsiz veya ileride doğacak her türlü işleme yönelik bir izin değildir.",
        ],
      },
      {
        heading: "4. Rızanın kapsamadığı işlemler",
        paragraphs: [
          "Hesap açma, şifre yenileme, rezervasyon, ödeme sonucu, teslim, iptal, yol yardımı ve destek yanıtı gibi hizmetin ifası için zorunlu bilgilendirmeler bu rızaya bağlı değildir. Bu iletiler sözleşme ve hukuki yükümlülük kapsamında gönderilir.",
          "T.C. kimlik numarası, ehliyet ve kimlik fotoğrafı, ödeme kartı verisi, konum, gösterge fotoğrafı ve motor sesi kaydı pazarlama amacıyla kullanılmaz.",
          "Kaza bildiriminde yer alabilecek sağlık bilgisi gibi özel nitelikli kişisel veriler bu rızanın konusu değildir.",
        ],
      },
      {
        heading: "5. İşlenecek kişisel veriler",
        paragraphs: [
          "Ad soyad, e-posta adresi, telefon numarası ve kampanya tercih kaydı.",
          "Rızanın verildiği veya verilmediği bilgisi, tarih, saat, metin sürümü ve onayın alındığı kayıt bağlamı.",
          "Rıza geri alınırsa geri alma tarihi ve talebin sonucu da ispat için tutulur.",
        ],
      },
      {
        heading: "6. İşleme amaçları",
        paragraphs: [
          "Kampanya, indirim ve hizmet duyurusunu seçilen kanaldan iletmek.",
          "Rızanın varlığını, kapsamını ve geri alınıp alınmadığını ispatlamak.",
          "6563 sayılı Kanun uyarınca ticari elektronik ileti onay ve ret kayıtlarını tutmak.",
        ],
      },
      {
        heading: "7. Hukuki sebep",
        paragraphs: [
          "Pazarlama iletisi, Kanun’un 5. maddesinin birinci fıkrası uyarınca açık rızaya dayanılarak işlenir. Bu işleme, üyelik veya kiralama sözleşmesinin kurulması için zorunlu değildir.",
          "Açık rıza kutusu kayıt ekranında önceden işaretli gelmez. Kutuyu işaretlemeden de hesap açılır, rezervasyon yapılır ve destek alınır.",
          "Rıza vermemen, KVKK Aydınlatma Metni’nde sayılan diğer hukuki sebeplerle yapılan işlemeyi durdurmaz.",
        ],
      },
      {
        heading: "8. Aktarım",
        paragraphs: [
          "Pazarlama iletisi gönderimi için ad, e-posta veya telefon, yalnızca bu amaçla ve gerekli olduğu ölçüde ileti gönderim hizmeti sağlayıcısına aktarılabilir.",
          "Kart numarası, CVV, ehliyet fotoğrafı ve kimlik belgesi pazarlama sağlayıcısına verilmez.",
          "Yetkili kamu kurum ve kuruluşları ile adli mercilere, kanuni zorunluluk halinde aktarım yapılabilir.",
          "İleti gönderim hizmeti yurt dışında bulunursa aktarım, Kanun’un 9. maddesindeki hukuka uygun aktarım şartlarından birine dayanır. Alıcı grubu veya güvence değişirse bu metin güncellenir.",
        ],
      },
      {
        heading: "9. Saklama süresi",
        paragraphs: [
          "Rıza kaydı, rızanın geçerli olduğu süre ile ispat ve uyuşmazlık süresi boyunca tutulur.",
          "Rıza geri alındığında pazarlama iletisi durdurulur. Geri alma kaydı, işlemenin hukuka uygunluğunu göstermek için saklama süresi sonuna kadar tutulabilir.",
          "Hesap silindiğinde, kanuni saklama zorunluluğu bulunmayan pazarlama tercih verisi silinir, yok edilir veya anonim hale getirilir.",
        ],
      },
      {
        heading: "10. Rızanın isteğe bağlı olması",
        paragraphs: [
          "Açık rıza vermek üyelik, kiralama, ödeme, teslim veya destek hizmetinin şartı değildir.",
          "Rıza vermezsen pazarlama iletisi gönderilmez. Hizmet bedeli, araç uygunluğu veya destek sırası bu tercihe göre değişmez.",
          "Rıza, hizmetten yararlanmanın ön şartı olarak istenmez.",
        ],
      },
      {
        heading: "11. Geri alma",
        paragraphs: [
          "Açık rızanı dilediğin zaman, hiçbir gerekçe göstermeden geri alabilirsin. Geri alma, geri almadan önceki işlemenin hukuka uygunluğunu etkilemez.",
          "Geri alma talebini uygulama içindeki İletişim ekranından yazılı olarak iletebilirsin. Başvuruda ad soyad, hesap e-postası ve rızayı geri aldığın belirtilmelidir.",
          "Ticari elektronik ileti gönderildiğinde iletide ret imkânı yer alır. Ret hakkını İleti Yönetim Sistemi üzerinden de kullanabilirsin.",
          "Geri alma talebi, Veri Sorumlusuna Başvuru Usul ve Esasları Hakkında Tebliğ uyarınca en geç otuz gün içinde sonuçlandırılır. Pazarlama iletisi, geri alma kayda geçtikten sonra gönderilmez.",
        ],
      },
      {
        heading: "12. Hakların ve başvuru",
        paragraphs: [
          "Kanun’un 11. maddesi uyarınca kişisel verinin işlenip işlenmediğini öğrenme, işlenmişse bilgi talep etme, amacına uygun kullanılıp kullanılmadığını öğrenme, aktarıldığı üçüncü kişileri bilme, eksik veya yanlışsa düzeltilmesini isteme ve Kanun’daki şartlar oluşmuşsa silinmesini veya yok edilmesini isteme hakkın vardır.",
          "Başvuru, uygulama içindeki İletişim ekranından yazılı olarak yapılır. Kimliği doğrulanamayan başvurular işleme alınmayabilir.",
          "Başvuru reddedilir, yanıt yetersiz bulunursa veya süresinde yanıt verilmezse Kişisel Verileri Koruma Kurulu’na şikâyette bulunabilirsin.",
        ],
      },
      {
        heading: "13. Beyan ve güncelleme",
        paragraphs: [
          "Kayıt ekranındaki isteğe bağlı kutuyu işaretlediğinde, bu metni okuduğunu, kampanya ve pazarlama iletileri için açık rıza verdiğini beyan etmiş olursun.",
          "Bu metin, işleme faaliyeti veya mevzuat değiştiğinde güncellenir. Güncel sürüm uygulama içindeki Yasal metinler ekranında yayımlanır.",
          "Sürüm: 2026-12-28.5. Yürürlük tarihi: 28 Aralık 2026.",
        ],
      },
    ],
  },
  {
    slug: "uyelik",
    documentId: "membership",
    title: "Üyelik ve Kullanım Sözleşmesi",
    summary: "Hesap açma, kullanım kuralları ve sorumluluklar.",
    sections: [
      {
        heading: "1. Dayanak ve kapsam",
        paragraphs: [
          "Bu sözleşme, 6098 sayılı Türk Borçlar Kanunu, 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve elektronik ortamda kurulan sözleşmelere ilişkin yürürlükteki mevzuat uyarınca hazırlanmıştır.",
          "Anayasa’nın 48. maddesi sözleşme hürriyetini, 20. maddesi özel hayatın gizliliğini ve kişisel verilerin korunmasını güvence altına alır. Üyelik ilişkisi bu güvencelere uygun yürütülür.",
          "Sözleşme; hesap açma, uygulamayı kullanma, kimlik ve ehliyet yükleme, araç ilanı verme, destek ve AI Arıza Tercümanı kullanımını kapsar. Araç kiralama, ayrıca onaylanan Kiralama Koşulları ile kurulur.",
        ],
      },
      {
        heading: "2. Taraflar",
        paragraphs: [
          "Hizmet sağlayıcı, DrivePulse araç kiralama uygulamasını işleten gerçek veya tüzel kişidir. Ticaret unvanı, MERSİS numarası, vergi kimlik numarası, açık adres ve KEP adresi, işletmecinin resmi kayıtlarıyla bu metne işlenir.",
          "Üye, kayıt formunu doldurup bu sözleşmeyi onaylayan gerçek kişidir. Başvuru ve bildirimler uygulama içindeki İletişim ekranından yazılı olarak iletilebilir.",
        ],
      },
      {
        heading: "3. Sözleşmenin kurulması",
        paragraphs: [
          "Hesap, kayıt ekranında ad soyad, e-posta, telefon ve şifre verilerek açılır. KVKK Aydınlatma Metni ile bu sözleşme onaylanmadan üyelik kurulmaz.",
          "Onay kutusu işaretlendiğinde üye, metinleri okuduğunu ve sözleşmenin elektronik ortamda kurulduğunu kabul eder. Onayın tarihi, saati ve metin sürümü kayıt altına alınır.",
          "Kampanya iletisi için açık rıza ayrı ve isteğe bağlıdır. Bu rızanın verilmemesi üyeliği engellemez.",
        ],
      },
      {
        heading: "4. Üyelik şartları",
        paragraphs: [
          "Üye, fiil ehliyetine sahip olmalı ve kendi adına hesap açmalıdır. Başkası adına veya yanıltıcı kimlikle hesap açılamaz.",
          "Kiralama için ayrıca geçerli sürücü belgesi ve yürürlükteki trafik mevzuatındaki şartlar aranır. Ehliyeti onaylanmamış üye uygulamayı gezebilir; ödeme adımını tamamlayamaz.",
          "Bir kişi bir üyelik hesabı kullanır. Hesap, üçüncü kişiye kiralanamaz, satılamaz veya ortak kullanıma açılamaz.",
        ],
      },
      {
        heading: "5. Hesap bilgileri ve güvenlik",
        paragraphs: [
          "Üye; doğru ad soyad, e-posta ve Türkiye’de kullanılan 5 ile başlayan telefon numarasını vermekle yükümlüdür. Bilgi değişirse profilinden günceller.",
          "Şifre en az sekiz karakter olur; büyük harf, küçük harf ve rakam içerir. Şifre ve doğrulama kodu kimseyle paylaşılmaz.",
          "Giriş, ödeme ve hesap silme gibi işlemlerde doğrulama kodu istenebilir. Üye, hesabındaki işlemlerden kendi ihmali oranında sorumludur. Yetkisiz kullanımı fark ederse derhal İletişim ekranından bildirir ve açık oturumları kapatır.",
        ],
      },
      {
        heading: "6. Hizmetin kapsamı",
        paragraphs: [
          "DrivePulse; araç kataloğunu inceleme, rezervasyon, teslim seçenekleri, yol yardımı, destek ve AI Arıza Tercümanı hizmetlerini uygulama üzerinden sunar.",
          "Katalogdaki filo araçları ile onaylanmış sahip ilanları kiralanabilir. Dolu gün, geçmiş tarih ve çakışan saat seçilemez.",
          "Hizmet sağlayıcı, bakım, güvenlik veya zorunlu teknik nedenle uygulamaya geçici olarak ara verebilir. Kesinti, mümkün olduğunda önceden duyurulur.",
        ],
      },
      {
        heading: "7. Kimlik ve ehliyet",
        paragraphs: [
          "Kiralama için üye; T.C. kimlik numarası, ehliyet belge bilgisi, ehliyet ön ve arka yüz fotoğrafı ile kimlik fotoğrafını yükler.",
          "Belge, biçim kontrolü ve yönetici incelemesinden geçer. Onaylanmayan, süresi dolmuş veya okunamayan belgeyle ödeme adımı tamamlanmaz.",
          "Üye, yüklediği belgenin kendisine ait, güncel ve yanıltıcı olmadığını kabul eder. Sahte veya başkasına ait belge yüklemek sözleşmeye aykırıdır.",
        ],
      },
      {
        heading: "8. Kiralama ile ilişki",
        paragraphs: [
          "Üyelik, araç kiralama sözleşmesinin kendisi değildir. Rezervasyon ve ödeme, Kiralama Koşulları ile Mesafeli Satış / Ön Bilgilendirme metni ayrıca onaylanarak yapılır.",
          "Üye kendi ilanını kiralayamaz. Ödeme iyzico Checkout Form üzerinden alınır. Kart numarası, son kullanma tarihi ve CVV DrivePulse tarafından saklanmaz.",
          "Kiralama bedeli, iptal, teslim ve cayma kuralları kiralama metninde yer alır. Bu üyelik sözleşmesi o kuralların yerine geçmez.",
        ],
      },
      {
        heading: "9. Araç sahibi ilanı",
        paragraphs: [
          "Üye, kendi aracını tek tek veya toplu listeyle ilan olarak gönderebilir. İlan; yönetici fotoğraf ve bilgi incelemesinden sonra katalogda görünür.",
          "Onay bekleyen, reddedilen veya yayından alınan ilan müşteri listesinde yer almaz. Reddedilen ilan düzeltilerek yeniden gönderilebilir.",
          "İlan sahibi; marka, model, ücret, fotoğraf ve araç durumunun doğru olduğunu kabul eder. Yanıltıcı ilan yayından kaldırılabilir.",
        ],
      },
      {
        heading: "10. AI Arıza Tercümanı",
        paragraphs: [
          "AI Arıza Tercümanı, gösterge fotoğrafı veya motor sesine göre sade dilde yönlendirme üretir. Bu çıktı resmi servis raporu, ekspertiz veya kesin teşhis yerine geçmez.",
          "Can ve mal güvenliğini ilgilendiren durumda üye aracı güvenli yerde durdurur ve 112’yi arar. Tercüman kartı acil yardımın yerine geçmez.",
          "Tercüman, aktif kiralamadaki araç bilgisiyle çalışır. Aktif kiralama yoksa bu özellik kullanılamayabilir.",
        ],
      },
      {
        heading: "11. Kullanım kuralları",
        paragraphs: [
          "Üye uygulamayı hukuka aykırı, yanıltıcı, dolandırıcılık içeren veya başkasının hakkını ihlal eden şekilde kullanamaz.",
          "Sisteme yetkisiz erişmek, başka üyenin hesabını veya belgesini kullanmak, zararlı yazılım göndermek ve hizmeti aksatacak otomatik istek üretmek yasaktır.",
          "Destek, SSS ve ilan alanına hakaret, tehdit, kişisel veri ifşası veya hukuka aykırı içerik yüklenemez.",
        ],
      },
      {
        heading: "12. Fikri haklar",
        paragraphs: [
          "Uygulama yazılımı, tasarım, marka, katalog metni ve DrivePulse’a ait görseller hizmet sağlayıcıya veya lisans verenlerine aittir.",
          "Üye, uygulamayı yalnızca kişisel ve sözleşmeye uygun kullanım için görüntüleyebilir. İzinsiz kopyalama, tersine mühendislik ve ticari yeniden yayın yasaktır.",
          "Üyenin yüklediği ilan fotoğrafı ve belge, ilanın incelenmesi ve kiralama hizmeti için kullanılır. Üye, bu içerikleri yüklemeye yetkili olduğunu kabul eder.",
        ],
      },
      {
        heading: "13. Kişisel veriler",
        paragraphs: [
          "Üyelik kapsamında işlenen kişisel veriler KVKK Aydınlatma Metni’nde açıklanır. Aydınlatma metnini onaylamak, pazarlama için açık rıza vermek anlamına gelmez.",
          "Ehliyet, kimlik, rezervasyon ve destek kayıtları üyelik ve kiralama ilişkisinin yürütülmesi için işlenir.",
        ],
      },
      {
        heading: "14. Askıya alma ve sona erme",
        paragraphs: [
          "Sahte belge, dolandırıcılık, yetkisiz erişim veya sözleşmenin ağır ihlali halinde hesap askıya alınabilir veya kapatılabilir. Mümkün olan hallerde üyeye İletişim ekranı üzerinden bilgi verilir.",
          "Üye, Güvenlik ekranından doğrulama koduyla hesabını silebilir. Silme sonrası profil, yüklenen belgeler ve hesaba bağlı kayıtlar kaldırılır. Kanuni saklama zorunluluğu bulunan kayıtlar ilgili süre boyunca tutulabilir.",
          "Devam eden kiralama, uyuşmazlık veya ödeme incelemesi varsa silme işlemi bu süreçler sonuçlanana kadar sınırlanabilir.",
        ],
      },
      {
        heading: "15. Sorumluluk",
        paragraphs: [
          "Hizmet sağlayıcı, uygulamayı özenle işletir. Mücbir sebep, üyenin kusuru veya üçüncü kişi kaynaklı kesintiden, kusuru bulunmadığı ölçüde sorumlu tutulamaz.",
          "Üye, kendi verdiği yanlış bilgi, paylaştığı şifre veya yüklediği hukuka aykırı içerikten sorumludur.",
          "Tüketicinin 6502 sayılı Kanun’dan doğan emredici hakları saklıdır. Bu sözleşme, tüketici aleyhine haksız şart oluşturacak şekilde yorumlanmaz.",
        ],
      },
      {
        heading: "16. Değişiklik",
        paragraphs: [
          "Hizmet sağlayıcı, mevzuat veya hizmet değişince bu sözleşmeyi güncelleyebilir. Güncel metin Yasal metinler ekranında yayımlanır.",
          "Esaslı değişiklik, yürürlüğe girmeden önce uygulama içinde duyurulur. Üye, değişikliği kabul etmezse hesabını kapatabilir.",
        ],
      },
      {
        heading: "17. Uyuşmazlık",
        paragraphs: [
          "Uyuşmazlıkta önce İletişim ekranından başvuru yapılabilir. Yol yardım hattı 0850 455 12 12 acil destek içindir; sözleşme feshi kanalı değildir.",
          "Tüketici işleminde üye, 6502 sayılı Kanun uyarınca yerleşim yerindeki veya işlemin yapıldığı yerdeki tüketici hakem heyetine veya tüketici mahkemesine başvurabilir.",
          "Tüketici işlemi sayılmayan uyuşmazlıklarda genel yetkili mahkemeler ve icra daireleri görevlidir.",
        ],
      },
      {
        heading: "18. Yürürlük",
        paragraphs: [
          "Bu sözleşme, üyenin kayıt sırasında onay vermesiyle yürürlüğe girer ve hesap silinene veya kapatılana kadar geçerlidir.",
          "Sözleşmenin bir hükmü geçersiz sayılırsa diğer hükümler yürürlükte kalır.",
          "Sürüm: 2026-12-28.5. Yürürlük tarihi: 28 Aralık 2026.",
        ],
      },
    ],
  },
  {
    slug: "kiralama",
    documentId: "rental_terms",
    title: "Kiralama Koşulları ve Mesafeli Satış / Ön Bilgilendirme Sözleşmesi",
    summary: "Rezervasyon, teslim, ücret ve cayma hakkında ön bilgi.",
    sections: [
      {
        heading: "1. Dayanak ve kapsam",
        paragraphs: [
          "Bu metin, 6502 sayılı Tüketicinin Korunması Hakkında Kanun, Mesafeli Sözleşmeler Yönetmeliği, 6098 sayılı Türk Borçlar Kanunu ve 2918 sayılı Karayolları Trafik Kanunu uyarınca hazırlanmıştır.",
          "Anayasa’nın 48. maddesi sözleşme hürriyetini güvence altına alır. Tüketicinin emredici hakları saklıdır. Bu metin, tüketici aleyhine haksız şart oluşturacak şekilde yorumlanmaz.",
          "Metin hem mesafeli kiralama öncesi ön bilgilendirmedir hem de ödeme adımında onaylanan kiralama sözleşmesidir. Üyelik kuralları ayrı sözleşmededir.",
        ],
      },
      {
        heading: "2. Taraflar",
        paragraphs: [
          "Kiraya veren, DrivePulse araç kiralama uygulamasını işleten gerçek veya tüzel kişidir. Ticaret unvanı, MERSİS numarası, vergi kimlik numarası, açık adres ve KEP adresi, işletmecinin resmi kayıtlarıyla bu metne işlenir.",
          "Kiracı, uygulamada hesabı bulunan, ehliyeti yönetici onayından geçmiş ve bu metni ödeme adımında onaylayan kişidir. Başvurular İletişim ekranından yazılı olarak iletilebilir.",
        ],
      },
      {
        heading: "3. Ön bilgilendirme",
        paragraphs: [
          "Kiracı, ödeme yapmadan önce araç, alış ve iade zamanı, teslim şekli, ek paket, kupon, toplam ücret, depozito, kilometre sınırı ve iptal kuralını uygulama ekranında görür.",
          "Seçilen araç, saat, gel-al veya adrese teslim ve ek paketler ödeme özetinde ayrıca yer alır. Özet ile bu metin birlikte ön bilgilendirmeyi oluşturur.",
          "Bu metin ve kiralama koşulları onaylanmadan rezervasyon tamamlanmaz. Onayın tarihi, saati ve metin sürümü kayıt altına alınır.",
        ],
      },
      {
        heading: "4. Sözleşmenin konusu",
        paragraphs: [
          "Sözleşmenin konusu, seçilen aracın belirlenen süre için kiralanması, teslimi ve iadesidir. Araç, katalogda yazan marka, model ve temel özelliklerle sunulur.",
          "Kiracı kendi ilanını kiralayamaz. Dolu gün, geçmiş tarih ve çakışan saat seçilemez.",
          "Ödeme başarılı olmadan kiralama kesinleşmez. Onay sonrası PNR kodu rezervasyonu takip eder.",
        ],
      },
      {
        heading: "5. Ücretin hesaplanması",
        paragraphs: [
          "Kiralama süresi yukarı yuvarlanarak tam güne faturalanır. Araç bedeli, günlük ücret ile faturalanan gün sayısının çarpımıdır.",
          "Sigorta, araç bedelinin yüzde 10’udur ve indirime girmez. Yedi gün ve üzerindeki kiralamada araç bedeline yüzde 15 haftalık indirim uygulanır.",
          "Geçerli kupon, ödeme adımında araç bedeline uygulanır. Süresi dolmuş veya geçersiz kupon indirim sağlamaz.",
          "Ödenecek toplam tutar; araç bedeli, sigorta, seçilen ek paketler, varsa adrese teslim ücreti ve kupon indirimi işlendikten sonra ödeme özetinde gösterilir. Tahsilat bu tutar üzerinden yapılır.",
        ],
      },
      {
        heading: "6. Ödeme",
        paragraphs: [
          "Ödeme, doğrulama kodundan sonra iyzico Checkout Form üzerinden alınır. Kart numarası, son kullanma tarihi ve CVV DrivePulse tarafından alınmaz ve saklanmaz.",
          "Ödeme kuruluşu işlemi onaylamazsa rezervasyon kesinleşmez. Başarısız ödeme sonrası aynı rezervasyon için form yeniden açılabilir.",
          "Fatura veya işlem kaydı, tahsil edilen tutar ve rezervasyon bilgisine göre düzenlenir.",
        ],
      },
      {
        heading: "7. Ek paketler",
        paragraphs: [
          "Tam Kasko Güvencesi günde 220 TL’dir ve hasar muafiyetini o kiralama için kaldırır. Mini Hasar Sigortası günde 90 TL’dir; cam, lastik ve küçük göçük için ek güvence sağlar. İkisi de isteğe bağlıdır.",
          "Ek Sürücü günde 150 TL’dir ve ikinci sürücü sözleşmeye yazılır. Ek sürücünün de geçerli ehliyeti bulunmalıdır.",
          "Bebek Koltuğu bir kez 180 TL, Kar Zinciri bir kez 120 TL’dir. Bu ekipman alışta verilir, iadede geri alınır.",
          "Paket seçilmezse kiralama yine yapılabilir. Tam kasko seçilmezse hasar muafiyeti kalkmaz.",
        ],
      },
      {
        heading: "8. Depozito ve kilometre",
        paragraphs: [
          "Depozito araç kategorisine göre belirlenir ve kiralama koşulları kartında gösterilir. Ekonomik araçta 5.000 TL, SUV araçta 8.000 TL, elektrikli araçta 10.000 TL, lüks araçta 15.000 TL’dir.",
          "Depozito kartta provizyon olarak tutulur. Hasarsız iadede çözülür. Kart numarası kaydedilmez.",
          "Günlük 250 km dahildir. Aşan her kilometre 12 TL olarak hesaplanır.",
        ],
      },
      {
        heading: "9. Sürücü şartları",
        paragraphs: [
          "Kiracının geçerli sürücü belgesi olmalı ve belge yönetici onayından geçmiş olmalıdır. Ehliyeti eksik, incelemede veya süresi dolmuş kişi ödeme adımını tamamlayamaz.",
          "Aracı yalnızca sözleşmede adı bulunan sürücü kullanır. Ek sürücü paketi alınmadıysa aracı üçüncü kişi kullanamaz.",
          "Kiracı, yürürlükteki trafik mevzuatındaki yaş ve ehliyet şartlarını taşıdığını kabul eder.",
        ],
      },
      {
        heading: "10. Teslim ve iade",
        paragraphs: [
          "Gel-al teslimde kiracı aracı seçilen teslim noktasından alır. Noktalar İstanbul Merkez, Sabiha Gökçen, İstanbul Havalimanı ve Ankara Esenboğa’dır.",
          "Adrese teslimde araç, kiracının yazdığı adrese getirilir. Bu hizmetin ücreti 450 TL’dir ve ödeme özetine eklenir. Adres mahalle ve sokakla birlikte yazılmalıdır.",
          "Farklı iade noktası seçilirse araç alış noktasından çıkar. Bu seçim için ek tek yön ücreti alınmaz.",
          "Alış ve iadede mevcut çizik ve hasarlar fotoğraflanabilir. Fotoğraflar rezervasyona bağlanır; kiracı ve operasyon ekibi görebilir.",
        ],
      },
      {
        heading: "11. Kiracının yükümlülükleri",
        paragraphs: [
          "Kiracı aracı trafik kurallarına uygun kullanır. Yakıt ve lastik durumunu teslimdeki gibi korur. Günlük kilometre sınırını aşan kullanımı iade sırasında bildirir.",
          "Araç; yarış, hukuka aykırı taşıma, alkollü veya ehliyetsiz kullanım için kullanılamaz. Araçta tütün ve yasaklı madde kullanımı yasaktır.",
          "Kaza, arıza, çalınma veya üçüncü kişiye zarar halinde kiracı güvenliği sağlar, gerekli ise 112’yi arar ve durumu İletişim ekranından veya yol yardım hattından bildirir.",
          "Bebek koltuğu ve kar zinciri iade edilmezse veya hasarlı dönerse bedeli kiracıdan istenebilir.",
        ],
      },
      {
        heading: "12. Hasar ve güvence",
        paragraphs: [
          "Zorunlu trafik sigortası aracın üzerinde bulunur. Kiralama bedeline eklenen yüzde 10 sigorta, sözleşmedeki temel güvence kalemidir.",
          "Tam kasko seçilmediyse kiracı, kusurundan doğan ve muafiyet kapsamında kalan hasardan sorumludur. Mini hasar paketi seçilmediyse cam, lastik ve küçük göçük ayrıca değerlendirilir.",
          "Hasar, teslim ve iade fotoğrafları, tutanak ve olay bildirimiyle tespit edilir. Kiracı, kendi kusuru bulunmayan hasardan sorumlu tutulmaz.",
        ],
      },
      {
        heading: "13. İptal",
        paragraphs: [
          "Henüz başlamamış kiralama Rezervasyonlarım ekranından iptal edilebilir. İptal edilince o tarih aralığı yeniden boşalır.",
          "Alış saatinden 24 saat öncesine kadar yapılan iptalde tahsil edilen kiralama bedeli iade edilir. Daha geç iptalde bir günlük ücret kesilir, kalan tutar iade edilir.",
          "İade, ödemenin alındığı yönteme yapılır. Süre, ödeme kuruluşunun işlem süresine göre değişebilir.",
          "Başlamış kiralama Rezervasyonlarım ekranından kapanmaz. Bu durumda İletişim ekranından başvuru yapılır.",
        ],
      },
      {
        heading: "14. Cayma hakkı",
        paragraphs: [
          "Mesafeli Sözleşmeler Yönetmeliği uyarınca cayma hakkı kural olarak on dört gündür. Belirli bir tarihte veya dönemde yapılması gereken araç kiralamasında bu hak istisna kapsamındadır.",
          "Kiracı, hizmetin ifasına belirlenen alış zamanında başlanacağını ve tarihli araç kiralamasında genel cayma hakkının uygulanmayabileceğini önceden kabul eder.",
          "Bu istisna, 13. maddedeki iptal hakkını ve ayıplı ifadan doğan tüketici haklarını ortadan kaldırmaz.",
          "Kiraya verenin aracı ayırt edilen nitelikte teslim etmemesi halinde kiracı, 6502 sayılı Kanun’daki seçimlik haklarını kullanabilir.",
        ],
      },
      {
        heading: "15. İfanın başlaması",
        paragraphs: [
          "Sözleşme, ödemenin onaylanması ve PNR kodunun oluşmasıyla kurulur. Aracın kullanımı, seçilen alış saatinde başlar.",
          "Kiracı, ön bilgilendirmeyi okuduğunu, toplam bedeli gördüğünü ve tarihli kiralama nedeniyle cayma istisnası hakkında bilgilendirildiğini ödeme adımındaki onayla kabul eder.",
        ],
      },
      {
        heading: "16. Kişisel veriler",
        paragraphs: [
          "Rezervasyon, ödeme, teslim ve ehliyet verileri KVKK Aydınlatma Metni’nde açıklanan amaç ve sebeplerle işlenir.",
          "Kart verisi ödeme kuruluşunun formunda işlenir. Teslim fotoğrafı ve adres, kiralamanın ifası için kullanılır.",
        ],
      },
      {
        heading: "17. Şikâyet ve uyuşmazlık",
        paragraphs: [
          "Şikâyet ve talepler İletişim ekranından yazılı olarak iletilebilir. Yol yardım hattı 0850 455 12 12 kiralama sırasındaki acil destek içindir.",
          "Tüketici işleminde kiracı, 6502 sayılı Kanun uyarınca yerleşim yerindeki veya işlemin yapıldığı yerdeki tüketici hakem heyetine veya tüketici mahkemesine başvurabilir.",
          "Tüketici işlemi sayılmayan uyuşmazlıklarda genel yetkili mahkemeler ve icra daireleri görevlidir.",
        ],
      },
      {
        heading: "18. Yürürlük",
        paragraphs: [
          "Bu metin, ödeme adımında onaylandığı anda ilgili rezervasyon için yürürlüğe girer. İade veya iptal ile kiralama ilişkisi sona erer; devam eden borç ve hasar talepleri saklı kalır.",
          "Metnin bir hükmü geçersiz sayılırsa diğer hükümler yürürlükte kalır. Güncel sürüm Yasal metinler ekranında yayımlanır.",
          "Sürüm: 2026-12-28.5. Yürürlük tarihi: 28 Aralık 2026.",
        ],
      },
    ],
  },
];

export function isLegalSlug(value: string | null | undefined): value is LegalSlug {
  return LEGAL_SLUGS.includes(value as LegalSlug);
}

export function legalBySlug(slug: string | null | undefined): LegalDocument | null {
  if (!isLegalSlug(slug)) {
    return null;
  }
  return LEGAL_DOCUMENTS.find((item) => item.slug === slug) ?? null;
}

export function legalPath(slug: LegalSlug): `/legal/${LegalSlug}` {
  return `/legal/${slug}`;
}
