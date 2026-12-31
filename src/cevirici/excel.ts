// Excel dosyasını çevirmeden önce hazırlar: Türkçe biçimler, A4 kâğıt, sütunları sayfaya sığdırma.
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

const TR = '(?:0*41[fF])';
// Dosyada yalnızca numarasıyla geçen ve görünüşü ülkeye göre değişen biçimlerin Türkiye'deki hâli.
const YEREL: Record<number, string> = {
  5: '#,##0\\ "₺"',
  6: '#,##0\\ "₺";[Red]\\-#,##0\\ "₺"',
  7: '#,##0.00\\ "₺"',
  8: '#,##0.00\\ "₺";[Red]\\-#,##0.00\\ "₺"',
  14: 'dd\\.mm\\.yyyy',
  15: 'd\\.mmm\\.yy',
  16: 'd\\.mmm',
  17: 'mmm\\.yy',
  20: 'hh:mm',
  21: 'hh:mm:ss',
  22: 'dd\\.mm\\.yyyy\\ hh:mm',
  42: '#,##0\\ "₺"',
  44: '#,##0.00\\ "₺"',
};

/** Biçim kodundaki Türkiye işaretleri kalkar; programın Türkçe tablosu zaten öyle yazar. */
export const bicimKodu = (kod: string) =>
  kod
    .replace(/\[\$-(?:x-sysdate|0*F800)\][^;]*/i, 'd\\ mmmm\\ yyyy\\ dddd')
    .replace(/\[\$-(?:x-systime|0*F400)\][^;]*/i, 'hh:mm:ss')
    .replace(new RegExp(`\\[\\$([^\\]-]*)-${TR}\\]`, 'g'), (_t, para: string) => (para ? `&quot;${para}&quot;` : ''));

