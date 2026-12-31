// Word dosyası (.docx) yazar. Ölçüler noktadır (1/72 inç).
import { strToU8, zipSync } from 'fflate';

export interface Kosu {
  metin: string;
  kalin?: boolean;
  egik?: boolean;
  alti?: boolean;
  boy?: number;
  /** RRGGBB */
  renk?: string;
  yaziTipi?: string;
}
export interface Paragraf {
  tur: 'paragraf';
  kosular: Kosu[];
  hiza?: 'sol' | 'orta' | 'sag' | 'iki';
  /** Sol kenardan uzaklık. */
  sol?: number;
  /** İlk satırın sola göre ek girintisi; eksi olabilir. */
  ilk?: number;
  once?: number;
  /** En az satır aralığı. */
  satir?: number;
  /** Sekme durakları, sol kenardan. */
  sekmeler?: number[];
  sonrakiyleKal?: boolean;
}
export interface Hucre {
  paragraflar: Paragraf[];
  enine?: number;
  boyuna?: number;
  /** RRGGBB */
  zemin?: string;
  dikey?: 'ust' | 'orta' | 'alt';
  /** Kenarların hangisinin çizgili olduğu; verilmezse hepsi. */
  kenar?: { ust: boolean; alt: boolean; sol: boolean; sag: boolean };
}
export interface Tablo {
  tur: 'tablo';
  enler: number[];
  sol?: number;
  satirlar: { hucreler: Hucre[]; boy?: number; baslik?: boolean }[];
  /** Satırları olabildiğince sık dizer. */
  sik?: boolean;
}
export type Blok = Paragraf | Tablo;
export interface Bolum {
  en: number;
  boy: number;
  kenar: { ust: number; alt: number; sol: number; sag: number };
  bloklar: Blok[];
}

const kacir = (s: string) =>
  s
    // XML'in kabul etmediği denetim karakterleri ve yarım kalmış çift harfler.
    .replace(
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g,
      '',
    )
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
/** Nokta → Word'ün yirmide bir noktası. */
const y = (n: number) => Math.round(n * 20);

function kosuXml(k: Kosu): string {
  const oz = [
    k.yaziTipi &&
      `<w:rFonts w:ascii="${kacir(k.yaziTipi)}" w:hAnsi="${kacir(k.yaziTipi)}" w:eastAsia="${kacir(k.yaziTipi)}" w:cs="${kacir(k.yaziTipi)}"/>`,
    k.kalin && '<w:b/>',
    k.egik && '<w:i/>',
    k.renk && `<w:color w:val="${k.renk}"/>`,
    k.boy && `<w:sz w:val="${Math.round(k.boy * 2)}"/><w:szCs w:val="${Math.round(k.boy * 2)}"/>`,
    k.alti && '<w:u w:val="single"/>',
  ]
    .filter(Boolean)
    .join('');
  const metin = k.metin
    .split(/(\t|\n)/)
    .filter(Boolean)
    .map((p) => (p === '\t' ? '<w:tab/>' : p === '\n' ? '<w:br/>' : `<w:t xml:space="preserve">${kacir(p)}</w:t>`))
    .join('');
  return metin && `<w:r>${oz && `<w:rPr>${oz}</w:rPr>`}${metin}</w:r>`;
}

const HIZA = { sol: 'left', orta: 'center', sag: 'right', iki: 'both' };
function paragrafXml(p: Paragraf, ek = ''): string {
  const oz = [
    p.sonrakiyleKal && '<w:keepNext/>',
    p.sekmeler?.length && `<w:tabs>${p.sekmeler.map((s) => `<w:tab w:val="left" w:pos="${y(s)}"/>`).join('')}</w:tabs>`,
    (p.once || p.satir) &&
      `<w:spacing${p.once ? ` w:before="${y(p.once)}"` : ''}${p.satir ? ` w:line="${y(p.satir)}" w:lineRule="atLeast"` : ''}/>`,
    (p.sol || p.ilk) &&
      `<w:ind w:left="${y(p.sol ?? 0)}"${p.ilk ? ` w:${p.ilk > 0 ? 'firstLine' : 'hanging'}="${y(Math.abs(p.ilk))}"` : ''}/>`,
    p.hiza && p.hiza !== 'sol' && `<w:jc w:val="${HIZA[p.hiza]}"/>`,
    ek,
  ]
    .filter(Boolean)
    .join('');
  return `<w:p>${oz && `<w:pPr>${oz}</w:pPr>`}${p.kosular.map(kosuXml).join('')}</w:p>`;
}

