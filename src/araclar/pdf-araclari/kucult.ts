// Taranmış sayfaların resimlerini küçültür. Yazıya, siyah beyaz faks türü resimlere ve şeffaflıklara dokunmaz.
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef } from '@cantoo/pdf-lib';

export interface Ayar {
  /** Resmin uzun kenarı en çok kaç nokta olsun? */
  uzun: number;
  kalite: number;
}
/** A4'ün uzun kenarı 150 dpi'de 1754 noktadır; ekranda ve çıktıda okunaklı kalır. */
export const OLAGAN: Ayar = { uzun: 1754, kalite: 0.7 };
/** Hedef boyuta inerken sırayla denenir. Sonuncusunun altında yazılar okunmaz olur. */
export const ADIMLAR: Ayar[] = [
  { uzun: 3508, kalite: 0.85 },
  { uzun: 3000, kalite: 0.78 },
  { uzun: 2480, kalite: 0.75 },
  { uzun: 2100, kalite: 0.72 },
  OLAGAN,
  { uzun: 1620, kalite: 0.68 },
  { uzun: 1500, kalite: 0.65 },
  { uzun: 1370, kalite: 0.62 },
  { uzun: 1240, kalite: 0.6 },
];
const EN_AZ = 400;
const N = PDFName.of;

/** Tarayıcının uyguladığı EXIF dönüşünü PDF okuyucular uygulamaz; sayfa yan yatmasın diye EXIF atılır. */
export function exifsiz(jpeg: Uint8Array): Uint8Array {
  const parcalar = [jpeg.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= jpeg.length && jpeg[i] === 0xff && jpeg[i + 1] !== 0xda) {
    const son = i + 2 + ((jpeg[i + 2] << 8) | jpeg[i + 3]);
    if (jpeg[i + 1] !== 0xe1) parcalar.push(jpeg.subarray(i, son));
    i = son;
  }
  parcalar.push(jpeg.subarray(i));
  const sonuc = new Uint8Array(parcalar.reduce((a, p) => a + p.length, 0));
  let yer = 0;
  for (const p of parcalar) {
    sonuc.set(p, yer);
    yer += p.length;
  }
  return sonuc;
}

/** PNG satır süzgeçlerini geri alır (Predictor 10-15). */
export function suzgecsiz(veri: Uint8Array, satir: number, adim: number): Uint8Array {
  const boy = Math.floor(veri.length / (satir + 1));
  const s = new Uint8Array(boy * satir);
  for (let y = 0; y < boy; y++) {
    const tur = veri[y * (satir + 1)];
    for (let x = 0; x < satir; x++) {
      const i = y * satir + x;
      const sol = x >= adim ? s[i - adim] : 0;
      const ust = y ? s[i - satir] : 0;
      const capraz = y && x >= adim ? s[i - satir - adim] : 0;
      let ek = 0;
      if (tur === 1) ek = sol;
      else if (tur === 2) ek = ust;
      else if (tur === 3) ek = (sol + ust) >> 1;
      else if (tur === 4) {
        const p = sol + ust - capraz;
        const [a, b, c] = [Math.abs(p - sol), Math.abs(p - ust), Math.abs(p - capraz)];
        ek = a <= b && a <= c ? sol : b <= c ? ust : capraz;
      }
      s[i] = veri[y * (satir + 1) + 1 + x] + ek;
    }
  }
  return s;
}

