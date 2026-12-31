import { type ReactNode, useEffect, useRef, useState } from 'react';
import { pdfAc } from '../../belge/pdfOku';
import { yaziliMi } from '../../belge/pdfYazi';
import { turBul } from '../../belge/tur';
import AyrintiKutusu, { DosyaYeri } from '../../ekran/AyrintiKutusu';
import { boyutYaz } from '../../ekran/boyut';
import {
  AltBilgi,
  BirakmaAlani,
  DosyaDugmesi,
  Dugme,
  Kart,
  Kutu,
  OrnekNotu,
  Sayfa,
  Simge,
  TAMAM,
  UYARI,
} from '../../ekran/ortak';
import { parolaHatasiMi, ParolaKutusu, Secenek } from '../../ekran/secenek';
import type { AracProps } from '../arac';
import { cevir, type Hedef, type Kaynak } from './cevir';

interface Belge extends Kaynak {
  id: string;
}
type Sonuc =
  | { durum: 'sirada' | 'cevriliyor' | 'durdu' }
  | { durum: 'hata'; neden: string }
  | { durum: 'tamam'; no: string; ad: string; boyut: number; sayfa: number };

const AD = { pdf: 'PDF', word: 'Word', excel: 'Excel' };
const YONELME = { pdf: 'PDF’e', word: 'Word’e' };
const KABUL = '.pdf,.doc,.docx,.docm,.rtf,.xls,.xlsx,.xlsm,.xlsb';
const ACIKLAMA = 'Word ve Excel dosyalarını PDF’e, PDF ve Excel dosyalarını Word’e çevirir.';
/** "2.si", "3.sü" (ikincisi, üçüncüsü). */
const sirasi = (n: number) => {
  const birler = ['', 'si', 'si', 'sü', 'sü', 'si', 'sı', 'si', 'si', 'su'][n % 10];
  const onlar = ['sü', 'su', 'si', 'su', 'sı', 'si', 'sı', 'si', 'si', 'sı'][Math.floor(n / 10) % 10];
  return `${n}.${birler || onlar}`;
};

/** Belge seçilen türe neden çevrilmeyecek? Çevrilecekse null. */
function engel(b: Belge, hedef: Hedef): { yazi: string; uyari: boolean } | null {
  if (b.parolali) return { yazi: `Parolalı dosya. Önce ${AD[b.tur]}’de açıp parolasını kaldırın.`, uyari: true };
  if (b.tur === hedef) return { yazi: `Zaten ${AD[hedef]}, çevrilmeyecek.`, uyari: false };
  if (b.taranmis && hedef === 'word')
    return { yazi: 'Taranmış belge. İçinde yazı değil resim olduğu için Word’e çevrilemez.', uyari: true };
  return null;
}
const bilgi = (b: Belge) => `${AD[b.tur]}${b.pdf ? `, ${b.pdf.numPages} sayfa` : ''}, ${boyutYaz(b.dosya.size)}`;

async function belgeAc(dosya: File, parola?: string): Promise<Belge | null> {
  const veri = new Uint8Array(await dosya.arrayBuffer());
  const { tur, uzanti, parolali } = turBul(veri, dosya.name);
  if (!tur || tur === 'resim') return null;
  const belge = { id: crypto.randomUUID(), dosya, tur, uzanti, parolali };
  if (tur !== 'pdf') return belge;
  const pdf = await pdfAc(veri, parola, true).promise;
  return { ...belge, pdf, taranmis: !(await yaziliMi(pdf)) };
}