const DIKEY = { ust: 'top', orta: 'center', alt: 'bottom' };
function tabloXml(t: Tablo): string {
  // Birden çok satıra yayılan hücreler Word'de her satırda yeniden yazılır.
  const suren = new Map<number, { kalan: number; enine: number; h: Hucre }>();
  const satirlar = t.satirlar.map(({ hucreler, boy, baslik }) => {
    let xml = '';
    let sutun = 0;
    const yaz = (h: Hucre, enine: number, surme: '' | 'restart' | 'continue') => {
      const en = t.enler.slice(sutun, sutun + enine).reduce((a, b) => a + b, 0);
      const k = h.kenar;
      const cizgi = (ad: string, var_: boolean) =>
        `<w:${ad} w:val="${var_ ? 'single' : 'nil'}"${var_ ? ' w:sz="4" w:space="0" w:color="auto"' : ''}/>`;
      const oz = [
        `<w:tcW w:w="${y(en)}" w:type="dxa"/>`,
        enine > 1 && `<w:gridSpan w:val="${enine}"/>`,
        surme && `<w:vMerge${surme === 'restart' ? ' w:val="restart"' : ''}/>`,
        k &&
          `<w:tcBorders>${cizgi('top', k.ust)}${cizgi('left', k.sol)}${cizgi('bottom', k.alt)}${cizgi('right', k.sag)}</w:tcBorders>`,
        h.zemin && `<w:shd w:val="clear" w:color="auto" w:fill="${h.zemin}"/>`,
        h.dikey && `<w:vAlign w:val="${DIKEY[h.dikey]}"/>`,
      ]
        .filter(Boolean)
        .join('');
      const icerik = surme === 'continue' ? '' : h.paragraflar.map((p) => paragrafXml(p)).join('');
      xml += `<w:tc><w:tcPr>${oz}</w:tcPr>${icerik || '<w:p/>'}</w:tc>`;
      sutun += enine;
    };
    const surenler = () => {
      for (let s = suren.get(sutun); s; s = suren.get(sutun)) {
        const yer = sutun;
        yaz(s.h, s.enine, 'continue');
        if (--s.kalan <= 0) suren.delete(yer);
      }
    };
    for (const h of hucreler) {
      surenler();
      if (sutun >= t.enler.length) break;
      const enine = Math.min(h.enine ?? 1, t.enler.length - sutun);
      const boyuna = h.boyuna ?? 1;
      if (boyuna > 1) suren.set(sutun, { kalan: boyuna - 1, enine, h });
      // Yeni konan hücre kendi satırında "süren" sayılmaz; yazılınca sütun ilerler.
      yaz(h, enine, boyuna > 1 ? 'restart' : '');
    }
    surenler();
    while (sutun < t.enler.length)
      yaz({ paragraflar: [], kenar: { ust: false, alt: false, sol: false, sag: false } }, 1, '');
    const oz = `<w:cantSplit/>${boy ? `<w:trHeight w:val="${y(boy)}" w:hRule="atLeast"/>` : ''}${baslik ? '<w:tblHeader/>' : ''}`;
    return `<w:tr><w:trPr>${oz}</w:trPr>${xml}</w:tr>`;
  });
  const kenar = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV']
    .map((k) => `<w:${k} w:val="single" w:sz="4" w:space="0" w:color="auto"/>`)
    .join('');
  const ic = t.sik ? 2 : 5;
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${y(t.enler.reduce((a, b) => a + b, 0))}" w:type="dxa"/>` +
    `<w:tblInd w:w="${y(t.sol ?? 0)}" w:type="dxa"/><w:tblBorders>${kenar}</w:tblBorders><w:tblLayout w:type="fixed"/>` +
    `<w:tblCellMar><w:left w:w="${y(ic)}" w:type="dxa"/><w:right w:w="${y(ic)}" w:type="dxa"/></w:tblCellMar></w:tblPr>` +
    `<w:tblGrid>${t.enler.map((e) => `<w:gridCol w:w="${y(e)}"/>`).join('')}</w:tblGrid>${satirlar.join('')}</w:tbl>`
  );
}

