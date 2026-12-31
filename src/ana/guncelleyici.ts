// Yeni sürümü indirir, denetler ve kurulumu başlatır. Hiçbiri kullanıcı basmadan yapılmaz.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import { dahaYeni, type Durum, kurulumAdi, type Paket, type SurumNotu } from './guncelleme';

interface Kayit extends Paket {
  surum: string;
  notlar: SurumNotu[];
}
interface Secenek {
  /** Yalnızca güncelleme için kullanılan klasör; içindekiler silinebilir. */
  klasor: string;
  surum: string;
  /** Kurulumsuz sürüm kendini değiştiremez, indirme sayfası açılır. */
  kurulu: boolean;
  denetle: () => Promise<Durum>;
  getir: (surum: string, sinyal: AbortSignal) => Promise<Pick<Response, 'ok' | 'body'>>;
  /** Kurulum dosyasını çalıştırır ve programı kapatır; çalışmazsa hata verir. */
  baslat: (dosya: string) => Promise<void>;
  bildir: (d: Durum) => void;
  /** Bu süre boyunca hiç veri gelmezse indirme bırakılır. */
  bekleme?: number;
}

async function ozet(dosya: string) {
  const h = createHash('sha256');
  for await (const p of createReadStream(dosya)) h.update(p as Buffer);
  return h.digest('hex');
}

