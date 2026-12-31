import { type ReactNode, useEffect, useRef, useState } from 'react';
import { pdfOku } from '../../belge/pdfOku';
import AyrintiKutusu, { DosyaYeri, KlasordeGoster } from '../../ekran/AyrintiKutusu';
import { boyutYaz } from '../../ekran/boyut';
import {
  Alan,
  AltBilgi,
  BaglantiDugmesi,
  BirakmaAlani,
  DosyaDugmesi,
  Dugme,
  GIRDI,
  Kart,
  KopyalaDugmesi,
  OrnekNotu,
  Kutu,
  Sayfa,
  Simge,
} from '../../ekran/ortak';
import type { AracProps } from '../arac';
import { type Dokum, type Kayit, kontrolEt, maskele, parse, sureYaz } from './cekirdek';
import Cikti from './Cikti';
import { ornekBelge } from './ornek';
import { KURAL } from './kurallar';
import {
  type Ayar,
  type Grup,
  csv,
  dalSecimi,
  donemYaz,
  grupla,
  kodAdi,
  kodAnahtarlari,
  ozetMetni,
  sayi,
  sayilmayanBenzerler,
  sonucla,
  tarih,
} from './secim';

interface Belge {
  id: string;
  dosya: string;
  /** Örnek belgede yoktur. */
  kaynak?: File;
  /** Belge açılamadıysa bilinmez. */
  sayfa?: number;
  dokum: Dokum | null;
  hata: string;
  ayar: Ayar;
  /** "Dene" ile açılan örnek belge. */
  ornek?: boolean;
}
const ORNEK_YAZISI = 'Bu bir örnek belgedir. Kişi, iş yerleri ve günler örnektir.';

const ilkAyar = (dokum: Dokum | null): Ayar => ({
  dal: null,
  secili: new Set(),
  gerekli: KURAL.gerekliGun,
  dogum: dokum?.dogum || '',
  yasKurali: true,
  itibaren: '',
});

/** Örnek, sonucu hemen göstersin diye dalı seçili açılır. */
function ornekAc(): Belge {
  const sayfalar = ornekBelge();
  const dokum = parse(sayfalar);
  const dal = KURAL.dallar.findIndex((d) => d.ad === 'Aşçılık');
  const ayar = { ...ilkAyar(dokum), dal, secili: dalSecimi(dokum, dal) };
  return {
    id: crypto.randomUUID(),
    dosya: 'Örnek hizmet dökümü',
    sayfa: sayfalar.length,
    dokum,
    hata: '',
    ayar,
    ornek: true,
  };
}

async function belgeAc(f: File): Promise<Belge> {
  let dokum: Dokum | null = null;
  let hata = '';
  let sayfa: number | undefined;
  try {
    const sayfalar = await pdfOku(new Uint8Array(await f.arrayBuffer()));
    sayfa = sayfalar.length;
    dokum = parse(sayfalar);
  } catch (e) {
    hata =
      e instanceof Error && e.name === 'PasswordException'
        ? 'Bu PDF parolalı. Parolasını kaldırıp yeniden deneyin.'
        : 'Bu dosya açılamadı. e-Devlet’ten indirilen PDF olduğundan emin olun.';
  }
  return { id: crypto.randomUUID(), dosya: f.name, kaynak: f, sayfa, dokum, hata, ayar: ilkAyar(dokum) };
}

