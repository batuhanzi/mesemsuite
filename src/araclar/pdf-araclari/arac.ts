import type { Arac } from '../arac';

export default {
  ad: 'PDF Araçları',
  aciklama: 'PDF’leri birleştirir, böler, küçültür ve sayfalarını düzenler.',
  sira: 2,
  simge: ['M8 3h8l4 4v10H8z', 'M16 3v4h4', 'M16 17v4H4V8h4'],
  genel: true,
  yukle: () => import('./Ekran'),
} satisfies Arac;
