import {
  type DragEvent,
  type FormEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { pdfAc, type PdfBelge, sayfaCiz } from '../../belge/pdfOku';
import { boyutYaz } from '../../ekran/boyut';
import type { KayitSonucu } from '../../ekran/kopru';
import {
  Alan,
  AltBilgi,
  BaglantiDugmesi,
  BirakmaAlani,
  DosyaDugmesi,
  Dugme,
  GIRDI,
  Kart,
  OrnekNotu,
  Sayfa as SayfaDuzeni,
  Simge,
} from '../../ekran/ortak';
import SayfaResmi from '../../ekran/SayfaResmi';
import type { AracProps } from '../arac';
import { type Bicim, kaydir, type Kaynak, kaynakYap, olustur, parcalar, type Sayfa, tasi } from './islem';
import { kucult } from './kucult';

interface Belge extends Kaynak {
  dosya: File;
  pdf: PdfBelge;
}
interface Boyut {
  asil: number;
  /** Küçültülmüş boyut; hesap sürerken null. */
  kucuk: number | null;
}
interface Kayit {
  adlar: string[];
  klasor: string;
  sayfa: number;
  boyut: number;
  /** Yalnızca küçültüldüyse. */
  asil: number | null;
}

const SIMGE = {
  sola: ['M5 9h9a5 5 0 0 1 0 10h-3', 'M9 5L5 9l4 4'],
  saga: ['M19 9h-9a5 5 0 0 0 0 10h3', 'M15 5l4 4-4 4'],
  sil: ['M5 7h14M10 7V4h4v3', 'M7 7l1 13h8l1-13'],
  once: ['M15 5l-7 7 7 7'],
  sonra: ['M9 5l7 7-7 7'],
  arti: ['M12 5v14M5 12h14'],
  uyari: ['M12 4l9 16H3z', 'M12 10v4M12 17v.01'],
  tamam: ['M5 12.5l4.5 4.5L19 7.5'],
};
const BICIMLER: [Bicim, string][] = [
  ['tek', 'Tek PDF olarak'],
  ['dosya', 'Her dosya ayrı PDF'],
  ['sayfa', 'Her sayfa ayrı PDF'],
  ['secili', 'Yalnızca seçili sayfalar'],
];
/** Bundan az kazançta küçültmeye değmez. */
const DEGER = 0.95;

const parolaHatasiMi = (e: unknown) => e instanceof Error && e.name === 'PasswordException';
const ikonlu = 'flex items-center gap-2 px-4!';

async function belgeAc(dosya: File, parola?: string): Promise<Belge> {
  const veri = new Uint8Array(await dosya.arrayBuffer());
  // Parolayı ve dosyanın bozuk olup olmadığını pdf.js denetler; içeriği işçiye taşıdığı için kopyası verilir.
  let pdf = await pdfAc(veri.slice(), parola).promise;
  const kaynak = await kaynakYap(dosya.name, veri, parola);
  if (kaynak.bayt !== veri) {
    void pdf.loadingTask.destroy();
    pdf = await pdfAc(kaynak.bayt.slice()).promise;
  }
  return { ...kaynak, dosya, pdf };
}

export default function PdfAraclari({ gelen }: AracProps) {
  const [belgeler, setBelgeler] = useState<Belge[]>([]);
  const [sayfalar, setSayfalar] = useState<Sayfa[]>([]);
  const [secili, setSecili] = useState<ReadonlySet<string>>(new Set());
  const [silinen, setSilinen] = useState<{ sayfa: Sayfa; yer: number }[]>([]);
  const [kilitli, setKilitli] = useState<File[]>([]);
  const [acilmayan, setAcilmayan] = useState<string[]>([]);
  const [okunan, setOkunan] = useState(0);
  const [ornek, setOrnek] = useState(false);
  const [bicim, setBicim] = useState<Bicim>('tek');
  const [kucultSecili, setKucultSecili] = useState(false);
  const [yazilanAd, setYazilanAd] = useState<string | null>(null);
  const [boyut, setBoyut] = useState<Boyut | null>(null);
  const [kaydediyor, setKaydediyor] = useState(false);
  const [kayit, setKayit] = useState<Kayit | null>(null);
  const [kayitHatasi, setKayitHatasi] = useState(false);
  const kucukler = useRef(new Map<string, Promise<Uint8Array>>());

  const okunuyor = okunan > 0;
  const kullanilan = useMemo(() => {
    const idler = new Set(sayfalar.map((s) => s.kaynak));
    return belgeler.filter((b) => idler.has(b.id));
  }, [belgeler, sayfalar]);

  /** Kaydettikten sonra yapılan her değişiklik kaydetme seçeneklerini geri getirir. */
  const duzenle = (l: Sayfa[]) => {
    setSayfalar(l);
    setKayit(null);
  };
  const temizle = () => {
    for (const b of belgeler) void b.pdf.loadingTask.destroy();
    kucukler.current.clear();
    setBelgeler([]);
    setSayfalar([]);
    setSecili(new Set());
    setSilinen([]);
    setKilitli([]);
    setAcilmayan([]);
    setOrnek(false);
    setBicim('tek');
    setKucultSecili(false);
    setYazilanAd(null);
    setBoyut(null);
    setKayit(null);
    setKayitHatasi(false);
  };
  const yerlestir = (yeni: Belge[]) => {
    if (!yeni.length) return;
    setBelgeler((l) => [...l, ...yeni]);
    setSayfalar((l) => [
      ...l,
      ...yeni.flatMap((b) =>
        Array.from({ length: b.sayfaSayisi }, (_, sira) => ({ id: `${b.id}-${sira}`, kaynak: b.id, sira, aci: 0 })),
      ),
    ]);
    setKayit(null);
  };

  async function ekle(dosyalar: File[], ornekMi = false) {
    if (!dosyalar.length) return;
    // Gerçek belge açılınca örnek kapanır, ikisi karışmaz.
    if (ornek || ornekMi) temizle();
    setOrnek(ornekMi);
    setAcilmayan([]);
    setOkunan((n) => n + 1);
    try {
      const acilan: Belge[] = [];
      for (const d of dosyalar)
        try {
          acilan.push(await belgeAc(d));
        } catch (e) {
          if (parolaHatasiMi(e)) setKilitli((l) => [...l, d]);
          else setAcilmayan((l) => [...l, d.name]);
        }
      yerlestir(acilan);
    } finally {
      setOkunan((n) => n - 1);
    }
  }
  const dene = async () => {
    setOkunan((n) => n + 1);
    try {
      const { ornekDosyalar } = await import('./ornek');
      await ekle(await ornekDosyalar(), true);
    } finally {
      setOkunan((n) => n - 1);
    }
  };
  const sonGelen = useRef<File[]>([]);
  useEffect(() => {
    if (sonGelen.current === gelen) return;
    sonGelen.current = gelen;
    void ekle(gelen);
  });

  /** Belgenin küçültülmüş hâli bir kez hesaplanır, sonra hep o kullanılır. */
  const icerikAl = useCallback(async (l: Sayfa[], kucuk: boolean, kaynaklar: Belge[]) => {
    const icerik = new Map<string, Uint8Array>();
    for (const b of kaynaklar) {
      if (!l.some((s) => s.kaynak === b.id)) continue;
      if (kucuk && !kucukler.current.has(b.id)) kucukler.current.set(b.id, kucult(b.bayt));
      icerik.set(b.id, kucuk ? await kucukler.current.get(b.id)! : b.bayt);
    }
    return icerik;
  }, []);

  const boyutSayfalari = useMemo(
    () => (bicim === 'secili' ? sayfalar.filter((s) => secili.has(s.id)) : sayfalar),
    [bicim, sayfalar, bicim === 'secili' ? secili : null],
  );
  useEffect(() => {
    setBoyut(null);
    if (!boyutSayfalari.length) return;
    let birak = false;
    const t = setTimeout(async () => {
      try {
        const asil = (await olustur(boyutSayfalari, await icerikAl(boyutSayfalari, false, belgeler))).length;
        if (birak) return;
        setBoyut({ asil, kucuk: null });
        const icerik = await icerikAl(boyutSayfalari, true, belgeler);
        if (birak) return;
        const kucuk = (await olustur(boyutSayfalari, icerik)).length;
        if (!birak) setBoyut({ asil, kucuk });
      } catch {
        // Boyut yazılamazsa kaydetmeye engel değildir.
      }
    }, 300);
    return () => {
      birak = true;
      clearTimeout(t);
    };
  }, [boyutSayfalari, belgeler, icerikAl]);

  const kazancYok = !!boyut && boyut.kucuk !== null && boyut.kucuk > boyut.asil * DEGER;
  const kucuk = kucultSecili && !kazancYok;
  const cikacak = parcalar(sayfalar, bicim, secili);
  const varsayilanAd =
    kullanilan.length === 1 ? `${kullanilan[0].ad} düzenlenmiş` : ornek ? 'Örnek evrak' : 'Birleştirilmiş belge';
  const ad = yazilanAd ?? varsayilanAd;

  async function kaydet() {
    setKaydediyor(true);
    setKayitHatasi(false);
    let s: KayitSonucu;
    const dosyalar: Uint8Array[] = [];
    try {
      const icerik = await icerikAl(cikacak.flat(), kucuk, belgeler);
      for (const p of cikacak) dosyalar.push(await olustur(p, icerik));
      s = await window.mesem.pdfKaydet(
        ad.trim() || varsayilanAd,
        dosyalar,
        belgeler.map((b) => b.dosya),
      );
    } catch {
      s = { durum: 'hata' };
    }
    setKaydediyor(false);
    if (s.durum === 'hata') setKayitHatasi(true);
    if (s.durum !== 'tamam') return;
    setSecili(new Set());
    setSilinen([]);
    setKayit({
      adlar: s.adlar,
      klasor: s.klasor,
      sayfa: cikacak.flat().length,
      boyut: dosyalar.reduce((a, d) => a + d.length, 0),
      asil: kucuk ? (boyut?.asil ?? null) : null,
    });
  }

  const dondur = (aci: 90 | 270) =>
    duzenle(sayfalar.map((s) => (secili.has(s.id) ? { ...s, aci: (s.aci + aci) % 360 } : s)));
  const sil = () => {
    setSilinen(sayfalar.flatMap((sayfa, yer) => (secili.has(sayfa.id) ? [{ sayfa, yer }] : [])));
    duzenle(sayfalar.filter((s) => !secili.has(s.id)));
    setSecili(new Set());
  };
  const geriAl = () => {
    const l = [...sayfalar];
    for (const { sayfa, yer } of silinen) l.splice(yer, 0, sayfa);
    duzenle(l);
    setSilinen([]);
  };

  const parolaSor = kilitli.length > 0 && (
    <ParolaKutusu
      key={kilitli[0].name + kilitli.length}
      dosya={kilitli[0]}
      ac={async (parola) => {
        const b = await belgeAc(kilitli[0], parola);
        setKilitli((l) => l.slice(1));
        yerlestir([b]);
      }}
      vazgec={() => setKilitli((l) => l.slice(1))}
    />
  );
  const uyarilar = (
    <>
      {acilmayan.length > 0 && (
        <Kart role="alert" className="border-hata-cizgi! bg-hata! py-3! text-hata-yazi">
          {acilmayan.map((a, i) => (
            <p key={i}>
              <b className="font-semibold">{a}</b> açılamadı. PDF olduğundan emin olun.
            </p>
          ))}
        </Kart>
      )}
      {parolaSor}
    </>
  );

  if (!belgeler.length)
    return (
      <SayfaDuzeni
        baslik="PDF Araçları"
        aciklama="PDF’leri birleştirir, böler, küçültür ve sayfalarını düzenler."
        ekle={ekle}
        okunuyor={okunuyor}
      >
        {uyarilar}
        <div className="mb-6">
          <BirakmaAlani
            baslik={okunuyor ? 'Belge okunuyor…' : 'PDF dosyalarını buraya bırakın'}
            aciklama="Bir ya da birden çok dosyayı sürükleyin ya da bilgisayarınızdan seçin."
            dene={okunuyor || kilitli.length ? undefined : dene}
          >
            <DosyaDugmesi ekle={ekle}>Dosya seç</DosyaDugmesi>
          </BirakmaAlani>
        </div>
        <AltBilgi />
      </SayfaDuzeni>
    );

  return (
    <SayfaDuzeni
      baslik="PDF Araçları"
      aciklama={`${kullanilan.length} dosya, ${sayfalar.length} sayfa`}
      ekle={ekle}
      okunuyor={okunuyor || kaydediyor}
      dugmeler={
        <div className="flex flex-wrap gap-2.5">
          <Dugme disabled={kaydediyor} onClick={temizle}>
            Temizle
          </Dugme>
          <DosyaDugmesi ikincil ekle={ekle}>
            <Simge yollar={SIMGE.arti} boy={18} />
            {okunuyor ? 'Belge okunuyor…' : 'Dosya ekle'}
          </DosyaDugmesi>
        </div>
      }
    >
      {ornek && <OrnekNotu kapat={temizle}>Bunlar örnek belgelerdir. Gerçek bir kişiye ait bilgi içermez.</OrnekNotu>}
      {uyarilar}
      <div className="mb-6 flex flex-wrap items-start gap-5">
        <section className="flex min-w-0 flex-[999_1_540px] flex-col gap-4 rounded-md border border-cizgi bg-kutu px-6 py-5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span role="status" className="flex-[1_1_130px] font-semibold" data-test="secim">
              {secili.size ? `${secili.size} sayfa seçili` : 'Sayfa seçilmedi'}
            </span>
            <div className="flex flex-wrap gap-2.5">
              <Dugme className={ikonlu} disabled={!secili.size} onClick={() => dondur(270)}>
                <Simge yollar={SIMGE.sola} boy={18} />
                Sola döndür
              </Dugme>
              <Dugme className={ikonlu} disabled={!secili.size} onClick={() => dondur(90)}>
                <Simge yollar={SIMGE.saga} boy={18} />
                Sağa döndür
              </Dugme>
              <Dugme className={ikonlu} disabled={!secili.size} onClick={sil}>
                <Simge yollar={SIMGE.sil} boy={18} />
                Sil
              </Dugme>
            </div>
          </div>
          {silinen.length > 0 && (
            <p role="status" className="flex items-center gap-3" data-test="silindi">
              {silinen.length} sayfa silindi.
              <BaglantiDugmesi onClick={geriAl}>Geri al</BaglantiDugmesi>
            </p>
          )}
          <Izgara
            sayfalar={sayfalar}
            belgeler={belgeler}
            secili={secili}
            setSecili={setSecili}
            tasi={(tasinan, hedef, arkasina) => duzenle(tasi(sayfalar, tasinan, hedef, arkasina))}
          />
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="flex-[1_1_260px] text-[15px] text-soluk">
              Sırasını değiştirmek için sayfayı sürükleyin ya da seçip okları kullanın.
            </span>
            {(
              [
                [-1, 'Seçili sayfaları öne al', SIMGE.once],
                [1, 'Seçili sayfaları arkaya al', SIMGE.sonra],
              ] as const
            ).map(([yon, etiket, yollar]) => (
              <Dugme
                key={yon}
                className="grid size-11 place-items-center p-0!"
                aria-label={etiket}
                title={etiket}
                disabled={!secili.size}
                onClick={() => duzenle(kaydir(sayfalar, secili, yon))}
              >
                <Simge yollar={yollar} />
              </Dugme>
            ))}
          </div>
        </section>

        <aside className="flex flex-[1_1_290px] flex-col gap-3.5 rounded-md border border-cizgi bg-kutu px-6 py-5">
          {kayit ? (
            <Kaydedildi kayit={kayit} degistir={() => setKayit(null)} yeni={temizle} />
          ) : (
            <form
              className="flex flex-col gap-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                void kaydet();
              }}
            >
              <h3 className="text-[19px] font-semibold">Kaydet</h3>
              <div role="radiogroup" aria-label="Nasıl kaydedilsin">
                {BICIMLER.map(([b, yazi]) => (
                  <Secenek key={b} ad="bicim" secili={bicim === b} sec={() => setBicim(b)} yazi={yazi}>
                    {bicim === b && cikacak.length > 1 && `${cikacak.length} dosya oluşur`}
                    {bicim === b && b === 'secili' && !secili.size && 'Önce soldan sayfa seçin'}
                  </Secenek>
                ))}
              </div>
              <div role="radiogroup" aria-label="Boyut" className="border-t border-cizgi pt-2.5" data-test="boyut">
                <Secenek ad="boyut" secili={!kucuk} sec={() => setKucultSecili(false)} yazi="Olduğu gibi">
                  {boyut ? boyutYaz(boyut.asil) : boyutSayfalari.length > 0 && 'Hesaplanıyor…'}
                </Secenek>
                <Secenek ad="boyut" secili={kucuk} sec={() => setKucultSecili(true)} yazi="Küçült" kapali={kazancYok}>
                  {kazancYok
                    ? 'Kazanç yok, dosya zaten küçük.'
                    : `${boyut?.kucuk ? `Yaklaşık ${boyutYaz(boyut.kucuk)}. ` : ''}Taranmış sayfaların resimleri sıkıştırılır.`}
                </Secenek>
              </div>
              <div>
                <Alan etiket="Dosya adı">
                  <input className={GIRDI} value={ad} maxLength={120} onChange={(e) => setYazilanAd(e.target.value)} />
                </Alan>
                {cikacak.length > 1 && (
                  <p className="text-[15px] text-soluk">
                    {ad} 1.pdf, {ad} 2.pdf diye sıralanır.
                  </p>
                )}
              </div>
              <Dugme ana type="submit" disabled={!cikacak.length || kaydediyor || okunuyor}>
                {kaydediyor ? 'Hazırlanıyor…' : cikacak.length > 1 ? 'Klasör seç ve kaydet' : 'PDF’i kaydet'}
              </Dugme>
              {kayitHatasi && (
                <p role="alert" className="rounded-md border border-hata-cizgi bg-hata px-3 py-2 text-hata-yazi">
                  Kaydedilemedi. Başka bir klasör deneyin.
                </p>
              )}
              <p className="text-[15px] text-soluk">
                Açtığınız dosyalar değişmez, {cikacak.length > 1 ? 'yeni dosyalar' : 'yeni bir dosya'} oluşur.
                {kullanilan.some((b) => b.parolali) && ' Yeni dosyada parola olmaz.'}
                {kullanilan.some((b) => b.imzali) &&
                  ' Belgelerden biri e-imzalı; imza yeni dosyada geçerli olmaz, aslını da saklayın.'}
              </p>
            </form>
          )}
        </aside>
      </div>
      <AltBilgi />
    </SayfaDuzeni>
  );
}

