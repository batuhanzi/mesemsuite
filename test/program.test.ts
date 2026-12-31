import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { gecerliTc, sorun } from '../betikler/gizlilik-denetimi.mjs';
import { ayarOku, ayarYaz } from '../src/ana/ayarlar';
import { dosyaAdi, siraliAdlar } from '../src/ana/dosyaAdi';
import { denetle, indirmeAdresi } from '../src/ana/guncelleme';
import { bloklar, parcala } from '../src/ekran/bicim';

const cevap =
  (...surumler: object[]) =>
  async () => ({ ok: true, json: async () => surumler });
const d = (getir: Parameters<typeof denetle>[0]['getir'], depo = 'a/b') => denetle({ depo, surum: '0.9.0', getir });

test('güncelleme denetimi', async () => {
  const s = (tag_name: string, body: string | null = '', ek = {}) => ({ tag_name, body, ...ek });
  // Atlanan sürümlerin hepsi, sırasız gelse de en yenisi üstte.
  expect(
    await d(
      cevap(
        s('v0.9.1', 'a'),
        s('v0.10.0', 'b', { html_url: 'https://kotu.example' }),
        s('v0.9.0', 'eski'),
        s('v0.9.2', null),
        s('v2.0.0', 'taslak', { draft: true }),
        s('v3.0.0', 'deneme', { prerelease: true }),
        s('bozuk'),
      ),
    ),
  ).toEqual({
    durum: 'yeni',
    surum: '0.10.0',
    notlar: [
      { surum: '0.10.0', metin: 'b' },
      { surum: '0.9.2', metin: '' },
      { surum: '0.9.1', metin: 'a' },
    ],
  });
  expect(await d(cevap(s('v0.9.0'), s('v0.8.9')))).toEqual({ durum: 'guncel' });
  expect(await d(cevap(s('bozuk')))).toEqual({ durum: 'hata' });
  expect(await d(cevap())).toEqual({ durum: 'hata' });
  expect(await d(() => Promise.reject(new Error()))).toEqual({ durum: 'hata' });
  expect(await d(async () => ({ ok: false, json: async () => ({}) }))).toEqual({ durum: 'hata' });
  expect(await d(() => expect.unreachable('bağlanmamalı'), '')).toEqual({ durum: 'tanimsiz' });
  expect(indirmeAdresi('../x')).toBeNull();
});
test('gizlilik denetimi', () => {
  // Kurala uyan ama uydurma bir numara; depoda bütün hâliyle yazmaz.
  const tc = '100000' + '00146';
  expect(gecerliTc(tc)).toBe(true);
  expect(gecerliTc('12345678901')).toBe(false);
  for (const [ad, icerik] of [
    ['a.md', 'no: ' + tc],
    ['belge.pdf', ''],
    ['a.js', 'JVBER' + 'i0xLjQ'],
    ['foto.png', ''],
  ])
    expect(sorun(ad, icerik)).toBeTruthy();
  expect(sorun('a.tsx', 'merhaba')).toBeNull();
  expect(sorun('docs/paylasim.png', '')).toBeNull();
  for (const ad of ['docs/baska.png', 'src/docs/paylasim.png', 'docs/paylasim.png.pdf'])
    expect(sorun(ad, '')).toBeTruthy();
});
test('tercihler saklanır, bozuk ya da eski dosyada varsayılanlar kullanılır', () => {
  const dosya = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mesem-')), 'ayarlar.json');
  const varsayilan = { tema: 'acik', otomatikDenetim: true, bilgiSurumu: '' };
  expect(ayarOku(dosya)).toEqual(varsayilan);
  ayarYaz(dosya, { tema: 'koyu', otomatikDenetim: false, bilgiSurumu: '0.2.0' });
  expect(ayarOku(dosya)).toEqual({ tema: 'koyu', otomatikDenetim: false, bilgiSurumu: '0.2.0' });
  // 0.1.0 yalnızca temayı yazıyordu.
  fs.writeFileSync(dosya, '{"tema":"koyu"}');
  expect(ayarOku(dosya)).toEqual({ tema: 'koyu', otomatikDenetim: true, bilgiSurumu: '' });
  for (const bozuk of ['{bozuk', 'null']) {
    fs.writeFileSync(dosya, bozuk);
    expect(ayarOku(dosya)).toEqual(varsayilan);
  }
});
test('sürüm notlarının biçimi', () => {
  const duz = (metin: string) => ({ tur: 'duz', metin });
  expect(parcala('a **b** *c* `d` [e](https://x.example)')).toEqual([
    duz('a '),
    { tur: 'kalin', metin: 'b' },
    duz(' '),
    { tur: 'egik', metin: 'c' },
    duz(' '),
    duz('d'),
    duz(' e'),
  ]);
  expect(parcala('2 * 3 * 4 <b>x</b>')).toEqual([duz('2 * 3 * 4 <b>x</b>')]);
  expect(
    bloklar('İlk\r\nsatır\n\n## Yeni\n- bir\n  devamı\n* iki\n\nson\n\n## Hangi dosyayı indirmeliyim?\n- x'),
  ).toEqual([
    { tur: 'yazi', parcalar: [duz('İlk\nsatır')] },
    { tur: 'baslik', parcalar: [duz('Yeni')] },
    { tur: 'liste', maddeler: [[duz('bir devamı')], [duz('iki')]] },
    { tur: 'yazi', parcalar: [duz('son')] },
  ]);
  expect(bloklar('')).toEqual([]);
});
test('kaydedilen dosya adları', () => {
  expect(dosyaAdi('Öğrenci evrakı')).toBe('Öğrenci evrakı');
  expect(dosyaAdi('..\\..\\x/y:z?.pdf')).toBe('x y z');
  expect(dosyaAdi('CON')).toBe('Belge');
  expect(dosyaAdi(null)).toBe('Belge');
  const olan = new Set(['A 2.pdf', 'A (2) 1.pdf']);
  expect(siraliAdlar('A', 2, (x) => olan.has(x))).toEqual(['A (3) 1.pdf', 'A (3) 2.pdf']);
  expect(siraliAdlar('B', 2, (x) => olan.has(x))).toEqual(['B 1.pdf', 'B 2.pdf']);
});
