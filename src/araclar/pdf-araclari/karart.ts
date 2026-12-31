// Bilgi karartma: sayfa, karartılan yerler boyanmış olarak yeniden resim yapılır. Eski içerik yeni dosyaya hiç girmez.
import { PDFDocument } from '@cantoo/pdf-lib';
import type { PdfBelge } from '../../belge/pdfOku';
import type { YaziliSayfa } from '../../belge/pdfYazi';

/** Sayfanın dik hâlinde, sol üstten, 0 ile 1 arası. */
export interface Yer {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Alan extends Yer {
  id: string;
  /** Numarayı program bulduysa. */
  tc?: boolean;
}
/** Bir sayfanın karartılmış hâli. */
export interface Karartma {
  id: string;
  alanlar: Alan[];
  /** Tek sayfalık, yalnızca resimden oluşan PDF. */
  bayt: Uint8Array;
}

/** Sayfa saat yönünde döndürülünce alanın yeni yeri. */
export function cevirYer({ x, y, w, h }: Yer, aci: number): Yer {
  switch (((aci % 360) + 360) % 360) {
    case 90:
      return { x: 1 - y - h, y: x, w: h, h: w };
    case 180:
      return { x: 1 - x - w, y: 1 - y - h, w, h };
    case 270:
      return { x: y, y: 1 - x - w, w: h, h: w };
    default:
      return { x, y, w, h };
  }
}

export function tcMi(s: string): boolean {
  if (!/^[1-9]\d{10}$/.test(s)) return false;
  const r = [...s].map(Number);
  const tek = r[0] + r[2] + r[4] + r[6] + r[8];
  const cift = r[1] + r[3] + r[5] + r[7];
  return (tek * 7 - cift + 100) % 10 === r[9] && (tek + cift + r[9]) % 10 === r[10];
}

interface Rakamlar {
  s: string;
  x1: number;
  x2: number;
  y: number;
  boy: number;
  /** Öncekiyle arasında yalnızca boşluk varsa. */
  bitisik: boolean;
}

/** Sayfadaki T.C. kimlik numaraları. Boşlukla ya da kutucuklarla ayrılmış rakamlar da birleştirilir. */
export function tcBul({ en, boy, yazilar }: YaziliSayfa): Yer[] {
  const satirlar: (typeof yazilar)[] = [];
  for (const t of [...yazilar].sort((a, b) => a.y - b.y)) {
    const satir = satirlar.at(-1);
    if (satir && Math.abs(satir[0].y - t.y) < Math.min(satir[0].boy, t.boy) * 0.4) satir.push(t);
    else satirlar.push([t]);
  }
  const bulunan: Yer[] = [];
  for (const satir of satirlar) {
    const parcalar: Rakamlar[] = [];
    let acik = false;
    for (const t of satir.sort((a, b) => a.x - b.x)) {
      const harf = t.w / t.s.length;
      let son = 0;
      for (const m of t.s.matchAll(/\d+/g)) {
        const bitisik: boolean = m.index === son && (son > 0 || acik);
        son = m.index + m[0].length;
        parcalar.push({ s: m[0], x1: t.x + m.index * harf, x2: t.x + son * harf, y: t.y, boy: t.boy, bitisik });
      }
      acik = son === t.s.length;
    }
    for (let i = 0; i < parcalar.length; i++) {
      let s = '';
      for (let j = i; j < parcalar.length && s.length < 11; j++) {
        const [once, p] = [parcalar[j - 1], parcalar[j]];
        if (j > i && (!p.bitisik || p.x1 - once.x2 > p.boy * 2.5)) break;
        s += p.s;
        if (!tcMi(s)) continue;
        const [ilk, sonuncu] = [parcalar[i], p];
        // Kutu biraz geniş tutulur, rakamların kenarı açıkta kalmaz.
        const pay = ilk.boy * 0.25;
        const [x1, x2] = [Math.max(0, ilk.x1 - pay), Math.min(en, sonuncu.x2 + pay)];
        const [y1, y2] = [Math.max(0, ilk.y - ilk.boy * 1.05), Math.min(boy, ilk.y + ilk.boy * 0.35)];
        bulunan.push({ x: x1 / en, y: y1 / boy, w: (x2 - x1) / en, h: (y2 - y1) / boy });
        i = j;
        break;
      }
    }
  }
  return bulunan;
}

/** `ic` alanının tamamı `dis` alanının içinde mi? */
export const icinde = (ic: Yer, dis: Yer) =>
  ic.x >= dis.x && ic.y >= dis.y && ic.x + ic.w <= dis.x + dis.w && ic.y + ic.h <= dis.y + dis.h;

/** Alanları tuvale siyah basar; kenarda yarı saydam nokta kalmaz. */
export function boya(tuval: HTMLCanvasElement | OffscreenCanvas, alanlar: Yer[]) {
  const c = tuval.getContext('2d') as CanvasRenderingContext2D;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = '#000';
  for (const { x, y, w, h } of alanlar) {
    const [x1, y1] = [Math.floor(x * tuval.width), Math.floor(y * tuval.height)];
    c.fillRect(x1, y1, Math.ceil((x + w) * tuval.width) - x1, Math.ceil((y + h) * tuval.height) - y1);
  }
}

const DPI = 200;
const EN_UZUN = 5000;
export async function karart(belge: PdfBelge, sira: number, alanlar: Alan[]): Promise<Karartma> {
  const sayfa = await belge.getPage(sira + 1);
  const { width, height } = sayfa.getViewport({ scale: 1 });
  const viewport = sayfa.getViewport({ scale: Math.min(DPI / 72, EN_UZUN / Math.max(width, height)) });
  const tuval = document.createElement('canvas');
  tuval.width = Math.ceil(viewport.width);
  tuval.height = Math.ceil(viewport.height);
  await sayfa.render({ canvas: tuval, viewport }).promise;
  sayfa.cleanup();
  boya(tuval, alanlar);
  const jpeg = await new Promise<Blob | null>((r) => tuval.toBlob(r, 'image/jpeg', 0.88));
  tuval.width = 0;
  if (!jpeg) throw new Error('Sayfa çizilemedi');
  const yeni = await PDFDocument.create({ updateMetadata: false });
  const resim = await yeni.embedJpg(await jpeg.arrayBuffer());
  yeni.addPage([width, height]).drawImage(resim, { x: 0, y: 0, width, height });
  return { id: crypto.randomUUID(), alanlar, bayt: await yeni.save() };
}
