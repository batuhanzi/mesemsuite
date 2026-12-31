import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { gecerliTc, sorun } from '../betikler/gizlilik-denetimi.mjs';
import { ayarOku, ayarYaz } from '../src/ana/ayarlar';
import { dosyaAdi, siraliAdlar } from '../src/ana/dosyaAdi';
import { denetle, type Durum, indirmeAdresi, kurulumAdresi } from '../src/ana/guncelleme';
import { guncelleyici } from '../src/ana/guncelleyici';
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
test('kurulum dosyası yalnızca özeti biliniyorsa indirilir', async () => {
  const digest = 'sha256:' + 'a'.repeat(64);
  const v = (ek: object) =>
    d(cevap({ tag_name: 'v1.0.0', assets: [{ name: 'MESEMSUITE-Kurulum-1.0.0.exe', size: 5, digest, ...ek }] }));
  expect(await v({})).toMatchObject({ durum: 'yeni', paket: { boyut: 5, ozet: 'a'.repeat(64) } });
  for (const ek of [{ digest: null }, { digest: 'md5:1' }, { size: 0 }, { name: 'baska.exe' }])
    expect(await v(ek)).toMatchObject({ durum: 'yeni', paket: undefined });
  expect(kurulumAdresi('a/b', '1.0.0')).toBe(
    'https://github.com/a/b/releases/download/v1.0.0/MESEMSUITE-Kurulum-1.0.0.exe',
  );
});
test('program içinden güncelleme', async () => {
  const klasor = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mesem-')), 'guncelleme');
  const icerik = Buffer.from('kurulum'.repeat(50));
  const notlar = [{ surum: '1.1.0', metin: '- yeni' }];
  const paket = { boyut: icerik.length, ozet: createHash('sha256').update(icerik).digest('hex') };
  const yeni: Durum = { durum: 'yeni', surum: '1.1.0', notlar, paket };
  const exe = path.join(klasor, 'MESEMSUITE-Kurulum-1.1.0.exe');
  const kur = (ek: Partial<Parameters<typeof guncelleyici>[0]> = {}) => {
    const haller: string[] = [];
    const baslatilan: string[] = [];
    const g = guncelleyici({
      klasor,
      surum: '1.0.0',
      kurulu: true,
      denetle: async () => yeni,
      getir: async () => new Response(icerik),
      baslat: async (d) => void baslatilan.push(d),
      bildir: (x) => haller.at(-1) !== x.durum && haller.push(x.durum),
      ...ek,
    });
    return { g, haller, baslatilan };
  };

  // Kullanıcı basmadan hiçbir şey inmez; indirmeden kurulmaz.
  let k = kur({ getir: () => expect.unreachable('inmemeli') });
  expect((await k.g.denetle(true)).durum).toBe('yeni');
  expect(fs.existsSync(klasor)).toBe(false);

  // Bozuk, eksik, fazla ve hatalı yanıtlar
  for (const [yanit, son] of [
    [new Response(Buffer.from('X'.repeat(icerik.length))), 'bozuk'],
    [new Response(Buffer.concat([icerik, icerik])), 'bozuk'],
    [new Response(icerik.subarray(5)), 'inmedi'],
    [new Response('', { status: 404 }), 'inmedi'],
  ] as const) {
    k = kur({ getir: async () => yanit });
    await k.g.denetle(true);
    await k.g.indir();
    expect(k.haller.at(-1)).toBe(son);
    expect(fs.existsSync(klasor)).toBe(false);
  }

  // Takılan indirme bırakılır, vazgeçilen indirme ilk hâline döner; yarım dosya kalmaz.
  const takilan = async (_s: string, sinyal: AbortSignal) =>
    new Response(
      new ReadableStream({
        start(c) {
          c.enqueue(icerik.subarray(0, 9));
          sinyal.addEventListener('abort', () => c.error(new Error('kesildi')));
        },
      }),
    );
  k = kur({ getir: takilan, bekleme: 50 });
  await k.g.denetle(true);
  await k.g.indir();
  expect(k.haller.at(-1)).toBe('inmedi');
  k = kur({ getir: takilan });
  await k.g.denetle(true);
  const inme = k.g.indir();
  await new Promise((r) => setTimeout(r, 30));
  expect(fs.existsSync(exe + '.yarim')).toBe(true);
  k.g.vazgec();
  await inme;
  expect(k.haller).toEqual(['yeni', 'iniyor', 'yeni']);
  expect(fs.existsSync(klasor)).toBe(false);

  // Baştan sona
  k = kur();
  await k.g.denetle(true);
  await k.g.indir();
  expect(k.haller).toEqual(['yeni', 'iniyor', 'inceleniyor', 'hazir']);
  await k.g.kur();
  expect(k.baslatilan).toEqual([exe]);

  // Kurmadan kapatılırsa sonraki açılışta internet olmadan da hazırdır.
  k = kur({ denetle: async () => ({ durum: 'hata' }) });
  expect(await k.g.kurulanNotlar()).toEqual([]);
  expect((await k.g.denetle(false)).durum).toBe('hazir');
  expect((await k.g.denetle(true)).durum).toBe('hazir');
  // Kurulum başlamazsa dosya durur, yeniden denenebilir.
  k = kur({ baslat: () => Promise.reject(new Error()) });
  await k.g.denetle(true);
  await k.g.kur();
  expect(k.haller.at(-1)).toBe('baslamadi');
  expect(fs.existsSync(exe)).toBe(true);
  // Kurulumsuz sürüm kendini değiştirmez, bekleyen dosyaya da dokunmaz.
  k = kur({ kurulu: false });
  expect((await k.g.denetle(true)).durum).toBe('elle');
  expect(fs.existsSync(exe)).toBe(true);
  // Beklerken bozulan dosya kurulmaz.
  k = kur();
  await k.g.denetle(true);
  fs.appendFileSync(exe, 'x');
  await k.g.kur();
  expect(k.haller.at(-1)).toBe('bozuk');
  expect(k.baslatilan).toEqual([]);

  // Yeni sürüm açılınca notlar gelir, inen dosya silinir.
  k = kur();
  await k.g.denetle(true);
  await k.g.indir();
  k = kur({ surum: '1.1.0', denetle: async () => ({ durum: 'guncel' }) });
  expect(await k.g.kurulanNotlar()).toEqual(notlar);
  expect(fs.existsSync(exe)).toBe(false);
  expect((await k.g.denetle(true)).durum).toBe('guncel');
  // Yayından geri çekilen sürüm kurulmaz.
  k = kur();
  await k.g.denetle(true);
  await k.g.indir();
  k = kur({ denetle: async () => ({ durum: 'guncel' }) });
  expect((await k.g.denetle(true)).durum).toBe('guncel');
  expect(fs.existsSync(klasor)).toBe(false);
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
  expect(sorun('simge/kurulum.nsh', '')).toBeNull();
  expect(sorun('simge/kurulum.nsh', 'no: ' + tc)).toBeTruthy();
  for (const ad of [
    'docs/baska.png',
    'simge/baska.nsh',
    'kurulum.nsh',
    'src/docs/paylasim.png',
    'docs/paylasim.png.pdf',
  ])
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