export function guncelleyici(s: Secenek) {
  const { klasor, bekleme = 60_000 } = s;
  const kayitYolu = path.join(klasor, 'surum.json');
  let durum: Durum = { durum: 'denetlenmedi' };
  let paket: Paket | undefined;
  let iptal: AbortController | undefined;
  let mesgul = false;

  const gec = (d: Durum) => {
    durum = d;
    s.bildir(d);
    return d;
  };
  const dosyaYolu = (surum: string) => path.join(klasor, kurulumAdi(surum));
  const sil = () => fs.rm(klasor, { recursive: true, force: true }).catch(() => {});
  const kayitOku = async (): Promise<Kayit | null> => {
    try {
      const k = JSON.parse(await fs.readFile(kayitYolu, 'utf8')) as Kayit;
      return typeof k.surum === 'string' && Array.isArray(k.notlar) ? k : null;
    } catch {
      return null;
    }
  };
  const saglam = async (k: Kayit) => (await ozet(dosyaYolu(k.surum)).catch(() => '')) === k.ozet;
  /** Önceden inmiş, kurulmayı bekleyen sürüm. */
  const bekleyen = async () => {
    const k = await kayitOku();
    if (!s.kurulu || !k || !dahaYeni(k.surum, s.surum) || !(await saglam(k))) return null;
    return k;
  };
  const hazir = (k: Kayit) => gec({ durum: 'hazir', surum: k.surum, notlar: k.notlar });

  return {
    /** Bu sürüm program içinden kurulduysa notlarını verir; kurulmuş ya da yarım kalmış dosyaları siler. */
    async kurulanNotlar(): Promise<SurumNotu[]> {
      const k = await kayitOku();
      const bekleyen = k && dahaYeni(k.surum, s.surum) ? kurulumAdi(k.surum) : '';
      // Kurulum programı henüz kapanmamış olabilir; silinemeyen dosya sonraki açılışta silinir.
      for (const ad of await fs.readdir(klasor).catch(() => []))
        if (ad !== bekleyen && ad !== path.basename(kayitYolu))
          await fs.rm(path.join(klasor, ad), { force: true }).catch(() => {});
      return k?.surum === s.surum ? k.notlar : [];
    },
    /** `baglan` false ise internete çıkmadan yalnızca önceden inen dosyaya bakılır. */
    async denetle(baglan: boolean): Promise<Durum> {
      if (mesgul) return durum;
      mesgul = true;
      try {
        const eski = await bekleyen();
        if (eski) hazir(eski);
        if (!baglan) return eski ? durum : gec({ durum: 'denetlenmedi' });
        const d = await s.denetle();
        if (d.durum === 'yeni') {
          if (eski && eski.surum === d.surum && eski.ozet === d.paket?.ozet)
            return hazir({ ...eski, notlar: d.notlar });
          if (s.kurulu) await sil();
          paket = d.paket;
          // Özeti bilinmeyen dosya denetlenemez; o zaman da indirme sayfası açılır.
          return gec(s.kurulu && paket ? d : { ...d, durum: 'elle' });
        }
        // Bağlanılamadıysa inen dosya geçerliliğini korur; sürüm geri çekildiyse silinir.
        if (d.durum === 'hata' && eski) return durum;
        if (d.durum === 'guncel' && eski) await sil();
        return gec(d);
      } finally {
        mesgul = false;
      }
    },
    async indir() {
      if (mesgul || !paket || !('surum' in durum)) return;
      mesgul = true;
      const { surum, notlar } = durum;
      const p = paket;
      const son = (d: 'yeni' | 'inmedi' | 'yersiz' | 'bozuk' | 'hazir') => gec({ durum: d, surum, notlar });
      const kontrol = (iptal = new AbortController());
      const yarim = dosyaYolu(surum) + '.yarim';
      let zaman: NodeJS.Timeout | undefined;
      let dosya: fs.FileHandle | undefined;
      let inen = 0;
      const ilerle = () => gec({ durum: 'iniyor', surum, notlar, inen, toplam: p.boyut });
      const kur = () => {
        clearTimeout(zaman);
        zaman = setTimeout(() => kontrol.abort('bekleme'), bekleme);
      };
      try {
        ilerle();
        await sil();
        await fs.mkdir(klasor, { recursive: true });
        dosya = await fs.open(yarim, 'w');
        kur();
        const y = await s.getir(surum, kontrol.signal);
        if (!y.ok || !y.body) throw new Error('yanıt');
        const h = createHash('sha256');
        let yuzde = 0;
        for await (const parca of y.body as unknown as AsyncIterable<Uint8Array>) {
          kontrol.signal.throwIfAborted();
          kur();
          inen += parca.length;
          if (inen > p.boyut) break;
          h.update(parca);
          await dosya.writeFile(parca);
          const yeni = Math.floor((inen / p.boyut) * 100);
          if (yeni !== yuzde) {
            yuzde = yeni;
            ilerle();
          }
        }
        clearTimeout(zaman);
        kontrol.signal.throwIfAborted();
        if (inen < p.boyut) throw new Error('yarım');
        iptal = undefined;
        gec({ durum: 'inceleniyor', surum, notlar });
        await dosya.close();
        dosya = undefined;
        // Diske yazılan dosya baştan okunur; böylece yazma hatası da yakalanır.
        if (h.digest('hex') !== p.ozet || (await ozet(yarim)) !== p.ozet) {
          await sil();
          son('bozuk');
          return;
        }
        await fs.rename(yarim, dosyaYolu(surum));
        await fs.writeFile(kayitYolu, JSON.stringify({ surum, notlar, ...p } satisfies Kayit));
        son('hazir');
      } catch (e) {
        clearTimeout(zaman);
        await dosya?.close().catch(() => {});
        await sil();
        const vazgecildi = kontrol.signal.aborted && kontrol.signal.reason !== 'bekleme';
        son(vazgecildi ? 'yeni' : (e as NodeJS.ErrnoException)?.code === 'ENOSPC' ? 'yersiz' : 'inmedi');
      } finally {
        iptal = undefined;
        mesgul = false;
      }
    },
    vazgec: () => iptal?.abort('vazgeçildi'),
    async kur() {
      if (mesgul || !('surum' in durum)) return;
      mesgul = true;
      const { surum, notlar } = durum;
      try {
        const k = await bekleyen();
        if (!k || k.surum !== surum) {
          await sil();
          gec({ durum: 'bozuk', surum, notlar });
          return;
        }
        await s.baslat(dosyaYolu(surum));
      } catch {
        gec({ durum: 'baslamadi', surum, notlar });
      } finally {
        mesgul = false;
      }
    },
  };
}
