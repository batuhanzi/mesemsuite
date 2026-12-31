// İndirme bağlantılarını ve güncelleme notlarını GitHub'daki sürümlerden yeniler.
// Ana sayfada son 3 sürüm (data-adet), notlar sayfasında hepsi görünür.
// GitHub'a ulaşılamazsa ya da beklenmeyen bir yanıt gelirse sayfada yazılı olanlar kalır.
const ADRES = 'https://api.github.com/repos/batuhanzi/mesemsuite/releases?per_page=';
const LISTE = document.getElementById('surumler');
const ONEK = 'https://github.com/batuhanzi/mesemsuite/releases/download/';

/** Sürüm notunun başındaki maddeler; "Hangi dosyayı indirmeliyim?" ve sonrası alınmaz. */
function maddeler(not) {
  const satirlar = not.split(/\r?\n/).map((s) => s.trim());
  const son = satirlar.findIndex((s) => /^#*\s*Hangi dosyayı/.test(s));
  return satirlar
    .slice(0, son < 0 ? undefined : son)
    .filter((s) => /^[-*] /.test(s))
    .map((s) => s.slice(2));
}

function kutu(surum) {
  const el = (ad, metin = '', sinif = '') =>
    Object.assign(document.createElement(ad), { textContent: metin, className: sinif });
  const tarih = new Date(surum.published_at).toLocaleDateString('tr-TR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'Europe/Istanbul',
  });
  const satir = el('div', '', 'surum');
  const bas = el('div');
  bas.append(
    el(LISTE.dataset.baslik ?? 'h3', `Sürüm ${surum.tag_name.replace(/^v/, '')}`),
    el('span', tarih, 'soluk kucuk'),
  );
  const liste = el('ul');
  liste.append(...maddeler(surum.body ?? '').map((m) => el('li', m)));
  satir.append(bas, liste);
  return satir;
}

async function getir() {
  const adet = Number(LISTE.dataset.adet) || Infinity;
  const surumler = [];
  // Taslak ve deneme sürümleri sayılmaz; yine de yeter sayıda gelsin diye fazladan istenir.
  const boy = Math.min(100, adet + 7);
  for (let sayfa = 1; surumler.length < adet; sayfa++) {
    const yanit = await fetch(`${ADRES}${boy}&page=${sayfa}`);
    if (!yanit.ok) throw new Error('GitHub yanıt vermedi');
    const gelen = await yanit.json();
    surumler.push(...gelen.filter((s) => !s.draft && !s.prerelease));
    if (gelen.length < boy) break;
  }
  return surumler.slice(0, adet);
}

function indirmeYenile(surum) {
  const dosya = (ad) => surum.assets.find((d) => d.name.startsWith(ad) && d.browser_download_url.startsWith(ONEK));
  const kurulum = dosya('MESEMSUITE-Kurulum-');
  const kurulumsuz = dosya('MESEMSUITE-Kurulumsuz-');
  if (!kurulum || !kurulumsuz) return false;
  document.getElementById('kurulum').href = kurulum.browser_download_url;
  document.getElementById('kurulumsuz').href = kurulumsuz.browser_download_url;
  document.getElementById('surum').textContent = surum.tag_name.replace(/^v/, '');
  return true;
}

async function yenile() {
  const surumler = await getir();
  if (!surumler.length) return;
  const kutular = surumler.map(kutu);
  if (document.getElementById('kurulum') && !indirmeYenile(surumler[0])) return;
  LISTE.replaceChildren(...kutular);
}
yenile().catch(() => {});
