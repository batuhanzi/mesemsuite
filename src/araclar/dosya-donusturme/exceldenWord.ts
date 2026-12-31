// Çeviricinin HTML olarak verdiği Excel sayfalarını Word tablolarına çevirir.
import type { Blok, Bolum, Hucre, Kosu, Tablo } from '../../belge/docx';

const PUNTO = [0, 7.5, 10, 12, 14, 18, 24, 36];
const HIZA = { left: 'sol', center: 'orta', right: 'sag', justify: 'iki' } as const;
const A4 = { kisa: 595.3, uzun: 841.9, kenar: 42 };
const renk = (s: string | null | undefined) => /^#([0-9a-f]{6})$/i.exec(s ?? '')?.[1].toUpperCase();

interface Ham extends Hucre {
  metin: string;
  cizgili: boolean;
  sayi: boolean;
}

function hucreOku(td: Element): Ham {
  const kosular: Kosu[] = [];
  const gez = (d: Node, b: Omit<Kosu, 'metin'>) => {
    if (d.nodeType === 3) {
      const metin = (d.textContent ?? '').replace(/[\t\n\r ]+/g, ' ');
      if (metin) kosular.push({ ...b, metin });
      return;
    }
    if (!(d instanceof Element)) return;
    const y = { ...b };
    const ad = d.localName;
    if (ad === 'br') return void kosular.push({ ...b, metin: '\n' });
    if (ad === 'comment' || ad === 'img' || d.classList.contains('comment-indicator')) return;
    if (ad === 'b') y.kalin = true;
    if (ad === 'i') y.egik = true;
    if (ad === 'u') y.alti = true;
    if (ad === 'font') {
      const r = renk(d.getAttribute('color'));
      if (r && r !== '000000') y.renk = r;
      const stil = /font-size:\s*([\d.]+)pt/.exec(d.getAttribute('data-stil') ?? '')?.[1];
      const boy = stil ? +stil : PUNTO[+(d.getAttribute('size') ?? 0)];
      if (boy) y.boy = boy;
      const tip = d.getAttribute('face')?.split(',')[0].trim();
      if (tip) y.yaziTipi = tip;
    }
    d.childNodes.forEach((c) => gez(c, y));
  };
  td.childNodes.forEach((c) => gez(c, {}));
  while (kosular.length && !kosular.at(-1)!.metin.trim()) kosular.pop();
  const stil = td.getAttribute('data-stil') ?? '';
  const kenar = {
    ust: stil.includes('border-top'),
    alt: stil.includes('border-bottom'),
    sol: stil.includes('border-left'),
    sag: stil.includes('border-right'),
  };
  // Birleşik hücrede yalnızca ilk kenarlar yazılır.
  if (td.hasAttribute('colspan')) kenar.sag ||= kenar.sol;
  if (td.hasAttribute('rowspan')) kenar.alt ||= kenar.ust;
  const hiza = HIZA[(td.getAttribute('align') ?? 'left') as keyof typeof HIZA] ?? 'sol';
  const zemin = renk(td.getAttribute('bgcolor'));
  const dikey = ({ top: 'ust', middle: 'orta', bottom: 'alt' } as const)[td.getAttribute('valign') ?? ''];
  return {
    metin: kosular
      .map((k) => k.metin)
      .join('')
      .trim(),
    cizgili: Object.values(kenar).includes(true),
    sayi: td.hasAttribute('sdval'),
    paragraflar: [{ tur: 'paragraf', kosular, hiza }],
    enine: +(td.getAttribute('colspan') ?? 1) || 1,
    boyuna: +(td.getAttribute('rowspan') ?? 1) || 1,
    kenar,
    ...(zemin && { zemin }),
    ...(dikey && { dikey }),
  };
}

