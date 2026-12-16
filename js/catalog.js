export const SCHOOL_TYPES = [
  "Anaokulu",
  "İlkokul",
  "Ortaokul",
  "İmam Hatip Ortaokulu",
  "Anadolu Lisesi",
  "Mesleki ve Teknik Anadolu Lisesi",
  "Anadolu İmam Hatip Lisesi",
  "Özel Eğitim",
  "Diğer Kurum"
];

export const BAYRAMPASA_NEIGHBORHOODS = [
  "Altıntepsi",
  "Cevatpaşa",
  "İsmetpaşa",
  "Kartaltepe",
  "Kocatepe",
  "Muratpaşa",
  "Orta",
  "Sağmalcılar",
  "Terazidere",
  "Vatan",
  "Yenidoğan",
  "Yıldırım",
  "Diğer"
];

export const APPROVAL_STATUSES = [
  "Aktif",
  "Onaysız",
  "Üyelikten Çekilme"
];

export const SCHOOL_ROLE_PRESETS = [
  "Öğretmen",
  "Uzman Öğretmen",
  "Başöğretmen",
  "Sınıf Öğretmeni",
  "Branş Öğretmeni",
  "Okul Öncesi Öğretmeni",
  "Özel Eğitim Öğretmeni",
  "Rehber Öğretmen (PDR)",
  "Müdür",
  "Müdür Başyardımcısı",
  "Müdür Yardımcısı",
  "Müdür Vekili",
  "Şef",
  "Memur",
  "VHKİ",
  "Hizmetli",
  "Aşçı",
  "Aşçı Yardımcısı",
  "Diğer"
];

export const UNION_ROLE_PRESETS = [
  "Üye",
  "İşyeri Temsilcisi",
  "İşyeri Temsilci Yardımcısı",
  "İlçe Başkanı",
  "İlçe Temsilcisi",
  "İlçe Yönetim Kurulu Üyesi",
  "Şube Yönetim Kurulu Üyesi",
  "Kadın Komisyonu Başkanı",
  "Kadın Komisyonu",
  "Genç Memur Sen Başkanı",
  "Gençlik Komisyonu",
  "Denetleme Kurulu",
  "Disiplin Kurulu",
  "Üst Kurul Delegesi",
  "Diğer"
];

