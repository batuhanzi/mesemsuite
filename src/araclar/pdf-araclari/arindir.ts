// Belgeden bazı sayfalar alınırken, alınmayanların içeriği yeni dosyaya sızmasın diye bağlarını koparır.
// PDF'te bir bağlantı ya da ortak kaynak listesi, silinen sayfanın yazısını ve resmini peşinden getirebilir.
import {
  decodePDFRawStream,
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFName,
  type PDFObject,
  PDFRawStream,
  PDFStream,
} from '@cantoo/pdf-lib';

const N = PDFName.of;
const SAYFADA_KALAN = new Set(
  ['Type', 'Parent', 'MediaBox', 'CropBox', 'BleedBox', 'TrimBox', 'ArtBox', 'Rotate', 'Resources']
    .concat(['Contents', 'Annots', 'Group', 'UserUnit'])
    .map((a) => N(a)),
);
/** Adıyla çağrılan kaynaklar; içerikte adı geçmeyen atılır. */
const KAYNAKLAR = ['XObject', 'Font', 'Pattern', 'Shading', 'ExtGState', 'Properties'];

/** Bakılan parçalar ve üst listeden kullandıkları adlar. */
type Gorulen = Map<PDFObject, Set<PDFName>>;

const coz = (s: PDFObject | undefined): string => {
  if (!(s instanceof PDFStream)) return '';
  const b = s instanceof PDFRawStream ? decodePDFRawStream(s).decode() : s.getContents();
  let metin = '';
  for (let i = 0; i < b.length; i += 30_000) metin += String.fromCharCode(...b.subarray(i, i + 30_000));
  return metin;
};
const adlar = (icerik: string) =>
  new Set(
    [...icerik.matchAll(/\/([^\s/[\]<>(){}%]+)/g)].map((m) =>
      N(m[1].replace(/#([\da-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16)))),
    ),
  );

/** Kaynak listesini, `gecen` adlara indirilmiş kopyasıyla değiştirir. */
function kaynaklariAyikla(sahip: PDFDict, liste: PDFDict | undefined, gecen: Set<PDFName>, gorulen: Gorulen) {
  if (!liste) return;
  const yeni = liste.clone();
  // Kendi kaynak listesi olmayan parçalar sayfanınkini kullanır, onların adları da sayılır.
  for (let onceki = -1; onceki !== gecen.size;) {
    onceki = gecen.size;
    for (const tur of KAYNAKLAR) {
      const grup = liste.lookup(N(tur));
      if (!(grup instanceof PDFDict)) continue;
      for (const ad of [...gecen]) for (const a of parcaAyikla(grup.lookup(ad), gorulen)) gecen.add(a);
    }
  }
  for (const tur of KAYNAKLAR) {
    const grup = liste.lookup(N(tur));
    if (!(grup instanceof PDFDict)) continue;
    const kalan = grup.clone();
    for (const ad of grup.keys()) if (!gecen.has(ad)) kalan.delete(ad);
    yeni.set(N(tur), kalan);
  }
  sahip.set(N('Resources'), yeni);
}

/** Sayfanın kullandığı form, desen, yazı tipi ve maskeleri de ayıklar; üst listeden kullandığı adları verir. */
function parcaAyikla(p: PDFObject | undefined, gorulen: Gorulen): Set<PDFName> {
  if (!p) return new Set();
  const once = gorulen.get(p);
  if (once) return once;
  const ustten = new Set<PDFName>();
  gorulen.set(p, ustten);
  const bitir = (sahip: PDFDict, gecen: Set<PDFName>) => {
    const liste = sahip.lookup(N('Resources'));
    if (liste instanceof PDFDict) kaynaklariAyikla(sahip, liste, gecen, gorulen);
    else for (const a of gecen) ustten.add(a);
  };
  if (p instanceof PDFDict) {
    const maske = p.lookup(N('SMask'));
    if (maske instanceof PDFDict) for (const a of parcaAyikla(maske.lookup(N('G')), gorulen)) ustten.add(a);
    const harfler = p.lookup(N('CharProcs'));
    if (harfler instanceof PDFDict)
      bitir(p, new Set(harfler.keys().flatMap((k) => [...adlar(coz(harfler.lookup(k)))])));
  } else if (p instanceof PDFStream && p.dict.lookup(N('Subtype')) !== N('Image')) {
    for (const k of ['PieceInfo', 'Metadata', 'OPI', 'Ref']) p.dict.delete(N(k));
    bitir(p.dict, adlar(coz(p)));
  }
  return ustten;
}

/** `alinan` dışındaki sayfaları boşaltır, alınanların onlara giden bağlarını siler. Belgenin kendisini değiştirir. */
export function arindir(belge: PDFDocument, alinan: ReadonlySet<number>) {
  const gorulen = new Map() as Gorulen;
  const sayfalar = belge.getPages();
  for (const [i, { node }] of sayfalar.entries()) {
    if (alinan.has(i)) continue;
    for (const k of node.keys()) if (k !== N('Type') && k !== N('Parent') && k !== N('MediaBox')) node.delete(k);
  }
  for (const [i, { node }] of sayfalar.entries()) {
    if (!alinan.has(i)) continue;
    for (const k of node.keys()) if (!SAYFADA_KALAN.has(k)) node.delete(k);
    const icerik = node.Contents();
    const metin =
      icerik instanceof PDFArray
        ? Array.from({ length: icerik.size() }, (_, j) => coz(icerik.lookup(j))).join('\n')
        : coz(icerik);
    kaynaklariAyikla(node, node.Resources(), adlar(metin), gorulen);
    const notlar = node.Annots();
    for (let j = 0; j < (notlar?.size() ?? 0); j++) {
      const not = notlar!.lookup(j);
      if (!(not instanceof PDFDict)) continue;
      for (const k of ['P', 'Parent', 'Popup', 'IRT', 'Dest', 'AA', 'StructParent']) not.delete(N(k));
      const is = not.lookup(N('A'));
      if (is instanceof PDFDict && is.lookup(N('S')) === N('URI')) is.delete(N('Next'));
      else not.delete(N('A'));
    }
  }
}
