import type { Oge } from './oge';

export interface Taniyan {
  id: string;
  tani?: (sayfalar: Oge[][]) => boolean | Promise<boolean>;
}
export interface Yonlendirme<D> {
  /** Araç kimliğine göre dosyalar. */
  araclara: Map<string, D[]>;
  /** Açılan ama hiçbir aracın tanımadığı dosyalar; parolalı ve taranmış olanlar da buradadır. */
  taninmayan: D[];
  sorunlar: { ad: string; neden: string }[];
}

/** Bırakılan her belgeyi onu tanıyan ilk araca ayırır; açılamayanı nedeniyle bildirir. */
export async function yonlendir<D extends { name: string }>(
  dosyalar: D[],
  araclar: Taniyan[],
  oku: (d: D) => Promise<Oge[][]>,
): Promise<Yonlendirme<D>> {
  const araclara = new Map<string, D[]>();
  const taninmayan: D[] = [];
  const sorunlar: Yonlendirme<D>['sorunlar'] = [];
  for (const d of dosyalar) {
    let sayfalar: Oge[][];
    try {
      sayfalar = await oku(d);
    } catch (e) {
      if (e instanceof Error && e.name === 'PasswordException') taninmayan.push(d);
      else sorunlar.push({ ad: d.name, neden: 'açılamadı. PDF olduğundan emin olun.' });
      continue;
    }
    let arac: Taniyan | undefined;
    for (const a of araclar)
      if (await a.tani?.(sayfalar)) {
        arac = a;
        break;
      }
    if (arac) araclara.set(arac.id, [...(araclara.get(arac.id) ?? []), d]);
    else taninmayan.push(d);
  }
  return { araclara, taninmayan, sorunlar };
}
