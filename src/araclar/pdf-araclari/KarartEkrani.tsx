import { type PointerEvent, useCallback, useEffect, useRef, useState } from 'react';
import { type PdfBelge, sayfaCiz } from '../../belge/pdfOku';
import { sayfaOku } from '../../belge/pdfYazi';
import { AltBilgi, BaglantiDugmesi, Dugme, Sayfa as SayfaDuzeni, Simge, UYARI } from '../../ekran/ortak';
import SayfaResmi from '../../ekran/SayfaResmi';
import type { Sayfa } from './islem';
import { type Alan, boya, cevirYer, icinde, tcBul, type Yer } from './karart';

interface Belge {
  id: string;
  ad: string;
  pdf: PdfBelge;
}
interface Bulgu {
  /** Seçilebilir yazısı olmayan sayfa. */
  resim: boolean;
  tc: Alan[];
}

const YAKIN = ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20', 'M7.5 10.5h6'];
/** Bundan küçük sürükleme yanlışlıkla yapılmış sayılır. */
const EN_KUCUK = 0.004;
const yuzde = (n: number) => `${n * 100}%`;
const konum = (a: Yer) => ({ left: yuzde(a.x), top: yuzde(a.y), width: yuzde(a.w), height: yuzde(a.h) });
/** "5. sayfada", "5. ve 7. sayfada", "2., 5. ve 7. sayfada" */
const sayfalarda = (l: number[]) => `${l.length > 1 ? `${l.slice(0, -1).join('., ')}. ve ` : ''}${l.at(-1)}. sayfada`;

