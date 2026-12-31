import type { Arac } from '../arac';

export default {
  ad: 'SGK Gün Hesabı',
  aciklama: 'Hizmet dökümünü okur, günleri meslek koduna ve iş yerine göre toplar.',
  sira: 1,
  simge: ['M6 3h8l4 4v14H6z', 'M14 3v4h4', 'M9 12h6M9 16h6'],
  alir: ['pdf'],
  tani: async (sayfalar) => (await import('./cekirdek')).hizmetDokumuMu(sayfalar),
  yukle: () => import('./Ekran'),
} satisfies Arac;
