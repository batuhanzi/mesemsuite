// "Dene" düğmesinin açtığı belge. Kişi, iş yerleri, numaralar ve günler uydurmadır.
// Gerçek belgeler gibi okunsun diye e-Devlet dökümünün düzeninde üretilir.
import type { Oge } from '../../belge/oge';

const YERLER = {
  depo: { no: '99001', unite: '9901', unvan: 'UYDURMA DEPO A.Ş.' },
  lokanta: { no: '9900002', unite: '9902', unvan: 'ÖRNEK LOKANTA LTD. ŞTİ.' },
  otel: { no: '9900003', unite: '9903', unvan: 'DENEME OTEL A.Ş.' },
};
// [iş yeri, meslek kodu, ilk ay, son ay, aylık gün]
const CALISMA: [keyof typeof YERLER, string, string, string, number][] = [
  ['depo', '9622.02', '2019/07', '2019/12', 30],
  ['lokanta', '5120.22', '2020/01', '2021/06', 30],
  ['lokanta', '5120.10', '2021/07', '2023/12', 30],
  // Aynı ayda iki iş yeri: 30 günü aşan kısım sayılmaz.
  ['otel', '5120.10', '2023/12', '2023/12', 10],
  ['otel', '5120.10', '2024/01', '2025/08', 30],
];
const BASLIK: [string, number][] = [
  ['Sgrt. Statü', 51],
  ['Sicil No', 95],
  ['Adı Soyadı', 147],
  ['Meslek Kodu', 210],
  ['İşyeri', 250],
  ['Ünite', 290],
  ['Dönem', 325],
  ['Gün', 420],
  ['PEK', 466],
];

export function ornekBelge(): Oge[][] {
  const sayfalar: Oge[][] = [];
  let y = 0;
  const satir = (...parcalar: [string, number][]) => {
    y += 14;
    sayfalar.at(-1)!.push(...parcalar.map(([s, x]) => ({ s, x, y, w: s.length * 2.8, h: 5 })));
  };
  const yeniSayfa = () => {
    sayfalar.push([]);
    y = 40;
  };

  const aylar = CALISMA.flatMap(([yer, kod, ilk, son, gun]) => {
    const no = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5)) - 1;
    return Array.from({ length: no(son) - no(ilk) + 1 }, (_, i) => {
      const n = no(ilk) + i;
      return { ...YERLER[yer], kod, yil: Math.floor(n / 12), ay: (n % 12) + 1, gun };
    });
  });
  const topla = (l: typeof aylar) => l.reduce((a, r) => a + r.gun, 0);

  yeniSayfa();
  satir(['ÖRNEK BELGE, BÜTÜN BİLGİLER UYDURMADIR', 120]);
  satir(['Konu', 30], [': Sigortalılık Tescil Ve Hizmet Kaydı Tespiti', 120]);
  satir(['Adı', 30], [':', 120], ['ÖRNEK', 130]);
  satir(['Soyadı', 30], [':', 120], ['KİŞİ', 130]);
  satir(['Doğum Tarihi', 30], [':', 120], ['01.01.1995', 130]);
  satir(['4/a Uzun Vade Hizmet Dökümü', 222]);
  satir([`Toplam 4a Uzun Vade PÖGS : ${topla(aylar)}`, 33]);
  for (const yil of new Set(aylar.map((r) => r.yil))) {
    const satirlar = aylar.filter((r) => r.yil === yil);
    if (yil !== aylar[0].yil) yeniSayfa();
    satir(...BASLIK);
    for (const r of satirlar)
      satir(
        ['4a', 32],
        ['APHB', 52],
        ['0000000000000', 95],
        ['ÖRNEK KİŞİ', 147],
        [r.kod, 210],
        [r.no, 250],
        [r.unite, 290],
        [`${r.yil}/${String(r.ay).padStart(2, '0')}`, 325],
        ['Asıl', 360],
        [String(r.gun), 422],
        ['0.00', 466],
      );
    satir(['TOPLAM', 31], [String(yil), 325], [String(topla(satirlar)), 422]);
  }
  yeniSayfa();
  satir(['1- Bu belge sorgulama zamanı olan 01.09.2025 itibariyle düzenlenmiş bir örnektir.', 30]);
  satir(['Sigortalının çalıştığı işlerdeki meslek kodları: 9622.02: Beden İşçisi (Genel);', 30]);
  satir(['5120.22: Aşçı Yardımcısı; 5120.10: Aşçı;', 30]);
  yeniSayfa();
  satir(['İşyeri Ünvan Listesi', 200]);
  satir(['İş Yeri', 97], ['Ünite', 142], ['İş Yeri Ünvanı', 242]);
  for (const { no, unite, unvan } of Object.values(YERLER)) satir([no, 97], [unite, 142], [unvan, 242]);
  return sayfalar;
}
