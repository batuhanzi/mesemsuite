import { type DragEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { turBul } from '../../belge/tur';
import { HEIC } from '../../belge/yonlendir';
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
  TAMAM,
  UYARI,
} from '../../ekran/ortak';
import { parolaHatasiMi, ParolaKutusu, Secenek } from '../../ekran/secenek';
import SayfaResmi from '../../ekran/SayfaResmi';
import type { AracProps } from '../arac';
import DosyaOzeti from './DosyaOzeti';
import { fotograftanPdf } from './fotograf';
import { type Bicim, icerikNo, kaydir, type Kaynak, kaynakYap, olustur, parcalar, type Sayfa, tasi } from './islem';
import { type Alan as KarartmaAlani, boya, cevirYer, karart } from './karart';
import KarartEkrani from './KarartEkrani';
import Onizleme from './Onizleme';
import { ADIMLAR, type Ayar, kucult, OLAGAN, sigdir } from './kucult';

interface Belge extends Kaynak {
  dosya: File;
  pdf: PdfBelge;
  foto: boolean;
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
  karartilan: number;
}
/** "En fazla … MB" seçeneğinin sonucu. */
interface Hedef {
  dosyalar: Uint8Array[];
  enBuyuk: number;
  sigdi: boolean;
}
type BoyutSecimi = 'asil' | 'kucuk' | 'hedef';

const SIMGE = {
  sola: ['M5 9h9a5 5 0 0 1 0 10h-3', 'M9 5L5 9l4 4'],
  saga: ['M19 9h-9a5 5 0 0 0 0 10h3', 'M15 5l4 4-4 4'],
  sil: ['M5 7h14M10 7V4h4v3', 'M7 7l1 13h8l1-13'],
  once: ['M15 5l-7 7 7 7'],
  sonra: ['M9 5l7 7-7 7'],
  buyut: ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5L20 20', 'M7.5 10.5h6M10.5 7.5v6'],
  arti: ['M12 5v14M5 12h14'],
  karart: ['M4 6h16v12H4z', 'M8 10h8M8 12h8M8 14h8'],
};
const BICIMLER: [Bicim, string][] = [
  ['tek', 'Tek PDF olarak'],
  ['dosya', 'Her dosya ayrı PDF'],
  ['sayfa', 'Her sayfa ayrı PDF'],
  ['secili', 'Yalnızca seçili sayfalar'],
];
const KABUL = '.pdf,.jpg,.jpeg,.png';
/** Bundan az kazançta küçültmeye değmez. */
const DEGER = 0.95;

const karartilanSayisi = (l: Sayfa[]) => l.reduce((a, s) => a + (s.karartma?.alanlar.length ?? 0), 0);
const ikonlu = 'flex items-center gap-2 px-4!';

class AcilamayanTur extends Error {}
async function belgeAc(dosya: File, parola?: string): Promise<Belge> {
  let veri = new Uint8Array(await dosya.arrayBuffer());
  const { tur, heic } = turBul(veri, dosya.name);
  if (heic) throw new AcilamayanTur(HEIC);
  if (tur === 'resim') veri = new Uint8Array(await fotograftanPdf(new Blob([veri])));
  // Parolayı ve dosyanın bozuk olup olmadığını pdf.js denetler; içeriği işçiye taşıdığı için kopyası verilir.
  let pdf = await pdfAc(veri.slice(), parola).promise;
  const kaynak = await kaynakYap(dosya.name, veri, parola);
  if (kaynak.bayt !== veri) {
    void pdf.loadingTask.destroy();
    pdf = await pdfAc(kaynak.bayt.slice()).promise;
  }
  return { ...kaynak, dosya, pdf, foto: tur === 'resim' };
}

/** Alanları değişmeyen sayfa olduğu gibi kalır; alanı kalmayan sayfa asıl hâline döner. */
async function karartilmis(s: Sayfa, alanlar: KarartmaAlani[], belgeler: Belge[]): Promise<Sayfa> {
  const kimlik = (l: KarartmaAlani[] = []) => l.map((a) => a.id).join();
  if (kimlik(alanlar) === kimlik(s.karartma?.alanlar)) return s;
  const pdf = belgeler.find((b) => b.id === s.kaynak)!.pdf;
  return { ...s, karartma: alanlar.length ? await karart(pdf, s.sira, alanlar) : undefined };
}