const bolumXml = ({ en, boy, kenar: k }: Bolum) =>
  `<w:sectPr><w:pgSz w:w="${y(en)}" w:h="${y(boy)}"${en > boy ? ' w:orient="landscape"' : ''}/>` +
  `<w:pgMar w:top="${y(k.ust)}" w:right="${y(k.sag)}" w:bottom="${y(k.alt)}" w:left="${y(k.sol)}" w:header="${y(Math.min(36, k.ust))}" w:footer="${y(Math.min(36, k.alt))}" w:gutter="0"/></w:sectPr>`;

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const PAKET = 'http://schemas.openxmlformats.org/package/2006';
const BAG = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const TUR = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

/** Her bölüm yeni sayfada başlar. `yaziTipi` ve `boy` belgenin genel yazısıdır. */
export function docxYaz(bolumler: Bolum[], genel: { yaziTipi: string; boy: number }): Uint8Array {
  const govde = bolumler
    .map((b, i) => {
      const xml = b.bloklar.map((x, j) => {
        if (x.tur === 'paragraf') return paragrafXml(x);
        // Word art arda gelen iki tabloyu birleştirir, araya boş paragraf gerekir.
        return tabloXml(x) + (b.bloklar[j + 1]?.tur === 'paragraf' ? '' : KUCUK);
      });
      const son = i === bolumler.length - 1;
      return xml.join('') + (son ? (xml.length ? '' : '<w:p/>') + bolumXml(b) : bolumSonu(b));
    })
    .join('');
  const dosyalar: Record<string, string> = {
    '[Content_Types].xml': `${XML}<Types xmlns="${PAKET}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${TUR}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TUR}.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PAKET}/relationships"><Relationship Id="rId1" Type="${BAG}/officeDocument" Target="word/document.xml"/></Relationships>`,
    'word/_rels/document.xml.rels': `${XML}<Relationships xmlns="${PAKET}/relationships"><Relationship Id="rId1" Type="${BAG}/styles" Target="styles.xml"/></Relationships>`,
    'word/styles.xml': `${XML}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${kacir(genel.yaziTipi)}" w:hAnsi="${kacir(genel.yaziTipi)}" w:eastAsia="${kacir(genel.yaziTipi)}" w:cs="${kacir(genel.yaziTipi)}"/><w:sz w:val="${Math.round(genel.boy * 2)}"/><w:szCs w:val="${Math.round(genel.boy * 2)}"/><w:lang w:val="tr-TR"/></w:rPr></w:rPrDefault><w:pPrDefault/></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`,
    'word/document.xml': `${XML}<w:document ${W}><w:body>${govde}</w:body></w:document>`,
  };
  return zipSync(Object.fromEntries(Object.entries(dosyalar).map(([ad, s]) => [ad, strToU8(s)])), { level: 6 });
}
// Bölüm ve tablo sonundaki zorunlu boş paragraflar yer kaplamasın diye 1 punto yazılır.
const KUCUK_OZ = '<w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/>';
const KUCUK = `<w:p><w:pPr>${KUCUK_OZ}<w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>`;
const bolumSonu = (b: Bolum) => `<w:p><w:pPr>${KUCUK_OZ}<w:rPr><w:sz w:val="2"/></w:rPr>${bolumXml(b)}</w:pPr></w:p>`;
