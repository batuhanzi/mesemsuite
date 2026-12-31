import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import type { Tema } from '../ana/ayarlar';
import type { Durum, SurumNotu } from '../ana/guncelleme';
import type { Arac } from '../araclar/arac';
import './kopru';
import Baslangic from './Baslangic';
import Bilgilendirme from './Bilgilendirme';
import GuncellemeKutusu from './GuncellemeKutusu';
import Notlar from './Notlar';
import { BaglantiDugmesi, Dugme, Simge } from './ortak';

const moduller = import.meta.glob<Arac>('../araclar/*/arac.ts', { eager: true, import: 'default' });
const ARACLAR = Object.entries(moduller)
  .map(([yol, a]) => ({ ...a, id: yol.split('/').at(-2)!, Ekran: lazy(a.yukle) }))
  .sort((a, b) => a.sira - b.sira);

// Ana süreç kayıtlı tercihleri adreste verir; böylece ilk çizim doğru olur.
const ACILIS = new URLSearchParams(location.search);
const BOS: File[] = [];
const BASLANGIC = 'baslangic';
const SIMGE = {
  baslangic: ['M4 11l8-7 8 7v9H4z', 'M10 20v-6h4v6'],
  ayarlar: ['M4 7h9M19 7h1M4 17h1M11 17h9', 'M13 7a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M5 17a3 3 0 1 0 6 0a3 3 0 1 0-6 0'],
  hakkinda: ['M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0', 'M12 11v5M12 8v.01'],
};
const MENU = [{ id: BASLANGIC, ad: 'Başlangıç', simge: SIMGE.baslangic }, ...ARACLAR];
const YAZI = {
  denetlenmedi: 'Güncelleme denetlenmedi',
  guncel: 'Program güncel',
  hata: 'Güncelleme denetlenemedi',
  tanimsiz: 'Güncelleme adresi henüz yok',
};
const YAN_DUGME = 'flex w-full cursor-pointer items-center gap-3 rounded-md px-3.5 py-2.5 text-left';