export default function KarartEkrani(p: {
  sayfalar: Sayfa[];
  belgeler: Belge[];
  /** Seçilen sayfalar; boşsa hepsi gösterilir. */
  secili: ReadonlySet<string>;
  vazgec: () => void;
  bitir: (alanlar: ReadonlyMap<string, Alan[]>) => Promise<void>;
}) {
  const { sayfalar, belgeler } = p;
  const [secili, setSecili] = useState(p.secili);
  const gorunen = sayfalar.flatMap((s, i) => (!secili.size || secili.has(s.id) ? [{ s, no: i + 1 }] : []));
  const ilkSayfa = useRef(gorunen[0].s.id).current;
  const [acik, setAcik] = useState(ilkSayfa);
  const [alanlar, setAlanlar] = useState<ReadonlyMap<string, Alan[]>>(
    () => new Map(sayfalar.flatMap((s) => (s.karartma ? [[s.id, s.karartma.alanlar] as const] : []))),
  );
  const [bulgular, setBulgular] = useState<ReadonlyMap<string, Bulgu>>(new Map());
  const [yakin, setYakin] = useState(false);
  const [bekle, setBekle] = useState(false);
  const [hata, setHata] = useState(false);
  const ilkDugme = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ilkDugme.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  // Numaralar arkada aranır; ekran bu sırada kullanılabilir.
  useEffect(() => {
    let birak = false;
    void (async () => {
      // Önce seçilen sayfalar; ötekilere yalnızca uyarmak için bakılır.
      const once = (s: Sayfa) => p.secili.has(s.id);
      for (const s of [...sayfalar.filter(once), ...sayfalar.filter((x) => !once(x))]) {
        if (birak) return;
        let bulgu: Bulgu = { resim: true, tc: [] };
        try {
          const yazili = await sayfaOku(belgeler.find((b) => b.id === s.kaynak)!.pdf, s.sira);
          bulgu = {
            resim: !yazili.yazilar.length,
            tc: tcBul(yazili).map((y, i) => ({ ...y, id: `tc-${s.kaynak}-${s.sira}-${i}`, tc: true })),
          };
        } catch {
          // Yazısı okunamayan sayfada yer elle seçilir.
        }
        if (!birak) setBulgular((m) => new Map(m).set(s.id, bulgu));
      }
    })();
    return () => {
      birak = true;
    };
  }, [sayfalar, belgeler, p.secili]);

  const sayfa = sayfalar.find((s) => s.id === acik)!;
  const alinan = (id: string) => alanlar.get(id) ?? [];
  const degistir = (id: string, l: Alan[]) => setAlanlar((m) => new Map(m).set(id, l));
  const kalan = (id: string) =>
    (bulgular.get(id)?.tc ?? []).filter((t) => !alinan(id).some((a) => a.id === t.id || icinde(t, a)));
  const oneriler = gorunen.flatMap(({ s, no }) => kalan(s.id).map((t) => ({ sayfa: s.id, no, alan: t })));
  const liste = gorunen.flatMap(({ s, no }) => alinan(s.id).map((a) => ({ sayfa: s.id, no, alan: a })));
  const disarida = sayfalar.flatMap((s, i) =>
    secili.size && !secili.has(s.id) && kalan(s.id).length ? [{ id: s.id, no: i + 1 }] : [],
  );
  const oncedenVar = gorunen.some(({ s }) => s.karartma);
  const bulunanVar = liste.some((l) => l.alan.tc);
  const [bir, n] = [oneriler.length === 1, oneriler.length];

  return (
    <SayfaDuzeni
      baslik="Bilgi karart"
      aciklama="T.C. no ya da adres gibi bilgileri dosyadan kalıcı olarak siler."
      ekle={() => {}}
      okunuyor={bekle}
    >
      <div className="mb-6 flex flex-wrap items-start gap-5">
        <section className="flex min-w-0 flex-[999_1_540px] flex-col gap-4 rounded-md border border-cizgi bg-kutu px-6 py-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex-[1_1_200px] text-soluk">Gizlenecek yerin üstünden fareyle sürükleyin.</span>
            <Dugme className="flex items-center gap-2 px-4!" onClick={() => setYakin(!yakin)}>
              <Simge yollar={yakin ? YAKIN : [...YAKIN, 'M10.5 7.5v6']} boy={18} />
              {yakin ? 'Uzaklaştır' : 'Yakınlaştır'}
            </Dugme>
          </div>
          <div className="flex h-[max(460px,calc(100vh-330px))] gap-4">
            <ul className="flex w-26 shrink-0 flex-col gap-2.5 overflow-y-auto pr-2" data-test="karart-sayfalar">
              {gorunen.map(({ s, no }) => (
                <li key={s.id}>
                  <button
                    type="button"
                    ref={s.id === ilkSayfa ? ilkDugme : undefined}
                    aria-current={s.id === acik || undefined}
                    aria-label={`${no}. sayfa${alinan(s.id).length ? ', karartılacak yer var' : ''}`}
                    className={`flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-md border-2 p-2 ${s.id === acik ? 'border-vurgu bg-secili' : 'border-transparent bg-zemin'}`}
                    onClick={() => setAcik(s.id)}
                  >
                    <Kucuk pdf={belgeler.find((b) => b.id === s.kaynak)!.pdf} sayfa={s} alanlar={alanlar.get(s.id)} />
                    <span className="flex items-center gap-2 font-semibold tabular-nums">
                      {no}
                      {alinan(s.id).length > 0 && <Isaret />}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <BuyukSayfa
              key={sayfa.id}
              pdf={belgeler.find((b) => b.id === sayfa.kaynak)!.pdf}
              sayfa={sayfa}
              yakin={yakin}
              alanlar={alinan(sayfa.id)}
              oneriler={kalan(sayfa.id)}
              ekle={(a) => degistir(sayfa.id, [...alinan(sayfa.id), a])}
            />
          </div>
        </section>

        <aside
          className="flex flex-[1_1_290px] flex-col gap-3.5 rounded-md border border-cizgi bg-kutu px-6 py-5"
          data-test="karartilacaklar"
        >
          <h3 className="text-[19px] font-semibold">Karartılacaklar</h3>
          {bulgular.get(sayfa.id)?.resim && (
            <p className="rounded-md bg-secili px-3.5 py-3">
              Bu sayfa bir resim. Program numarayı kendisi bulamaz, yeri siz seçin.
            </p>
          )}
          {n > 0 && (
            <div className="flex flex-col gap-2.5 rounded-md bg-secili px-3.5 py-3">
              <p role="status">
                {bulunanVar ? `Programın bulduğu ${n} T.C. kimlik no daha var` : `Program ${n} T.C. kimlik no buldu`} (
                {sayfalarda([...new Set(oneriler.map((o) => o.no))])}).
              </p>
              <Dugme
                onClick={() =>
                  setAlanlar((m) => {
                    const yeni = new Map(m);
                    for (const o of oneriler) yeni.set(o.sayfa, [...(yeni.get(o.sayfa) ?? []), o.alan]);
                    return yeni;
                  })
                }
              >
                {bir ? (bulunanVar ? 'Onu da karart' : 'Onu karart') : 'Hepsini karart'}
              </Dugme>
            </div>
          )}
          {disarida.length > 0 && (
            <div
              className="flex items-start gap-2.5 rounded-md border border-uyari-cizgi bg-uyari px-3.5 py-3 text-uyari-yazi"
              data-test="disarida"
            >
              <Simge yollar={UYARI} boy={18} className="mt-1" />
              <p role="status">
                Seçmediğiniz {sayfalarda(disarida.map((d) => d.no))} da T.C. kimlik no var.{' '}
                <BaglantiDugmesi onClick={() => setSecili(new Set([...secili, ...disarida.map((d) => d.id)]))}>
                  {disarida.length > 1 ? 'O sayfaları da göster' : 'O sayfayı da göster'}
                </BaglantiDugmesi>
              </p>
            </div>
          )}
          {liste.length > 0 && (
            <ul className="divide-y divide-cizgi border-y border-cizgi">
              {liste.map(({ sayfa: id, no, alan }) => (
                <li key={alan.id} className="flex items-center gap-3 py-2">
                  <Isaret />
                  <span className="flex-1">
                    {alan.tc ? 'T.C. kimlik no' : 'Seçtiğiniz alan'}
                    <span className="block text-[15px] text-soluk">
                      {no}. sayfa{alan.tc && ', program buldu'}
                    </span>
                  </span>
                  <button
                    type="button"
                    aria-label={`${no}. sayfadaki ${alan.tc ? 'T.C. kimlik no' : 'alan'}: karartma`}
                    title="Karartmaktan vazgeç"
                    className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border border-cerceve bg-kutu hover:bg-zemin"
                    onClick={() =>
                      degistir(
                        id,
                        alinan(id).filter((a) => a.id !== alan.id),
                      )
                    }
                  >
                    <Simge yollar={['M6 6l12 12M18 6L6 18']} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <Dugme
            ana
            disabled={bekle || (!liste.length && !oncedenVar)}
            onClick={async () => {
              setBekle(true);
              setHata(false);
              try {
                await p.bitir(alanlar);
              } catch {
                setHata(true);
                setBekle(false);
              }
            }}
          >
            {bekle ? 'Karartılıyor…' : liste.length ? 'Karart ve sayfalara dön' : 'Sayfalara dön'}
          </Dugme>
          <Dugme disabled={bekle} onClick={p.vazgec}>
            Vazgeç
          </Dugme>
          {hata && (
            <p role="alert" className="rounded-md border border-hata-cizgi bg-hata px-3 py-2 text-hata-yazi">
              Karartılamadı. Bu sayfa çizilemiyor.
            </p>
          )}
          <p className="text-[15px] text-soluk">
            Kaydedilen dosyada bu bilgiler örtülmez, tümüyle silinir.
            {!bulgular.get(sayfa.id)?.resim && ' Karartılan sayfa resme dönüşür, yazısı seçilemez.'}
          </p>
        </aside>
      </div>
      <AltBilgi />
    </SayfaDuzeni>
  );
}

const Isaret = () => <span aria-hidden="true" className="h-3 w-5 shrink-0 bg-black outline outline-cerceve" />;

function Kucuk({ pdf, sayfa: { sira, aci }, alanlar }: { pdf: PdfBelge; sayfa: Sayfa; alanlar?: Alan[] }) {
  const ciz = useCallback(
    async (t: HTMLCanvasElement) => {
      await sayfaCiz(pdf, sira, t, 160, aci);
      boya(
        t,
        (alanlar ?? []).map((a) => cevirYer(a, aci)),
      );
    },
    [pdf, sira, aci, alanlar],
  );
  return <SayfaResmi ciz={ciz} className="w-full" />;
}

function BuyukSayfa(p: {
  pdf: PdfBelge;
  sayfa: Sayfa;
  yakin: boolean;
  alanlar: Alan[];
  oneriler: Alan[];
  ekle: (a: Alan) => void;
}) {
  const { pdf, ekle } = p;
  const { sira, aci } = p.sayfa;
  const kutu = useRef<HTMLDivElement>(null);
  const tuval = useRef<HTMLCanvasElement>(null);
  const [alan, setAlan] = useState({ w: 0, h: 0 });
  const [oran, setOran] = useState(0);
  const bas = useRef<{ x: number; y: number } | null>(null);
  const [cizilen, setCizilen] = useState<Yer | null>(null);

  useEffect(() => {
    let birak = false;
    const yeni = document.createElement('canvas');
    sayfaCiz(pdf, sira, yeni, 1700, aci).then(
      () => {
        const t = tuval.current;
        if (birak || !t) return;
        t.width = yeni.width;
        t.height = yeni.height;
        t.getContext('2d')!.drawImage(yeni, 0, 0);
        setOran(yeni.width / yeni.height);
      },
      () => {},
    );
    return () => {
      birak = true;
    };
  }, [pdf, sira, aci]);
  useEffect(() => {
    const izle = new ResizeObserver(([g]) => setAlan({ w: g.contentRect.width, h: g.contentRect.height }));
    izle.observe(kutu.current!);
    return () => izle.disconnect();
  }, []);

  const sigan = Math.min(alan.w, alan.h * oran);
  const en = p.yakin ? Math.max(alan.w, sigan * 2.2) : sigan;
  // Yakınlaşınca ilk işaretli yer, yoksa sayfanın üst ortası görünür.
  const ilgi = [...p.alanlar, ...p.oneriler][0];
  useEffect(() => {
    const k = kutu.current!;
    if (!p.yakin) return;
    const y = ilgi ? cevirYer(ilgi, aci) : { x: 0.5, y: 0, w: 0, h: 0 };
    k.scrollTo(
      (y.x + y.w / 2) * k.scrollWidth - k.clientWidth / 2,
      (y.y + y.h / 2) * k.scrollHeight - k.clientHeight / 2,
    );
    // Yalnızca yakınlaşınca; sonra yer seçtikçe görünüm oynamaz.
  }, [p.yakin, oran > 0]);
  const nokta = (e: PointerEvent) => {
    const k = e.currentTarget.getBoundingClientRect();
    const sinirla = (v: number) => Math.min(1, Math.max(0, v));
    return { x: sinirla((e.clientX - k.left) / k.width), y: sinirla((e.clientY - k.top) / k.height) };
  };
  // Alan her seferinde olayın kendi yerinden hesaplanır; hızlı bırakılınca yarım kalmaz.
  const secilen = (e: PointerEvent): Yer | null => {
    const [b, n] = [bas.current, nokta(e)];
    return b && { x: Math.min(b.x, n.x), y: Math.min(b.y, n.y), w: Math.abs(n.x - b.x), h: Math.abs(n.y - b.y) };
  };
  const birak = (e: PointerEvent) => {
    const y = secilen(e);
    if (y && y.w > EN_KUCUK && y.h > EN_KUCUK) ekle({ ...cevirYer(y, 360 - aci), id: crypto.randomUUID() });
    bas.current = null;
    setCizilen(null);
  };
  return (
    <div
      ref={kutu}
      className={`min-w-0 flex-1 bg-zemin ${p.yakin ? 'overflow-auto' : 'grid place-items-center overflow-hidden'}`}
    >
      <div
        className="relative shrink-0 cursor-crosshair touch-none outline outline-cizgi select-none"
        data-test="sayfa"
        style={{ width: en || undefined, height: oran ? en / oran : undefined }}
        onPointerDown={(e) => {
          if (e.button || !oran) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          bas.current = nokta(e);
        }}
        onPointerMove={(e) => bas.current && setCizilen(secilen(e))}
        onPointerUp={birak}
        onPointerCancel={() => {
          bas.current = null;
          setCizilen(null);
        }}
      >
        <canvas ref={tuval} aria-hidden="true" className="block size-full bg-white" />
        {p.oneriler.map((a) => (
          <span
            key={a.id}
            className="absolute border-2 border-dashed border-vurgu"
            style={konum(cevirYer(a, aci))}
            data-test="oneri"
          />
        ))}
        {p.alanlar.map((a) => (
          <span key={a.id} className="absolute bg-black" style={konum(cevirYer(a, aci))} data-test="alan" />
        ))}
        {cizilen && <span className="absolute bg-black/70" style={konum(cizilen)} />}
      </div>
    </div>
  );
}
