import fs from 'node:fs';
import { expect, test } from 'vitest';
import { yonlendir } from '../src/belge/yonlendir';
import * as C from '../src/araclar/sgk-gun-hesabi/cekirdek';
import * as S from '../src/araclar/sgk-gun-hesabi/secim';
import { ornekBelge } from '../src/araclar/sgk-gun-hesabi/ornek';

// Uydurma belgelerden okunmuş metinler; gerçek kişi ya da belge içermez.
type Ham = [string, number, number, number, number];
const B = JSON.parse(fs.readFileSync(new URL('./uydurma-belgeler.json', import.meta.url), 'utf8')) as Record<
  string,
  Ham[][]
>;
const belge = (k: string) => C.parse(B[k].map((p) => p.map(([s, x, y, w, h]) => ({ s, x, y, w, h }))));
const asci = (r: C.Kayit) => !!r.kod?.startsWith('5120');
const ayar = (d: C.Dokum, dal: number | null): S.Ayar => ({
  dal,
  secili: S.dalSecimi(d, dal),
  gerekli: 1800,
  dogum: d.dogum || '',
  yasKurali: true,
  itibaren: '',
});

test.each(['a', 'b', 'c'])('belge düzeni %s', (k) => {
  const d = belge(k);
  expect(C.kontrolEt(d).toplam).toBe(1978);
  expect(d.dogum).toBe('1997-05-15');
  expect(d.ad).toBe('ÖRNEK KİŞİ');
  expect(d.uyari).toEqual([]);
  expect(C.hesapla(d.rows, asci).toplam).toBe(1342);
  expect(d.rows.every((r) => r.ad)).toBe(true);
});
test('e-Devlet düzeni', () => {
  const d = belge('d');
  expect(C.kontrolEt(d)).toEqual({ toplam: 2664, toplamTuttu: true, farkYazi: null });
  expect(d.supheli).toEqual([]);
  expect(d.rows.every((r) => r.ad)).toBe(true);
  expect(d.adlar).toEqual({ '9622.02': 'Beden İşçisi (Genel)', '5120.22': 'Aşçı Yardımcısı', '5120.10': 'Aşçı' });
  expect(
    C.hesapla(
      d.rows.filter((r) => r.kod === '5120.10'),
      () => true,
    ),
  ).toMatchObject({ ham: 1944, toplam: 1938, mukerrer: 6 });
  expect(C.donemler(d.rows.filter((r) => r.no === '1023456'))).toEqual([{ bas: '2020-01-01', son: '2024-05-20' }]);
  d.rows[0].gun -= 5;
  expect(C.kontrolEt(d)).toMatchObject({
    toplamTuttu: false,
    farkYazi: expect.stringContaining('2019: okunan 175, belgede 180'),
  });
});
test('iptal, okunamayan satır ve toplam farkı', () => {
  const t = [
    ['Yıl/Ay', 'İşyeri Sicil No', 'Meslek Kodu', 'Gün', 'Belge Mahiyeti'],
    ['2019/01', '1234567', '5120.05', 30, 'A'],
    ['2019/02', '1234567', '', 30, 'A'],
    ['2019/03', '1234567', '5120.05', 30, 'A'],
    ['2019/03', '1234567', '5120.05', 30, 'I'],
    ['2019/04', '1234567', '5120.05', '?', 'A'],
    ['', '', 'Toplam', 99, ''],
  ];
  const d = C.parse([
    t.flatMap((s, i) =>
      s.map((q, j) => ({ s: String(q), x: 30 + j * 100, w: String(q).length * 4, y: 50 + i * 14, h: 8 })),
    ),
  ]);
  expect(C.kontrolEt(d)).toMatchObject({ toplam: 60, toplamTuttu: false });
  expect(d.supheli).toHaveLength(1);
  expect(C.hesapla(d.rows, asci).toplam).toBe(30);
  expect(d.uyari.some((x) => /tam okunamadı/.test(x))).toBe(true);
});
test('"Dene" düğmesinin örneği gerçek belge gibi okunur', () => {
  const d = C.parse(ornekBelge());
  expect(C.hizmetDokumuMu(ornekBelge())).toBe(true);
  expect(d).toMatchObject({ ad: 'ÖRNEK KİŞİ', belgeTarihi: '2025-09-01', uyari: [], supheli: [] });
  expect(C.kontrolEt(d)).toEqual({ toplam: 2230, toplamTuttu: true, farkYazi: null });
  expect(S.grupla(d).map((g) => [g.kod, S.kodAdi(d, g.kod), g.gun])).toEqual([
    ['5120.10', 'Aşçı', 1510],
    ['5120.22', 'Aşçı Yardımcısı', 540],
    ['9622.02', 'Beden İşçisi (Genel)', 180],
  ]);
  // Adından örnek olduğu anlaşılmayan iş yeri olmasın.
  expect(d.rows.every((r) => /^(ÖRNEK|DENEME) /.test(r.ad))).toBe(true);
  expect(S.sonucla(d, ayar(d, 0))).toMatchObject({ toplam: 1500, eksik: 300, dusulen: { ay: 10 } });
});
test('boş ve ilgisiz belge', () => {
  expect(C.parse([[]]).uyari).toHaveLength(1);
  expect(C.parse([[{ s: 'Merhaba dünya', x: 1, y: 1, w: 50, h: 8 }]]).uyari[0]).toMatch(/tanınamadı/);
});
test('eski dört aylık dönem', () =>
  expect(C.aylaraDagit({ yil: 2003, ay: 2, gun: 120 })).toEqual({
    '2003-05': 30,
    '2003-06': 30,
    '2003-07': 30,
    '2003-08': 30,
  }));
