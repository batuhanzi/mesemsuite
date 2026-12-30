import * as pdfjs from 'pdfjs-dist';
import isci from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { Oge } from './oge';

pdfjs.GlobalWorkerOptions.workerSrc = isci;

export async function pdfOku(data: Uint8Array): Promise<Oge[][]> {
  const gorev = pdfjs.getDocument({ data, verbosity: 0 });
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
