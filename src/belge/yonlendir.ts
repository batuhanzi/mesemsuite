import type { Oge } from './oge';
import type { BelgeTuru, TurBilgisi } from './tur';

export interface Taniyan {
  id: string;
  alir: BelgeTuru[];
  tani?: (sayfalar: Oge[][]) => boolean | Promise<boolean>;
}
export interface Yonlendirme<D> {
  /** Araç kimliğine göre dosyalar. */
  araclara: Map<string, D[]>;
  /** Açılan ama hiçbir aracın tanımadığı dosyalar; parolalı ve taranmış olanlar da buradadır. */
  taninmayan: D[];
  sorunlar: { ad: string; neden: string }[];
}

/** iPhone fotoğrafları için söylenen neden. */
export const HEIC =
  'açılamadı. iPhone’un bu fotoğraf türü desteklenmiyor. Fotoğrafı JPG olarak gönderip yeniden deneyin.';

/** Bırakılan her belgeyi onu tanıyan ilk araca ayırır; açılamayanı nedeniyle bildirir. */
export async function yonlendir<D extends { name: string }>(
  dosyalar: D[],
  araclar: Taniyan[],
  turu: (d: D) => Promise<TurBilgisi>,
  oku: (d: D) => Promise<Oge[][]>,
): Promise<Yonlendirme<D>> {
  const araclara = new Map<string, D[]>();
  const taninmayan: D[] = [];
  const sorunlar: Yonlendirme<D>['sorunlar'] = [];
  const gonder = (id: string, d: D) => araclara.set(id, [...(araclara.get(id) ?? []), d]);
  for (const d of dosyalar) {
    const { tur, heic } = await turu(d);
    if (!tur) {
      sorunlar.push({ ad: d.name, neden: heic ? HEIC : 'açılamadı. Bu dosya türünü alan bir araç yok.' });
      continue;
    }
    if (tur !== 'pdf') {
      // Word, Excel ve fotoğrafı alan tek araç vardır, sormaya gerek kalmaz.
      const alan = araclar.find((a) => a.alir.includes(tur));
      if (alan) gonder(alan.id, d);
      else sorunlar.push({ ad: d.name, neden: 'açılamadı. Bu dosya türünü alan bir araç yok.' });
      continue;
    }
    let sayfalar: Oge[][];
    try {
      sayfalar = await oku(d);
    } catch (e) {
      if (e instanceof Error && e.name === 'PasswordException') taninmayan.push(d);
      else sorunlar.push({ ad: d.name, neden: 'açılamadı. Dosya bozuk olabilir.' });
      continue;
    }
    let arac: Taniyan | undefined;
    for (const a of araclar)
      if (await a.tani?.(sayfalar)) {
        arac = a;
        break;
      }
    if (arac) gonder(arac.id, d);
    else taninmayan.push(d);
  }
  return { araclara, taninmayan, sorunlar };
}
