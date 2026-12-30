// Dal seçimi, gruplama ve dışa aktarma. Ekrandan bağımsızdır.
import { type Dokum, type Kayit, donemler, fold, hesapla, sureYaz } from './cekirdek';
import { KURAL } from './kurallar';

export interface Ayar {
  dal: number | null;
  secili: ReadonlySet<string>;
  gerekli: number;
  dogum: string;
  yasKurali: boolean;
  itibaren: string;
}
export interface IsYeri {
  key: string;
  no: string;
  ad: string;
  gun: number;
  donem: [string, string][];
}
export interface Grup {
  kod: string;
  gun: number;
  yerler: IsYeri[];
}

export const sayi = (n: number) => n.toLocaleString('tr-TR');
export const tarih = (s: string | null) => (s ? s.split('-').reverse().join('.') : '');
export const donemYaz = (r: Kayit) =>
  r.yil ? `${String(r.ay).padStart(2, '0')}/${r.yil}` : `${tarih(r.giris)} – ${tarih(r.cikis)}`;
export const kodAdi = (d: Dokum, kod: string) => d.adlar[kod] || KURAL.meslekGruplari[kod.slice(0, 4)] || '';

const yerNo = (r: Kayit) => (r.no + (r.unite || '')).replace(/\D/g, '') || r.ad || '?';
export const anahtar = (r: Kayit) => `${r.kod || ''}|${yerNo(r)}`;
const toplaGun = (rows: Kayit[]) => rows.reduce((a, r) => a + r.gun, 0);

/** Dalın koduyla başlayıp adı "yardımcı" olmayanlar kesin, benzer ama şüpheli kodlar kullanıcıya bırakılır. */
function uyum(d: Dokum, dal: number | null, kod: string): 'kesin' | 'benzer' | null {
  if (dal === null) return null;
  const { kodlar, benzerAd } = KURAL.dallar[dal];
  const ad = fold(kodAdi(d, kod));
  const ayniKod = kodlar.includes(kod.slice(0, 4));
  if (ayniKod && !KURAL.ayriGosterilen.test(ad)) return 'kesin';
  return ayniKod || benzerAd.test(ad) ? 'benzer' : null;
}
export const dalSecimi = (d: Dokum, dal: number | null) =>
  new Set(d.rows.filter((r) => r.kod && uyum(d, dal, r.kod) === 'kesin').map(anahtar));

export const kodAnahtarlari = (d: Dokum, kod: string) => d.rows.filter((r) => r.kod === kod).map(anahtar);

export function sayilmayanBenzerler(d: Dokum, a: Ayar) {
  const kodlar = [...new Set(d.rows.flatMap((r) => (r.kod ? [r.kod] : [])))];
  return kodlar
    .filter((k) => uyum(d, a.dal, k) === 'benzer' && !kodAnahtarlari(d, k).some((q) => a.secili.has(q)))
    .map((kod) => ({ kod, ad: kodAdi(d, kod), gun: toplaGun(d.rows.filter((r) => r.kod === kod)) }));
}

export function grupla(d: Dokum): Grup[] {
  const gruplar = new Map<string, Map<string, Kayit[]>>();
  for (const r of d.rows) {
    const kod = r.kod || '';
    if (!gruplar.has(kod)) gruplar.set(kod, new Map());
    const yerler = gruplar.get(kod)!;
    const key = anahtar(r);
    if (!yerler.has(key)) yerler.set(key, []);
    yerler.get(key)!.push(r);
  }
  const yaz = (s: string) => (s.length > 7 ? tarih(s) : `${s.slice(5)}/${s.slice(0, 4)}`);
  return [...gruplar]
    .map(([kod, m]) => {
      const yerler = [...m].map(([key, rows]) => ({
        key,
        no: rows[0].no,
        ad: rows.find((r) => r.ad)?.ad || '',
        gun: toplaGun(rows),
        donem: donemler(rows).map((q): [string, string] => [yaz(q.bas), yaz(q.son)]),
      }));
      return { kod, yerler, gun: yerler.reduce((a, q) => a + q.gun, 0) };
    })
    .sort((a, b) => Number(a.kod === '') - Number(b.kod === '') || b.gun - a.gun);
}

