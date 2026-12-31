import { PDFDocument, PDFName, PDFRawStream, PDFString, StandardFonts } from '@cantoo/pdf-lib';
import { inflateSync } from 'node:zlib';
import { expect, test } from 'vitest';
import { yerlestir } from '../src/araclar/pdf-araclari/fotograf';
import { olustur, type Sayfa } from '../src/araclar/pdf-araclari/islem';
import { cevirYer, tcBul, tcMi } from '../src/araclar/pdf-araclari/karart';
import { sigdir } from '../src/araclar/pdf-araclari/kucult';

const TC = '9'.repeat(10) + '0';
const yazi = (s: string, x: number, y = 100, w = s.length * 6) => ({
  s,
  x,
  y,
  w,
  boy: 10,
  kalin: false,
  egik: false,
  yaziTipi: 'Arial',
});
const bul = (...yazilar: ReturnType<typeof yazi>[]) => tcBul({ en: 600, boy: 800, yazilar, cizgiler: [] });

test('T.C. kimlik no bulma', () => {
  expect(tcMi(TC)).toBe(true);
  expect(tcMi(TC.slice(0, 10) + '1')).toBe(false);
  expect(tcMi('0' + TC.slice(1))).toBe(false);
  expect(bul(yazi('No:', 50), yazi(TC, 80))).toHaveLength(1);
  // Yeri: yazının tamamını örter.
  const [a] = bul(yazi(`T.C.:${TC},`, 60));
  expect(a.x * 600).toBeLessThan(60 + 5 * 6);
  expect((a.x + a.w) * 600).toBeGreaterThan(60 + 16 * 6);
  expect(a.y * 800).toBeLessThan(91);
  expect((a.y + a.h) * 800).toBeGreaterThan(101);
  // Kutucuklara ya da aralıklı yazılmış.
  expect(bul(...[...TC].map((r, i) => yazi(r, 50 + i * 18)))).toHaveLength(1);
  expect(bul(yazi('999', 50), yazi('999', 74), yazi('999', 98), yazi('90', 122))).toHaveLength(1);
  // Yan sütundaki ya da araya nokta giren sayılar, daha uzun numaralar.
  expect(bul(yazi('9', 50), yazi(TC.slice(1), 300))).toHaveLength(0);
  expect(bul(yazi('999.999.999.90', 50))).toHaveLength(0);
  expect(bul(yazi('1' + TC, 50))).toHaveLength(0);
  expect(bul(yazi(TC, 50), yazi(TC, 200), yazi(TC, 50, 200))).toHaveLength(3);
});
test('alan sayfayla birlikte döner', () => {
  const a = { x: 0.1, y: 0.2, w: 0.3, h: 0.05 };
  const d = cevirYer(a, 90);
  expect([d.x, d.y, d.w, d.h].map((n) => +n.toFixed(3))).toEqual([0.75, 0.1, 0.05, 0.3]);
  for (const aci of [0, 90, 180, 270]) {
    const g = cevirYer(cevirYer(a, aci), 360 - aci);
    expect([g.x, g.y, g.w, g.h].map((n) => +n.toFixed(6))).toEqual([0.1, 0.2, 0.3, 0.05]);
  }
});

