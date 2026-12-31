// Araçların birlikte kullandığı ekran parçaları.
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react';

export function Dugme({ ana, className = '', ...p }: ComponentProps<'button'> & { ana?: boolean }) {
  const renk = ana
    ? 'border-vurgu bg-vurgu text-vurgu-ustu hover:bg-vurgu-koyu'
    : 'border-cerceve bg-kutu hover:bg-zemin';
  return (
    <button
      type="button"
      className={`min-h-11 cursor-pointer rounded-md disabled:cursor-default disabled:opacity-60 border px-5.5 py-2 font-semibold ${renk} ${className}`}
      {...p}
    />
  );
}

export const Kart = ({ className = '', ...p }: ComponentProps<'section'>) => (
  <section
    className={`mb-4 rounded-md border border-cizgi bg-kutu px-6 py-5 print:border-0 print:p-0 ${className}`}
    {...p}
  />
);

export const Alan = ({ etiket, children }: { etiket: string; children: ReactNode }) => (
  <label className="mb-3 block">
    <span className="block mb-1">{etiket}</span>
    {children}
  </label>
);
export const GIRDI = 'min-h-11 w-full rounded-md border border-cerceve bg-kutu px-2.5 py-2';

export function Kutu({ yarim = false, ...p }: Omit<ComponentProps<'input'>, 'type'> & { yarim?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current!.indeterminate = yarim;
  }, [yarim]);
  return <input ref={ref} type="checkbox" className="size-5 shrink-0 accent-vurgu" {...p} />;
}

export function KopyalaDugmesi({
  metin,
  children,
  ...p
}: {
  metin: () => string;
  children: string;
  disabled?: boolean;
}) {
  // Yazı kaybolurken de okunabilsin diye onay metni ayrı tutulur.
  const [onay, setOnay] = useState({ metin: 'Kopyalandı', acik: false });
  useEffect(() => {
    if (!onay.acik) return;
    const t = setTimeout(() => setOnay((o) => ({ ...o, acik: false })), 1500);
    return () => clearTimeout(t);
  }, [onay]);
  const kopyala = () =>
    navigator.clipboard.writeText(metin()).then(
      () => setOnay({ metin: 'Kopyalandı', acik: true }),
      () => setOnay({ metin: 'Kopyalanamadı', acik: true }),
    );
  return (
    <Dugme onClick={kopyala} {...p}>
      {/* İkisi üst üste durur; düğmenin genişliği değişmez. */}
      <span className="grid *:col-start-1 *:row-start-1 motion-safe:*:transition-opacity motion-safe:*:duration-150">
        <span aria-hidden={onay.acik} className={onay.acik ? 'opacity-0' : ''}>
          {children}
        </span>
        <span aria-hidden={!onay.acik} className={onay.acik ? '' : 'opacity-0'}>
          {onay.metin}
        </span>
      </span>
    </Dugme>
  );
}

