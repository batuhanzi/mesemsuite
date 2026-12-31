import { useEffect, useRef, useState } from 'react';
import { boyutYaz } from '../../ekran/boyut';

interface Dosya {
  id: string;
  ad: string;
  sayfa: number;
  boyut: number;
}

/** "4 dosya, 14 sayfa" yazısı. Fare üstüne gelince ayrıntılar açılır, tıklanınca açık kalır. */
export default function DosyaOzeti({ dosyalar }: { dosyalar: Dosya[] }) {
  const [uzerinde, setUzerinde] = useState(false);
  const [sabit, setSabit] = useState(false);
  const kutu = useRef<HTMLDivElement>(null);
  const acik = uzerinde || sabit;
  const ozet = `${dosyalar.length} dosya, ${dosyalar.reduce((a, d) => a + d.sayfa, 0)} sayfa`;

  useEffect(() => {
    if (!acik) return;
    const kapat = () => {
      setSabit(false);
      setUzerinde(false);
    };
    const basinca = (e: PointerEvent) => {
      if (!kutu.current?.contains(e.target as Node)) kapat();
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === 'Escape') kapat();
    };
    document.addEventListener('pointerdown', basinca);
    document.addEventListener('keydown', tus);
    return () => {
      document.removeEventListener('pointerdown', basinca);
      document.removeEventListener('keydown', tus);
    };
  }, [acik]);

  return (
    <div
      ref={kutu}
      className="relative w-fit"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setUzerinde(true)}
      onPointerLeave={() => setUzerinde(false)}
    >
      <button
        type="button"
        aria-expanded={acik}
        className="cursor-pointer underline decoration-dotted decoration-1 underline-offset-4 hover:text-yazi"
        data-test="ozet"
        onClick={() => setSabit(!sabit)}
      >
        {ozet}
      </button>
      {acik && (
        // Üstteki boşluk kutuya dahildir; fare yazıdan kutuya geçerken kutu kapanmaz.
        <div className="absolute top-full left-0 z-20 pt-2" data-test="ozet-kutusu">
          <div className="max-h-[min(360px,60vh)] w-100 max-w-[calc(100vw-320px)] overflow-y-auto rounded-md border border-cerceve bg-kutu px-4.5 py-3.5 text-yazi shadow-lg">
            <p>
              <b className="font-semibold">{ozet}</b>{' '}
              <span className="text-soluk">(toplam {boyutYaz(dosyalar.reduce((a, d) => a + d.boyut, 0))})</span>
            </p>
            <ul className="mt-2 divide-y divide-cizgi border-t border-cizgi">
              {dosyalar.map((d) => (
                <li key={d.id} className="py-2">
                  <span className="block wrap-anywhere">{d.ad}</span>
                  <span className="text-[15px] text-soluk">
                    {d.sayfa} sayfa, {boyutYaz(d.boyut)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
