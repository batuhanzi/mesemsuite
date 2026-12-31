import type { ComponentType } from 'react';
import type { Oge } from '../belge/oge';
import type { BelgeTuru } from '../belge/tur';

export interface AracProps {
  /** Başlangıç ekranından bu araca gönderilen belgeler; her gönderim yeni bir dizidir. */
  gelen: File[];
}

/** Her araç src/araclar/<kimlik>/arac.ts içinde bunu dışa verir; ana pencere araçları kendisi bulur. */
export interface Arac {
  ad: string;
  aciklama: string;
  sira: number;
  /** 24x24 çizgi simgenin yolları. */
  simge: string[];
  /** Aracın aldığı dosya türleri. PDF dışındakiler onları alan ilk araca doğrudan gider. */
  alir: BelgeTuru[];
  /** Belge bu aracın işi mi? Başlangıç ekranı uygun aracı bununla seçer. */
  tani?: (sayfalar: Oge[][]) => boolean | Promise<boolean>;
  /** Her PDF'i alır; tanınmayan belgeler için "ne yapmak istersiniz?" listesinde çıkar. */
  genel?: true;
  /** Ekran, araç ilk açıldığında yüklenir. */
  yukle: () => Promise<{ default: ComponentType<AracProps> }>;
}