const ac = async (veri: Uint8Array) =>
  new Uint8Array(
    await new Response(
      new Blob([veri as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate')),
    ).arrayBuffer(),
  );

/** Renk bileşeni sayısı; güvenle çevrilemeyen renk uzaylarında null. */
function bilesen(d: PDFDict): 1 | 3 | null {
  const cs = d.lookup(N('ColorSpace'));
  if (cs === N('DeviceRGB')) return 3;
  if (cs === N('DeviceGray')) return 1;
  if (cs instanceof PDFArray && cs.lookup(0) === N('ICCBased')) {
    const icc = cs.lookup(1);
    const n = icc instanceof PDFRawStream ? icc.dict.lookupMaybe(N('N'), PDFNumber)?.asNumber() : 0;
    return n === 3 || n === 1 ? n : null;
  }
  return null;
}

async function resimOku(d: PDFDict, icerik: Uint8Array, w: number, h: number, n: 1 | 3): Promise<ImageBitmap | null> {
  let suzgec = d.lookup(N('Filter'));
  let ayar = d.lookup(N('DecodeParms'));
  if (suzgec instanceof PDFArray) {
    if (suzgec.size() !== 1) return null;
    suzgec = suzgec.lookup(0);
    if (ayar instanceof PDFArray) ayar = ayar.lookup(0);
  }
  if (suzgec === N('DCTDecode'))
    return createImageBitmap(new Blob([exifsiz(icerik) as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' }), {
      colorSpaceConversion: 'none',
    });
  if (suzgec !== N('FlateDecode')) return null;
  let ham: Uint8Array = await ac(icerik);
  const sayi = (ad: string, yoksa: number) =>
    ayar instanceof PDFDict ? (ayar.lookupMaybe(N(ad), PDFNumber)?.asNumber() ?? yoksa) : yoksa;
  const ongoru = sayi('Predictor', 1);
  if (ongoru >= 10) {
    if (sayi('Columns', 1) !== w || sayi('Colors', 1) !== n || sayi('BitsPerComponent', 8) !== 8) return null;
    ham = suzgecsiz(ham, w * n, n);
  } else if (ongoru !== 1) return null;
  if (ham.length < w * h * n) return null;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, j = 0; j < rgba.length; i += n, j += 4) {
    rgba[j] = ham[i];
    rgba[j + 1] = ham[n === 3 ? i + 1 : i];
    rgba[j + 2] = ham[n === 3 ? i + 2 : i];
    rgba[j + 3] = 255;
  }
  return createImageBitmap(new ImageData(rgba, w, h));
}

/** Resmi küçültülmüş yeni içeriği verir; kazanç yoksa null. */
async function resimKucult(resim: PDFRawStream, { uzun, kalite }: Ayar): Promise<PDFRawStream | null> {
  const d = resim.dict;
  const w = d.lookupMaybe(N('Width'), PDFNumber)?.asNumber() ?? 0;
  const h = d.lookupMaybe(N('Height'), PDFNumber)?.asNumber() ?? 0;
  const n = bilesen(d);
  if (!n || Math.min(w, h) < EN_AZ || d.lookupMaybe(N('BitsPerComponent'), PDFNumber)?.asNumber() !== 8) return null;
  if (d.has(N('Decode')) || d.has(N('Mask')) || d.has(N('ImageMask'))) return null;
  const eski = resim.getContents();
  const bitmap = await resimOku(d, eski, w, h, n);
  if (!bitmap) return null;
  const oran = Math.min(1, uzun / Math.max(w, h));
  const [yw, yh] = [Math.round(w * oran), Math.round(h * oran)];
  const tuval = new OffscreenCanvas(yw, yh);
  const cizim = tuval.getContext('2d', { alpha: false })!;
  cizim.imageSmoothingQuality = 'high';
  cizim.drawImage(bitmap, 0, 0, yw, yh);
  bitmap.close();
  const yeni = new Uint8Array(await (await tuval.convertToBlob({ type: 'image/jpeg', quality: kalite })).arrayBuffer());
  if (yeni.length > eski.length * 0.9) return null;
  const yd = d.clone();
  yd.set(N('Width'), PDFNumber.of(yw));
  yd.set(N('Height'), PDFNumber.of(yh));
  yd.set(N('Filter'), N('DCTDecode'));
  yd.delete(N('DecodeParms'));
  yd.set(N('Length'), PDFNumber.of(yeni.length));
  // Tarayıcı JPEG'i hep üç bileşenli yazar.
  if (n === 1) yd.set(N('ColorSpace'), N('DeviceRGB'));
  return PDFRawStream.of(yd, yeni);
}

export async function kucult(bayt: Uint8Array, ayar = OLAGAN): Promise<Uint8Array> {
  const belge = await PDFDocument.load(bayt, { updateMetadata: false });
  const nesneler = belge.context.enumerateIndirectObjects();
  // Şeffaflık maskeleri resim gibi görünür ama gri kalmak zorundadır.
  const maskeler = new Set<PDFRef>();
  for (const [, o] of nesneler) {
    const m = o instanceof PDFRawStream ? o.dict.get(N('SMask')) : undefined;
    if (m instanceof PDFRef) maskeler.add(m);
  }
  let degisti = false;
  for (const [ref, o] of nesneler) {
    if (!(o instanceof PDFRawStream) || o.dict.lookup(N('Subtype')) !== N('Image') || maskeler.has(ref)) continue;
    try {
      const yeni = await resimKucult(o, ayar);
      if (yeni) {
        belge.context.assign(ref, yeni);
        degisti = true;
      }
    } catch {
      // Çözülemeyen resim olduğu gibi kalır.
    }
  }
  if (!degisti) return bayt;
  const sonuc = await belge.save();
  return sonuc.length < bayt.length ? sonuc : bayt;
}

/**
 * Sınırı aşmayan en iyi sonucu bulur. `yap(i)` i. adımın dosyasını verir, 0 dosyanın olduğu gibi hâlidir.
 * Hiçbiri sığmazsa en küçüğü döner.
 */
export async function sigdir(
  yap: (adim: number) => Promise<Uint8Array>,
  adet: number,
  sinir: number,
): Promise<Uint8Array> {
  let enIyi = await yap(0);
  if (enIyi.length <= sinir) return enIyi;
  // Adımlar gittikçe küçülür; ortadan bölerek az denemeyle bulunur.
  let [bas, son] = [1, adet - 1];
  while (bas <= son) {
    const orta = (bas + son) >> 1;
    const d = await yap(orta);
    if (d.length <= sinir ? enIyi.length > sinir || d.length > enIyi.length : d.length < enIyi.length) enIyi = d;
    if (d.length <= sinir) son = orta - 1;
    else bas = orta + 1;
  }
  return enIyi;
}
