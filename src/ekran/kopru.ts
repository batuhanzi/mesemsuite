import type { Tema } from '../ana/ayarlar';
import type { Durum } from '../ana/guncelleme';

export type KayitSonucu = { durum: 'iptal' | 'hata' } | { durum: 'tamam'; klasor: string; adlar: string[] };
export type Sayfa = 'kaynak' | 'notlar';
/** Ana pencerenin Electron tarafından isteyebildiği şeylerin tamamı. */
export interface Kopru {
  surum: () => Promise<string>;
  /** elle: kullanıcı düğmeye bastı; açılıştaki denetimde false. */
  guncelleme: (elle: boolean) => Promise<Durum>;
  otomatikDenetimKaydet: (acik: boolean) => Promise<void>;
  bilgiOkundu: () => Promise<void>;
  temaKaydet: (tema: Tema) => Promise<void>;
  /** Yeri kullanıcı seçer; birden çok dosyada klasör sorulur. `acik` dosyaların üstüne yazılmaz. */
  pdfKaydet: (ad: string, dosyalar: Uint8Array[], acik: File[]) => Promise<KayitSonucu>;
  /** Son kaydedilen dosyayı Dosya Gezgini'nde gösterir. */
  klasordeGoster: () => Promise<void>;
  /** Bilinen sayfalardan birini tarayıcıda açar. */
  sayfaAc: (sayfa: Sayfa) => Promise<void>;
  indir: () => Promise<void>;
}
declare global {
  interface Window {
    mesem: Kopru;
  }
}