export default function SgkGunHesabi({ gelen }: AracProps) {
  const [belgeler, setBelgeler] = useState<Belge[]>([]);
  const [aktifId, setAktifId] = useState('');
  const [okunan, setOkunan] = useState(0);
  const okunuyor = okunan > 0;
  const aktif = belgeler.find((b) => b.id === aktifId) ?? belgeler.at(-1);

  async function ekle(dosyalar: File[]) {
    if (!dosyalar.length) return;
    setOkunan((n) => n + 1);
    const yeni = await Promise.all(dosyalar.map(belgeAc)).finally(() => setOkunan((n) => n - 1));
    // Gerçek belge açılınca örnek kapanır, ikisi karışmaz.
    setBelgeler((l) => [...l.filter((b) => !b.ornek), ...yeni]);
    setAktifId(yeni.at(-1)!.id);
  }
  const degistir = (id: string, d: Partial<Belge>) =>
    setBelgeler((l) => l.map((b) => (b.id === id ? { ...b, ...d } : b)));
  const sonGelen = useRef<File[]>([]);
  useEffect(() => {
    if (sonGelen.current === gelen) return;
    sonGelen.current = gelen;
    void ekle(gelen);
  }, [gelen]);

  const sekmeler = (
    <div className="mb-4.5 flex flex-wrap gap-2 print:hidden">
      {belgeler.map((b) => (
        <AyrintiKutusu
          key={b.id}
          tetik={
            <span
              className={`flex min-h-11 items-center rounded-md border ${b === aktif ? 'border-vurgu bg-vurgu text-vurgu-ustu' : 'border-cerceve bg-kutu'}`}
            >
              <button
                className="max-w-65 cursor-pointer self-stretch truncate pr-1 pl-4 font-semibold"
                aria-pressed={b === aktif}
                onClick={() => setAktifId(b.id)}
              >
                {b.dokum?.ad || b.dosya}
              </button>
              <button
                className="grid w-10 cursor-pointer place-items-center self-stretch"
                aria-label="Belgeyi kapat"
                onClick={() => setBelgeler((l) => l.filter((q) => q.id !== b.id))}
              >
                <Simge yollar={['M6 6l12 12M18 6L6 18']} boy={16} />
              </button>
            </span>
          }
        >
          <b className="block font-semibold wrap-anywhere">{b.dosya}</b>
          <DosyaYeri dosya={b.kaynak} ornek={b.ornek} />
          <span className="block text-[15px] text-soluk">
            {[b.sayfa && `${b.sayfa} sayfa`, b.kaynak && boyutYaz(b.kaynak.size)].filter(Boolean).join(', ')}
          </span>
          {b.kaynak && <KlasordeGoster dosya={b.kaynak} />}
        </AyrintiKutusu>
      ))}
      <DosyaDugmesi ikincil ekle={ekle}>
        <Simge yollar={['M12 5v14M5 12h14']} boy={18} />
        {okunuyor ? 'Belge okunuyor…' : 'Belge ekle'}
      </DosyaDugmesi>
    </div>
  );

  if (aktif?.dokum) {
    const dokum = aktif.dokum;
    return (
      <BelgeEkrani
        key={aktif.id}
        dokum={dokum}
        ad={aktif.ornek ? `${dokum.ad} (örnek belge)` : dokum.ad || aktif.dosya}
        ornekKapat={aktif.ornek ? () => setBelgeler([]) : undefined}
        ayar={aktif.ayar}
        ekle={ekle}
        okunuyor={okunuyor}
        sekmeler={sekmeler}
        setAyar={(a) => degistir(aktif.id, { ayar: { ...aktif.ayar, ...a } })}
        setRows={(rows) => degistir(aktif.id, { dokum: { ...dokum, rows } })}
      />
    );
  }
  return (
    <Sayfa baslik="SGK Gün Hesabı" ekle={ekle} okunuyor={okunuyor}>
      {aktif ? (
        <>
          {sekmeler}
          <Kart role="alert" className="border-hata-cizgi! bg-hata! text-hata-yazi">
            {aktif.hata}
          </Kart>
        </>
      ) : (
        <div className="mb-6">
          <BirakmaAlani
            baslik={okunuyor ? 'Belge okunuyor…' : 'Hizmet dökümü PDF’ini buraya bırakın'}
            dene={okunuyor ? undefined : () => setBelgeler([ornekAc()])}
            aciklama="e-Devlet’ten indirilen belgeyi okur, meslek koduna ve iş yerine göre günleri toplar. Birden fazla belge bırakabilirsiniz."
          >
            <DosyaDugmesi ekle={ekle}>Belge aç</DosyaDugmesi>
          </BirakmaAlani>
        </div>
      )}
      <AltBilgi />
    </Sayfa>
  );
}

