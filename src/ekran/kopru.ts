import type { Tema } from '../ana/ayarlar';
import type { Durum, SurumNotu } from '../ana/guncelleme';

export type KayitSonucu = { durum: 'iptal' | 'hata' } | { durum: 'tamam'; klasor: string; adlar: string[] };
export interface CeviriIstegi {
  veri: Uint8Array;
  tur: 'word' | 'excel';
  /** Noktasız uzantı: docx, doc, xlsx, xls. */
  uzanti: string;
  cikti: 'pdf' | 'html';
  /** Excel sütunları sayfaya sığdırılsın mı? */
  sigdir: boolean;
}
export type Sayfa = 'kaynak' | 'notlar';
/** Ana pencerenin Electron tarafından isteyebildiği şeylerin tamamı. */
export interface Kopru {
  surum: () => Promise<string>;
  /** elle: kullanıcı düğmeye bastı; açılıştaki denetimde false. */
  guncelleme: (elle: boolean) => Promise<Durum>;
  /** İndirme ilerledikçe ve güncellemenin durumu değiştikçe çağrılır. */
  guncellemeDurumu: (bildir: (d: Durum) => void) => void;
  /** Program yeni güncellendiyse gelen sürümlerin notları (bilinmiyorsa boş), değilse null. */
  guncellendi: () => Promise<SurumNotu[] | null>;
  guncelle: () => Promise<void>;
  guncellemeVazgec: () => Promise<void>;
  /** Programı kapatır, kurar ve yeniden açar. */
  guncellemeKur: () => Promise<void>;
  otomatikDenetimKaydet: (acik: boolean) => Promise<void>;
  bilgiOkundu: () => Promise<void>;
  temaKaydet: (tema: Tema) => Promise<void>;
  /** Yeri kullanıcı seçer; birden çok dosyada klasör sorulur. `acik` dosyaların üstüne yazılmaz. */
  pdfKaydet: (ad: string, dosyalar: Uint8Array[], acik: File[]) => Promise<KayitSonucu>;
  /** Son kaydedilen dosyayı Dosya Gezgini'nde gösterir. */
  klasordeGoster: () => Promise<void>;
  /** Açılan dosyanın tam yolu; bilinmiyorsa boş. */
  dosyaYolu: (dosya: File) => string;
  /** Açılan dosyayı klasöründe gösterir; dosya artık yoksa false. */
  dosyayiGoster: (dosya: File) => Promise<boolean>;
  /** Word ya da Excel dosyasını çevirir; çevrilemezse ya da çevirici kapatılırsa null. */
  cevir: (istek: CeviriIstegi) => Promise<Uint8Array | null>;
  /** Süren çeviriyi durdurur, çeviricinin belleğini geri verir. */
  ceviriciKapat: () => Promise<void>;
  /** Seçilen klasörün adı; vazgeçilirse null. */
  klasorSec: () => Promise<string | null>;
  /** Seçilen klasöre yazar, var olanın üstüne yazmaz. */
  klasoreYaz: (ad: string, uzanti: 'pdf' | 'docx', veri: Uint8Array) => Promise<{ no: string; ad: string } | null>;
  dosyaAc: (no: string) => Promise<boolean>;
  /** Bilinen sayfalardan birini tarayıcıda açar. */
  sayfaAc: (sayfa: Sayfa) => Promise<void>;
  indir: () => Promise<void>;
}
declare global {
  interface Window {
    mesem: Kopru;
  }
}