export default function DosyaDonusturme({ gelen }: AracProps) {
  const [belgeler, setBelgeler] = useState<Belge[]>([]);
  const [kilitli, setKilitli] = useState<File[]>([]);
  const [acilmayan, setAcilmayan] = useState<string[]>([]);
  const [okunan, setOkunan] = useState(0);
  const [ornek, setOrnek] = useState(false);
  const [secilen, setSecilen] = useState<Hedef | null>(null);
  const [sigdir, setSigdir] = useState(true);
  const [sonuclar, setSonuclar] = useState<ReadonlyMap<string, Sonuc> | null>(null);
  const [calisiyor, setCalisiyor] = useState(false);
  const [klasor, setKlasor] = useState('');
  const durduruldu = useRef(false);

  const okunuyor = okunan > 0;
  // Seçim yapılmadıysa listeye uyan tür gelir: yalnızca PDF varsa Word, yoksa PDF.
  const hedef: Hedef = secilen ?? (belgeler.length && belgeler.every((b) => b.tur === 'pdf') ? 'word' : 'pdf');
  const cevrilecek = belgeler.filter((b) => !engel(b, hedef));

  const temizle = () => {
    for (const b of belgeler) void b.pdf?.loadingTask.destroy();
    setBelgeler([]);
    setKilitli([]);
    setAcilmayan([]);
    setOrnek(false);
    setSecilen(null);
    setSigdir(true);
    setSonuclar(null);
  };
  async function ekle(dosyalar: File[], ornekMi = false) {
    if (!dosyalar.length || calisiyor) return;
    // Gerçek belge açılınca örnek kapanır; biten işin üstüne bırakılan dosya yeni iş başlatır.
    if (ornek || ornekMi || sonuclar) temizle();
    setOrnek(ornekMi);
    setAcilmayan([]);
    setOkunan((n) => n + 1);
    try {
      for (const d of dosyalar)
        try {
          const b = await belgeAc(d);
          if (b) setBelgeler((l) => [...l, b]);
          else setAcilmayan((l) => [...l, d.name]);
        } catch (e) {
          if (parolaHatasiMi(e)) setKilitli((l) => [...l, d]);
          else setAcilmayan((l) => [...l, d.name]);
        }
    } finally {
      setOkunan((n) => n - 1);
    }
  }
  const dene = async () => ekle((await import('./ornek')).ornekDosyalar(), true);
  // Çeviri sürerken gelen belgeler iş bitince eklenir.
  const sonGelen = useRef<File[]>([]);
  useEffect(() => {
    if (sonGelen.current === gelen || calisiyor) return;
    sonGelen.current = gelen;
    void ekle(gelen);
  });

  async function baslat(l: Belge[], yenidenMi = false) {
    if (!yenidenMi) {
      const k = await window.mesem.klasorSec();
      if (k === null) return;
      setKlasor(k);
      setSonuclar(new Map(l.map((b) => [b.id, { durum: 'sirada' }])));
    }
    const yaz = (id: string, s: Sonuc) => setSonuclar((m) => new Map(m).set(id, s));
    durduruldu.current = false;
    setCalisiyor(true);
    // Word ve Excel ayrı ayrı açılan çeviriciyle çevrilir; aynı türdekiler art arda yapılırsa beklenmez.
    for (const b of [...l].sort((a, c) => a.tur.localeCompare(c.tur))) {
      if (durduruldu.current) {
        yaz(b.id, { durum: 'durdu' });
        continue;
      }
      yaz(b.id, { durum: 'cevriliyor' });
      let veri: Uint8Array | null = null;
      try {
        veri = await cevir(b, hedef, sigdir);
      } catch {
        // Çevrilemeyen dosya ötekileri durdurmaz.
      }
      if (durduruldu.current) {
        yaz(b.id, { durum: 'durdu' });
        continue;
      }
      if (!veri) {
        yaz(b.id, {
          durum: 'hata',
          neden: `Çevrilemedi. Dosya boş ya da bozuk olabilir, ${b.tur === 'pdf' ? 'başka bir programda' : `${AD[b.tur]}’de`} açılıp açılmadığına bakın.`,
        });
        continue;
      }
      let sayfa = 0;
      if (hedef === 'pdf')
        try {
          const gorev = pdfAc(veri.slice());
          sayfa = (await gorev.promise).numPages;
          await gorev.destroy();
        } catch {
          // Sayfa sayısı yazılmaz.
        }
      const ad = b.dosya.name.replace(/\.[a-z0-9]+$/i, '');
      const kayit = await window.mesem.klasoreYaz(ad, hedef === 'pdf' ? 'pdf' : 'docx', veri);
      yaz(
        b.id,
        kayit
          ? { durum: 'tamam', ...kayit, boyut: veri.length, sayfa }
          : { durum: 'hata', neden: 'Kaydedilemedi. Klasöre yazma izni ya da diskte yer olmayabilir.' },
      );
    }
    setCalisiyor(false);
  }
  const durdur = () => {
    durduruldu.current = true;
    void window.mesem.ceviriciKapat();
  };

  const uyarilar = (
    <>
      {acilmayan.length > 0 && (
        <Kart role="alert" className="border-hata-cizgi! bg-hata! py-3! text-hata-yazi">
          {acilmayan.map((a, i) => (
            <p key={i}>
              <b className="font-semibold">{a}</b> açılamadı. Word, Excel ya da PDF olduğundan emin olun.
            </p>
          ))}
        </Kart>
      )}
      {kilitli.length > 0 && (
        <ParolaKutusu
          key={kilitli[0].name + kilitli.length}
          dosya={kilitli[0]}
          ac={async (parola) => {
            const b = await belgeAc(kilitli[0], parola);
            setKilitli((l) => l.slice(1));
            if (b) setBelgeler((l) => [...l, b]);
          }}
          vazgec={() => setKilitli((l) => l.slice(1))}
        />
      )}
    </>
  );

  if (!belgeler.length)
    return (
      <Sayfa baslik="Dosya Dönüştürme" aciklama={ACIKLAMA} ekle={ekle} okunuyor={okunuyor}>
        {uyarilar}
        <div className="mb-6">
          <BirakmaAlani
            baslik={okunuyor ? 'Dosya okunuyor…' : 'Dosyaları buraya bırakın'}
            aciklama="Word, Excel ya da PDF. Birden çok dosyayı birlikte bırakabilirsiniz."
            dene={okunuyor || kilitli.length ? undefined : dene}
          >
            <DosyaDugmesi kabul={KABUL} ekle={ekle}>
              Dosya seç
            </DosyaDugmesi>
          </BirakmaAlani>
        </div>
        <AltBilgi />
      </Sayfa>
    );

  // Çeviri başlayınca yalnızca çevrilen dosyalar gösterilir.
  const gosterilen = sonuclar ? belgeler.filter((b) => sonuclar.has(b.id)) : belgeler;
  const durumlar = [...(sonuclar?.values() ?? [])];
  const say = (d: Sonuc['durum']) => durumlar.filter((s) => s.durum === d).length;
  const biten = durumlar.length - say('sirada') - say('cevriliyor');

  return (
    <Sayfa
      baslik="Dosya Dönüştürme"
      aciklama={`${gosterilen.length} dosya`}
      ekle={ekle}
      okunuyor={okunuyor}
      dugmeler={
        !sonuclar && (
          <div className="flex flex-wrap gap-2.5">
            <Dugme onClick={temizle}>Temizle</Dugme>
            <DosyaDugmesi ikincil kabul={KABUL} ekle={ekle}>
              <Simge yollar={['M12 5v14M5 12h14']} boy={18} />
              {okunuyor ? 'Dosya okunuyor…' : 'Dosya ekle'}
            </DosyaDugmesi>
          </div>
        )
      }
    >
      {ornek && <OrnekNotu kapat={temizle}>Bunlar örnek belgelerdir. Gerçek bir kişiye ait bilgi içermez.</OrnekNotu>}
      {uyarilar}
      <div className="mb-6 flex flex-wrap items-start gap-5">
        <div className="flex min-w-0 flex-[999_1_540px] flex-col gap-3.5">
          <ul className="divide-y divide-cizgi rounded-md border border-cizgi bg-kutu" data-test="dosyalar">
            {gosterilen.map((b) => (
              <DosyaSatiri
                key={b.id}
                belge={b}
                ornek={ornek}
                hedef={hedef}
                sonuc={sonuclar?.get(b.id)}
                calisiyor={calisiyor}
                cikar={() => {
                  void b.pdf?.loadingTask.destroy();
                  setBelgeler((l) => l.filter((x) => x.id !== b.id));
                }}
                yeniden={() => baslat([b], true)}
              />
            ))}
          </ul>
          {!sonuclar && (
            <p className="rounded-md border border-dashed border-cerceve bg-kutu px-5 py-4.5 text-center text-soluk">
              Başka dosya eklemek için buraya bırakın.
            </p>
          )}
        </div>

        <aside className="flex flex-[1_1_290px] flex-col gap-3.5 rounded-md border border-cizgi bg-kutu px-6 py-5">
          {calisiyor ? (
            <div role="status" className="flex flex-col gap-3" data-test="calisiyor">
              <h3 className="text-[19px] font-semibold">{YONELME[hedef]} çevriliyor</h3>
              {durumlar.length > 1 && (
                <p className="font-semibold">
                  {durumlar.length} dosyadan {sirasi(Math.min(biten + 1, durumlar.length))}
                </p>
              )}
              <div
                role="progressbar"
                aria-label="Çevrilen dosyalar"
                aria-valuemin={0}
                aria-valuemax={durumlar.length}
                aria-valuenow={biten}
                className="h-2 overflow-hidden rounded-full bg-cizgi"
              >
                <div className="h-full bg-vurgu" style={{ width: `${(biten / durumlar.length) * 100}%` }} />
              </div>
              <p className="text-[15px] text-soluk">
                İlk çevirme biraz uzun sürebilir. Bu sırada öteki araçları kullanabilirsiniz.
              </p>
              <Dugme onClick={durdur}>Durdur</Dugme>
            </div>
          ) : sonuclar ? (
            <div role="status" className="flex flex-col gap-3.5" data-test="bitti">
              {say('tamam') ? (
                <h3 className="flex items-center gap-2 text-[19px] font-semibold text-tamam">
                  <Simge yollar={TAMAM} boy={24} />
                  {say('tamam')} dosya çevrildi
                </h3>
              ) : (
                <h3 className="text-[19px] font-semibold">
                  {say('durdu') ? 'Çevirme durduruldu' : 'Hiçbir dosya çevrilemedi'}
                </h3>
              )}
              <p className="text-[15px] text-soluk">
                {say('tamam') > 0 && `${klasor} klasörüne kaydedildi. `}
                {say('hata') > 0 && `${say('hata')} dosya çevrilemedi, nedeni listede yazıyor. `}
                {say('durdu') > 0 && `${say('durdu')} dosya çevrilmeden durduruldu.`}
              </p>
              {say('tamam') > 0 && (
                <Dugme ana onClick={() => window.mesem.klasordeGoster()}>
                  Klasörde göster
                </Dugme>
              )}
              <Dugme onClick={temizle}>Yeni işe başla</Dugme>
            </div>
          ) : (
            <form
              className="flex flex-col gap-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                void baslat(cevrilecek);
              }}
            >
              <h3 className="text-[19px] font-semibold">Hangi türe çevrilsin?</h3>
              <div role="radiogroup" aria-label="Hangi türe çevrilsin">
                <Secenek ad="donusturme-tur" secili={hedef === 'pdf'} sec={() => setSecilen('pdf')} yazi="PDF">
                  Yazdırmaya ve göndermeye uygun
                </Secenek>
                <Secenek ad="donusturme-tur" secili={hedef === 'word'} sec={() => setSecilen('word')} yazi="Word">
                  Üzerinde değişiklik yapmak için
                </Secenek>
              </div>
              {hedef === 'pdf' && belgeler.some((b) => b.tur === 'excel') && (
                <label className="flex cursor-pointer items-start gap-3 border-t border-cizgi pt-3.5">
                  <span className="mt-0.75 flex">
                    <Kutu checked={sigdir} onChange={(e) => setSigdir(e.target.checked)} />
                  </span>
                  <span>
                    Excel sütunlarını sayfaya sığdır
                    <span className="block text-[15px] text-soluk">Geniş tablolar bölünmez, yazı küçülebilir.</span>
                  </span>
                </label>
              )}
              {hedef === 'word' && belgeler.some((b) => b.tur === 'pdf') && (
                <p className="border-t border-cizgi pt-3.5 text-[15px] text-soluk" data-test="pdf-notu">
                  PDF’ten çevrilen Word dosyasında aralıklar ve tablolar değişebilir, resimler gelmeyebilir. Sonucu
                  aslıyla karşılaştırın.
                </p>
              )}
              <Dugme ana type="submit" disabled={!cevrilecek.length || okunuyor}>
                {cevrilecek.length > 1 && `${cevrilecek.length} dosyayı `}
                {YONELME[hedef]} çevir
              </Dugme>
              <p className="text-[15px] text-soluk">
                {cevrilecek.length > 1 ? 'Yeni dosyalar' : 'Yeni dosya'} seçtiğiniz klasöre kaydedilir. Açtığınız
                dosyalar değişmez.
              </p>
            </form>
          )}
        </aside>
      </div>
      <AltBilgi />
    </Sayfa>
  );
}

