# Bayrampaşa Sendika — iPhone 11 Kurulum Kılavuzu (Ücretsiz & Süresiz)

Bu klasör (`BayrampasaSendikaPWA`), babanızın **iPhone 11**'ine **App Store'suz, ücretsiz ve 7 gün kısıtı olmadan** kurulabilen uygulama sürümüdür. Bir kez Ana Ekrana eklendikten sonra **internetsiz (offline)** çalışır ve tüm verileri babanızın iPhone'u içinde saklar.

## 1. Uygulamayı 30 Saniyede Ücretsiz Yayınlama (HTTPS)

iPhone Safari'nin "Ana Ekrana Ekle" ve çevrimdışı çalışma özelliklerinin tam devreye girmesi için bu klasörü ücretsiz bir HTTPS adresine koymanız yeterlidir (sadece ilk kurulumda gerekir, kurulduktan sonra internet olmadan da açılır):

- **En Kolay Yol — Netlify Drop:**
  1. Tarayıcıdan **https://app.netlify.com/drop** adresine girin.
  2. `BayrampasaSendikaPWA` klasörünü sürükleyip bırakın.
  3. Size verdiği `https://....netlify.app` linkini babanıza WhatsApp'tan gönderin.
- *(Alternatifler: GitHub Pages veya Cloudflare Pages da aynı şekilde ücretsiz çalışır.)*

## 2. Babanızın iPhone 11'inde "Ana Ekrana Ekle"

1. Babanız linki **Safari** ile açsın *(WhatsApp içi tarayıcı açarsa sağ alttaki Safari pusula simgesine dokunup Safari'ye geçsin)*.
2. Safari alt çubuğundaki **Paylaş** (yukarı oklu kare) simgesine dokunun.
3. Aşağı kaydırıp **"Ana Ekrana Ekle"** seçeneğine dokunun ve sağ üstten **Ekle** deyin.
4. Artık ana ekranda **Sendika** simgesi görünecektir; normal uygulama gibi tam ekran açılır ve 7 gün kısıtı yoktur.

## 3. İsim ve Numaraları iPhone Rehberinden Alma

Uygulamada iki yöntem hazır olarak bulunur:

### Yöntem A — Doğrudan iPhone Rehber Penceresi (Tek Seferlik 10 Saniyelik Ayar)
Apple Safari güvenlik nedeniyle web uygulamalarında rehber seçiciyi varsayılan olarak kapalı tutar. Babanızın iPhone 11'inde **bir kez** şu ayarı açarsanız, uygulama içindeki **"Rehberden Al"** veya **"Rehberden Doldur"** düğmesine basınca doğrudan telefon rehberi açılır:
1. iPhone **Ayarlar → Uygulamalar → Safari** (veya **Ayarlar → Safari**).
2. En alta inip **İleri Düzey**'e dokunun.
3. **Özellik İşaretleri (Feature Flags)** bölümüne girin.
4. **Contact Picker API** anahtarını **Açık** yapın.
5. Ana ekrandaki **Sendika** uygulamasını tamamen kapatıp tekrar açın.

### Yöntem B — Ayar Değiştirmeden vCard (`.vcf`) ile Alma
Ayar açmadan da iPhone **Kişiler** uygulamasında istediğiniz kişinin (veya listenin) **Kişiyi Paylaş → Dosyalara Kaydet** adımıyla `.vcf` dosyasını kaydedip uygulama içinden tek dokunuşla üye olarak ekleyebilirsiniz.

## 4. Hazır Excel Üye Listesini (716 Üye) Yükleme

Kişisel verilerin (telefon numaralarının) internette herkese açık görünmemesi için Excel'deki üye bilgileri herkese açık web sitesinin içine gömülmez; size özel **`BayrampasaSendika-TumUyeler-v2.json`** dosyasında tutulur. Babanızın iPhone 11'ine tek dokunuşla yüklemek için:

1. `BayrampasaSendika-TumUyeler-v2.json` dosyasını babanıza WhatsApp veya AirDrop ile gönderin (iPhone'da **Dosyalar** uygulamasına kaydedin).
2. Babanız telefonundaki **Sendika** uygulamasını açıp **Özet** veya **Üyeler** ekranındaki **"📂 Hazır Üye Listesi Yükle (.json)"** (ya da **Ayarlar → JSON Yedek Geri Yükle**) düğmesine dokunsun.
3. `BayrampasaSendika-TumUyeler-v2.json` dosyasını seçtiği anda tüm **71 okul** ve **716 üye** (331 Aktif, 384 Onaysız, 1 Üyelikten Çekilme) telefonun kendi hafızasına yüklenir ve internetsiz çalışmaya hazır olur.

## 5. Yedekleme Tavsiyesi

- **Ayarlar → JSON Yedek İndir** düğmesiyle tüm üye ve okul verilerini iPhone **Dosyalar** uygulamasına (veya WhatsApp'tan kendinize) yedekleyebilirsiniz.
- JSON yedeği, oluşturulan yerel iOS/Mac uygulamasıyla (`BayrampasaSendika`) aynı formattadır; ileride ortak paylaşım veya iCloud eklemek isterseniz tüm veriler kayıpsız aktarılır.
