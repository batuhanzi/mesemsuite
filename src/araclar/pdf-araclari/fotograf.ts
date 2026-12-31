// Fotoğrafı bir A4 sayfasına sığdırır. Resim yeniden yazıldığı için çekildiği yer gibi gizli bilgiler taşınmaz.
import { PDFDocument } from '@cantoo/pdf-lib';

const A4 = [595.28, 841.89] as const;
/** Daha büyüğü çıktıda fark yaratmaz, belleği zorlar. */
const EN_UZUN = 6000;

/** Resmi kırpmadan sayfaya sığdırır; yatay resim yatay sayfaya konur. */
export function yerlestir(w: number, h: number) {
  const [en, boy] = w > h ? [A4[1], A4[0]] : A4;
  const oran = Math.min(en / w, boy / h);
  const [width, height] = [w * oran, h * oran];
  return { sayfa: [en, boy] as [number, number], yer: { x: (en - width) / 2, y: (boy - height) / 2, width, height } };
}

export async function fotograftanPdf(foto: Blob): Promise<Uint8Array> {
  // Telefon fotoğrafı yan kaydedip "çevir" notu düşer (EXIF); burada not uygulanır.
  const resim = await createImageBitmap(foto, { imageOrientation: 'from-image' });
  const oran = Math.min(1, EN_UZUN / Math.max(resim.width, resim.height));
  const [w, h] = [Math.max(1, Math.round(resim.width * oran)), Math.max(1, Math.round(resim.height * oran))];
  const tuval = new OffscreenCanvas(w, h);
  const c = tuval.getContext('2d', { alpha: false })!;
  c.fillStyle = '#fff';
  c.fillRect(0, 0, w, h);
  c.imageSmoothingQuality = 'high';
  c.drawImage(resim, 0, 0, w, h);
  resim.close();
  const jpeg = await (await tuval.convertToBlob({ type: 'image/jpeg', quality: 0.92 })).arrayBuffer();
  const belge = await PDFDocument.create({ updateMetadata: false });
  const { sayfa, yer } = yerlestir(w, h);
  belge.addPage(sayfa).drawImage(await belge.embedJpg(jpeg), yer);
  return belge.save();
}