export function bicimler(xml: string): string {
  let s = xml.replace(/(formatCode=")([^"]*)(")/g, (_t, a, kod, c) => a + bicimKodu(kod) + c);
  const olan = new Set([...s.matchAll(/<(?:\w+:)?numFmt\b[^>]*?numFmtId="(\d+)"/g)].map((m) => +m[1]));
  const gereken = [...new Set([...s.matchAll(/<(?:\w+:)?xf\b[^>]*?numFmtId="(\d+)"/g)].map((m) => +m[1]))].filter(
    (n) => YEREL[n] && !olan.has(n),
  );
  if (!gereken.length) return s;
  const kok = /<(\w+:)?styleSheet\b[^>]*>/.exec(s);
  if (!kok) return s;
  const on = kok[1] ?? '';
  const ek = gereken
    .map((n) => `<${on}numFmt numFmtId="${n}" formatCode="${YEREL[n].replaceAll('"', '&quot;')}"/>`)
    .join('');
  const var_ = new RegExp(`<${on}numFmts\\b[^>]*>`).exec(s);
  if (var_ && !var_[0].endsWith('/>')) s = s.replace(var_[0], () => var_[0].replace(/ count="\d+"/, '') + ek);
  else s = s.replace(kok[0], () => `${kok[0]}<${on}numFmts>${ek}</${on}numFmts>`);
  return s;
}

const sutunNo = (ad: string) => [...ad].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
/** Dolu sütunların toplam genişliği, nokta (1/72 inç) olarak. */
export function genislik(xml: string): number {
  let son = 0;
  for (const m of xml.matchAll(/<(?:\w+:)?c\b[^>]*?\br="([A-Z]+)\d+"[^>]*?(\/)?>/g))
    if (!m[2]) son = Math.max(son, sutunNo(m[1]));
  const olagan = Number(/defaultColWidth="([\d.]+)"/.exec(xml)?.[1] ?? 9.14);
  const enler = Array<number>(son).fill(olagan);
  for (const [t] of xml.matchAll(/<(?:\w+:)?col\b[^>]*>/g)) {
    const oku = (ad: string) => Number(new RegExp(`\\b${ad}="([\\d.]+)"`).exec(t)?.[1]);
    const en = /\bhidden="(1|true)"/.test(t) ? 0 : (oku('width') ?? olagan);
    for (let i = oku('min'); i <= Math.min(oku('max'), son); i++) enler[i - 1] = Number.isFinite(en) ? en : olagan;
  }
  // Excel'in sütun genişliği birimi yaklaşık 7 pikseldir.
  return enler.reduce((a, b) => a + b, 0) * 7 * 0.75;
}

/** A4'ün kenar boşlukları çıkınca kalan eni. */
const DIK = 595 - 2 * 50;
const SONRAKILER =
  'headerFooter|rowBreaks|colBreaks|customProperties|cellWatches|ignoredErrors|smartTags|drawing|legacyDrawing|legacyDrawingHF|drawingHF|picture|oleObjects|controls|webPublishItems|tableParts|extLst';
export function sayfaDuzeni(xml: string, sigdir: boolean): string {
  const kok = /<(\w+:)?worksheet\b[^>]*>/.exec(xml);
  if (!kok) return xml;
  const on = kok[1] ?? '';
  const eski = new RegExp(`<${on}pageSetup\\b([^>]*?)/?>(?:</${on}pageSetup>)?`).exec(xml);
  const oz = new Map([...(eski?.[1] ?? '').matchAll(/([\w:]+)="([^"]*)"/g)].map((m) => [m[1], m[2]]));
  // Yazılmamışsa ya da Excel'in kendi varsayılanı Letter ise A4 kullanılır.
  if ((oz.get('paperSize') ?? '1') === '1') oz.set('paperSize', '9');
  let s = eski ? xml.replace(eski[0], '') : xml;
  const zatenSigdirilmis = /\bfitToPage="(1|true)"/.test(xml) && (oz.get('fitToWidth') ?? '1') === '1';
  if (sigdir && !zatenSigdirilmis) {
    const oran = DIK / Math.max(1, genislik(xml));
    const yon = oz.get('orientation');
    if (oran < 0.7 || (oran < 1 && (!yon || yon === 'default'))) oz.set('orientation', 'landscape');
    oz.set('fitToWidth', '1');
    oz.set('fitToHeight', '0');
    oz.delete('scale');
    s = s.replace(new RegExp(`<${on}colBreaks\\b[^>]*?(/>|>[\\s\\S]*?</${on}colBreaks>)`), '');
    const pr = new RegExp(`<${on}sheetPr\\b[^>]*?(/)?>`).exec(s);
    const isaret = `<${on}pageSetUpPr fitToPage="1"/>`;
    if (!pr) s = s.replace(kok[0], () => `${kok[0]}<${on}sheetPr>${isaret}</${on}sheetPr>`);
    else if (pr[1]) s = s.replace(pr[0], () => `${pr[0].slice(0, -2)}>${isaret}</${on}sheetPr>`);
    else {
      s = s.replace(new RegExp(`<${on}pageSetUpPr\\b[^>]*?/>`), '');
      s = s.replace(`</${on}sheetPr>`, () => `${isaret}</${on}sheetPr>`);
    }
  }
  const yeni = `<${on}pageSetup${[...oz].map(([a, d]) => ` ${a}="${d}"`).join('')}/>`;
  const yer = new RegExp(`<${on}(${SONRAKILER})\\b|</${on}worksheet>`).exec(s.slice(s.lastIndexOf('sheetData')));
  if (!yer) return xml;
  const i = s.lastIndexOf('sheetData') + yer.index;
  return s.slice(0, i) + yeni + s.slice(i);
}

export function excelHazirla(veri: Uint8Array, sigdir: boolean): Uint8Array {
  const parcalar = unzipSync(veri);
  for (const ad of Object.keys(parcalar)) {
    const is = /^xl\/styles\.xml$/i.test(ad)
      ? bicimler
      : /^xl\/worksheets\/[^/]+\.xml$/i.test(ad)
        ? (x: string) => sayfaDuzeni(x, sigdir)
        : null;
    if (is) parcalar[ad] = strToU8(is(strFromU8(parcalar[ad])));
  }
  return zipSync(parcalar, { level: 1 });
}