export default function Kabuk() {
  const [acik, setAcik] = useState(BASLANGIC);
  const [acilanlar, setAcilanlar] = useState<string[]>([]);
  const [gelenler, setGelenler] = useState<Record<string, File[]>>({});
  const [surum, setSurum] = useState('');
  const [guncelleme, setGuncelleme] = useState<Durum | null>(null);
  const [denetimde, setDenetimde] = useState(true);
  /** Program yeni güncellendiyse gelen notlar; kutu kapatılınca null olur. */
  const [yeniNotlar, setYeniNotlar] = useState<SurumNotu[] | null>(null);
  const [tema, setTema] = useState<Tema>(document.documentElement.dataset.tema === 'koyu' ? 'koyu' : 'acik');
  const [otomatik, setOtomatik] = useState(ACILIS.get('denetim') !== 'kapali');
  const [bilgi, setBilgi] = useState(ACILIS.get('bilgi') === 'goster');
  const ayarlar = useRef<HTMLDialogElement>(null);
  const degisenler = useRef<HTMLDialogElement>(null);
  const hakkinda = useRef<HTMLDialogElement>(null);

  const denetle = useCallback(async (elle: boolean) => {
    setDenetimde(true);
    setGuncelleme(await window.mesem.guncelleme(elle));
    setDenetimde(false);
  }, []);
  const basladi = useRef(false);
  useEffect(() => {
    if (basladi.current) return;
    basladi.current = true;
    void window.mesem.surum().then(setSurum);
    window.mesem.guncellemeDurumu(setGuncelleme);
    void window.mesem.guncellendi().then(setYeniNotlar);
    void denetle(false);
    // Yanlış yere bırakılan dosya pencereyi değiştirmesin.
    for (const t of ['dragover', 'drop']) window.addEventListener(t, (e) => e.preventDefault());
  }, [denetle]);

  const ac = (id: string) => {
    setAcik(id);
    if (id !== BASLANGIC) setAcilanlar((l) => (l.includes(id) ? l : [...l, id]));
  };
  /** `gec` false ise belgeler arkada açılır, başlangıç ekranında kalınır. */
  const gonder = (belgeler: Map<string, File[]>, gec: boolean) => {
    setGelenler((g) => ({ ...g, ...Object.fromEntries(belgeler) }));
    setAcilanlar((l) => [...new Set([...l, ...belgeler.keys()])]);
    if (gec) setAcik([...belgeler.keys()].at(-1)!);
  };
  const temaSec = (t: Tema) => {
    setTema(t);
    document.documentElement.dataset.tema = t;
    void window.mesem.temaKaydet(t);
  };
  const otomatikSec = (acik: boolean) => {
    setOtomatik(acik);
    void window.mesem.otomatikDenetimKaydet(acik);
  };
  const bilgiKapat = () => {
    setBilgi(false);
    void window.mesem.bilgiOkundu();
  };
  const yeniSurum = guncelleme && 'surum' in guncelleme ? guncelleme : null;
  const gosterilen = yeniSurum?.notlar ?? yeniNotlar;
  const mesgul = guncelleme?.durum === 'iniyor' || guncelleme?.durum === 'inceleniyor';
  const durum =
    denetimde || !guncelleme
      ? 'Yeni sürüm denetleniyor'
      : mesgul
        ? 'Yeni sürüm indiriliyor'
        : guncelleme.durum === 'hazir'
          ? `${guncelleme.surum} kurulmaya hazır`
          : 'surum' in guncelleme
            ? `Yeni sürüm var: ${guncelleme.surum}`
            : YAZI[guncelleme.durum];

  return (
    <div className="grid h-full grid-cols-[250px_1fr] grid-rows-[36px_1fr] select-none print:block print:h-auto">
      {/* Pencereyi taşımaya yarayan başlık çubuğu; küçült, büyüt ve kapat düğmelerini Windows çizer. */}
      <div className="col-span-2 bg-menu [-webkit-app-region:drag] print:hidden" />
      <aside className="flex min-h-0 flex-col bg-menu px-3.5 pt-3 pb-4.5 text-white print:hidden">
        <h1 className="mx-2 mb-5 flex items-center gap-3 text-[19px] font-bold">
          <svg width="36" height="36" viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
            <rect width="64" height="64" rx="12" className="fill-menu-secili" />
            <path d="M17 49V23l15 16 15-16v26" fill="none" stroke="#fff" strokeWidth="7.5" />
          </svg>
          MESEMSUITE
        </h1>
        <nav aria-label="Araçlar" className="flex-1 overflow-y-auto">
          <ul className="space-y-1">
            {MENU.map((a) => (
              <li key={a.id}>
                <button
                  className={`${YAN_DUGME} ${a.id === acik ? 'bg-menu-secili font-semibold' : 'hover:bg-menu-secili/60'}`}
                  aria-current={a.id === acik || undefined}
                  onClick={() => ac(a.id)}
                >
                  <Simge yollar={a.simge} />
                  {a.ad}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <ul>
          <li>
            <button className={`${YAN_DUGME} hover:bg-menu-secili/60`} onClick={() => ayarlar.current!.showModal()}>
              <Simge yollar={SIMGE.ayarlar} />
              Ayarlar
            </button>
          </li>
          <li>
            <button className={`${YAN_DUGME} hover:bg-menu-secili/60`} onClick={() => hakkinda.current!.showModal()}>
              <Simge yollar={SIMGE.hakkinda} />
              Hakkında
            </button>
          </li>
        </ul>
        <div role="status">
          <GuncellemeKutusu
            durum={guncelleme}
            guncellendi={!!yeniNotlar}
            notVar={(gosterilen ?? []).some((n) => n.metin.trim())}
            notlariAc={() => degisenler.current!.showModal()}
            kapat={() => setYeniNotlar(null)}
          />
          <p className="px-3.5 pt-2.5 text-sm text-menu-soluk" data-test="durum">
            Sürüm {surum}
            {!yeniSurum && `. ${durum}.`}
          </p>
        </div>
      </aside>

      <main className="flex min-h-0 min-w-0 flex-col select-text print:block">
        <div hidden={acik !== BASLANGIC} className="min-h-0 flex-1 overflow-y-auto">
          <Baslangic araclar={ARACLAR} ac={ac} gonder={gonder} />
        </div>
        {/* Açılan araçlar arkada durur; araç değiştirince açık belgeler kaybolmaz. */}
        {ARACLAR.filter((a) => acilanlar.includes(a.id)).map(({ id, Ekran }) => (
          <div key={id} hidden={id !== acik} className="min-h-0 flex-1 overflow-y-auto print:overflow-visible">
            <Suspense>
              <Ekran gelen={gelenler[id] ?? BOS} />
            </Suspense>
          </div>
        ))}
      </main>

      {bilgi && <Bilgilendirme kapat={bilgiKapat} />}

      <dialog
        ref={ayarlar}
        aria-labelledby="ayarlar-baslik"
        className="m-auto max-w-[460px] rounded-md border border-cizgi bg-kutu px-7 py-6 text-yazi backdrop:bg-black/50 w-90"
      >
        <h2 id="ayarlar-baslik" className="text-[19px] font-semibold">
          Ayarlar
        </h2>
        <fieldset className="my-4">
          <legend className="mb-1 text-soluk">Görünüm</legend>
          {(
            [
              ['acik', 'Açık tema'],
              ['koyu', 'Koyu tema'],
            ] as const
          ).map(([t, ad]) => (
            <label key={t} className="flex cursor-pointer items-center gap-2.5 py-1.5">
              <input
                type="radio"
                name="tema"
                className="size-5 accent-vurgu"
                checked={tema === t}
                onChange={() => temaSec(t)}
              />
              {ad}
            </label>
          ))}
        </fieldset>
        <fieldset className="mb-2">
          <legend className="mb-1 text-soluk">Güncelleme</legend>
          <label className="flex cursor-pointer items-center gap-2.5 py-1.5">
            <input
              type="checkbox"
              name="otomatik-denetim"
              className="size-5 shrink-0 accent-vurgu"
              checked={otomatik}
              onChange={(e) => otomatikSec(e.target.checked)}
            />
            Program açılınca yeni sürümü denetle
          </label>
        </fieldset>
        <Dugme disabled={denetimde || mesgul} onClick={() => denetle(true)}>
          Güncellemeyi denetle
        </Dugme>
        <p className="mt-2 text-[15px] text-soluk">{durum}.</p>
        <form method="dialog" className="text-right">
          <Dugme ana type="submit">
            Kapat
          </Dugme>
        </form>
      </dialog>

      <dialog
        ref={degisenler}
        aria-labelledby="degisenler-baslik"
        className="m-auto max-w-[460px] rounded-md border border-cizgi bg-kutu px-7 py-6 text-yazi backdrop:bg-black/50"
      >
        <h2 id="degisenler-baslik" className="text-[19px] font-semibold">
          Neler değişti?
        </h2>
        {gosterilen && (
          <div className="my-4 max-h-80 overflow-y-auto wrap-anywhere">
            <Notlar surumler={gosterilen} />
          </div>
        )}
        <form method="dialog" className="text-right">
          <Dugme ana type="submit">
            Kapat
          </Dugme>
        </form>
      </dialog>

      <dialog
        ref={hakkinda}
        aria-labelledby="hakkinda-baslik"
        className="m-auto max-w-[460px] rounded-md border border-cizgi bg-kutu px-7 py-6 text-yazi backdrop:bg-black/50"
      >
        <h2 id="hakkinda-baslik" className="text-[19px] font-semibold">
          MESEMSUITE
        </h2>
        <p className="text-soluk">Sürüm {surum}</p>
        <div className="my-4 space-y-3">
          <p>Mesleki eğitim merkezleri için belge araçları.</p>
          <p>
            Bağımsız, ücretsiz, çevrimdışı ve açık kaynaklı bir yazılımdır. Hiçbir resmî kurumla bağlantısı yoktur ve
            yalnızca referans amaçlıdır. Son kontrollerin belgenin aslından yapılması şiddetle tavsiye edilir.
          </p>
          <p>
            Açtığınız belgeler bu bilgisayardan çıkmaz, siz kaydetmedikçe kopyaları tutulmaz. Program internete yalnızca
            yeni sürüm olup olmadığına bakmak ve siz isterseniz yeni sürümü indirmek için bağlanır. Açılıştaki denetimi
            Ayarlar’dan kapatabilirsiniz.
          </p>
          <div className="flex flex-wrap gap-x-6">
            <BaglantiDugmesi role="link" title="Tarayıcıda açılır" onClick={() => window.mesem.sayfaAc('kaynak')}>
              Kaynak kodu (GitHub)
            </BaglantiDugmesi>
            <BaglantiDugmesi role="link" title="Tarayıcıda açılır" onClick={() => window.mesem.sayfaAc('notlar')}>
              Güncelleme notları
            </BaglantiDugmesi>
          </div>
        </div>
        <form method="dialog" className="text-right">
          <Dugme ana type="submit">
            Kapat
          </Dugme>
        </form>
      </dialog>
    </div>
  );
}
