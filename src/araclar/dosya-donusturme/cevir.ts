// Tek bir dosyanın çevrilmesi. PDF'i çevirici süreci, Word dosyasını bu klasördeki kod üretir.
import { docxYaz } from '../../belge/docx';
import type { PdfBelge } from '../../belge/pdfOku';
import { sayfaOku } from '../../belge/pdfYazi';
import type { TurBilgisi } from '../../belge/tur';
import { exceldenWord } from './exceldenWord';
import { bolumYap, genelYazi } from './pdftenWord';

export type Hedef = 'pdf' | 'word';
export interface Kaynak extends Pick<TurBilgisi, 'uzanti' | 'parolali'> {
  tur: 'pdf' | 'word' | 'excel';
  dosya: File;
  pdf?: PdfBelge;
  taranmis?: boolean;
}

/** Çevrilemezse null. */
export async function cevir(k: Kaynak, hedef: Hedef, sigdir: boolean): Promise<Uint8Array | null> {
  if (k.tur === 'pdf') {
    const sayfalar = [];
    for (let i = 0; i < k.pdf!.numPages; i++) sayfalar.push(await sayfaOku(k.pdf!, i));
    const genel = genelYazi(sayfalar);
    return docxYaz(
      sayfalar.map((s) => bolumYap(s, genel)),
      genel,
    );
  }
  const veri = new Uint8Array(await k.dosya.arrayBuffer());
  const cikti = hedef === 'pdf' ? 'pdf' : 'html';
  const sonuc = await window.mesem.cevir({ veri, tur: k.tur, uzanti: k.uzanti, cikti, sigdir });
  if (!sonuc || hedef === 'pdf') return sonuc;
  const word = exceldenWord(new TextDecoder().decode(sonuc));
  return word && docxYaz(word.bolumler, word.genel);
}