function tabloOku(t: Element): { tablo: Tablo; en: number } | null {
  let enler = [...t.querySelectorAll(':scope > colgroup')].flatMap((g) =>
    Array<number>(+(g.getAttribute('span') ?? 1) || 1).fill((+(g.getAttribute('width') ?? 64) || 64) * 0.75),
  );
  const satirlar = [...t.querySelectorAll('tr')].map((tr) => ({
    boy: (+(tr.querySelector('td')?.getAttribute('height') ?? 0) || 0) * 0.75,
    hucreler: [...tr.querySelectorAll('td, th')].map(hucreOku),
  }));
  const bos = (h: Ham) => !h.metin && !h.cizgili && !h.zemin;
  while (satirlar.length && satirlar.at(-1)!.hucreler.every(bos)) satirlar.pop();
  if (!satirlar.length) return null;
  // Sondaki boş sütunlar atılır (birleşik hücre yoksa yerleri kesindir).
  while (
    enler.length > 1 &&
    satirlar.every(({ hucreler: l }) => l.length === enler.length && l.every((h) => h.enine === 1) && bos(l.at(-1)!))
  ) {
    enler = enler.slice(0, -1);
    satirlar.forEach((s) => s.hucreler.pop());
  }
  let baslik = -1;
  for (const [i, { hucreler: l }] of satirlar.slice(0, 5).entries()) {
    // Excel'de sağı boş olan uzun yazı komşu hücrelerin üstüne taşar; Word'de o hücreler birleştirilir.
    for (let k = 0; k < l.length; k++)
      while (
        l[k].metin &&
        !l[k].sayi &&
        !l[k].cizgili &&
        l[k].boyuna === 1 &&
        l[k + 1] &&
        bos(l[k + 1]) &&
        l[k + 1].boyuna === 1
      ) {
        l[k].enine! += l[k + 1].enine!;
        l.splice(k + 1, 1);
      }
    const dolu = l.filter((h) => h.metin);
    if (
      baslik < 0 &&
      dolu.length > 1 &&
      dolu.every((h) => h.paragraflar[0].kosular.every((x) => x.kalin || !x.metin.trim()))
    )
      baslik = i;
  }
  return {
    en: enler.reduce((a, b) => a + b, 0),
    tablo: {
      tur: 'tablo',
      enler,
      sik: true,
      satirlar: satirlar.map(({ hucreler, boy }, i) => ({
        hucreler: hucreler.map(({ metin: _m, cizgili: _c, sayi: _s, ...h }) => h),
        ...(boy && { boy }),
        ...(i <= baslik && { baslik: true }),
      })),
    },
  };
}

function kucult(t: Tablo, k: number, genel: number): Tablo {
  if (k >= 1) return t;
  const boy = (b: number) => Math.max(5, Math.round(b * k * 2) / 2);
  return {
    ...t,
    enler: t.enler.map((e) => e * k),
    satirlar: t.satirlar.map((s) => ({
      ...s,
      ...(s.boy && { boy: s.boy * k }),
      hucreler: s.hucreler.map((h) => ({
        ...h,
        paragraflar: h.paragraflar.map((p) => ({
          ...p,
          kosular: p.kosular.map((x) => ({ ...x, boy: boy(x.boy ?? genel) })),
        })),
      })),
    })),
  };
}

/** Boş dosyada null. */
export function exceldenWord(metin: string): { bolumler: Bolum[]; genel: { yaziTipi: string; boy: number } } | null {
  const yaziTipi = /font-family:\s*"([^"]+)"/.exec(metin)?.[1] ?? 'Calibri';
  // Biçemler yalnızca okunur; ekranın güvenlik kuralı gömülü biçeme izin vermediği için adları değiştirilir.
  const html = new DOMParser().parseFromString(
    metin.replace(/<style[\s\S]*?<\/style>/, '').replace(/ style="/g, ' data-stil="'),
    'text/html',
  );
  const genel = { yaziTipi, boy: 10 };
  const adlar = [...html.querySelectorAll('a > h1 > em')].map((e) => e.textContent ?? '');
  const okunan = [...html.querySelectorAll('body table')].flatMap((t, i) => {
    const s = tabloOku(t);
    return s ? [{ ...s, ad: adlar[i] ?? '' }] : [];
  });
  const bolumler = okunan.map(({ tablo, en, ad }): Bolum => {
    const yatik = en > A4.kisa - 2 * A4.kenar;
    const [w, h] = yatik ? [A4.uzun, A4.kisa] : [A4.kisa, A4.uzun];
    const bloklar: Blok[] = [kucult(tablo, (w - 2 * A4.kenar) / en, genel.boy)];
    if (okunan.length > 1)
      bloklar.unshift({ tur: 'paragraf', kosular: [{ metin: ad, kalin: true, boy: 13 }], sonrakiyleKal: true });
    return { en: w, boy: h, kenar: { ust: A4.kenar, alt: A4.kenar, sol: A4.kenar, sag: A4.kenar }, bloklar };
  });
  return bolumler.length ? { bolumler, genel } : null;
}
