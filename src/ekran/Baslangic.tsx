import { useEffect, useState } from 'react';
import type { Arac } from '../araclar/arac';
import { yonlendir, type Yonlendirme } from '../belge/yonlendir';
import { boyutYaz } from './boyut';
import { AltBilgi, BirakmaAlani, DosyaDugmesi, Kart, Sayfa, Simge } from './ortak';
import SayfaResmi from './SayfaResmi';

const KABUL = '.pdf,.doc,.docx,.docm,.rtf,.xls,.xlsx,.xlsm,.xlsb,.jpg,.jpeg,.png';
type AracKaydi = Arac & { id: string };
interface Props {
  araclar: AracKaydi[];
  ac: (id: string) => void;
  gonder: (belgeler: Map<string, File[]>, gec: boolean) => void;
}

const AracDugmesi = ({ arac: a, sec }: { arac: AracKaydi; sec: () => void }) => (
  <button
    className="flex w-full cursor-pointer items-center gap-4.5 rounded-md border border-cizgi bg-kutu px-5.5 py-4.5 text-left hover:border-vurgu"
    onClick={sec}
  >
    <Simge yollar={a.simge} boy={28} className="text-vurgu" />
    <span className="flex-1">
      <b className="block text-[19px] font-semibold">{a.ad}</b>
      <span className="text-soluk">{a.aciklama}</span>
    </span>
    <Simge yollar={['M9 5l7 7-7 7']} className="text-vurgu" />
  </button>
);

export default function Baslangic({ araclar, ac, gonder }: Props) {
  const [okunuyor, setOkunuyor] = useState(false);
  const [sorunlar, setSorunlar] = useState<Yonlendirme<File>['sorunlar']>([]);
  const [bekleyen, setBekleyen] = useState<File[]>([]);
  const [acilan, setAcilan] = useState('');

  async function ekle(dosyalar: File[]) {
    if (okunuyor || !dosyalar.length) return;
    setOkunuyor(true);
    setSorunlar([]);
    setAcilan('');
    try {
      const [{ pdfOku }, { turBul }] = await Promise.all([import('../belge/pdfOku'), import('../belge/tur')]);
      const oku = async (d: File) => new Uint8Array(await d.arrayBuffer());
      const s = await yonlendir(
        dosyalar,
        araclar,
        async (d) => turBul(await oku(d), d.name),
        async (d) => pdfOku(await oku(d)),
      );
      const kalan = [...bekleyen, ...s.taninmayan];
      setSorunlar(s.sorunlar);
      setBekleyen(kalan);
      if (!s.araclara.size) return;
      // Sorulacak belge kaldıysa burada kalınır, tanınanlar arkada açılır.
      gonder(s.araclara, !kalan.length);
      if (kalan.length)
        setAcilan(
          [...s.araclara]
            .map(([id, d]) => `${d.length} belge ${araclar.find((a) => a.id === id)!.ad} aracında açıldı.`)
            .join(' '),
        );
    } finally {
      setOkunuyor(false);
    }
  }
  const sec = (id: string) => {
    gonder(new Map([[id, bekleyen]]), true);
    setBekleyen([]);
    setAcilan('');
  };

  const uyari = sorunlar.length > 0 && (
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
  );

  if (bekleyen.length)
    return (
      <Sayfa
        baslik={`Bu ${bekleyen.length > 1 ? `${bekleyen.length} ` : ''}belgeyle ne yapmak istersiniz?`}
        aciklama={`Program ${bekleyen.length > 1 ? 'belgeleri' : 'belgeyi'} tanımadı, aracı siz seçin.`}
        ekle={ekle}
        okunuyor={okunuyor}
        dugmeler={
          <DosyaDugmesi ikincil kabul={KABUL} ekle={ekle}>
            {okunuyor ? 'Belge okunuyor…' : 'Başka belge aç'}
          </DosyaDugmesi>
        }
      >
        <div className="mb-6 flex flex-col gap-5" data-test="bekleyen">
          {uyari}
          {acilan && (
            <p role="status" className="text-tamam">
              {acilan}
            </p>
          )}
          <Kart className="mb-0! divide-y divide-cizgi p-0!">
            {bekleyen.map((d, i) => (
              <BelgeSatiri
                key={`${d.name}-${d.lastModified}-${i}`}
                dosya={d}
                cikar={() => setBekleyen((l) => l.filter((x) => x !== d))}
              />
            ))}
          </Kart>
          <div className="space-y-3">
            {araclar
              .filter((a) => a.genel)
              .map((a) => (
                <AracDugmesi key={a.id} arac={a} sec={() => sec(a.id)} />
              ))}
          </div>
        </div>
        <AltBilgi />
      </Sayfa>
    );

  return (
    <Sayfa
      baslik="Belge açın"
      aciklama="Program belgeyi tanır ve uygun aracı kendisi açar."
      ekle={ekle}
      okunuyor={okunuyor}
    >
      <div className="flex flex-1 flex-col gap-6">
        {uyari}
        <BirakmaAlani
          baslik={okunuyor ? 'Belge okunuyor…' : 'Belgeyi buraya bırakın'}
          aciklama="PDF, Word, Excel ya da fotoğraf sürükleyin ya da bilgisayarınızdan seçin."
        >
          <DosyaDugmesi kabul={KABUL} ekle={ekle}>
            Belge aç
          </DosyaDugmesi>
        </BirakmaAlani>
        <section>
          <h3 className="mb-3 text-[19px] font-semibold">Ya da bir araç seçin</h3>
          <ul className="space-y-3">
            {araclar.map((a) => (
              <li key={a.id}>
                <AracDugmesi arac={a} sec={() => ac(a.id)} />
              </li>
            ))}
          </ul>
        </section>
        <AltBilgi />
      </div>
    </Sayfa>
  );
}

function BelgeSatiri({ dosya, cikar }: { dosya: File; cikar: () => void }) {
  const [bilgi, setBilgi] = useState('');
  const [ciz, setCiz] = useState<((t: HTMLCanvasElement) => Promise<void>) | null>(null);
  useEffect(() => {
    let birak = () => {};
    let bitti = false;
    void (async () => {
      const { pdfAc, sayfaCiz } = await import('../belge/pdfOku');
      const gorev = pdfAc(new Uint8Array(await dosya.arrayBuffer()));
      birak = () => void gorev.destroy();
      if (bitti) return birak();
      try {
        const belge = await gorev.promise;
        setBilgi(`${belge.numPages} sayfa, `);
        setCiz(() => (t: HTMLCanvasElement) => sayfaCiz(belge, 0, t, 80));
      } catch (e) {
        if (!bitti && e instanceof Error && e.name === 'PasswordException') setBilgi('Parolalı, ');
      }
    })();
    return () => {
      bitti = true;
      birak();
    };
  }, [dosya]);
  return (
    <div className="flex items-center gap-4 px-5 py-3">
      {ciz ? (
        <SayfaResmi ciz={ciz} className="w-10 shrink-0" />
      ) : (
        <span className="aspect-[100/141] w-10 shrink-0 border border-cizgi bg-zemin" />
      )}
      <span className="min-w-0 flex-1">
        <b className="block truncate font-semibold">{dosya.name}</b>
        <span className="text-[15px] text-soluk">
          {bilgi}
          {boyutYaz(dosya.size)}
        </span>
      </span>
      <button
        type="button"
        aria-label={`${dosya.name}: listeden çıkar`}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border border-cerceve bg-kutu hover:bg-zemin"
        onClick={cikar}
      >
        <Simge yollar={['M6 6l12 12M18 6L6 18']} />
      </button>
    </div>
  );
}
