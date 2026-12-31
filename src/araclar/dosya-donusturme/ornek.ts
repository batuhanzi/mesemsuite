// "Dene" düğmesinin açtığı belgeler: örnek bir yazı ve geniş bir liste. Kişiler ve bilgiler örnektir.
import { strToU8, zipSync } from 'fflate';
import { docxYaz, type Hucre, type Paragraf } from '../../belge/docx';

const p = (metin: string, ek: Partial<Paragraf> = {}, kalin = false): Paragraf => ({
  tur: 'paragraf',
  kosular: [{ metin, ...(kalin && { kalin }) }],
  ...ek,
});
const ALANLAR = ['Yiyecek İçecek Hizmetleri', 'Güzellik Hizmetleri', 'Motorlu Araçlar Teknolojisi'];
const DALLAR = ['Aşçılık', 'Kuaförlük', 'Otomotiv Mekanikerliği'];

function yazi(): Uint8Array {
  const orta = { hiza: 'orta' as const };
  const metin = { hiza: 'iki' as const, ilk: 35, once: 8 };
  const hucre = (s: string, kalin = false): Hucre => ({ paragraflar: [p(s, {}, kalin)] });
  return docxYaz(
    [
      {
        en: 595.3,
        boy: 841.9,
        kenar: { ust: 71, alt: 71, sol: 71, sag: 71 },
        bloklar: [
          p('T.C.', orta, true),
          p('ÖRNEK KAYMAKAMLIĞI', orta, true),
          p('Örnek Mesleki Eğitim Merkezi Müdürlüğü', orta, true),
          p('Konu\t: Kayıt kabul işlemi (örnek yazı)', { once: 28, sekmeler: [45] }),
          p('ÖRNEK KİŞİ’YE', { ...orta, once: 24 }),
          p(
            'Merkezimize yaptığınız başvuru incelenmiş, belgeleriniz tamam bulunmuştur. Kaydınız aşağıda yazılı alan ve dala yapılmıştır.',
            metin,
          ),
          p('İşletmede mesleki eğitiminize başlayabilmeniz için sözleşmenizi imzalamanız gerekir.', metin),
          p('Bilgilerinizi rica ederim.', { ...metin, once: 8 }),
          p('', { once: 6 }),
          {
            tur: 'tablo',
            enler: [150, 170, 130],
            satirlar: [
              { hucreler: ['Adı Soyadı', 'Alanı', 'Dalı'].map((s) => hucre(s, true)) },
              { hucreler: ['Örnek Kişi', ALANLAR[0], DALLAR[0]].map((s) => hucre(s)) },
            ],
          },
          p('Örnek Müdür\nOkul Müdürü', { hiza: 'sag', once: 40 }),
        ],
      },
    ],
    { yaziTipi: 'Times New Roman', boy: 12 },
  );
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const PAKET = 'http://schemas.openxmlformats.org/package/2006';
const OFIS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const EXCEL = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const TUR = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
function liste(): Uint8Array {
  const basliklar = [
    'Sıra',
    'Adı Soyadı',
    'Kayıt tarihi',
    'Alanı',
    'Dalı',
    'İşletmesi',
    'Sınıfı',
    'Ücreti',
    'Açıklama',
  ];
  const enler = [6, 22, 14, 30, 24, 32, 9, 14, 26];
  const metin = (s: string, bicim: number) => `<c r="@" s="${bicim}" t="inlineStr"><is><t>${s}</t></is></c>`;
  const sayi = (n: number, bicim: number) => `<c r="@" s="${bicim}"><v>${n}</v></c>`;
  const satirlar = [
    [metin('ÖRNEK MESLEKİ EĞİTİM MERKEZİ ÖĞRENCİ LİSTESİ', 1)],
    basliklar.map((b) => metin(b, 2)),
    ...Array.from({ length: 24 }, (_, i) => [
      sayi(i + 1, 3),
      metin(`Örnek Öğrenci ${i + 1}`, 3),
      sayi(46266 + i, 4),
      metin(ALANLAR[i % 3], 3),
      metin(DALLAR[i % 3], 3),
      metin(`Örnek İşletme ${(i % 7) + 1}`, 3),
      sayi(9 + (i % 4), 3),
      sayi(8000 + i * 125.5, 5),
      metin(i % 5 ? '' : 'Sözleşmesi bekleniyor', 3),
    ]),
  ];
  const govde = satirlar
    .map(
      (s, r) =>
        `<row r="${r + 1}">${s.map((h, k) => h.replace('@', `${String.fromCharCode(65 + k)}${r + 1}`)).join('')}</row>`,
    )
    .join('');
  const xf = (tip: number, dolgu: number, kenar: number, bicim: number, hiza = '') =>
    `<xf numFmtId="${bicim}" fontId="${tip}" fillId="${dolgu}" borderId="${kenar}" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${hiza ? ` applyAlignment="1"><alignment horizontal="${hiza}"/></xf>` : '/>'}`;
  const cizgi = ['left', 'right', 'top', 'bottom'].map((k) => `<${k} style="thin"/>`).join('');
  const dosyalar: Record<string, string> = {
    '[Content_Types].xml': `${XML}<Types xmlns="${PAKET}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TUR}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TUR}.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${TUR}.styles+xml"/></Types>`,
    '_rels/.rels': `${XML}<Relationships xmlns="${PAKET}/relationships"><Relationship Id="rId1" Type="${OFIS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${XML}<workbook xmlns="${EXCEL}" xmlns:r="${OFIS}"><sheets><sheet name="Öğrenciler" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${PAKET}/relationships"><Relationship Id="rId1" Type="${OFIS}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${OFIS}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${XML}<styleSheet xmlns="${EXCEL}"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;₺&quot;"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFDCE6F2"/></patternFill></fill></fills><borders count="2"><border/><border>${cizgi}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="6"><xf/>${xf(1, 0, 0, 0, 'center')}${xf(2, 2, 1, 0)}${xf(0, 0, 1, 0)}${xf(0, 0, 1, 14)}${xf(0, 0, 1, 164)}</cellXfs></styleSheet>`,
    'xl/worksheets/sheet1.xml': `${XML}<worksheet xmlns="${EXCEL}"><cols>${enler.map((e, i) => `<col min="${i + 1}" max="${i + 1}" width="${e}" customWidth="1"/>`).join('')}</cols><sheetData>${govde}</sheetData><mergeCells count="1"><mergeCell ref="A1:I1"/></mergeCells></worksheet>`,
  };
  return zipSync(Object.fromEntries(Object.entries(dosyalar).map(([ad, s]) => [ad, strToU8(s)])));
}

export const ornekDosyalar = () => [
  new File([liste() as Uint8Array<ArrayBuffer>], 'Örnek öğrenci listesi.xlsx'),
  new File([yazi() as Uint8Array<ArrayBuffer>], 'Örnek kabul yazısı.docx'),
];
