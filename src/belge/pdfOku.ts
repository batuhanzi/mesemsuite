import * as pdfjs from 'pdfjs-dist';
import isci from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Oge } from './oge';

pdfjs.GlobalWorkerOptions.workerSrc = isci;

// betikler/ana-derle.mjs bu dosyaları ekranın yanına koyar; hepsi programın içindedir, internetten gelmez.
const EK = new URL('./pdfjs/', document.baseURI).href;
/**
 * `data` işçiye taşınır, sonra kullanılamaz; gerekiyorsa kopyası verilmelidir.
 * `tipAdlari`: yazı tiplerinin adları da okunur (Word'e çevirirken gerekir).
 */
export const pdfAc = (data: Uint8Array, password?: string, tipAdlari = false) =>
  pdfjs.getDocument({
    data,
    password,
    fontExtraProperties: tipAdlari,
    verbosity: 0,
    cMapUrl: EK + 'cmaps/',
    standardFontDataUrl: EK + 'standard_fonts/',
    wasmUrl: EK + 'wasm/',
    // Güvenlik kuralı WebAssembly'ye izin vermez; aynı işi yapan JavaScript kullanılır.
    useWasm: false,
  });
export type PdfBelge = pdfjs.PDFDocumentProxy;

/** Sayfayı tuvale çizer; `en` tuvalin nokta olarak genişliğidir. */
export async function sayfaCiz(belge: PdfBelge, sira: number, canvas: HTMLCanvasElement, en: number, aci = 0) {
  const sayfa = await belge.getPage(sira + 1);
  const rotation = (sayfa.rotate + aci) % 360;
  const v = sayfa.getViewport({ scale: 1, rotation });
  // Yatay sayfa da dik sayfayla aynı kutuya sığar.
  const viewport = sayfa.getViewport({ scale: Math.min(en / v.width, (en * 1.42) / v.height), rotation });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await sayfa.render({ canvas, viewport }).promise;
  sayfa.cleanup();
}

export async function pdfOku(data: Uint8Array): Promise<Oge[][]> {
  const gorev = pdfAc(data);
  try {
    const belge = await gorev.promise;
    const sayfalar: Oge[][] = [];
    for (let n = 1; n <= belge.numPages; n++) {
      const sayfa = await belge.getPage(n);
      const gorunum = sayfa.getViewport({ scale: 1 });
      const ogeler: Oge[] = [];
      for (const i of (await sayfa.getTextContent()).items) {
        if (!('str' in i) || !i.str) continue;
        const t = pdfjs.Util.transform(gorunum.transform, i.transform);
        ogeler.push({ s: i.str, x: t[4], y: t[5], w: i.width, h: Math.hypot(t[2], t[3]) || 8 });
      }
      sayfalar.push(ogeler);
    }
    return sayfalar;
  } finally {
    await gorev.destroy();
  }
}