function DosyaSatiri(p: {
  belge: Belge;
  ornek: boolean;
  hedef: Hedef;
  sonuc?: Sonuc;
  calisiyor: boolean;
  cikar: () => void;
  yeniden: () => void;
}) {
  const { belge: b, sonuc: s } = p;
  const [acilmadi, setAcilmadi] = useState(false);
  const e = s ? null : engel(b, p.hedef);
  const tamam = s?.durum === 'tamam' ? s : null;
  /** Aynı adlı iki dosya, üstüne gelince görünen yerlerinden ayırt edilir. */
  const yeri = (tetik: ReactNode) => (
    <AyrintiKutusu tetik={tetik}>
      <b className="block font-semibold wrap-anywhere">{b.dosya.name}</b>
      <DosyaYeri dosya={b.dosya} ornek={p.ornek} />
    </AyrintiKutusu>
  );
  const uyari = (yazi: string) => (
    <span className="flex items-start gap-2 text-uyari-yazi">
      <Simge yollar={UYARI} boy={16} className="mt-1" />
      {yazi}
    </span>
  );
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 px-5 py-3.5">
      <span
        aria-hidden="true"
        className="grid h-14.5 w-12 shrink-0 place-items-center rounded-sm border border-cerceve bg-zemin text-sm font-semibold text-vurgu"
      >
        {AD[tamam ? p.hedef : b.tur]}
      </span>
      <div className="min-w-0 flex-[1_1_200px] text-[15px]">
        {tamam ? (
          <b className="block text-[17px] font-semibold wrap-anywhere">{tamam.ad}</b>
        ) : (
          yeri(<b className="block text-[17px] font-semibold wrap-anywhere">{b.dosya.name}</b>)
        )}
        <span className="block text-soluk">
          {tamam ? `${tamam.sayfa ? `${tamam.sayfa} sayfa, ` : ''}${boyutYaz(tamam.boyut)}` : bilgi(b)}
        </span>
        {e && (e.uyari ? uyari(e.yazi) : <span className="block text-soluk">{e.yazi}</span>)}
        {s?.durum === 'sirada' && <span className="block text-soluk">Sırada</span>}
        {s?.durum === 'cevriliyor' && <span className="block text-vurgu">Çevriliyor</span>}
        {s?.durum === 'durdu' && <span className="block text-soluk">Çevrilmeden durduruldu</span>}
        {s?.durum === 'hata' && uyari(s.neden)}
        {tamam && (
          <div className="flex items-start gap-2 text-tamam">
            <Simge yollar={TAMAM} boy={16} className="mt-1" />
            {p.calisiyor
              ? 'Çevrildi'
              : yeri(<span className="wrap-anywhere">{b.dosya.name} dosyasından çevrildi</span>)}
          </div>
        )}
        {acilmadi && uyari('Açılamadı. Dosya taşınmış ya da bu türü açan bir program kurulu olmayabilir.')}
      </div>
      {!s && (
        <button
          type="button"
          aria-label={`${b.dosya.name} listeden çıkar`}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-md border border-cerceve bg-kutu hover:bg-zemin"
          onClick={p.cikar}
        >
          <Simge yollar={['M6 6l12 12M18 6L6 18']} />
        </button>
      )}
      {tamam && !p.calisiyor && (
        <Dugme
          aria-label={`${tamam.ad} dosyasını aç`}
          onClick={async () => setAcilmadi(!(await window.mesem.dosyaAc(tamam.no)))}
        >
          Aç
        </Dugme>
      )}
      {(s?.durum === 'hata' || s?.durum === 'durdu') && !p.calisiyor && <Dugme onClick={p.yeniden}>Yeniden dene</Dugme>}
    </li>
  );
}
