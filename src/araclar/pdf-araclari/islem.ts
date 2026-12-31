// PDF birleştirme, bölme ve sayfa düzenleme. Ekrandan bağımsızdır; açılan dosyalara dokunmaz, hep yeni belge üretir.
import { degrees, EncryptedPDFError, PDFDict, PDFDocument, PDFName, PDFNumber } from '@cantoo/pdf-lib';

export interface Kaynak {
  id: string;
  ad: string;
  /** Parolası çözülmüş, düzenlenmeye hazır içerik. */
  bayt: Uint8Array;
  sayfaSayisi: number;
  imzali: boolean;
  parolali: boolean;
}
export interface Sayfa {
  id: string;
  kaynak: string;
  /** Kaynak belgedeki sırası, 0'dan başlar. */
  sira: number;
  /** Eklenen dönüş: 0, 90, 180 ya da 270. */
  aci: number;
}
export type Bicim = 'tek' | 'dosya' | 'sayfa' | 'secili';

const imzaliMi = (belge: PDFDocument) => {
  const form = belge.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  return ((form?.lookupMaybe(PDFName.of('SigFlags'), PDFNumber)?.asNumber() ?? 0) & 1) === 1;
};

/** Parola yalnızca burada kullanılır; dönen içerik parolasızdır, parola saklanmaz. */
export async function kaynakYap(ad: string, veri: Uint8Array, parola?: string): Promise<Kaynak> {
  let parolali = false;
  const ac = () => PDFDocument.load(veri, { updateMetadata: false, ...(parolali && { password: parola ?? '' }) });
  let belge: PDFDocument;
  try {
    belge = await ac();
  } catch (e) {
    if (!(e instanceof EncryptedPDFError)) throw e;
    // Yalnızca değiştirme parolası olan dosyalar boş parolayla açılır.
    parolali = true;
    belge = await ac();
  }
  const imzali = imzaliMi(belge);
  let degisti = parolali;
  if (belge.catalog.has(PDFName.of('AcroForm'))) {
    // Sayfalar başka belgeye geçince form alanları boş kalmasın: yazılanlar sayfaya işlenir.
    try {
      belge.getForm().flatten({ updateFieldAppearances: false });
      degisti = true;
    } catch {
      belge = await ac();
    }
  }
  let bayt = veri;
  if (degisti) {
    // Doğrudan kaydedilirse eski şifreleme bilgisi dosyada kalıyor; sayfalar temiz bir belgeye alınır.
    const temiz = await PDFDocument.create({ updateMetadata: false });
    for (const s of await temiz.copyPages(belge, belge.getPageIndices())) temiz.addPage(s);
    bayt = await temiz.save();
  }
  return {
    id: crypto.randomUUID(),
    ad: ad.replace(/\.pdf$/i, ''),
    bayt,
    sayfaSayisi: belge.getPageCount(),
    imzali,
    parolali,
  };
}

/** Sayfaları verilen sırayla yeni belgeye kopyalar. */
export async function olustur(sayfalar: Sayfa[], icerik: ReadonlyMap<string, Uint8Array>): Promise<Uint8Array> {
  const yeni = await PDFDocument.create({ updateMetadata: false });
  const kopyalar = new Map<string, Awaited<ReturnType<PDFDocument['copyPages']>>[number]>();
  for (const id of new Set(sayfalar.map((s) => s.kaynak))) {
    const alinan = sayfalar.filter((s) => s.kaynak === id);
    // Aynı belgenin sayfaları birlikte kopyalanır; ortak resim ve yazı tipleri tekrarlanmaz.
    const kaynak = await PDFDocument.load(icerik.get(id)!, { updateMetadata: false });
    const sonuc = await yeni.copyPages(
      kaynak,
      alinan.map((s) => s.sira),
    );
    alinan.forEach((s, i) => kopyalar.set(s.id, sonuc[i]));
  }
  for (const s of sayfalar) {
    const sayfa = kopyalar.get(s.id)!;
    sayfa.setRotation(degrees((sayfa.getRotation().angle + s.aci) % 360));
    yeni.addPage(sayfa);
  }
  return yeni.save();
}

/** Kaydedilecek dosyaların her birine girecek sayfalar. */
export function parcalar(sayfalar: Sayfa[], bicim: Bicim, secili: ReadonlySet<string>): Sayfa[][] {
  if (bicim === 'sayfa') return sayfalar.map((s) => [s]);
  if (bicim === 'dosya')
    return [...new Set(sayfalar.map((s) => s.kaynak))].map((k) => sayfalar.filter((s) => s.kaynak === k));
  const alinan = bicim === 'secili' ? sayfalar.filter((s) => secili.has(s.id)) : sayfalar;
  return alinan.length ? [alinan] : [];
}

/** Seçili sayfaları bir sıra öne (-1) ya da arkaya (1) kaydırır. */
export function kaydir(sayfalar: Sayfa[], secili: ReadonlySet<string>, yon: -1 | 1): Sayfa[] {
  const l = [...sayfalar];
  const siralar = l.map((_, i) => i);
  if (yon === 1) siralar.reverse();
  for (const i of siralar) {
    const j = i + yon;
    if (j < 0 || j >= l.length || !secili.has(l[i].id) || secili.has(l[j].id)) continue;
    [l[i], l[j]] = [l[j], l[i]];
  }
  return l;
}

/** Taşınan sayfaları, aralarındaki sırayı koruyarak hedef sayfanın önüne ya da arkasına koyar. */
export function tasi(sayfalar: Sayfa[], tasinan: ReadonlySet<string>, hedef: string, arkasina: boolean): Sayfa[] {
  if (tasinan.has(hedef)) return sayfalar;
  const kalan = sayfalar.filter((s) => !tasinan.has(s.id));
  const yer = kalan.findIndex((s) => s.id === hedef) + (arkasina ? 1 : 0);
  return [...kalan.slice(0, yer), ...sayfalar.filter((s) => tasinan.has(s.id)), ...kalan.slice(yer)];
}