export default function PdfAraclari({ gelen }: AracProps) {
  const [belgeler, setBelgeler] = useState<Belge[]>([]);
  const [sayfalar, setSayfalar] = useState<Sayfa[]>([]);
  const [secili, setSecili] = useState<ReadonlySet<string>>(new Set());
  const [silinen, setSilinen] = useState<{ sayfa: Sayfa; yer: number }[]>([]);
  const [kilitli, setKilitli] = useState<File[]>([]);
  const [acilmayan, setAcilmayan] = useState<{ ad: string; neden: string }[]>([]);
  const [okunan, setOkunan] = useState(0);
  const [ornek, setOrnek] = useState(false);
  const [bicim, setBicim] = useState<Bicim>('tek');
  const [boyutSecimi, setBoyutSecimi] = useState<BoyutSecimi>('asil');
  const [sinirYazisi, setSinirYazisi] = useState('2');
  const [hedef, setHedef] = useState<Hedef | 'hata' | null>(null);
  /** Karartma ekranı açıkken seçili olan sayfalar; boşsa hepsi. */
  const [karartilacak, setKarartilacak] = useState<ReadonlySet<string> | null>(null);
  const [buyuk, setBuyuk] = useState<string | null>(null);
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
    setBoyutSecimi('asil');
    setSinirYazisi('2');
    setHedef(null);
    setKarartilacak(null);
    setBuyuk(null);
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
          else {
            const neden =
              e instanceof AcilamayanTur ? e.message : 'açılamadı. PDF, JPG ya da PNG olduğundan emin olun.';
            setAcilmayan((l) => [...l, { ad: d.name, neden }]);
          }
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

  /** Sayfaların belgelerini verir. `ayar` varsa küçültülmüş hâlleri bir kez hesaplanır, sonra hep o kullanılır. */
  const icerikAl = useCallback(async (l: Sayfa[], ayar: Ayar | null, kaynaklar: Belge[]) => {
    const icerik = new Map<string, Uint8Array>();
    for (const s of l) {
      const no = icerikNo(s);
      if (icerik.has(no)) continue;
      const bayt = s.karartma?.bayt ?? kaynaklar.find((b) => b.id === s.kaynak)!.bayt;
      const anahtar = `${no} ${ayar?.uzun}`;
      if (ayar && !kucukler.current.has(anahtar)) kucukler.current.set(anahtar, kucult(bayt, ayar));
      icerik.set(no, ayar ? await kucukler.current.get(anahtar)! : bayt);
    }
    return icerik;
  }, []);
  const karartilan = useMemo(() => new Set(sayfalar.filter((s) => s.karartma).map((s) => s.kaynak)), [sayfalar]);
  const yap = useCallback(
    async (l: Sayfa[], ayar: Ayar | null) => olustur(l, await icerikAl(l, ayar, belgeler), karartilan),
    [icerikAl, belgeler, karartilan],
  );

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
        const asil = (await yap(boyutSayfalari, null)).length;
        if (birak) return;
        setBoyut({ asil, kucuk: null });
        const kucuk = (await yap(boyutSayfalari, OLAGAN)).length;
        if (!birak) setBoyut({ asil, kucuk });
      } catch {
        // Boyut yazılamazsa kaydetmeye engel değildir.
      }
    }, 300);
    return () => {
      birak = true;
      clearTimeout(t);
    };
  }, [boyutSayfalari, yap]);

  const kazancYok = !!boyut && boyut.kucuk !== null && boyut.kucuk > boyut.asil * DEGER;
  const secim: BoyutSecimi = boyutSecimi === 'kucuk' && kazancYok ? 'asil' : boyutSecimi;
  const cikacak = useMemo(
    () => parcalar(sayfalar, bicim, secili),
    [sayfalar, bicim, bicim === 'secili' ? secili : null],
  );
  const sinir = Number(sinirYazisi.trim().replace(',', '.')) * 1e6 || 0;
  useEffect(() => {
    setHedef(null);
    if (secim !== 'hedef' || !(sinir > 0) || !cikacak.length) return;
    let birak = false;
    const t = setTimeout(async () => {
      try {
        const dosyalar: Uint8Array[] = [];
        for (const p of cikacak) {
          if (birak) return;
          dosyalar.push(await sigdir((i) => yap(p, i ? ADIMLAR[i - 1] : null), ADIMLAR.length + 1, sinir));
        }
        const enBuyuk = Math.max(...dosyalar.map((d) => d.length));
        if (!birak) setHedef({ dosyalar, enBuyuk, sigdi: enBuyuk <= sinir });
      } catch {
        if (!birak) setHedef('hata');
      }
    }, 400);
    return () => {
      birak = true;
      clearTimeout(t);
    };
  }, [secim, sinir, cikacak, yap]);
  const hedefSonucu = hedef === 'hata' ? null : hedef;
  const varsayilanAd =
    kullanilan.length === 1 ? `${kullanilan[0].ad} düzenlenmiş` : ornek ? 'Örnek evrak' : 'Birleştirilmiş belge';
  const ad = yazilanAd ?? varsayilanAd;

  async function kaydet() {
    setKaydediyor(true);
    setKayitHatasi(false);
    let s: KayitSonucu;
    let dosyalar: Uint8Array[] = [];
    try {
      if (secim === 'hedef') dosyalar = hedefSonucu!.dosyalar;
      else for (const p of cikacak) dosyalar.push(await yap(p, secim === 'kucuk' ? OLAGAN : null));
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
      asil: secim === 'asil' ? null : (boyut?.asil ?? null),
      karartilan: karartilanSayisi(cikacak.flat()),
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
          {acilmayan.map(({ ad, neden }, i) => (
            <p key={i}>
              <b className="font-semibold">{ad}</b> {neden}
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
        aciklama="PDF’leri ve fotoğrafları birleştirir, böler, küçültür ve düzenler."
        ekle={ekle}
        okunuyor={okunuyor}
      >
        {uyarilar}
        <div className="mb-6">
          <BirakmaAlani
            baslik={okunuyor ? 'Belge okunuyor…' : 'PDF ya da fotoğrafları buraya bırakın'}
            aciklama="Bir ya da birden çok dosyayı sürükleyin ya da bilgisayarınızdan seçin."
            dene={okunuyor || kilitli.length ? undefined : dene}
          >
            <DosyaDugmesi kabul={KABUL} ekle={ekle}>
              Dosya seç
            </DosyaDugmesi>
          </BirakmaAlani>
        </div>
        <AltBilgi />
      </SayfaDuzeni>
    );

  if (karartilacak)
    return (
      <KarartEkrani
        sayfalar={sayfalar}
        belgeler={belgeler}
        secili={karartilacak}
        vazgec={() => setKarartilacak(null)}
        bitir={async (alanlar) => {
          const yeni: Sayfa[] = [];
          for (const s of sayfalar) yeni.push(await karartilmis(s, alanlar.get(s.id) ?? [], belgeler));
          duzenle(yeni);
          setKarartilacak(null);
        }}
      />
    );

  return (
    <SayfaDuzeni
      baslik="PDF Araçları"
      aciklama={
        <DosyaOzeti
          ornek={ornek}
          dosyalar={kullanilan.map((b) => ({
            id: b.id,
            dosya: b.dosya,
            sayfa: sayfalar.filter((s) => s.kaynak === b.id).length,
          }))}
        />
      }
      ekle={ekle}
      okunuyor={okunuyor || kaydediyor}
      dugmeler={
        <div className="flex flex-wrap gap-2.5">
          <Dugme disabled={kaydediyor} onClick={temizle}>
            Temizle
          </Dugme>
          <DosyaDugmesi ikincil kabul={KABUL} ekle={ekle}>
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
              <Dugme className={ikonlu} disabled={!sayfalar.length} onClick={() => setKarartilacak(secili)}>
                <Simge yollar={SIMGE.karart} boy={18} />
                Karart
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
            buyut={setBuyuk}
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
                  <Secenek key={b} ad="pdf-bicim" secili={bicim === b} sec={() => setBicim(b)} yazi={yazi}>
                    {bicim === b && cikacak.length > 1 && `${cikacak.length} dosya oluşur`}
                    {bicim === b && b === 'secili' && !secili.size && 'Önce soldan sayfa seçin'}
                  </Secenek>
                ))}
              </div>
              <div role="radiogroup" aria-label="Boyut" className="border-t border-cizgi pt-2.5" data-test="boyut">
                <Secenek ad="pdf-boyut" secili={secim === 'asil'} sec={() => setBoyutSecimi('asil')} yazi="Olduğu gibi">
                  {boyut ? boyutYaz(boyut.asil) : boyutSayfalari.length > 0 && 'Hesaplanıyor…'}
                </Secenek>
                <Secenek
                  ad="pdf-boyut"
                  secili={secim === 'kucuk'}
                  sec={() => setBoyutSecimi('kucuk')}
                  yazi="Küçült"
                  kapali={kazancYok}
                >
                  {kazancYok
                    ? 'Kazanç yok, dosya zaten küçük.'
                    : `${boyut?.kucuk ? `Yaklaşık ${boyutYaz(boyut.kucuk)}. ` : ''}Taranmış sayfaların resimleri sıkıştırılır.`}
                </Secenek>
                <HedefSecenegi
                  secili={secim === 'hedef'}
                  sec={() => setBoyutSecimi('hedef')}
                  yazi={sinirYazisi}
                  yaz={setSinirYazisi}
                  sinir={sinir}
                  sonuc={hedef}
                  cokDosya={cikacak.length > 1}
                />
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
              <Dugme
                ana
                type="submit"
                disabled={!cikacak.length || kaydediyor || okunuyor || (secim === 'hedef' && !hedefSonucu)}
              >
                {kaydediyor
                  ? 'Hazırlanıyor…'
                  : cikacak.length > 1
                    ? 'Klasör seç ve kaydet'
                    : secim === 'hedef' && hedefSonucu && !hedefSonucu.sigdi
                      ? `${boyutYaz(hedefSonucu.enBuyuk)} olarak kaydet`
                      : 'PDF’i kaydet'}
              </Dugme>
              {kayitHatasi && (
                <p role="alert" className="rounded-md border border-hata-cizgi bg-hata px-3 py-2 text-hata-yazi">
                  Kaydedilemedi. Başka bir klasör deneyin.
                </p>
              )}
              <p className="text-[15px] text-soluk">
                {karartilanSayisi(cikacak.flat()) > 0
                  ? `Karartılan ${karartilanSayisi(cikacak.flat())} bilgi yeni dosyada olmaz. Açtığınız dosyalar değişmez, onlarda bilgiler durur.`
                  : `Açtığınız dosyalar değişmez, ${cikacak.length > 1 ? 'yeni dosyalar' : 'yeni bir dosya'} oluşur.`}
                {kullanilan.some((b) => b.parolali) && ' Yeni dosyada parola olmaz.'}
                {kullanilan.some((b) => b.imzali) &&
                  ' Belgelerden biri e-imzalı; imza yeni dosyada geçerli olmaz, aslını da saklayın.'}
              </p>
            </form>
          )}
        </aside>
      </div>
      {buyuk && <Onizleme sayfalar={sayfalar} belgeler={belgeler} ilk={buyuk} kapat={() => setBuyuk(null)} />}
      <AltBilgi />
    </SayfaDuzeni>
  );
}

