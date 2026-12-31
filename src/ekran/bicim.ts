// Sürüm notlarındaki Markdown'ın kullandığımız kadarını çözer. HTML üretmez; bağlantıların yalnızca yazısı kalır.
export type Parca = { tur: 'duz' | 'kalin' | 'egik'; metin: string };
export type Blok = { tur: 'baslik' | 'yazi'; parcalar: Parca[] } | { tur: 'liste'; maddeler: Parca[][] };

export function parcala(metin: string): Parca[] {
  const sonuc: Parca[] = [];
  let son = 0;
  const ekle = (tur: Parca['tur'], m: string) => m && sonuc.push({ tur, metin: m });
  const sade = metin.replace(/!?\[([^\]]*)\]\([^)\s]*\)/g, '$1');
  for (const e of sade.matchAll(/\*\*(?=\S)(.+?)(?<=\S)\*\*|\*(?=[^\s*])([^*]+?)(?<=\S)\*|`([^`]+)`/g)) {
    ekle('duz', sade.slice(son, e.index));
    ekle(e[1] ? 'kalin' : e[2] ? 'egik' : 'duz', e[1] ?? e[2] ?? e[3]);
    son = e.index + e[0].length;
  }
  ekle('duz', sade.slice(son));
  return sonuc;
}

/** "Hangi dosyayı indirmeliyim?" ve sonrası indirme sayfası içindir, alınmaz (docs/surumler.js de böyle yapar). */
export function bloklar(not: string): Blok[] {
  const ham: { tur: Blok['tur']; satirlar: string[] }[] = [];
  let bos = true;
  for (const s of not.split(/\r?\n/).map((x) => x.trim())) {
    if (/^[#*\s]*Hangi dosyayı/.test(s)) break;
    const baslik = /^#{1,6}\s+(.+)$/.exec(s);
    const madde = /^[-*+]\s+(.+)$/.exec(s);
    const onceki = ham.at(-1);
    if (baslik) ham.push({ tur: 'baslik', satirlar: [baslik[1]] });
    else if (madde && onceki?.tur === 'liste') onceki.satirlar.push(madde[1]);
    else if (madde) ham.push({ tur: 'liste', satirlar: [madde[1]] });
    else if (s && !bos && onceki && onceki.tur !== 'baslik') {
      // Alt satıra taşan yazı öncekinin devamıdır.
      onceki.satirlar[onceki.satirlar.length - 1] += (onceki.tur === 'liste' ? ' ' : '\n') + s;
    } else if (s) ham.push({ tur: 'yazi', satirlar: [s] });
    bos = !s;
  }
  return ham.map(({ tur, satirlar }) =>
    tur === 'liste' ? { tur, maddeler: satirlar.map(parcala) } : { tur, parcalar: parcala(satirlar[0]) },
  );
}
