import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { expect, test } from 'vitest';
import { bosAd } from '../src/ana/dosyaAdi';
import { bolumYap, genelYazi } from '../src/araclar/dosya-donusturme/pdftenWord';
import type { YaziliSayfa } from '../src/belge/pdfYazi';
import { docxYaz } from '../src/belge/docx';
import { turBul } from '../src/belge/tur';
import { bicimKodu, excelHazirla } from '../src/cevirici/excel';
import { turkcesi } from '../src/cevirici/turkce';

const utf16 = (s: string) => Buffer.from(s, 'utf16le');
const ole = (s: string) => new Uint8Array(Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), utf16(s)]));
const zip = (...adlar: string[]) => zipSync(Object.fromEntries(adlar.map((a) => [a, strToU8('x')])));

test('dosya türü içeriğinden bulunur', () => {
  const tur = (v: Uint8Array | string, ad = 'a') => {
    const { tur, uzanti, parolali } = turBul(typeof v === 'string' ? Buffer.from(v, 'latin1') : v, ad);
    return [tur, uzanti, ...(parolali ? ['parolalı'] : [])].join(' ');
  };
  expect(tur('%PDF' + '-1.7', 'a.docx')).toBe('pdf pdf');
  expect(tur('\xff\xd8\xff\xe0', 'a.png')).toBe('resim jpg');
  expect(tur('\x89PNG\r\n')).toBe('resim png');
  expect(tur(zip('word/document.xml'), 'a.zip')).toBe('word docx');
  expect(tur(zip('xl/workbook.xml'), 'a.xlsm')).toBe('excel xlsm');
  expect(tur(ole('WordDocument'), 'a.doc')).toBe('word doc');
  expect(tur(ole('Workbook'), 'a.doc')).toBe('excel xls');
  expect(tur(ole('EncryptedPackage'), 'a.xlsx')).toBe('excel xlsx parolalı');
  expect(tur('{\\rtf1', 'a.doc')).toBe('word rtf');
  expect(tur('<html><table>', 'liste.xls')).toBe('excel xls');
  expect(tur('<html><table>', 'a.html')).toBe(' html');
  expect(tur('bozuk', 'a.docx')).toBe(' docx');
  expect(turBul(Buffer.from('\0\0\0\x18ftypheic', 'latin1'), 'IMG.heic').heic).toBe(true);
});
test('var olan dosyanın üstüne yazılmaz', () => {
  const olan = new Set(['Liste.pdf', 'Liste (2).pdf']);
  expect(bosAd('Liste', 'pdf', (a) => olan.has(a))).toBe('Liste (3).pdf');
  expect(bosAd('Liste', 'docx', (a) => olan.has(a))).toBe('Liste.docx');
});
test('Word dosyası yazılır', () => {
  const z = unzipSync(
    docxYaz(
      [
        {
          en: 595,
          boy: 842,
          kenar: { ust: 50, alt: 50, sol: 50, sag: 50 },
          bloklar: [{ tur: 'paragraf', kosular: [{ metin: 'Ağrı & <İğdır>', kalin: true }], hiza: 'orta' }],
        },
      ],
      { yaziTipi: 'Calibri', boy: 11 },
    ),
  );
  const xml = strFromU8(z['word/document.xml']);
  expect(xml).toContain('Ağrı &amp; &lt;İğdır&gt;');
  expect(xml).toContain('<w:jc w:val="center"/>');
  expect(Object.keys(z)).toContain('[Content_Types].xml');
});
test('gün ve ay adları Türkçeleşir', () => {
  expect(turkcesi('December', 'Dec')).toBe('Aralık');
  expect(turkcesi('Dec', null)).toBe('Ara');
  expect(turkcesi('Thursday', null)).toBe('Perşembe');
  expect(turkcesi('May', 'May')).toBe('Mayıs');
  expect(turkcesi('Gregorian', null)).toBe(null);
});
test('PDF yazısı Word paragraflarına ve tablosuna dönüşür', () => {
  const yazi = (s: string, x: number, y: number, kalin = false) => ({
    ...{ s, x, y, w: s.length * 6, boy: 11, kalin, egik: false, yaziTipi: 'Calibri' },
  });
  const cizgi = (x1: number, y1: number, x2: number, y2: number) => ({ x1, y1, x2, y2 });
  const sayfa: YaziliSayfa = {
    en: 595,
    boy: 842,
    yazilar: [
      yazi('BAŞLIK', 70, 80, true),
      yazi('Adı', 75, 214),
      yazi('Dalı', 275, 214),
      yazi('Örnek', 75, 234),
      yazi('Aşçılık', 275, 234),
    ],
    cizgiler: [
      ...[200, 220, 240].map((y) => cizgi(70, y, 470, y)),
      ...[70, 270, 470].map((x) => cizgi(x, 200, x, 240)),
    ],
  };
  const { bloklar } = bolumYap(sayfa, genelYazi([sayfa]));
  expect(JSON.stringify(bloklar[0])).toContain('"BAŞLIK"');
  const tablo = bloklar.find((b) => b.tur === 'tablo');
  const hucreler = tablo?.satirlar.map((s) =>
    s.hucreler.map((h) => h.paragraflar.flatMap((p) => p.kosular.map((k) => k.metin)).join('')),
  );
  expect(hucreler).toEqual([
    ['Adı', 'Dalı'],
    ['Örnek', 'Aşçılık'],
  ]);
});
test('Excel sayfası A4 kâğıda sığdırılır', () => {
  const sayfa = `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols>${Array.from({ length: 12 }, (_, i) => `<col min="${i + 1}" max="${i + 1}" width="25" customWidth="1"/>`).join('')}</cols><sheetData><row r="1"><c r="L1"><v>1</v></c></row></sheetData></worksheet>`;
  const veri = zipSync({ 'xl/workbook.xml': strToU8('<workbook/>'), 'xl/worksheets/sheet1.xml': strToU8(sayfa) });
  const oku = (sigdir: boolean) => strFromU8(unzipSync(excelHazirla(veri, sigdir))['xl/worksheets/sheet1.xml']);
  expect(oku(true)).toMatch(/fitToWidth="1"/);
  expect(oku(true)).toMatch(/orientation="landscape"/);
  expect(oku(false)).not.toMatch(/fitToWidth="1"/);
  expect(oku(false)).toMatch(/paperSize="9"/);
});
test('biçim kodlarındaki dil etiketi kalkar', () => {
  expect(bicimKodu('[$-41F]dd mmmm yyyy')).not.toContain('41F');
});
