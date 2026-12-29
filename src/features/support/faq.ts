export type FaqTopic = "rental" | "insurance" | "translator";

export type FaqItem = {
  id: string;
  topic: FaqTopic;
  question: string;
  answer: string;
};

export const FAQ_TOPICS: { id: FaqTopic; title: string }[] = [
  { id: "rental", title: "Kiralama" },
  { id: "insurance", title: "Sigorta" },
  { id: "translator", title: "AI Tercüman" },
];

export const FAQ: FaqItem[] = [
  {
    id: "rental-how",
    topic: "rental",
    question: "Aracı nasıl kiralarım?",
    answer:
      "Filodan aracı seç, tarih ve saati belirle, ödeme adımını onayla. Onay ekranında PNR kodun görünür. Bu kod rezervasyonu takip eder.",
  },
  {
    id: "rental-closed",
    topic: "rental",
    question: "Neden bazı günler seçilmiyor?",
    answer:
      "O gün araç başka bir kiralamada ya da tarih geçmiş. Takvimde nedeni yazar. Dolu ve geçmiş günler seçilemez.",
  },
  {
    id: "rental-cancel",
    topic: "rental",
    question: "Kiralamayı nasıl iptal ederim?",
    answer:
      "Henüz başlamamış aktif kiralamayı Rezervasyonlarım ekranından iptal edebilirsin. Başlamış bir kiralama bu ekrandan kapanmaz.",
  },
  {
    id: "insurance-coverage",
    topic: "insurance",
    question: "Tam kasko ne işe yarar?",
    answer:
      "Hasar muafiyeti o kiralama için kalkar. Paketi ödeme adımında, kiraladığın gün sayısına göre eklersin. Zorunlu değildir.",
  },
  {
    id: "insurance-extras",
    topic: "insurance",
    question: "Ek sürücü ve bebek koltuğu nasıl eklenir?",
    answer:
      "İkisini de ödeme adımında seçersin. Ek sürücü sözleşmeye yazılır. Bebek koltuğu alışta verilir, teslimde geri alınır.",
  },
  {
    id: "insurance-skip",
    topic: "insurance",
    question: "Kaskosuz kiralarsam ne olur?",
    answer:
      "Paketi seçmezsen kiralama yine tamamlanır. Hasar muafiyeti kalkmaz. Kararsızsan yol yardım hattı paketi anlatır.",
  },
  {
    id: "translator-open",
    topic: "translator",
    question: "AI Arıza Tercümanını nasıl açarım?",
    answer:
      "Ana sayfadaki AI Arıza Tercümanı düğmesine bir kez bas. Aktif kiralamandaki araç, marka, model ve lastik basıncı kendiliğinden gider.",
  },
  {
    id: "translator-media",
    topic: "translator",
    question: "Fotoğraf ve ses ne işe yarar?",
    answer:
      "Gösterge ışığını çekebilir ya da motor sesini kaydedebilirsin. Sonuç üç karttır: aciliyet, ne anlama geldiği ve hemen ne yapman gerektiği. Fotoğraf gönderilmeden küçültülür. Yanıtı beklerken isteği iptal edebilirsin.",
  },
  {
    id: "translator-map",
    topic: "translator",
    question: "En yakın çözümü nasıl bulurum?",
    answer:
      "Teşhisten sonra En Yakın Çözüm Noktasını Bul dendiğinde harita açılır. Mesafe ve açık olan yerler listelenir. Yol Tarifi Başlat, telefonunun harita uygulamasına rotayı verir.",
  },
];

export function faqByTopic(topic: FaqTopic): FaqItem[] {
  return FAQ.filter((item) => item.topic === topic);
}
