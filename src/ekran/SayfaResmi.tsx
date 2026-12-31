import { useEffect, useRef } from 'react';

/** PDF sayfasının küçük resmi; ekrana yaklaşınca çizilir. `ciz` değişince yenilenir. */
export default function SayfaResmi({
  ciz,
  className = '',
}: {
  ciz: (t: HTMLCanvasElement) => Promise<void>;
  className?: string;
}) {
  const kutu = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    let birak = false;
    const izle = new IntersectionObserver(
      (g) => {
        if (!g.some((x) => x.isIntersecting)) return;
        izle.disconnect();
        const tuval = document.createElement('canvas');
        tuval.className = 'max-h-full max-w-full border border-cizgi bg-white';
        ciz(tuval).then(
          () => birak || kutu.current?.replaceChildren(tuval),
          () => {}, // Çizilemeyen sayfa boş görünür, yine de kaydedilebilir.
        );
      },
      { rootMargin: '400px' },
    );
    izle.observe(kutu.current!);
    return () => {
      birak = true;
      izle.disconnect();
    };
  }, [ciz]);
  return <span ref={kutu} aria-hidden="true" className={`grid aspect-[100/141] place-items-center ${className}`} />;
}