export function Simge({ yollar, boy = 20, className = '' }: { yollar: string[]; boy?: number; className?: string }) {
  return (
    <svg
      width={boy}
      height={boy}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {yollar.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export const UYARI = ['M12 4l9 16H3z', 'M12 10v4M12 17v.01'];
export const TAMAM = ['M5 12.5l4.5 4.5L19 7.5'];

export function DosyaDugmesi({
  ekle,
  kabul = '.pdf',
  ikincil,
  children,
}: {
  ekle: (d: File[]) => void;
  /** Dosya seçme penceresinde gösterilecek uzantılar. */
  kabul?: string;
  ikincil?: boolean;
  children: ReactNode;
}) {
  const secici = useRef<HTMLInputElement>(null);
  return (
    <>
      <Dugme
        ana={!ikincil}
        className={ikincil ? 'flex items-center gap-2 px-4! font-normal!' : ''}
        onClick={() => secici.current!.click()}
      >
        {children}
      </Dugme>
      <input
        ref={secici}
        type="file"
        accept={kabul}
        multiple
        hidden
        onChange={(e) => {
          ekle([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
    </>
  );
}

/** Belgenin sayfanın herhangi bir yerine bırakılabildiği sayfa düzeni. */
export function Sayfa(p: {
  baslik: string;
  aciklama?: ReactNode;
  dugmeler?: ReactNode;
  ekle: (d: File[]) => void;
  okunuyor?: boolean;
  children: ReactNode;
}) {
  const [uzerinde, setUzerinde] = useState(false);
  return (
    <div
      data-uzerinde={uzerinde || undefined}
      className="group/sayfa flex min-h-full flex-col px-11 pt-9 pb-7 data-uzerinde:bg-secili motion-safe:transition-colors motion-safe:duration-150 print:p-0"
      onDragOver={(e) => {
        // Araçların kendi içindeki sürüklemeler dosya taşımaz.
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        setUzerinde(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setUzerinde(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setUzerinde(false);
        const dosyalar = [...e.dataTransfer.files];
        if (dosyalar.length) p.ekle(dosyalar);
      }}
    >
      {p.okunuyor && (
        <div className="sticky top-0 z-10 -mx-11 -mt-9 mb-9 h-0 print:hidden">
          <div role="progressbar" aria-label="Belge okunuyor" className="okuma" />
        </div>
      )}
      <header className="mb-6 flex flex-wrap items-start gap-4 print:hidden">
        <div className="flex-1">
          <h2 className="text-[32px] leading-tight font-semibold">{p.baslik}</h2>
          {p.aciklama && <div className="mt-1.5 text-soluk">{p.aciklama}</div>}
        </div>
        {p.dugmeler}
      </header>
      {p.children}
    </div>
  );
}

/** Örnek belge açıkken üstte duran not. */
export const OrnekNotu = ({ children, kapat }: { children: string; kapat: () => void }) => (
  <div
    className="mb-4.5 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-md border border-vurgu bg-secili py-2 pr-2 pl-4"
    data-test="ornek"
  >
    <p className="flex-1 font-semibold">{children}</p>
    <Dugme onClick={kapat}>Örneği kapat</Dugme>
  </div>
);

/** `dene` verilirse alanın altında, aracı örnek bir belgeyle açan düğme çıkar. */
export const BirakmaAlani = ({
  baslik,
  aciklama,
  dene,
  children,
}: {
  baslik: string;
  aciklama: string;
  dene?: () => void;
  children: ReactNode;
}) => (
  <>
    <section className="relative flex min-h-70 items-center justify-center rounded-md border border-dashed border-cerceve bg-kutu p-8 text-center group-data-uzerinde/sayfa:border-solid group-data-uzerinde/sayfa:border-vurgu group-data-uzerinde/sayfa:ring-2 group-data-uzerinde/sayfa:ring-vurgu motion-safe:transition-[border-color,box-shadow] motion-safe:duration-150">
      <span aria-hidden="true" className="daralan" />
      <span aria-hidden="true" className="daralan [animation-delay:-2.5s]" />
      <div className="birakma-yazisi relative flex flex-col items-center gap-2.5">
        <Simge yollar={['M12 16V5M7 10l5-5 5 5M5 20h14']} boy={38} className="text-vurgu" />
        <h3 className="text-[22px] font-semibold">{baslik}</h3>
        <p className="mb-2.5 max-w-[32em] text-soluk">{aciklama}</p>
        {children}
      </div>
    </section>
    {dene && (
      <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        <p className="text-center text-soluk">
          Belgeniz yanınızda değil mi? Örnek bir belgeyle nasıl çalıştığını görün.
        </p>
        <Dugme onClick={dene}>Dene</Dugme>
      </div>
    )}
  </>
);

export const AltBilgi = () => (
  <footer className="mt-auto flex print:hidden gap-3 border-t border-cizgi pt-4 text-[15px] text-soluk">
    <Simge
      yollar={['M7 11h10a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2z', 'M8 11V8a4 4 0 0 1 8 0v3']}
    />
    <p>
      <b className="font-semibold text-yazi">Belgeleriniz bu bilgisayardan çıkmaz.</b> Bağımsız, ücretsiz, çevrimdışı ve
      açık kaynaklı bir yazılımdır. Hiçbir resmî kurumla bağlantısı yoktur ve yalnızca referans amaçlıdır.
    </p>
  </footer>
);

export const BaglantiDugmesi = (p: ComponentProps<'button'>) => (
  <button type="button" className="min-h-11 cursor-pointer self-start text-vurgu underline" {...p} />
);