interface EkranProps {
  dokum: Dokum;
  ad: string;
  ayar: Ayar;
  ekle: (d: File[]) => void;
  okunuyor: boolean;
  sekmeler: ReactNode;
  /** Yalnızca örnek belgede vardır. */
  ornekKapat?: () => void;
  setAyar: (a: Partial<Ayar>) => void;
  setRows: (rows: Kayit[]) => void;
}

const TAMAM = ['M5 12.5l4.5 4.5L19 7.5'];
const UYARI = ['M12 4l9 16H3z', 'M12 10v4M12 17v.01'];

function BelgeEkrani({ dokum, ad, ayar, ekle, okunuyor, sekmeler, ornekKapat, setAyar, setRows }: EkranProps) {
  const [satirlarAcik, setSatirlarAcik] = useState(!dokum.rows.length || dokum.supheli.length > 0);
  const kontrol = kontrolEt(dokum);
  const secimVar = ayar.secili.size > 0;
  const uyarilar = [...(dokum.rows.length && kontrol.farkYazi ? [kontrol.farkYazi] : []), ...dokum.uyari];
  const elle = dokum.rows.some((r) => r.elle);

  const sec = (anahtarlar: string[], ekle: boolean) => {
    const secili = new Set(ayar.secili);
    for (const k of anahtarlar) ekle ? secili.add(k) : secili.delete(k);
    setAyar({ secili });
  };
  const excel = () => {
    const url = URL.createObjectURL(new Blob([csv(dokum, ayar)], { type: 'text/csv' }));
    Object.assign(document.createElement('a'), {
      href: url,
      download: ornekKapat ? 'ornek-hizmet-dokumu.csv' : 'hizmet-dokumu.csv',
    }).click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <Sayfa
      baslik="SGK Gün Hesabı"
      ekle={ekle}
      okunuyor={okunuyor}
      dugmeler={
        <div className="flex flex-wrap gap-2.5">
          <KopyalaDugmesi disabled={!secimVar} metin={() => ozetMetni(dokum, ayar, ad)}>
            Özeti kopyala
          </KopyalaDugmesi>
          <Dugme disabled={!dokum.rows.length} onClick={excel}>
            Excel’e aktar
          </Dugme>
          <Dugme ana disabled={!secimVar} onClick={() => window.print()}>
            Yazdır
          </Dugme>
        </div>
      }
    >
      {sekmeler}
      <div className="@container print:hidden">
        {ornekKapat && <OrnekNotu kapat={ornekKapat}>{ORNEK_YAZISI}</OrnekNotu>}
        {uyarilar.length > 0 && (
          <div className="mb-4.5 flex gap-3 rounded-md border border-uyari-cizgi bg-uyari px-4 py-2.5 text-uyari-yazi">
            <Simge yollar={UYARI} boy={24} />
            <ul className="space-y-1">
              {uyarilar.map((u) => (
                <li key={u}>{u}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap items-start gap-5">
          <div className="min-w-0 flex-[999_1_540px]">
            <Kart className="flex flex-col gap-3.5">
              <h3 className="text-[19px] font-semibold">Meslek kodları ve iş yerleri</h3>
              {grupla(dokum).map((g) => (
                <GrupTablosu key={g.kod} grup={g} dokum={dokum} secili={ayar.secili} sec={sec} />
              ))}
              {dokum.rows.length > 0 && kontrol.toplamTuttu !== false && (
                <p
                  className={`flex items-center gap-2 ${kontrol.toplamTuttu ? 'text-tamam' : 'text-dikkat'}`}
                  data-test="kontrol"
                >
                  <Simge yollar={kontrol.toplamTuttu ? TAMAM : UYARI} />
                  {kontrol.toplamTuttu
                    ? `Okunan ${sayi(kontrol.toplam)} gün, belgedeki toplamla aynı.`
                    : `Okunan toplam ${sayi(kontrol.toplam)} gün. Belgede karşılaştıracak bir toplam yok, gözle kontrol edin.`}
                </p>
              )}
              {elle && <p className="text-vurgu">Elle düzeltilen satırlar var.</p>}
              {!satirlarAcik && (
                <BaglantiDugmesi onClick={() => setSatirlarAcik(true)}>
                  Okunan satırları göster ve düzelt
                </BaglantiDugmesi>
              )}
            </Kart>
            {satirlarAcik && <Satirlar dokum={dokum} setRows={setRows} gizle={() => setSatirlarAcik(false)} />}
          </div>
          <SonucPaneli dokum={dokum} ad={ad} ayar={ayar} setAyar={setAyar} sec={sec} />
        </div>
      </div>
      <AltBilgi />
      <Cikti
        dokum={dokum}
        ayar={ayar}
        ad={ad}
        uyari={[
          ...(ornekKapat ? [ORNEK_YAZISI] : []),
          ...uyarilar,
          ...(elle ? ['Okunan satırların bir kısmı elle düzeltildi.'] : []),
        ]}
      />
    </Sayfa>
  );
}

type Sec = (anahtarlar: string[], ekle: boolean) => void;

function GrupTablosu(p: { grup: Grup; dokum: Dokum; secili: ReadonlySet<string>; sec: Sec }) {
  const { kod, gun, yerler } = p.grup;
  const secilen = yerler.filter((y) => p.secili.has(y.key)).length;
  return (
    <div>
      <label className={`flex items-center gap-3 rounded-md p-2.5 ${secilen ? 'bg-secili' : 'bg-zemin'}`}>
        <Kutu
          checked={secilen === yerler.length}
          yarim={secilen > 0 && secilen < yerler.length}
          onChange={(e) =>
            p.sec(
              yerler.map((y) => y.key),
              e.target.checked,
            )
          }
        />
        <span className="flex-1">
          <b className="font-semibold">{kod || 'Meslek kodu yok'}</b>{' '}
          {kod ? kodAdi(p.dokum, kod) : 'Belgede bu günler için kod yazmıyor'}
        </span>
        <b className="font-semibold whitespace-nowrap tabular-nums">{sayi(gun)} gün</b>
      </label>
      <table className="tablo">
        <thead>
          <tr>
            <th className="w-[8%]">Say</th>
            <th className="w-[48%]">İş yeri</th>
            <th className="w-[30%]">Dönem</th>
            <th className="text-right!">Gün</th>
          </tr>
        </thead>
        <tbody>
          {yerler.map((y) => (
            <tr key={y.key}>
              <td>
                <Kutu
                  aria-label={`${y.ad || y.no}: bu iş yerini say`}
                  checked={p.secili.has(y.key)}
                  onChange={(e) => p.sec([y.key], e.target.checked)}
                />
              </td>
              <td>
                {y.ad || 'İş yeri unvanı belgede yok'}
                <span className="block text-sm text-soluk">{y.no}</span>
              </td>
              <td>
                {y.donem.map((q, i) => (
                  <div key={i}>{q.join(' - ')}</div>
                ))}
              </td>
              <td className="text-right tabular-nums">{sayi(y.gun)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SonucPaneli(p: { dokum: Dokum; ad: string; ayar: Ayar; setAyar: (a: Partial<Ayar>) => void; sec: Sec }) {
  const { dokum, ayar, setAyar } = p;
  const s = sonucla(dokum, ayar);
  return (
    // Tablonun yanındayken kaydırınca asılı kalır; pencereye sığmazsa kendi içinde kayar.
    <aside className="@min-[880px]:sticky @min-[880px]:top-5 @min-[880px]:max-h-[calc(100vh-76px)] @min-[880px]:overflow-y-auto flex flex-[1_1_320px] flex-col gap-3.5 rounded-md border border-cizgi bg-kutu px-6 py-5">
      <p className="text-soluk">
        {p.ad}
        {dokum.belgeTarihi && `, belge tarihi ${tarih(dokum.belgeTarihi)}`}
      </p>
      {ayar.secili.size > 0 ? (
        <>
          <p className="text-[42px] leading-[1.1] font-semibold tabular-nums" data-test="toplam">
            {sayi(s.toplam)} gün
          </p>
          <p>{sureYaz(s.toplam)}</p>
          <div className="h-2 shrink-0 overflow-hidden rounded-sm bg-cizgi">
            <div
              className="h-full bg-vurgu"
              style={{ width: `${ayar.gerekli ? Math.min(100, (s.toplam / ayar.gerekli) * 100) : 100}%` }}
            />
          </div>
          <p
            className={`flex items-center gap-2 text-[19px] font-semibold ${s.eksik ? 'text-dikkat' : 'text-tamam'}`}
            data-test="durum-sonuc"
          >
            <Simge yollar={s.eksik ? UYARI : TAMAM} boy={24} />
            {s.eksik ? `${sayi(s.eksik)} gün eksik` : s.durum}
          </p>
          <div className="space-y-1 text-[15px] text-soluk">
            {s.eksik > 0 && <p>{sayi(ayar.gerekli)} gün şartına göre.</p>}
            {s.notlar.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </div>
        </>
      ) : (
        <>
          <p className="text-[28px] leading-tight font-semibold" data-test="toplam">
            {ayar.dal === null ? 'Önce dalı seçin' : 'Bu dalda gün yok'}
          </p>
          <p className="text-soluk">
            {ayar.dal === null
              ? 'Dalı seçince uygun meslek kodları kendiliğinden işaretlenir. İsterseniz soldaki listeden kendiniz de işaretleyebilirsiniz.'
              : 'Belgede bu dalın koduyla yatmış gün bulunamadı. İsterseniz soldaki listeden kendiniz işaretleyebilirsiniz.'}
          </p>
        </>
      )}
      {sayilmayanBenzerler(dokum, ayar).map((q) => (
        <div
          key={q.kod}
          className="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-md border border-uyari-cizgi bg-uyari py-2 pr-2 pl-3.5 text-uyari-yazi"
        >
          <Simge yollar={UYARI} boy={22} />
          <span className="flex-[1_1_160px]">
            Benzer kod sayılmadı: {q.kod} {q.ad}, {sayi(q.gun)} gün
          </span>
          <button
            className="min-h-11 cursor-pointer rounded-md border border-uyari-dugme bg-kutu px-4.5 font-semibold"
            onClick={() => p.sec(kodAnahtarlari(dokum, q.kod), true)}
          >
            Say
          </button>
        </div>
      ))}
      <div className="flex flex-col border-t border-cizgi pt-3.5">
        <h3 className="mb-3 text-[19px] font-semibold">Koşullar</h3>
        <Alan etiket="Sınava girilecek dal">
          <select
            className={`${GIRDI} ${ayar.dal === null ? 'border-2 border-vurgu!' : ''}`}
            value={ayar.dal ?? ''}
            onChange={(e) => {
              const dal = e.target.value === '' ? null : Number(e.target.value);
              setAyar({ dal, secili: dalSecimi(dokum, dal) });
            }}
          >
            <option value="">Seçin</option>
            {KURAL.dallar.map((d, i) => (
              <option key={d.ad} value={i}>
                {d.ad}
              </option>
            ))}
          </select>
        </Alan>
        <div className="grid grid-cols-[2fr_3fr] items-end gap-4">
          <Alan etiket="Gereken gün">
            <input
              className={GIRDI}
              type="number"
              min="0"
              value={ayar.gerekli || ''}
              onChange={(e) => setAyar({ gerekli: Math.max(0, Math.trunc(Number(e.target.value)) || 0) })}
            />
          </Alan>
          <Alan etiket="Doğum tarihi">
            <input
              className={GIRDI}
              type="date"
              value={ayar.dogum}
              onChange={(e) => setAyar({ dogum: e.target.value })}
            />
          </Alan>
        </div>
        <Alan etiket="Bu tarihten öncesini sayma">
          <input
            className={GIRDI}
            type="date"
            value={ayar.itibaren}
            onChange={(e) => setAyar({ itibaren: e.target.value })}
          />
        </Alan>
        <label className="flex min-h-11 items-center gap-3">
          <Kutu checked={ayar.yasKurali} onChange={(e) => setAyar({ yasKurali: e.target.checked })} />
          {KURAL.yasSiniri} yaşından önceki günleri sayma
        </label>
      </div>
    </aside>
  );
}

function Satirlar({ dokum, setRows, gizle }: { dokum: Dokum; setRows: (r: Kayit[]) => void; gizle: () => void }) {
  const [maskeAcik, setMaskeAcik] = useState(false);
  const duzelt = (i: number, d: Partial<Kayit>) =>
    setRows(dokum.rows.map((r, j) => (j === i ? { ...r, ...d, elle: true } : r)));
  return (
    <Kart className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <h3 className="flex-1 text-[19px] font-semibold">Okunan satırlar</h3>
        <BaglantiDugmesi onClick={gizle}>Gizle</BaglantiDugmesi>
      </div>
      {dokum.supheli.length > 0 && (
        <div>
          <b className="font-semibold">Tam okunamayan satırlar</b>
          <ul className="text-sm text-soluk">
            {dokum.supheli.map((s, i) => (
              <li key={i}>
                Sayfa {s.sayfa}: {s.ham}
              </li>
            ))}
          </ul>
        </div>
      )}
      {dokum.rows.length > 0 && (
        <>
          <p className="text-soluk">
            Yanlış okunan bir kod ya da gün varsa kutuya yazarak düzeltin. Toplam hemen yenilenir.
          </p>
          <table className="tablo">
            <thead>
              <tr>
                <th className="w-[18%]">Dönem</th>
                <th className="w-[24%]">Meslek kodu</th>
                <th className="w-[16%]">Gün</th>
                <th>Belgedeki satır</th>
              </tr>
            </thead>
            <tbody>
              {dokum.rows.map((r, i) => (
                <tr key={i}>
                  <td>{donemYaz(r)}</td>
                  <td>
                    <Duzeltilebilir
                      etiket="Meslek kodu"
                      deger={r.kod || ''}
                      kaydet={(v) => duzelt(i, { kod: v.trim() || null })}
                    />
                  </td>
                  <td>
                    <Duzeltilebilir
                      etiket="Gün"
                      tur="number"
                      deger={String(r.gun)}
                      kaydet={(v) => duzelt(i, { gun: Math.trunc(Number(v)) || 0 })}
                    />
                  </td>
                  <td className="text-sm wrap-anywhere text-soluk">
                    {r.ham}
                    {r.elle && <b className="block font-semibold text-vurgu">Elle düzeltildi</b>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <BaglantiDugmesi aria-expanded={maskeAcik} onClick={() => setMaskeAcik((a) => !a)}>
        Belge yanlış mı okundu?
      </BaglantiDugmesi>
      {maskeAcik && (
        <div>
          <p>
            Aşağıda belgenin yalnızca düzeni var: harfler X, rakamlar 9 oldu. Birine göndermeden önce metne göz atın.
          </p>
          <textarea
            readOnly
            aria-label="Gizlenmiş belge düzeni"
            className="my-3 h-45 w-full rounded-md border border-cerceve bg-kutu p-2 font-mono text-xs"
            value={maskele(dokum.lines)}
          />
          <KopyalaDugmesi metin={() => maskele(dokum.lines)}>Kopyala</KopyalaDugmesi>
        </div>
      )}
    </Kart>
  );
}

/** Alan terk edilince ya da Enter'a basılınca kaydeder. */
function Duzeltilebilir(p: { etiket: string; deger: string; tur?: string; kaydet: (v: string) => void }) {
  return (
    <input
      key={p.deger}
      aria-label={p.etiket}
      type={p.tur ?? 'text'}
      defaultValue={p.deger}
      className="min-h-10 w-full rounded-md border border-cerceve bg-kutu px-2 py-1.5"
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={(e) => e.target.value !== p.deger && p.kaydet(e.target.value)}
    />
  );
}
