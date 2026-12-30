// İndirme bağlantılarını ve güncelleme notlarını GitHub'daki sürümlerden yeniler.
// GitHub'a ulaşılamazsa ya da beklenmeyen bir yanıt gelirse sayfada yazılı olanlar kalır.
const ADRES = 'https://api.github.com/repos/batuhanzi/mesemsuite/releases?per_page=5';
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
  bas.append(el('h3', `Sürüm ${surum.tag_name.replace(/^v/, '')}`), el('span', tarih, 'soluk kucuk'));
  const liste = el('ul');
  liste.append(...maddeler(surum.body ?? '').map((m) => el('li', m)));
  satir.append(bas, liste);
  return satir;
}

async function yenile() {
  const yanit = await fetch(ADRES);
  if (!yanit.ok) return;
  const surumler = (await yanit.json()).filter((s) => !s.draft && !s.prerelease);
  if (!surumler.length) return;
  const dosya = (ad) =>
    surumler[0].assets.find((d) => d.name.startsWith(ad) && d.browser_download_url.startsWith(ONEK));
  const kurulum = dosya('MESEMSUITE-Kurulum-');
  const kurulumsuz = dosya('MESEMSUITE-Kurulumsuz-');
  const kutular = surumler.map(kutu);
  if (!kurulum || !kurulumsuz) return;
  document.getElementById('kurulum').href = kurulum.browser_download_url;
  document.getElementById('kurulumsuz').href = kurulumsuz.browser_download_url;
  document.getElementById('surum').textContent = surumler[0].tag_name.replace(/^v/, '');
  document.getElementById('surumler').replaceChildren(...kutular);
}
yenile().catch(() => {});