function Izgara(p: {
  sayfalar: Sayfa[];
  belgeler: Belge[];
  secili: ReadonlySet<string>;
  setSecili: (s: ReadonlySet<string>) => void;
  buyut: (id: string) => void;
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
            className={`group/sayfacik relative ${tasinan.has(s.id) ? 'opacity-40' : ''}`}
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
              <span className="line-clamp-2 text-sm wrap-anywhere text-soluk">
                {belge.ad}
                {belge.foto && ' (fotoğraf)'}
              </span>
              {s.karartma && (
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  <span aria-hidden="true" className="h-2 w-3.5 bg-black outline outline-cerceve" />
                  Karartıldı
                </span>
              )}
            </label>
            {!tasinan.size && <Kaynagi dosya={belge.dosya.name} sayfa={s.sira + 1} toplam={belge.sayfaSayisi} />}
            <button
              type="button"
              aria-label={`${i + 1}. sayfayı büyüt`}
              title="Büyüt"
              className="absolute top-3 right-3 grid size-9 cursor-pointer place-items-center rounded-md border border-cerceve bg-kutu opacity-0 group-hover/sayfacik:opacity-100 hover:bg-zemin focus-visible:opacity-100 motion-safe:transition-opacity motion-safe:duration-150"
              onClick={() => p.buyut(s.id)}
            >
              <Simge yollar={SIMGE.buyut} boy={18} />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function SayfaGoruntusu({ belge, sayfa: { sira, aci, karartma } }: { belge: PdfBelge; sayfa: Sayfa }) {
  const ciz = useCallback(
    async (t: HTMLCanvasElement) => {
      await sayfaCiz(belge, sira, t, 280, aci);
      if (karartma)
        boya(
          t,
          karartma.alanlar.map((a) => cevirYer(a, aci)),
        );
    },
    [belge, sira, aci, karartma],
  );
  return <SayfaResmi ciz={ciz} />;
}

function Kaydedildi({ kayit: k, degistir, yeni }: { kayit: Kayit; degistir: () => void; yeni: () => void }) {
  return (
    <div role="status" className="flex flex-col gap-3.5" data-test="kaydedildi">
      <h3 className="flex items-center gap-2 text-[19px] font-semibold text-tamam">
        <Simge yollar={TAMAM} boy={24} />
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
        {k.karartilan > 0 && (
          <p className="text-[15px]">
            Karartılan {k.karartilan} bilgi {k.adlar.length > 1 ? 'bu dosyalarda' : 'bu dosyada'} yok.
          </p>
        )}
      </div>
      <Dugme ana onClick={() => window.mesem.klasordeGoster()}>
        Klasörde göster
      </Dugme>
      <Dugme onClick={degistir}>Değiştirip yeniden kaydet</Dugme>
      <Dugme onClick={yeni}>Yeni işe başla</Dugme>
    </div>
  );
}

function HedefSecenegi(p: {
  secili: boolean;
  sec: () => void;
  yazi: string;
  yaz: (s: string) => void;
  sinir: number;
  sonuc: Hedef | 'hata' | null;
  cokDosya: boolean;
}) {
  const { sonuc: s } = p;
  let not = 'Yüklenecek yerin sınırını yazın.';
  if (p.secili) {
    if (!(p.sinir > 0)) not = 'Bir sayı yazın, örneğin 2 ya da 0,5.';
    else if (!s) not = 'Hesaplanıyor…';
    else if (s === 'hata') not = 'Hesaplanamadı. Başka bir seçenekle kaydedin.';
    else if (!s.sigdi) not = `${boyutYaz(p.sinir)}’a inilemedi.`;
    else if (p.cokDosya) not = `En büyük dosya yaklaşık ${boyutYaz(s.enBuyuk)} olur. Sınır her dosya için geçerlidir.`;
    else not = `Yaklaşık ${boyutYaz(s.enBuyuk)} olur. Resimler bu boyuta göre sıkıştırılır.`;
  }
  return (
    <div data-test="hedef">
      <div className="flex items-center gap-3">
        <label className="flex cursor-pointer items-center gap-3 py-1.75">
          <input
            type="radio"
            name="pdf-boyut"
            className="size-5 shrink-0 accent-vurgu"
            checked={p.secili}
            onChange={p.sec}
          />
          En fazla
        </label>
        <input
          className={`${GIRDI} w-18! text-right`}
          inputMode="decimal"
          maxLength={6}
          aria-label="En fazla kaç MB olsun"
          value={p.yazi}
          onFocus={p.sec}
          onChange={(e) => p.yaz(e.target.value)}
        />
        MB
      </div>
      <p role="status" className="pl-8 text-[15px] text-soluk">
        {not}
      </p>
      {p.secili && s && s !== 'hata' && !s.sigdi && (
        <p className="mt-2 flex items-start gap-2.5 rounded-md border border-uyari-cizgi bg-uyari px-3.5 py-2.5 text-[15px] text-uyari-yazi">
          <Simge yollar={UYARI} boy={18} className="mt-0.5" />
          Yazılar okunur kalsın diye {p.cokDosya ? 'en büyük dosya' : 'en çok'} {boyutYaz(s.enBuyuk)}’a inebiliyor.
        </p>
      )}
    </div>
  );
}

/** Sayfanın hangi dosyadan geldiği. Yerleri değişince de bellidir; fareyi engellemez. */
function Kaynagi(p: { dosya: string; sayfa: number; toplam: number }) {
  return (
    <span
      className="pointer-events-none invisible absolute inset-x-0 top-full z-20 mt-1 rounded-md border border-cerceve bg-kutu px-2.5 py-2 text-[15px] opacity-0 shadow-lg group-hover/sayfacik:visible group-hover/sayfacik:opacity-100 group-hover/sayfacik:delay-300 group-has-focus-visible/sayfacik:visible group-has-focus-visible/sayfacik:opacity-100"
      data-test="kaynagi"
    >
      <span className="block wrap-anywhere">{p.dosya}</span>
      <span className="text-soluk">
        {p.toplam > 1 ? `${p.toplam} sayfanın ${p.sayfa}. sayfası` : 'Tek sayfalık dosya'}
      </span>
    </span>
  );
}
