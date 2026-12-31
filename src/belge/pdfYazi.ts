// PDF sayfalarındaki yazıları biçimleriyle ve çizgileri yerleriyle okur. Yerler sol üst köşeden, nokta olarak.
import { OPS, Util } from 'pdfjs-dist';
import type { PdfBelge } from './pdfOku';

export interface Yazi {
  s: string;
  x: number;
  /** Yazının oturduğu çizgi. */
  y: number;
  w: number;
  boy: number;
  kalin: boolean;
  egik: boolean;
  yaziTipi: string;
}
export interface Cizgi {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
export interface YaziliSayfa {
  en: number;
  boy: number;
  yazilar: Yazi[];
  cizgiler: Cizgi[];
}

const BILINEN: [RegExp, string][] = [
  [/times|liberation ?serif|tinos/i, 'Times New Roman'],
  [/arial ?narrow/i, 'Arial Narrow'],
  [/arial|helvetica|liberation ?sans|arimo/i, 'Arial'],
  [/calibri|carlito/i, 'Calibri'],
  [/cambria|caladea/i, 'Cambria'],
  [/verdana/i, 'Verdana'],
  [/tahoma/i, 'Tahoma'],
  [/segoe/i, 'Segoe UI'],
  [/courier|liberation ?mono|cousine/i, 'Courier New'],
  [/georgia/i, 'Georgia'],
  [/trebuchet/i, 'Trebuchet MS'],
];
export const yaziTipiAdi = (ad: string, aile = '') =>
  BILINEN.find(([d]) => d.test(ad.replace(/[_-]/g, ' ')))?.[1] ?? (/sans/i.test(aile) ? 'Arial' : 'Times New Roman');

type Matris = [number, number, number, number, number, number];
/** Word'ün Symbol ve Wingdings madde işaretleri; başka yazı tipinde boş kutu görünürler. */
const ISARET: Record<string, string> = { '\uf0a7': '▪', '\uf0fc': '✓', '\uf0d8': '➢', '\uf02d': '-' };
/** Bundan kalın dolgular çizgi değil, zemin sayılır. */
const KALIN = 3;

/** Çizim komutlarından yatay ve dikey çizgileri çıkarır. */
export function cizgileriBul(fnArray: number[], argsArray: unknown[], ilk: Matris): Cizgi[] {
  const cizgiler: Cizgi[] = [];
  let m = ilk;
  const yigin: Matris[] = [];
  const cizilen = new Set<number>([
    OPS.stroke,
    OPS.closeStroke,
    OPS.fillStroke,
    OPS.eoFillStroke,
    OPS.closeFillStroke,
    OPS.closeEOFillStroke,
  ]);
  const dolan = new Set<number>([OPS.fill, OPS.eoFill]);
  const ekle = (a: number[], b: number[]) => {
    const c = {
      x1: Math.min(a[0], b[0]),
      y1: Math.min(a[1], b[1]),
      x2: Math.max(a[0], b[0]),
      y2: Math.max(a[1], b[1]),
    };
    const [w, h] = [c.x2 - c.x1, c.y2 - c.y1];
    if ((h < 0.8 && w > 4) || (w < 0.8 && h > 4)) cizgiler.push(c);
  };
  fnArray.forEach((f, i) => {
    const a = argsArray[i] as unknown[];
    if (f === OPS.save) yigin.push(m);
    else if (f === OPS.restore) m = yigin.pop() ?? m;
    else if (f === OPS.transform) m = Util.transform(m, a as number[]) as Matris;
    else if (f === OPS.paintFormXObjectBegin) {
      yigin.push(m);
      if (a?.[0]) m = Util.transform(m, a[0] as number[]) as Matris;
    } else if (f === OPS.paintFormXObjectEnd) m = yigin.pop() ?? m;
    else if (f === OPS.constructPath) {
      const [is, yollar] = a as [number, (ArrayLike<number> | null)[]];
      const yol = yollar?.[0];
      if (!yol || typeof yol.length !== 'number' || !(cizilen.has(is) || dolan.has(is))) return;
      const nokta = (x: number, y: number) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
      const sekiller: { n: number[][]; egri: boolean; kapali: boolean }[] = [];
      for (let k = 0; k < yol.length;) {
        const o = yol[k++];
        let s = sekiller.at(-1);
        if (o === 0 || !s) sekiller.push((s = { n: [], egri: false, kapali: false }));
        if (o === 4) {
          s.kapali = true;
          continue;
        }
        const adet = o === 2 ? 6 : o === 3 ? 4 : 2;
        if (o === 2 || o === 3) s.egri = true;
        s.n.push(nokta(yol[k + adet - 2], yol[k + adet - 1]));
        k += adet;
      }
      for (const { n, egri, kapali } of sekiller) {
        if (egri || n.length < 2) continue;
        if (cizilen.has(is)) {
          for (let j = 1; j < n.length; j++) ekle(n[j - 1], n[j]);
          if (kapali) ekle(n.at(-1)!, n[0]);
        } else {
          // İnce dolu dikdörtgen: Word tablo çizgilerini böyle yazar.
          const [xs, ys] = [n.map((p) => p[0]), n.map((p) => p[1])];
          const [x1, x2, y1, y2] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
          if (y2 - y1 <= KALIN && x2 - x1 > y2 - y1) ekle([x1, (y1 + y2) / 2], [x2, (y1 + y2) / 2]);
          else if (x2 - x1 <= KALIN) ekle([(x1 + x2) / 2, y1], [(x1 + x2) / 2, y2]);
        }
      }
    }
  });
  return cizgiler;
}

export async function yaziliMi(belge: PdfBelge): Promise<boolean> {
  let harf = 0;
  for (let n = 1; n <= belge.numPages; n++) {
    const sayfa = await belge.getPage(n);
    for (const i of (await sayfa.getTextContent()).items) if ('str' in i) harf += i.str.replace(/\s/g, '').length;
    sayfa.cleanup();
    if (harf > 20) return true;
  }
  return false;
}

interface Tip {
  /** Harf genişliklerinin birimi. */
  birim: number;
  dikey: boolean;
  kalin: boolean;
  egik: boolean;
  yaziTipi: string;
}
interface Harf {
  unicode: string;
  width: number;
  isSpace: boolean;
}

/**
 * Yazıyı harf harf izleyip sözcüklere ayırır. pdf.js'in hazır metni yan yana hücreleri birleştirebildiği için
 * tablolarda işe yaramaz; burada her sözcüğün gerçek yeri bulunur.
 */
export function yazilariBul(
  fnArray: number[],
  argsArray: unknown[],
  ilk: Matris,
  tipler: ReadonlyMap<string, Tip>,
): Yazi[] {
  const yazilar: Yazi[] = [];
  const birimMatris: Matris = [1, 0, 0, 1, 0, 0];
  let d = {
    m: ilk,
    tip: undefined as Tip | undefined,
    boy: 0,
    harfAra: 0,
    sozcukAra: 0,
    olcek: 1,
    satirBoyu: 0,
    yukari: 0,
  };
  const yigin: (typeof d)[] = [];
  // Yazı imleci: satır başı ve o anki yer.
  let tm = birimMatris;
  let [x, y, basX, basY] = [0, 0, 0, 0];
  const git = (dx: number, dy: number) => {
    x = basX += dx;
    y = basY += dy;
  };
  const yaz = (harfler: (Harf | number)[]) => {
    const { tip, boy } = d;
    if (!tip || !boy || tip.dikey) return;
    const t = Util.transform(d.m, tm) as Matris;
    const yatay = Math.hypot(t[0], t[1]);
    const punto = Math.abs(boy) * Math.hypot(t[2], t[3]);
    // Eğik ve dikey yazılar satır düzenini bozar, alınmaz.
    const duz = Math.abs(t[1]) < Math.abs(t[0]) * 0.1 && t[0] * boy > 0 && punto >= 2;
    let s: Yazi | null = null;
    const bitir = () => {
      if (s?.s.trim()) yazilar.push(s);
      s = null;
    };
    for (const h of harfler) {
      if (typeof h === 'number') {
        const ara = (-h * boy) / 1000;
        if (Math.abs(ara) > Math.abs(boy) * 0.2) bitir();
        x += ara * d.olcek;
        continue;
      }
      const en = h.width * boy * tip.birim * d.olcek;
      if (!h.unicode.trim()) bitir();
      else if (duz) {
        const px = t[0] * x + t[2] * (y + d.yukari) + t[4];
        s ??= {
          s: '',
          x: px,
          y: t[1] * x + t[3] * (y + d.yukari) + t[5],
          w: 0,
          boy: punto,
          kalin: tip.kalin,
          egik: tip.egik,
          yaziTipi: tip.yaziTipi,
        };
        s.s += h.unicode.replace(/[\uf000-\uf0ff]/g, (c) => ISARET[c] ?? '•');
        s.w = px + en * yatay - s.x;
      }
      x += en + (d.harfAra + (h.isSpace ? d.sozcukAra : 0)) * d.olcek;
    }
    bitir();
  };
  fnArray.forEach((f, i) => {
    const a = (argsArray[i] ?? []) as number[];
    switch (f) {
      case OPS.save:
        yigin.push({ ...d });
        break;
      case OPS.restore:
      case OPS.paintFormXObjectEnd:
        d = yigin.pop() ?? d;
        break;
      case OPS.transform:
        d.m = Util.transform(d.m, a) as Matris;
        break;
      case OPS.paintFormXObjectBegin:
        yigin.push({ ...d });
        if (a[0]) d.m = Util.transform(d.m, a[0] as unknown as number[]) as Matris;
        break;
      case OPS.beginText:
        tm = birimMatris;
        x = y = basX = basY = 0;
        break;
      case OPS.setFont:
        d.tip = tipler.get(a[0] as unknown as string);
        d.boy = a[1];
        break;
      case OPS.setCharSpacing:
        d.harfAra = a[0];
        break;
      case OPS.setWordSpacing:
        d.sozcukAra = a[0];
        break;
      case OPS.setHScale:
        d.olcek = a[0] / 100;
        break;
      case OPS.setLeading:
        d.satirBoyu = a[0];
        break;
      case OPS.setTextRise:
        d.yukari = a[0];
        break;
      case OPS.moveText:
        git(a[0], a[1]);
        break;
      case OPS.setLeadingMoveText:
        d.satirBoyu = -a[1];
        git(a[0], a[1]);
        break;
      case OPS.nextLine:
        git(0, -d.satirBoyu);
        break;
      case OPS.setTextMatrix:
        tm = Array.from(a[0] as unknown as ArrayLike<number>) as Matris;
        x = y = basX = basY = 0;
        break;
      case OPS.showText:
        yaz(a[0] as unknown as (Harf | number)[]);
    }
  });
  // Bazı programlar kalın yazıyı aynı yere iki kez yazarak yapar.
  const gorulen = new Map<string, Yazi>();
  return yazilar.filter((t) => {
    const k = `${t.s}|${Math.round(t.x)}|${Math.round(t.y)}`;
    const once = gorulen.get(k);
    if (once) once.kalin = true;
    else gorulen.set(k, t);
    return !once;
  });
}

export async function sayfaOku(belge: PdfBelge, sira: number): Promise<YaziliSayfa> {
  const sayfa = await belge.getPage(sira + 1);
  const v = sayfa.getViewport({ scale: 1 });
  const { fnArray, argsArray } = await sayfa.getOperatorList();
  const { styles } = await sayfa.getTextContent();
  const tipler = new Map<string, Tip>();
  for (const [i, f] of fnArray.entries()) {
    if (f !== OPS.setFont) continue;
    const id = argsArray[i][0] as string;
    if (tipler.has(id)) continue;
    // Yazı tipi çizim komutlarından biraz sonra hazır olur.
    const t = await new Promise<Record<string, unknown> | null>((r) => sayfa.commonObjs.get(id, r));
    const ad = String(t?.name ?? '');
    tipler.set(id, {
      birim: (t?.fontMatrix as number[] | undefined)?.[0] ?? 0.001,
      dikey: !!t?.vertical,
      kalin: !!t?.bold || !!t?.black || /bold|black|heavy|demi/i.test(ad),
      egik: !!t?.italic || /italic|oblique/i.test(ad),
      yaziTipi: yaziTipiAdi(ad, styles[id]?.fontFamily),
    });
  }
  const ilk = v.transform as Matris;
  const yazilar = yazilariBul(fnArray, argsArray, ilk, tipler);
  const cizgiler = cizgileriBul(fnArray, argsArray, ilk);
  sayfa.cleanup();
  return { en: v.width, boy: v.height, yazilar, cizgiler };
}
