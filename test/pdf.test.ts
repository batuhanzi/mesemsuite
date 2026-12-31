import { degrees, PDFDocument, StandardFonts } from '@cantoo/pdf-lib';
import { expect, test } from 'vitest';
import { kaydir, kaynakYap, olustur, parcalar, type Sayfa, tasi } from '../src/araclar/pdf-araclari/islem';
import { exifsiz, suzgecsiz } from '../src/araclar/pdf-araclari/kucult';

/** Sayfa genişliği 100, 101... diye gider; kopyalanınca hangi sayfa olduğu buradan anlaşılır. */
async function belge(adet: number, bas: number, parola?: string) {
  const b = await PDFDocument.create();
  const yazi = await b.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < adet; i++) b.addPage([bas + i, 200]).drawText(`s${bas + i}`, { font: yazi, x: 5, y: 50 });
  if (parola !== undefined) await b.encrypt({ userPassword: parola, ownerPassword: 'sahip' });
  return b.save();
}
const s = (kaynak: string, sira: number, aci = 0): Sayfa => ({ id: `${kaynak}${sira}`, kaynak, sira, aci });
const enler = async (v: Uint8Array) =>
  (await PDFDocument.load(v)).getPages().map((p) => [p.getWidth(), p.getRotation().angle]);

test('birleştirme, sıralama ve döndürme', async () => {
  const icerik = new Map([
    ['a', await belge(3, 100)],
    ['b', await belge(2, 200)],
  ]);
  const v = await olustur([s('b', 1), s('a', 2, 90), s('a', 0), s('b', 0, 270)], icerik);
  expect(await enler(v)).toEqual([
    [201, 0],
    [102, 90],
    [100, 0],
    [200, 270],
  ]);
  const d = await PDFDocument.create();
  d.addPage([300, 200]).setRotation(degrees(270));
  expect(await enler(await olustur([s('d', 0, 180)], new Map([['d', await d.save()]])))).toEqual([[300, 90]]);
});
test('parolalı dosya', async () => {
  const v = await belge(2, 100, 'gizli');
  await expect(kaynakYap('x.pdf', v)).rejects.toThrow();
  await expect(kaynakYap('x.pdf', v, 'yanlis')).rejects.toThrow();
  const k = await kaynakYap('Diploma.PDF', v, 'gizli');
  expect(k).toMatchObject({ ad: 'Diploma', sayfaSayisi: 2, parolali: true, imzali: false });
  expect((await PDFDocument.load(k.bayt)).isEncrypted).toBe(false);
  expect(await enler(await olustur([s('k', 1)], new Map([['k', k.bayt]])))).toEqual([[101, 0]]);
  // Yalnızca değiştirme parolası olan dosya parolasız açılır.
  expect(await kaynakYap('y.pdf', await belge(1, 100, ''))).toMatchObject({ sayfaSayisi: 1, parolali: true });
  expect(await kaynakYap('z.pdf', await belge(1, 100))).toMatchObject({ parolali: false });
});
test('form alanına yazılan kaybolmaz', async () => {
  const b = await PDFDocument.create();
  const alan = b.getForm().createTextField('ad');
  alan.setText('Ornek');
  alan.addToPage(b.addPage([200, 200]), { x: 10, y: 10, width: 100, height: 20 });
  const k = await kaynakYap('f.pdf', await b.save());
  const son = await PDFDocument.load(await olustur([s('f', 0)], new Map([['f', k.bayt]])));
  expect(son.getPage(0).node.Resources()!.toString()).toMatch(/XObject/);
});
test('kaydetme biçimleri', () => {
  const l = [s('a', 0), s('b', 0), s('a', 1)];
  const id = (p: Sayfa[][]) => p.map((q) => q.map((x) => x.id).join());
  expect(id(parcalar(l, 'tek', new Set()))).toEqual(['a0,b0,a1']);
  expect(id(parcalar(l, 'dosya', new Set()))).toEqual(['a0,a1', 'b0']);
  expect(id(parcalar(l, 'sayfa', new Set()))).toEqual(['a0', 'b0', 'a1']);
  expect(id(parcalar(l, 'secili', new Set(['a1', 'a0'])))).toEqual(['a0,a1']);
  expect(parcalar(l, 'secili', new Set())).toEqual([]);
});
test('sayfa taşıma', () => {
  const l = [0, 1, 2, 3].map((i) => s('a', i));
  const yaz = (q: Sayfa[]) => q.map((x) => x.sira).join('');
  const sec = (...n: number[]) => new Set(n.map((i) => `a${i}`));
  expect(yaz(kaydir(l, sec(2), -1))).toBe('0213');
  expect(yaz(kaydir(l, sec(0, 1), -1))).toBe('0123');
  expect(yaz(kaydir(l, sec(0, 2), -1))).toBe('0213');
  expect(yaz(kaydir(l, sec(1, 2), 1))).toBe('0312');
  expect(yaz(tasi(l, sec(3), 'a0', false))).toBe('3012');
  expect(yaz(tasi(l, sec(0, 2), 'a3', true))).toBe('1302');
  expect(yaz(tasi(l, sec(0), 'a0', true))).toBe('0123');
});
test('resim yardımcıları', () => {
  const j = Uint8Array.from([0xff, 0xd8, 0xff, 0xe1, 0, 4, 9, 9, 0xff, 0xe0, 0, 3, 7, 0xff, 0xda, 1, 2]);
  expect([...exifsiz(j)]).toEqual([0xff, 0xd8, 0xff, 0xe0, 0, 3, 7, 0xff, 0xda, 1, 2]);
  // Sol, üst, ortalama ve Paeth süzgeçleri.
  const v = Uint8Array.from([1, 1, 1, 1, 2, 1, 1, 1, 3, 1, 1, 1, 4, 1, 1, 1]);
  expect([...suzgecsiz(v, 3, 1)]).toEqual([1, 2, 3, 2, 3, 4, 2, 3, 4, 3, 4, 5]);
});
