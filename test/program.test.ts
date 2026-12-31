import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { gecerliTc, sorun } from '../betikler/gizlilik-denetimi.mjs';
import { ayarOku, ayarYaz } from '../src/ana/ayarlar';
import { denetle, indirmeAdresi } from '../src/ana/guncelleme';

const cevap =
  (tag_name: string, body = '') =>
  async () => ({ ok: true, json: async () => ({ tag_name, body, html_url: 'https://kotu.example' }) });
const d = (getir: Parameters<typeof denetle>[0]['getir'], depo = 'a/b') => denetle({ depo, surum: '0.9.0', getir });

test('güncelleme denetimi', async () => {
  expect(await d(cevap('v0.10.0', 'not'))).toEqual({ durum: 'yeni', surum: '0.10.0', notlar: 'not' });
  expect(await d(cevap('v0.9.0'))).toEqual({ durum: 'guncel' });
  expect(await d(cevap('v0.8.9'))).toEqual({ durum: 'guncel' });
  expect(await d(cevap('bozuk'))).toEqual({ durum: 'hata' });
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
  const varsayilan = { tema: 'acik', otomatikDenetim: true };
  expect(ayarOku(dosya)).toEqual(varsayilan);
  ayarYaz(dosya, { tema: 'koyu', otomatikDenetim: false });
  expect(ayarOku(dosya)).toEqual({ tema: 'koyu', otomatikDenetim: false });
  // 0.1.0 yalnızca temayı yazıyordu.
  fs.writeFileSync(dosya, '{"tema":"koyu"}');
  expect(ayarOku(dosya)).toEqual({ tema: 'koyu', otomatikDenetim: true });
  for (const bozuk of ['{bozuk', 'null']) {
    fs.writeFileSync(dosya, bozuk);
    expect(ayarOku(dosya)).toEqual(varsayilan);
  }
});
