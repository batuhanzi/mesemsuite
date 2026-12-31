import { useEffect, useRef, useState } from 'react';
import { Dugme } from './ortak';

const SURE = 10;

/** İlk açılışta ve her güncellemeden sonraki ilk açılışta çıkar; süre dolmadan kapatılamaz. */
export default function Bilgilendirme({ kapat }: { kapat: () => void }) {
  const pencere = useRef<HTMLDialogElement>(null);
  const dugme = useRef<HTMLButtonElement>(null);
  const [kalan, setKalan] = useState(SURE);

  useEffect(() => {
    pencere.current!.showModal();
    const bas = performance.now();
    const saat = setInterval(() => {
      const k = Math.max(0, Math.ceil(SURE - (performance.now() - bas) / 1000));
      setKalan(k);
      if (!k) clearInterval(saat);
    }, 200);
    return () => clearInterval(saat);
  }, []);
  useEffect(() => {
    if (!kalan) dugme.current!.focus();
  }, [kalan]);

  return (
    // closedby="none": Esc de kapatmaz.
    <dialog
      ref={pencere}
      closedby="none"
      aria-labelledby="bilgi-baslik"
      aria-describedby="bilgi-metin"
      data-test="bilgilendirme"
      className="m-auto max-w-[520px] outline-none! rounded-md border border-cizgi bg-kutu px-7 py-6 text-yazi backdrop:bg-black/50"
    >
      <h2 id="bilgi-baslik" className="text-[19px] font-semibold">
        Başlamadan önce
      </h2>
      <ul id="bilgi-metin" className="my-4 list-disc space-y-2 pl-5">
        <li>Bağımsız, ücretsiz, çevrimdışı ve açık kaynaklı bir yazılımdır.</li>
        <li>Hiçbir resmî kurumla bağlantısı yoktur ve yalnızca referans amaçlıdır.</li>
        <li>Son kontrollerin belgenin aslından yapılması şiddetle tavsiye edilir.</li>
      </ul>
      <div className="flex items-center justify-end gap-4">
        {kalan > 0 && <span className="text-[15px] text-soluk tabular-nums">{kalan} saniye</span>}
        <Dugme ref={dugme} ana disabled={kalan > 0} onClick={kapat}>
          Devam et
        </Dugme>
      </div>
    </dialog>
  );
}
