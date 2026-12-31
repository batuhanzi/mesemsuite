// Fare üstüne gelince (klavyeyle gelince de) açılan ayrıntı kutusu. Uyarı ve sonuçlar buraya konmaz, onlar hep açıkta durur.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { BaglantiDugmesi } from './ortak';

/** Fare yalnızca geçip giderken kutu açılmasın. */
const BEKLE = 300;

export default function AyrintiKutusu(p: {
  tetik: ReactNode;
  children: ReactNode;
  className?: string;
  /** Tıklanınca açık kalır, başka yere basınca kapanır. */
  sabitlenir?: boolean;
}) {
  const [acik, setAcik] = useState<'hayir' | 'gecici' | 'sabit'>('hayir');
  const kutu = useRef<HTMLDivElement>(null);
  const zaman = useRef<number>(undefined);
  const ac = (sure: number) => {
    clearTimeout(zaman.current);
    zaman.current = window.setTimeout(() => setAcik((a) => (a === 'hayir' ? 'gecici' : a)), sure);
  };
  const birak = () => {
    clearTimeout(zaman.current);
    setAcik((a) => (a === 'gecici' ? 'hayir' : a));
  };
  useEffect(() => () => clearTimeout(zaman.current), []);
  useEffect(() => {
    if (acik === 'hayir') return;
    const basinca = (e: PointerEvent) => {
      if (!kutu.current?.contains(e.target as Node)) setAcik('hayir');
    };
    const tus = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAcik('hayir');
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
      className={`relative ${p.className ?? 'w-fit max-w-full'}`}
      onPointerEnter={(e) => e.pointerType === 'mouse' && ac(p.sabitlenir ? 0 : BEKLE)}
      onPointerLeave={birak}
      onFocus={(e) => e.target.matches(':focus-visible') && ac(0)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && birak()}
    >
      <div onClick={p.sabitlenir ? () => setAcik((a) => (a === 'sabit' ? 'hayir' : 'sabit')) : undefined}>
        {p.tetik}
      </div>
      {acik !== 'hayir' && (
        // Üstteki boşluk kutuya dahildir; fare yazıdan kutuya geçerken kutu kapanmaz.
        <div className="absolute top-full left-0 z-20 pt-2 print:hidden" data-test="ayrinti">
          <div className="max-h-[min(360px,60vh)] w-100 max-w-[calc(100vw-320px)] overflow-y-auto rounded-md border border-cerceve bg-kutu px-4.5 py-3.5 text-left text-[17px] font-normal text-yazi shadow-lg">
            {p.children}
          </div>
        </div>
      )}
    </div>
  );
}

/** Dosyanın bulunduğu klasör. Yalnızca ekranda gösterilir; çıktıya, kopyalanan özete ve Excel'e girmez. */
export function DosyaYeri({ dosya, ornek }: { dosya?: File; ornek?: boolean }) {
  const yol = dosya && !ornek ? window.mesem.dosyaYolu(dosya) : '';
  const klasor = yol.slice(0, Math.max(0, yol.lastIndexOf('\\'))).replace(/^[a-z]:$/i, '$&\\');
  return (
    <span className="block text-[15px] wrap-anywhere text-soluk" data-test="yol">
      {ornek ? 'Örnek belge' : klasor || 'Dosyanın yeri bilinmiyor.'}
    </span>
  );
}

export function KlasordeGoster({ dosya }: { dosya: File }) {
  const [yok, setYok] = useState(false);
  if (!window.mesem.dosyaYolu(dosya)) return null;
  return yok ? (
    <p role="status" className="pt-2 text-[15px] text-uyari-yazi">
      Dosya artık orada değil. Taşınmış ya da silinmiş olabilir.
    </p>
  ) : (
    <BaglantiDugmesi onClick={async () => setYok(!(await window.mesem.dosyayiGoster(dosya)))}>
      Klasörde göster
    </BaglantiDugmesi>
  );
}