test('18 yaş ve başlangıç tarihi sınırı', () => {
  const d = belge('a');
  const secili = () => true;
  expect(C.hesapla(d.rows, secili, { dogum: d.dogum! }).kucuk).toBeGreaterThan(0);
  expect(C.hesapla(d.rows, secili, { dogum: d.dogum!, yasSiniri: 10 }).kucuk).toBe(0);
  expect(C.hesapla(d.rows, asci, { itibaren: '2018-07-01' }).toplam).toBe(450);
});
test('maskeleme kişisel veri bırakmaz', () =>
  expect(C.maskele(belge('a').lines)).not.toMatch(/ÖRNEK|1023456|LOKANTA|1997/));

test('dal seçimi aşçı yardımcısını saymaz, ayrıca gösterir', () => {
  const d = belge('d');
  const a = ayar(d, 0);
  expect(S.sonucla(d, a)).toMatchObject({
    toplam: 1938,
    eksik: 0,
    dusulen: { yas: 0, tarih: 0, ay: 6 },
    durum: '1.800 gün şartını karşılıyor',
  });
  expect(S.sayilmayanBenzerler(d, a)).toEqual([{ kod: '5120.22', ad: 'Aşçı Yardımcısı', gun: 540 }]);
  const hepsi = { ...a, secili: new Set([...a.secili, ...S.kodAnahtarlari(d, '5120.22')]) };
  expect(S.sayilmayanBenzerler(d, hepsi)).toEqual([]);
  expect(S.sonucla(d, { ...a, gerekli: 2000 }).durum).toBe('2.000 güne 62 gün eksik');
});
test('gruplama, özet ve Excel çıktısı', () => {
  const d = belge('d');
  const a = ayar(d, 0);
  expect(S.grupla(d).map((g) => [g.kod, g.gun])).toEqual([
    ['5120.10', 1944],
    ['5120.22', 540],
    ['9622.02', 180],
  ]);
  expect(S.ozetMetni(d, a, 'X')).toContain('Sayılan gün: 1.938 (5 yıl 4 ay 18 gün)');
  d.rows[0].ad = '=1+1';
  for (const r of d.rows) if (r.no === d.rows[0].no) r.ad = '=1+1';
  const satirlar = S.csv(d, a).split('\r\n');
  expect(satirlar).toHaveLength(d.rows.length + 1);
  expect(satirlar[1]).toContain(`"'=1+1"`);
});
test('hizmet dökümünü tanır, başka belgeyi tanımaz', async () => {
  const sayfa = (s: string) => [[{ s, x: 1, y: 1, w: 200, h: 8 }]];
  for (const k of ['a', 'b', 'c', 'd'])
    expect(C.hizmetDokumuMu(B[k].map((p) => p.map(([s, x, y, w, h]) => ({ s, x, y, w, h }))))).toBe(true);
  expect(C.hizmetDokumuMu(sayfa('Öğrenci belgesi 2026'))).toBe(false);
  const parolali = Object.assign(new Error(), { name: 'PasswordException' });
  const s = await yonlendir(
    ['a', 'baska', 'bos', 'kilitli', 'bozuk', 'x.docx', 'y.heic', 'z.txt'].map((name) => ({ name })),
    [
      { id: 'sgk', alir: ['pdf'], tani: C.hizmetDokumuMu },
      { id: 'cevir', alir: ['word', 'pdf'] },
    ],
    async ({ name }) => ({
      tur: name === 'x.docx' ? 'word' : /[yz]\./.test(name) ? null : 'pdf',
      uzanti: '',
      heic: name === 'y.heic',
    }),
    async ({ name }) => {
      if (name === 'kilitli') throw parolali;
      if (name === 'bozuk') throw new Error();
      return name === 'a' ? sayfa('Hizmet Kaydı Tespiti') : name === 'bos' ? [[]] : sayfa('Dilekçe');
    },
  );
  expect([...s.araclara]).toEqual([
    ['sgk', [{ name: 'a' }]],
    ['cevir', [{ name: 'x.docx' }]],
  ]);
  expect(s.taninmayan.map((q) => q.name)).toEqual(['baska', 'bos', 'kilitli']);
  expect(s.sorunlar.map((q) => q.ad)).toEqual(['bozuk', 'y.heic', 'z.txt']);
  expect(s.sorunlar[1].neden).toContain('iPhone');
});
