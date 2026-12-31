// Programın internete bağlandığı tek yer. Yalnızca yayınlanan sürümlerin bilgisini ister, hiçbir belge ya da kullanıcı bilgisi göndermez.
export interface SurumNotu {
  surum: string;
  metin: string;
}
export type Durum =
  { durum: 'denetlenmedi' | 'tanimsiz' | 'hata' | 'guncel' } | { durum: 'yeni'; surum: string; notlar: SurumNotu[] };
type Yanit = Pick<Response, 'ok' | 'json'>;
interface Secenek {
  depo: string;
  surum: string;
  getir: (adres: string, ayar: RequestInit) => Promise<Yanit>;
  api?: string;
}

const DEPO = /^[\w-]+\/[\w.-]+$/;
const parcala = (s: unknown) =>
  /^v?(\d+)\.(\d+)\.(\d+)$/
    .exec(String(s ?? '').trim())
    ?.slice(1)
    .map(Number);

export function dahaYeni(a: unknown, b: unknown) {
  const x = parcala(a);
  const y = parcala(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
  return false;
}

export async function denetle({ depo, surum, getir, api = 'https://api.github.com' }: Secenek): Promise<Durum> {
  if (!DEPO.test(depo)) return { durum: 'tanimsiz' };
  try {
    const y = await getir(`${api}/repos/${depo}/releases?per_page=30`, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'MESEMSUITE' },
      signal: AbortSignal.timeout(10_000),
    });
    if (!y.ok) return { durum: 'hata' };
    const yanit = (await y.json()) as { tag_name?: unknown; body?: unknown; draft?: unknown; prerelease?: unknown }[];
    const surumler = yanit.filter((s) => !s.draft && !s.prerelease && parcala(s.tag_name));
    if (!surumler.length) return { durum: 'hata' };
    const yeniler = surumler
      .filter((s) => dahaYeni(s.tag_name, surum))
      .sort((x, z) => (dahaYeni(x.tag_name, z.tag_name) ? -1 : 1))
      .map((s) => ({
        surum: String(s.tag_name).trim().replace(/^v/, ''),
        metin: String(s.body ?? '').slice(0, 5000),
      }));
    return yeniler.length ? { durum: 'yeni', surum: yeniler[0].surum, notlar: yeniler } : { durum: 'guncel' };
  } catch {
    return { durum: 'hata' };
  }
}

/** Adres yanıttan alınmaz, bilinen depodan kurulur. */
export const indirmeAdresi = (depo: string) => (DEPO.test(depo) ? `https://github.com/${depo}/releases/latest` : null);
