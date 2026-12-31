import type { ReactNode } from 'react';
import type { Durum } from '../ana/guncelleme';

const MB = 1_000_000;
const Beyaz = ({ tikla, children }: { tikla: () => void; children: ReactNode }) => (
  <button
    className="min-h-11 cursor-pointer rounded-md bg-white font-semibold text-[#1b2a41] hover:bg-[#eef2f6]"
    onClick={tikla}
  >
    {children}
  </button>
);
const Baglanti = ({ tikla, children }: { tikla: () => void; children: ReactNode }) => (
  <button className="cursor-pointer self-start py-1 underline" onClick={tikla}>
    {children}
  </button>
);
const Cubuk = ({ yuzde }: { yuzde: number }) => (
  <progress
    aria-label="İndirme"
    max={100}
    value={yuzde}
    className="h-2 w-full appearance-none overflow-hidden rounded bg-menu [&::-webkit-progress-bar]:bg-menu [&::-webkit-progress-value]:rounded [&::-webkit-progress-value]:bg-white"
  />
);

interface Ozellik {
  durum: Durum | null;
  /** Program bu açılışta yeni sürüme geçti. */
  guncellendi: boolean;
  notVar: boolean;
  notlariAc: () => void;
  kapat: () => void;
}
/** Menünün altındaki kutu: yeni sürüm, indirme, kurulum ve güncelleme sonrası hâlleri. */
export default function GuncellemeKutusu({ durum, guncellendi, notVar, notlariAc, kapat }: Ozellik) {
  const { guncelle, guncellemeKur, guncellemeVazgec, indir } = window.mesem;
  const notlar = notVar && <Baglanti tikla={notlariAc}>Neler değişti?</Baglanti>;
  let icerik: [baslik: ReactNode, ...ReactNode[]];

  if (durum && 'surum' in durum) {
    const { surum } = durum;
    switch (durum.durum) {
      case 'yeni':
        icerik = [`Yeni sürüm hazır: ${surum}`, <Beyaz tikla={guncelle}>Güncelle</Beyaz>, notlar];
        break;
      case 'elle':
        icerik = [
          `Yeni sürüm hazır: ${surum}`,
          <Beyaz tikla={indir}>İndirme sayfasını aç</Beyaz>,
          durum.paket && <span>Kurulumsuz sürüm elle yenilenir.</span>,
          notlar,
        ];
        break;
      case 'iniyor': {
        const yuzde = Math.floor((durum.inen / durum.toplam) * 100);
        icerik = [
          // Yüzde ekran okuyucuya çubuktan gider; her değişiklikte baştan okunmasın.
          <span className="flex justify-between">
            İndiriliyor<span aria-hidden="true">%{yuzde}</span>
          </span>,
          <Cubuk yuzde={yuzde} />,
          <span>
            <span aria-hidden="true">
              {Math.floor(durum.inen / MB)} / {Math.round(durum.toplam / MB)} MB.{' '}
            </span>
            Çalışmaya devam edebilirsiniz.
          </span>,
          <Baglanti tikla={guncellemeVazgec}>Vazgeç</Baglanti>,
        ];
        break;
      }
      case 'inceleniyor':
        icerik = ['Dosya denetleniyor', <Cubuk yuzde={100} />, <span>Birkaç saniye sürer.</span>];
        break;
      case 'hazir':
        icerik = [
          `${surum} kurulmaya hazır`,
          <Beyaz tikla={guncellemeKur}>Yeniden başlat ve kur</Beyaz>,
          <span>Açık belgeler kapanır, önce işinizi bitirin.</span>,
        ];
        break;
      case 'inmedi':
        icerik = [
          'Güncelleme indirilemedi',
          <span>İnternet bağlantınızı denetleyin. Programı kullanmaya devam edebilirsiniz.</span>,
          <Beyaz tikla={guncelle}>Yeniden dene</Beyaz>,
        ];
        break;
      case 'yersiz':
        icerik = [
          'Güncelleme indirilemedi',
          <span>Bilgisayarda yeterli boş yer yok. Yer açıp yeniden deneyin.</span>,
          <Beyaz tikla={guncelle}>Yeniden dene</Beyaz>,
        ];
        break;
      case 'bozuk':
        icerik = [
          'İnen dosya bozuk çıktı',
          <span>Dosya silindi, programınız değişmedi.</span>,
          <Beyaz tikla={guncelle}>Yeniden indir</Beyaz>,
        ];
        break;
      case 'baslamadi':
        icerik = [
          'Kurulum başlatılamadı',
          <span>Programınız değişmedi. Windows ya da virüs programı engellemiş olabilir.</span>,
          <Beyaz tikla={guncellemeKur}>Yeniden dene</Beyaz>,
          <Baglanti tikla={indir}>İndirme sayfasını aç</Baglanti>,
        ];
    }
  } else if (guncellendi) icerik = ['Program güncellendi', notlar, <Baglanti tikla={kapat}>Kapat</Baglanti>];
  else return null;

  const [baslik, ...gerisi] = icerik;
  return (
    <section
      aria-label="Güncelleme"
      className="mt-2.5 flex flex-col gap-2 rounded-md bg-menu-secili p-3.5 text-[15px]"
      data-test="yeni"
    >
      <b className="font-semibold">{baslik}</b>
      {gerisi.map((x, i) => (
        <Parca key={i}>{x}</Parca>
      ))}
    </section>
  );
}
const Parca = ({ children }: { children: ReactNode }) => children;
