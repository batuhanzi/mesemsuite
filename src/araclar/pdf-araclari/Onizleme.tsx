import { useEffect, useRef, useState } from 'react';
import { type PdfBelge, sayfaCiz } from '../../belge/pdfOku';
import { Dugme, Simge } from '../../ekran/ortak';
import type { Sayfa } from './islem';
import { boya, cevirYer } from './karart';

/** Sayfayı büyük gösteren pencere. Oklarla öteki sayfalara geçilir, Esc ya da boşluğa tıklama kapatır. */
export default function Onizleme(p: {
  sayfalar: Sayfa[];
  belgeler: { id: string; ad: string; pdf: PdfBelge }[];
  ilk: string;
  kapat: () => void;
}) {
  const [sira, setSira] = useState(() => p.sayfalar.findIndex((s) => s.id === p.ilk));
  const pencere = useRef<HTMLDialogElement>(null);
  const kutu = useRef<HTMLDivElement>(null);
  const sayfa = p.sayfalar[sira];
  const belge = p.belgeler.find((b) => b.id === sayfa.kaynak)!;
  const son = p.sayfalar.length - 1;
  const git = (yon: -1 | 1) => setSira((i) => Math.min(son, Math.max(0, i + yon)));

  useEffect(() => {
    pencere.current!.showModal();
  }, []);
  useEffect(() => {
    let birak = false;
    const tuval = document.createElement('canvas');
    tuval.className = 'max-h-full max-w-full bg-white outline outline-cizgi';
    sayfaCiz(belge.pdf, sayfa.sira, tuval, 1400, sayfa.aci).then(
      () => {
        if (birak) return;
        boya(
          tuval,
          (sayfa.karartma?.alanlar ?? []).map((a) => cevirYer(a, sayfa.aci)),
        );
        kutu.current?.replaceChildren(tuval);
      },
      () => birak || kutu.current?.replaceChildren('Bu sayfa gösterilemiyor.'),
    );
    return () => {
      birak = true;
    };
  }, [belge, sayfa]);

  const ok = (yon: -1 | 1) => (
    <Dugme
      className="grid size-11 shrink-0 place-items-center p-0!"
      aria-label={yon < 0 ? 'Önceki sayfa' : 'Sonraki sayfa'}
      title={yon < 0 ? 'Önceki sayfa' : 'Sonraki sayfa'}
      disabled={sira === (yon < 0 ? 0 : son)}
      onClick={() => git(yon)}
    >
      <Simge yollar={[yon < 0 ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7']} />
    </Dugme>
  );
  return (
    <dialog
      ref={pencere}
      aria-label="Sayfa önizleme"
      className="m-auto h-[calc(100vh-72px)] max-h-none w-[min(1100px,calc(100vw-64px))] max-w-none rounded-md border border-cizgi bg-kutu p-0 text-inherit backdrop:bg-black/60"
      data-test="onizleme"
      onClose={p.kapat}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') git(-1);
        if (e.key === 'ArrowRight') git(1);
      }}
    >
      <div className="flex h-full flex-col gap-3 p-4">
        <div className="flex items-center gap-4">
          <p role="status" className="min-w-0 flex-1 truncate">
            <b className="font-semibold">{sira + 1}. sayfa</b>
            <span className="text-soluk">, {belge.ad}</span>
          </p>
          <Dugme onClick={() => pencere.current!.close()}>Kapat</Dugme>
        </div>
        <div className="flex min-h-0 flex-1 items-center gap-3">
          {ok(-1)}
          <div
            ref={kutu}
            className="grid h-full min-w-0 flex-1 grid-rows-[100%] place-items-center rounded-md bg-zemin p-3"
          />
          {ok(1)}
        </div>
      </div>
    </dialog>
  );
}