function Izgara(p: {
  sayfalar: Sayfa[];
  belgeler: Belge[];
  secili: ReadonlySet<string>;
  setSecili: (s: ReadonlySet<string>) => void;
  tasi: (tasinan: ReadonlySet<string>, hedef: string, arkasina: boolean) => void;
}) {
  const [tasinan, setTasinan] = useState<ReadonlySet<string>>(new Set());
  const [hedef, setHedef] = useState<{ id: string; arkasina: boolean } | null>(null);
  const birak = () => {
    setTasinan(new Set());
    setHedef(null);
  };
  const uzerinde = (e: DragEvent, id: string) => {
    if (!tasinan.size) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const k = e.currentTarget.getBoundingClientRect();
    const arkasina = e.clientX > k.left + k.width / 2;
    if (hedef?.id !== id || hedef.arkasina !== arkasina) setHedef({ id, arkasina });
  };
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(128px,1fr))] gap-3.5" data-test="izgara">
      {p.sayfalar.map((s, i) => {
        const belge = p.belgeler.find((b) => b.id === s.kaynak)!;
        const secili = p.secili.has(s.id);
        return (
          <li
            key={s.id}
            draggable
            className={`relative ${tasinan.has(s.id) ? 'opacity-40' : ''}`}
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', '');
              setTasinan(secili ? p.secili : new Set([s.id]));
            }}
            onDragOver={(e) => uzerinde(e, s.id)}
            onDrop={(e) => {
              if (!tasinan.size || !hedef) return;
              e.preventDefault();
              p.tasi(tasinan, hedef.id, hedef.arkasina);
              birak();
            }}
            onDragEnd={birak}
          >
            {hedef?.id === s.id && !tasinan.has(s.id) && (
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 w-1 rounded-sm bg-vurgu ${hedef.arkasina ? '-right-2.25' : '-left-2.25'}`}
              />
            )}
            <label
              className={`flex cursor-pointer flex-col gap-2 rounded-md border-2 p-2.5 ${secili ? 'border-vurgu bg-secili' : 'border-transparent bg-zemin'}`}
            >
              <SayfaGoruntusu belge={belge.pdf} sayfa={s} />
              <span className="flex items-center gap-2">
                <input
                  type="checkbox"
                  className="size-5 shrink-0 accent-vurgu"
                  aria-label={`${i + 1}. sayfa, ${belge.ad}`}
                  checked={secili}
                  onChange={() => {
                    const yeni = new Set(p.secili);
                    if (!yeni.delete(s.id)) yeni.add(s.id);
                    p.setSecili(yeni);
                  }}
                />
                <b className="font-semibold tabular-nums">{i + 1}</b>
              </span>
              <span className="truncate text-sm text-soluk" title={belge.ad}>
                {belge.ad}
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function SayfaGoruntusu({ belge, sayfa: { sira, aci } }: { belge: PdfBelge; sayfa: Sayfa }) {
  const ciz = useCallback((t: HTMLCanvasElement) => sayfaCiz(belge, sira, t, 280, aci), [belge, sira, aci]);
  return <SayfaResmi ciz={ciz} />;
}

function Secenek(p: {
  ad: string;
  yazi: string;
  secili: boolean;
  sec: () => void;
  kapali?: boolean;
  children?: ReactNode;
}) {
  return (
    <label className={`flex items-start gap-3 py-1.75 ${p.kapali ? 'opacity-60' : 'cursor-pointer'}`}>
      <input
        type="radio"
        name={`pdf-${p.ad}`}
        className="mt-0.75 size-5 shrink-0 accent-vurgu"
        checked={p.secili}
        disabled={p.kapali}
        onChange={p.sec}
      />
      <span>
        {p.yazi}
        {p.children && <span className="block text-[15px] text-soluk">{p.children}</span>}
      </span>
    </label>
  );
}

function ParolaKutusu(p: { dosya: File; ac: (parola: string) => Promise<void>; vazgec: () => void }) {
  const [parola, setParola] = useState('');
  const [hata, setHata] = useState('');
  const [bekle, setBekle] = useState(false);
  const gonder = async (e: FormEvent) => {
    e.preventDefault();
    setBekle(true);
    setHata('');
    try {
      await p.ac(parola);
    } catch (h) {
      setHata(parolaHatasiMi(h) ? 'Parola yanlış, yeniden deneyin.' : 'Bu dosya parolasıyla da açılamadı.');
      setBekle(false);
    }
  };
  return (
    <form
      onSubmit={gonder}
      className="mb-5 flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-md border border-uyari-cizgi bg-uyari px-4 py-3 text-uyari-yazi"
      data-test="parola"
    >
      <Simge yollar={SIMGE.uyari} boy={22} />
      <span className="flex-[1_1_260px]">
        <b className="font-semibold">{p.dosya.name}</b> parolalı. Eklemek için parolasını yazın.
        {hata && (
          <span role="alert" className="block font-semibold">
            {hata}
          </span>
        )}
      </span>
      <input
        type="password"
        aria-label={`${p.dosya.name} parolası`}
        autoComplete="off"
        autoFocus
        className={`${GIRDI} w-42.5! text-yazi`}
        value={parola}
        onChange={(e) => setParola(e.target.value)}
      />
      <Dugme type="submit" className="text-yazi" disabled={!parola || bekle}>
        Aç
      </Dugme>
      <Dugme className="text-yazi" onClick={p.vazgec}>
        Vazgeç
      </Dugme>
    </form>
  );
}

function Kaydedildi({ kayit: k, degistir, yeni }: { kayit: Kayit; degistir: () => void; yeni: () => void }) {
  return (
    <div role="status" className="flex flex-col gap-3.5" data-test="kaydedildi">
      <h3 className="flex items-center gap-2 text-[19px] font-semibold text-tamam">
        <Simge yollar={SIMGE.tamam} boy={24} />
        Kaydedildi
      </h3>
      <div>
        <b className="block font-semibold wrap-anywhere">
          {k.adlar[0]}
          {k.adlar.length > 1 && ` ve ${k.adlar.length - 1} dosya daha`}
        </b>
        <p className="text-soluk">
          {k.sayfa} sayfa, {boyutYaz(k.boyut)}
        </p>
        <p className="text-[15px] text-soluk">{k.klasor} klasörüne kaydedildi.</p>
        {k.asil !== null && <p className="text-[15px] text-soluk">Özgün boyut {boyutYaz(k.asil)} idi.</p>}
      </div>
      <Dugme ana onClick={() => window.mesem.klasordeGoster()}>
        Klasörde göster
      </Dugme>
      <Dugme onClick={degistir}>Değiştirip yeniden kaydet</Dugme>
      <Dugme onClick={yeni}>Yeni işe başla</Dugme>
    </div>
  );
}
