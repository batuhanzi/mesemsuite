import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { gecerliTc, sorun } from '../betikler/gizlilik-denetimi.mjs';
import { temaOku, temaYaz } from '../src/ana/ayarlar';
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
});
test('tema tercihi saklanır, bozuk dosyada açık tema kullanılır', () => {
  const dosya = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mesem-')), 'ayarlar.json');
  expect(temaOku(dosya)).toBe('acik');
  temaYaz(dosya, 'koyu');
  expect(temaOku(dosya)).toBe('koyu');
  fs.writeFileSync(dosya, '{bozuk');
  expect(temaOku(dosya)).toBe('acik');
});