export const BAYRAMPASA_SCHOOLS_CATALOG = [
  // Anaokulları (4)
  { name: "Bayrampaşa Anaokulu", schoolType: "Anaokulu", neighborhood: "Altıntepsi" },
  { name: "Hacı Halide Canayakın Anaokulu", schoolType: "Anaokulu", neighborhood: "Yıldırım" },
  { name: "Tuna Anaokulu", schoolType: "Anaokulu", neighborhood: "İsmetpaşa" },
  { name: "Bayrampaşa Özel Eğitim Anaokulu", schoolType: "Anaokulu", neighborhood: "Yıldırım" },

  // İlkokullar (22)
  { name: "Ahmet Haşim İlkokulu", schoolType: "İlkokul", neighborhood: "Yenidoğan" },
  { name: "Ali Ülker İlkokulu", schoolType: "İlkokul", neighborhood: "Orta" },
  { name: "Atatürk İlkokulu", schoolType: "İlkokul", neighborhood: "Kocatepe" },
  { name: "Bayrampaşa İlkokulu", schoolType: "İlkokul", neighborhood: "Yıldırım" },
  { name: "Cevatpaşa İlkokulu", schoolType: "İlkokul", neighborhood: "Cevatpaşa" },
  { name: "Fetihtepe İlkokulu", schoolType: "İlkokul", neighborhood: "Muratpaşa" },
  { name: "Hacı İlbey İlkokulu", schoolType: "İlkokul", neighborhood: "Yenidoğan" },
  { name: "Kocatepe İlkokulu", schoolType: "İlkokul", neighborhood: "Kocatepe" },
  { name: "Mustafa Itri İlkokulu", schoolType: "İlkokul", neighborhood: "Muratpaşa" },
  { name: "Nail Reşit İlkokulu", schoolType: "İlkokul", neighborhood: "İsmetpaşa" },
  { name: "Oğuzhan İlkokulu", schoolType: "İlkokul", neighborhood: "Kartaltepe" },
  { name: "Osmangazi İlkokulu", schoolType: "İlkokul", neighborhood: "Kocatepe" },
  { name: "Prof. Muharrem Ergin İlkokulu", schoolType: "İlkokul", neighborhood: "Kartaltepe" },
  { name: "Sancak-Soy İlkokulu", schoolType: "İlkokul", neighborhood: "Kartaltepe" },
  { name: "Şair Baki İlkokulu", schoolType: "İlkokul", neighborhood: "Altıntepsi" },
  { name: "Şair Şinasi İlkokulu", schoolType: "İlkokul", neighborhood: "Yıldırım" },
  { name: "Şakire Sadi Obdan İlkokulu", schoolType: "İlkokul", neighborhood: "Cevatpaşa" },
  { name: "Şehit Kamil Balkan İlkokulu", schoolType: "İlkokul", neighborhood: "Yıldırım" },
  { name: "Tuna İlkokulu", schoolType: "İlkokul", neighborhood: "Yıldırım" },
  { name: "Uluğbey İlkokulu", schoolType: "İlkokul", neighborhood: "Terazidere" },
  { name: "Vatan İlkokulu", schoolType: "İlkokul", neighborhood: "Vatan" },
  { name: "Yahya Kemal İlkokulu", schoolType: "İlkokul", neighborhood: "Altıntepsi" },

  // Ortaokullar (18)
  { name: "Ahmet Haşim Ortaokulu", schoolType: "Ortaokul", neighborhood: "Yenidoğan" },
  { name: "Ali Ülker Ortaokulu", schoolType: "Ortaokul", neighborhood: "Orta" },
  { name: "Atatürk Ortaokulu", schoolType: "Ortaokul", neighborhood: "Kocatepe" },
  { name: "Bayrampaşa Mehmet Akif İnan Ortaokulu", schoolType: "Ortaokul", neighborhood: "Yıldırım" },
  { name: "Cevatpaşa Ortaokulu", schoolType: "Ortaokul", neighborhood: "Cevatpaşa" },
  { name: "Fetihtepe Ortaokulu", schoolType: "Ortaokul", neighborhood: "Muratpaşa" },
  { name: "Hürriyet Ortaokulu", schoolType: "Ortaokul", neighborhood: "Orta" },
  { name: "Mustafa Itri Ortaokulu", schoolType: "Ortaokul", neighborhood: "Muratpaşa" },
  { name: "Nail Reşit Ortaokulu", schoolType: "Ortaokul", neighborhood: "İsmetpaşa" },
  { name: "Nuri Örs Ortaokulu", schoolType: "Ortaokul", neighborhood: "Yıldırım" },
  { name: "Oğuzhan Ortaokulu", schoolType: "Ortaokul", neighborhood: "Kartaltepe" },
  { name: "Prof. Muharrem Ergin Ortaokulu", schoolType: "Ortaokul", neighborhood: "Kartaltepe" },
  { name: "Sancak-Soy Ortaokulu", schoolType: "Ortaokul", neighborhood: "Kartaltepe" },
  { name: "Şair Baki Ortaokulu", schoolType: "Ortaokul", neighborhood: "Altıntepsi" },
  { name: "Şakire Sadi Obdan Ortaokulu", schoolType: "Ortaokul", neighborhood: "Cevatpaşa" },
  { name: "Şehit Kamil Balkan Ortaokulu", schoolType: "Ortaokul", neighborhood: "Yıldırım" },
  { name: "Uluğbey Ortaokulu", schoolType: "Ortaokul", neighborhood: "Terazidere" },
  { name: "Yahya Kemal Ortaokulu", schoolType: "Ortaokul", neighborhood: "Altıntepsi" },

  // İmam Hatip Ortaokulları (3)
  { name: "Hürriyet İmam Hatip Ortaokulu", schoolType: "İmam Hatip Ortaokulu", neighborhood: "Orta" },
  { name: "Mobil İmam Hatip Ortaokulu", schoolType: "İmam Hatip Ortaokulu", neighborhood: "Altıntepsi" },
  { name: "Şehit Ümit Yolcu İmam Hatip Ortaokulu", schoolType: "İmam Hatip Ortaokulu", neighborhood: "Kocatepe" },

  // Anadolu Liseleri (5)
  { name: "Bayrampaşa Anadolu Lisesi", schoolType: "Anadolu Lisesi", neighborhood: "Altıntepsi" },
  { name: "Bayrampaşa Tuna Anadolu Lisesi", schoolType: "Anadolu Lisesi", neighborhood: "İsmetpaşa" },
  { name: "Hüseyin Bürge Anadolu Lisesi", schoolType: "Anadolu Lisesi", neighborhood: "Altıntepsi" },
  { name: "Sağmalcılar Anadolu Lisesi", schoolType: "Anadolu Lisesi", neighborhood: "Kartaltepe" },
  { name: "Suat Terimer Anadolu Lisesi", schoolType: "Anadolu Lisesi", neighborhood: "İsmetpaşa" },

  // Mesleki ve Teknik Anadolu Liseleri (8)
  { name: "Bayrampaşa Kız Mesleki ve Teknik Anadolu Lisesi", schoolType: "Mesleki ve Teknik Anadolu Lisesi", neighborhood: "İsmetpaşa" },
  { name: "Bayrampaşa Mesleki ve Teknik Anadolu Lisesi", schoolType: "Mesleki ve Teknik Anadolu Lisesi", neighborhood: "İsmetpaşa" },
  { name: "Bayrampaşa Saraybosna Mesleki ve Teknik Anadolu Lisesi", schoolType: "Mesleki ve Teknik Anadolu Lisesi", neighborhood: "Muratpaşa" },
  { name: "İnönü Mesleki ve Teknik Anadolu Lisesi", schoolType: "Mesleki ve Teknik Anadolu Lisesi", neighborhood: "Yenidoğan" },
  { name: "İstanbul Ticaret Odası Mesleki ve Teknik Anadolu Lisesi", schoolType: "Mesleki ve Teknik Anadolu Lisesi", neighborhood: "Yenidoğan" },
  { name: "Sabit Büyükbayrak Kız Mesleki ve Teknik Anadolu Lisesi", schoolType: "Mesleki ve Teknik Anadolu Lisesi", neighborhood: "Yıldırım" },
  { name: "Şehit Büyükelçi İsmail Erez Mesleki ve Teknik Anadolu Lisesi", schoolType: "Mesleki ve Teknik Anadolu Lisesi", neighborhood: "Cevatpaşa" },
  { name: "Terazidere Prof. İbrahim ve Feti Pirlepeli Mesleki ve Teknik Anadolu Lisesi", schoolType: "Mesleki ve Teknik Anadolu Lisesi", neighborhood: "Terazidere" },

  // Anadolu İmam Hatip Liseleri (5)
  { name: "Atatürk Kız Anadolu İmam Hatip Lisesi", schoolType: "Anadolu İmam Hatip Lisesi", neighborhood: "Kocatepe" },
  { name: "Bayrampaşa Aliya İzzetbegoviç Kız Anadolu İmam Hatip Lisesi", schoolType: "Anadolu İmam Hatip Lisesi", neighborhood: "Cevatpaşa" },
  { name: "Rıfat Canayakın Anadolu İmam Hatip Lisesi", schoolType: "Anadolu İmam Hatip Lisesi", neighborhood: "Yenidoğan" },
  { name: "Şehit Halil İbrahim Yıldırım Anadolu İmam Hatip Lisesi", schoolType: "Anadolu İmam Hatip Lisesi", neighborhood: "Yıldırım" },
  { name: "Uluslararası Kaptan Ahmet Erdoğan Anadolu İmam Hatip Lisesi", schoolType: "Anadolu İmam Hatip Lisesi", neighborhood: "Kartaltepe" },

  // Özel Eğitim & Diğer Kurumlar (6)
  { name: "Bayrampaşa Belediyesi Remziye-Yakup Kutsal Özel Eğitim Meslek Okulu", schoolType: "Özel Eğitim", neighborhood: "Cevatpaşa" },
  { name: "Bayrampaşa Bilim ve Sanat Merkezi (BİLSEM)", schoolType: "Diğer Kurum", neighborhood: "Cevatpaşa" },
  { name: "Bayrampaşa Halk Eğitimi Merkezi", schoolType: "Diğer Kurum", neighborhood: "Cevatpaşa" },
  { name: "Bayrampaşa Rehberlik ve Araştırma Merkezi (RAM)", schoolType: "Diğer Kurum", neighborhood: "Cevatpaşa" },
  { name: "Ali Ülker Mesleki Eğitim Merkezi", schoolType: "Diğer Kurum", neighborhood: "Orta" },
  { name: "Bayrampaşa İlçe Millî Eğitim Müdürlüğü", schoolType: "Diğer Kurum", neighborhood: "Yenidoğan" }
];
