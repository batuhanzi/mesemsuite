import type { Oge } from './oge';

export interface Taniyan {
  id: string;
  tani: (sayfalar: Oge[][]) => boolean | Promise<boolean>;
}
export interface Yonlendirme<D> {
  /** Araç kimliğine göre dosyalar. */
  araclara: Map<string, D[]>;
  sorunlar: { ad: string; neden: string }[];
}

/** Bırakılan her belgeyi onu tanıyan ilk araca ayırır; tanınmayanı nedeniyle bildirir. */
export async function yonlendir<D extends { name: string }>(
  dosyalar: D[],
  araclar: Taniyan[],
  oku: (d: D) => Promise<Oge[][]>,
): Promise<Yonlendirme<D>> {
  const araclara = new Map<string, D[]>();
  const sorunlar: Yonlendirme<D>['sorunlar'] = [];
  for (const d of dosyalar) {
    let sayfalar: Oge[][];
    try {
      sayfalar = await oku(d);
    } catch (e) {
      const parolali = e instanceof Error && e.name === 'PasswordException';
      sorunlar.push({
        ad: d.name,
        neden: parolali ? 'parolalı. Parolasını kaldırıp yeniden deneyin.' : 'açılamadı. PDF olduğundan emin olun.',
      });
      continue;
    }
    if (!sayfalar.some((s) => s.some((o) => o.s.trim()))) {
      sorunlar.push({ ad: d.name, neden: 'taranmış görünüyor, içinde okunabilir yazı yok. Asıl PDF’i kullanın.' });
      continue;
    }
    let arac: Taniyan | undefined;
    for (const a of araclar)
      if (await a.tani(sayfalar)) {
        arac = a;
        break;
      }
    if (arac) araclara.set(arac.id, [...(araclara.get(arac.id) ?? []), d]);
    else sorunlar.push({ ad: d.name, neden: 'tanınamadı. Aşağıdan aracı kendiniz seçebilirsiniz.' });
  }
  return { araclara, sorunlar };
}
