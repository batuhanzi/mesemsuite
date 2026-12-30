import type { Tema } from '../ana/ayarlar';
import type { Durum } from '../ana/guncelleme';

/** Ana pencerenin Electron tarafından isteyebildiği şeylerin tamamı. */
export interface Kopru {
  surum: () => Promise<string>;
  guncelleme: () => Promise<Durum>;
  temaKaydet: (tema: Tema) => Promise<void>;
  indir: () => Promise<void>;
}
declare global {
  interface Window {
    mesem: Kopru;
  }
}
