import type { Arac } from '../arac';

export default {
  ad: 'Dosya Dönüştürme',
  aciklama: 'Word ve Excel dosyalarını PDF’e, PDF ve Excel dosyalarını Word’e çevirir.',
  sira: 3,
  simge: ['M4 8h15M15 4l4 4-4 4', 'M20 16H5M9 12l-4 4 4 4'],
  alir: ['word', 'excel', 'pdf'],
  genel: true,
  yukle: () => import('./Ekran'),
} satisfies Arac;
