import { useState } from 'react';
import type { Arac } from '../araclar/arac';
import { yonlendir, type Yonlendirme } from '../belge/yonlendir';
import { AltBilgi, BirakmaAlani, DosyaDugmesi, Sayfa, Simge } from './ortak';

interface Props {
  araclar: (Arac & { id: string })[];
  ac: (id: string) => void;
  gonder: (belgeler: Map<string, File[]>) => void;
}

export default function Baslangic({ araclar, ac, gonder }: Props) {
  const [okunuyor, setOkunuyor] = useState(false);
  const [sorunlar, setSorunlar] = useState<Yonlendirme<File>['sorunlar']>([]);

  async function ekle(dosyalar: File[]) {
    if (okunuyor || !dosyalar.length) return;
    setOkunuyor(true);
    setSorunlar([]);
    try {
      const { pdfOku } = await import('../belge/pdfOku');
      const s = await yonlendir(dosyalar, araclar, async (d) => pdfOku(new Uint8Array(await d.arrayBuffer())));
      setSorunlar(s.sorunlar);
      if (s.araclara.size) gonder(s.araclara);
    } finally {
      setOkunuyor(false);
    }
  }

  return (
    <Sayfa
      baslik="Belge açın"
      aciklama="Program belgeyi tanır ve uygun aracı kendisi açar."
      ekle={ekle}
      okunuyor={okunuyor}
    >
      <div className="flex flex-1 flex-col gap-6">
        {sorunlar.length > 0 && (
          <ul
            role="alert"
            className="rounded-md border border-uyari-cizgi bg-uyari px-4 py-3 text-uyari-yazi"
            data-test="sorunlar"
          >
            {sorunlar.map((s, i) => (
              <li key={i}>
                <b>{s.ad}</b> {s.neden}
              </li>
            ))}
          </ul>
        )}
        <BirakmaAlani
          baslik={okunuyor ? 'Belge okunuyor…' : 'Belgeyi buraya bırakın'}
          aciklama="PDF dosyasını sürükleyin ya da bilgisayarınızdan seçin."
        >
          <DosyaDugmesi ekle={ekle}>Belge aç</DosyaDugmesi>
        </BirakmaAlani>
        <section>
          <h3 className="mb-3 text-[19px] font-semibold">Ya da bir araç seçin</h3>
          <ul className="space-y-3">
            {araclar.map((a) => (
              <li key={a.id}>
                <button
                  className="flex w-full cursor-pointer items-center gap-4.5 rounded-md border border-cizgi bg-kutu px-5.5 py-4.5 text-left hover:border-vurgu"
                  onClick={() => ac(a.id)}
                >
                  <Simge yollar={a.simge} boy={28} className="text-vurgu" />
                  <span className="flex-1">
                    <b className="block text-[19px] font-semibold">{a.ad}</b>
                    <span className="text-soluk">{a.aciklama}</span>
                  </span>
                  <Simge yollar={['M9 5l7 7-7 7']} className="text-vurgu" />
                </button>
              </li>
            ))}
          </ul>
        </section>
        <AltBilgi />
      </div>
    </Sayfa>
  );
}
