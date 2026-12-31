# MESEMSUITE

Mesleki eğitim merkezleri için Windows belge araçları.

Bağımsız, ücretsiz, çevrimdışı ve açık kaynaklı bir yazılımdır. Hiçbir resmî kurumla bağlantısı yoktur ve yalnızca referans amaçlıdır. Son kontrollerin belgenin aslından yapılması şiddetle tavsiye edilir.

## Gizlilik
Açtığınız belgeler bilgisayarınızdan çıkmaz, siz kaydetmedikçe kopyaları tutulmaz. Program internete yalnızca açılışta ve siz istediğinizde, GitHub'da yeni sürüm olup olmadığına bakmak için bağlanır. 0.2.0 sürümünden itibaren açılıştaki denetim Ayarlar'dan kapatılabilir; kapalıyken program yalnızca siz "Güncellemeyi denetle" düğmesine basınca bağlanır. İnternet yoksa da çalışır.

## İndirme
[Son sürüm](https://github.com/batuhanzi/mesemsuite/releases/latest) sayfasında iki dosya var:
- **MESEMSUITE-Kurulum**: Bilgisayara kurar, yönetici izni istemez.
- **MESEMSUITE-Kurulumsuz**: Kurmadan, çift tıklayınca çalışır. Açılması biraz daha uzun sürer.

Programın dijital imzası yok. Bu yüzden indirdiğiniz dosyayı ilk açışınızda Windows "Windows kişisel bilgisayarınızı korudu" uyarısını gösterebilir. Dosyayı bu sayfadan indirdiyseniz **Ek bilgi**, sonra **Yine de çalıştır** ile açabilirsiniz. Başka yerden gelen kopyaları açmayın.

## Araçlar
- **SGK Gün Hesabı**: e-Devlet'ten indirilen hizmet dökümü PDF'ini okur, günleri meslek koduna ve iş yerine göre toplar.
- **PDF Araçları**: PDF dosyalarını birleştirir, böler, taranmış sayfaları küçültür; sayfaları sıralar, döndürür ve siler. Açılan dosyalara dokunmaz, yeni dosya oluşturur.

## Geliştirme
Electron, React ve TypeScript. `npm install` ve `git config core.hooksPath .githooks` ile başlayın.

- `npm run basla`: derleyip açar
- `npm test`: testler, `npm run tip`: tip denetimi
- `npm run paketle`: denetim, test ve iki paket (`cikti/`)

Yeni araç için `src/araclar/<kimlik>/arac.ts` ekleyin, ana pencere onu kendisi bulur. Belgeyi içeriğinden tanıyan araç `tani`, her PDF'i kabul eden araç `genel` alanını doldurur. Bırakma alanına (`BirakmaAlani`) `dene` vererek aracı örnek bir belgeyle açan "Dene" düğmesini de ekleyin. SGK aracının gün, yaş ve meslek kodu kuralları `src/araclar/sgk-gun-hesabi/kurallar.json` içindedir.

Gerçek belgeler depoya konmaz. Gizlilik denetimi PDF, görsel ve TC kimlik numarası içeren dosyaların eklenmesini durdurur; testler örnek verilerle çalışır.

## Lisans
[MIT](LICENSE)