/** Dosyanın ham hâlinde ve açılmış bütün parçalarında arar. */
async function ara(v: Uint8Array, aranan: string): Promise<boolean> {
  const b = await PDFDocument.load(v);
  const parcalar = [Buffer.from(v).toString('latin1')];
  for (const [, o] of b.context.enumerateIndirectObjects()) {
    parcalar.push(o.toString());
    if (o instanceof PDFRawStream) {
      const c = Buffer.from(o.getContents());
      parcalar.push(c.toString('latin1'));
      try {
        parcalar.push(inflateSync(c).toString('latin1'));
      } catch {
        // Sıkıştırılmamış.
      }
    }
  }
  const hex = Buffer.from(aranan, 'latin1').toString('hex');
  return parcalar.some((p) => p.includes(aranan) || p.toLowerCase().includes(hex));
}
test('karartılan ya da alınmayan sayfanın içeriği yeni dosyaya sızmaz', async () => {
  const b = await PDFDocument.create();
  const tip = await b.embedFont(StandardFonts.Helvetica);
  const [bir, gizli, uc] = [b.addPage([300, 300]), b.addPage([300, 300]), b.addPage([300, 300])];
  bir.drawText('ACIK-1', { font: tip, x: 9, y: 9 });
  gizli.drawText('GIZLI-YAZI', { font: tip, x: 9, y: 9 });
  uc.drawText('ACIK-3', { font: tip, x: 9, y: 9 });
  const c = b.context;
  // Bütün sayfaların paylaştığı kaynak listesinde gizli sayfanın formu, 1. sayfanın kendi formu.
  const form = (s: string) =>
    c.register(c.flateStream(s, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 300, 300] }));
  const ortak = c.obj({
    Font: gizli.node.Resources()!.lookup(PDFName.of('Font'))!,
    XObject: { Gizli: form('(GIZLI-FORM) Tj'), Dis: form('/Ic Do'), Ic: form('(ACIK-FORM) Tj') },
  });
  const ekle = (s: typeof bir, komut: string) => {
    s.node.normalize();
    s.node.addContentStream(c.register(c.flateStream(komut)));
    s.node.set(PDFName.of('Resources'), ortak);
  };
  ekle(bir, 'q /Dis Do Q');
  ekle(gizli, 'q /Gizli Do Q');
  ekle(uc, 'q Q');
  // Gizli sayfadaki not, ona giden bağlantı ve sayfaya iliştirilmiş ek bilgi.
  gizli.node.set(
    PDFName.of('Annots'),
    c.obj([c.obj({ Type: 'Annot', Subtype: 'Text', Contents: PDFString.of('GIZLI-NOT') })]),
  );
  bir.node.set(
    PDFName.of('Annots'),
    c.obj([c.obj({ Type: 'Annot', Subtype: 'Link', Rect: [0, 0, 9, 9], Dest: [gizli.ref, 'Fit'] })]),
  );
  bir.node.set(PDFName.of('PieceInfo'), c.obj({ X: PDFString.of('GIZLI-EK'), S: gizli.ref }));
  await b.attach(new TextEncoder().encode('GIZLI-DOSYA'), 'ek.txt');
  const veri = await b.save();
  for (const s of ['GIZLI-FORM', 'GIZLI-DOSYA', 'ACIK-FORM']) expect(await ara(veri, s)).toBe(true);

  const resim = await PDFDocument.create();
  resim.addPage([300, 300]);
  const karartma = { id: 'k', alanlar: [], bayt: await resim.save() };
  const s = (sira: number, ek = {}): Sayfa => ({ id: `${sira}`, kaynak: 'a', sira, aci: 0, ...ek });
  const icerik = new Map([
    ['a', veri],
    ['k', karartma.bayt],
  ]);
  for (const sayfalar of [[s(0), s(1, { karartma }), s(2)], [s(0), s(2)], [s(0)]]) {
    const v = await olustur(sayfalar, icerik, new Set(['a']));
    expect((await PDFDocument.load(v)).getPageCount()).toBe(sayfalar.length);
    expect(await ara(v, 'GIZLI')).toBe(false);
    expect(await ara(v, 'ACIK-1')).toBe(true);
    expect(await ara(v, 'ACIK-FORM')).toBe(true);
  }
});
test('fotoğraf sayfaya kırpılmadan sığar', () => {
  expect(yerlestir(4000, 3000).sayfa).toEqual([841.89, 595.28]);
  const { sayfa, yer } = yerlestir(3000, 4000);
  expect(sayfa).toEqual([595.28, 841.89]);
  expect(yer.width).toBeCloseTo(595.28);
  expect(yer.height).toBeCloseTo((595.28 * 4) / 3);
  expect(yer.y).toBeCloseTo((841.89 - yer.height) / 2);
});
test('hedef boyuta sığan en iyi adım seçilir', async () => {
  const boylar = [1000, 800, 600, 500, 300, 200];
  const denenen: number[] = [];
  const sec = async (sinir: number) =>
    (
      await sigdir(
        async (i) => {
          denenen.push(i);
          return new Uint8Array(boylar[i]);
        },
        boylar.length,
        sinir,
      )
    ).length;
  expect(await sec(2000)).toBe(1000);
  expect(denenen).toEqual([0]);
  expect(await sec(800)).toBe(800);
  expect(await sec(550)).toBe(500);
  expect(await sec(200)).toBe(200);
  expect(await sec(100)).toBe(200);
});