export function sonucla(d: Dokum, a: Ayar) {
  const h = hesapla(d.rows, (r) => a.secili.has(anahtar(r)), {
    dogum: a.yasKurali ? a.dogum : '',
    itibaren: a.itibaren,
    yasSiniri: KURAL.yasSiniri,
  });
  const notlar: string[] = [];
  if (h.kucuk) notlar.push(`${KURAL.yasSiniri} yaşından önceki ${sayi(h.kucuk)} gün sayılmadı.`);
  if (h.once) notlar.push(`${tarih(a.itibaren)} öncesindeki ${sayi(h.once)} gün sayılmadı.`);
  if (h.mukerrer) notlar.push(`Aynı ayda 30 günü aşan ${sayi(h.mukerrer)} gün sayılmadı (ay en çok 30 gün).`);
  if (h.sinir) notlar.push('Sınır tarihinin denk geldiği ayın günleri sayılmadı; kıl payı durumda o aya elle bakın.');
  if (a.yasKurali && !a.dogum)
    notlar.push(`Doğum tarihi belgede bulunamadı. Girerseniz ${KURAL.yasSiniri} yaş öncesi günler ayrılır.`);
  if (d.rows.some((r) => r.iptal && a.secili.has(anahtar(r)))) notlar.push('İptal bildirimi olan günler düşüldü.');
  const kodsuz = toplaGun(d.rows.filter((r) => !r.kod && !a.secili.has(anahtar(r))));
  if (kodsuz) notlar.push(`${sayi(kodsuz)} günün belgede meslek kodu yok, sayılmadı.`);
  const eksik = Math.max(0, a.gerekli - h.toplam);
  return {
    toplam: h.toplam,
    eksik,
    dusulen: { yas: h.kucuk, tarih: h.once, ay: h.mukerrer },
    durum: !eksik ? `${sayi(a.gerekli)} gün şartını karşılıyor` : `${sayi(a.gerekli)} güne ${sayi(eksik)} gün eksik`,
    notlar,
  };
}

export function ozetMetni(d: Dokum, a: Ayar, baslik: string) {
  const s = sonucla(d, a);
  const satirlar = [baslik];
  if (a.dal !== null) satirlar.push('Dal: ' + KURAL.dallar[a.dal].ad);
  satirlar.push(`Sayılan gün: ${sayi(s.toplam)} (${sureYaz(s.toplam)})`, s.durum, '');
  for (const g of grupla(d))
    for (const y of g.yerler)
      if (a.secili.has(y.key))
        satirlar.push(
          `${g.kod || 'Kod yok'} ${g.kod && kodAdi(d, g.kod)} | ${y.ad || 'İş yeri ' + y.no} | ${y.donem.map((q) => q.join(' - ')).join(', ')} | ${sayi(y.gun)} gün`,
        );
  return [...satirlar, '', ...s.notlar].join('\n').trim();
}

export function csv(d: Dokum, a: Ayar) {
  const hucre = (deger: string | number) => {
    let v = String(deger);
    // Excel'in belgedeki metni formül sanmasını önler.
    if (/^[=+@-]/.test(v) && isNaN(Number(v))) v = "'" + v;
    return `"${v.replace(/"/g, '""')}"`;
  };
  const adlar = new Map(grupla(d).flatMap((g) => g.yerler.map((y) => [y.key, y.ad])));
  const tablo: (string | number)[][] = [
    ['Dönem', 'İş yeri no', 'İş yeri', 'Meslek kodu', 'Meslek', 'Gün', 'Giriş', 'Çıkış', 'Seçili'],
    ...d.rows.map((r) => [
      r.yil ? `${String(r.ay).padStart(2, '0')}.${r.yil}` : '',
      r.no && 'No ' + r.no,
      adlar.get(anahtar(r)) || '',
      r.kod ? 'Kod ' + r.kod : '',
      r.kod ? kodAdi(d, r.kod) : '',
      r.gun,
      tarih(r.giris),
      tarih(r.cikis),
      a.secili.has(anahtar(r)) ? 'Evet' : '',
    ]),
  ];
  return '\ufeff' + tablo.map((s) => s.map(hucre).join(';')).join('\r\n');
}
