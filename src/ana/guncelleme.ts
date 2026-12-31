// Programın internete bağlandığı tek yer. Yayınlanan sürümlerin bilgisini ister, kullanıcı isterse yeni sürümü indirir; hiçbir belge ya da kullanıcı bilgisi göndermez.
export interface SurumNotu {
  surum: string;
  metin: string;
}
/** Kurulum dosyasının boyutu ve sha256 özeti; özeti GitHub hesaplar. */
export interface Paket {
  boyut: number;
  ozet: string;
}
interface Yeni {
  surum: string;
  notlar: SurumNotu[];
  paket?: Paket;
}
export type Durum =
  | { durum: 'denetlenmedi' | 'tanimsiz' | 'hata' | 'guncel' }
  | (Yeni & { durum: 'yeni' | 'elle' | 'inceleniyor' | 'hazir' | 'inmedi' | 'yersiz' | 'bozuk' | 'baslamadi' })
  | (Yeni & { durum: 'iniyor'; inen: number; toplam: number });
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

export const kurulumAdi = (surum: string) => `MESEMSUITE-Kurulum-${surum}.exe`;
/** Yayındaki kurulum dosyası; özeti yoksa indirilen dosya denetlenemeyeceği için sayılmaz. */
function paketBul(varliklar: unknown, surum: string): Paket | undefined {
  if (!Array.isArray(varliklar)) return;
  const v = varliklar.find((x) => x?.name === kurulumAdi(surum));
  const ozet = /^sha256:([0-9a-f]{64})$/.exec(String(v?.digest))?.[1];
  return ozet && Number.isSafeInteger(v.size) && v.size > 0 ? { boyut: v.size, ozet } : undefined;
}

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
    const yanit = (await y.json()) as {
      tag_name?: unknown;
      body?: unknown;
      draft?: unknown;
      prerelease?: unknown;
      assets?: unknown;
    }[];
    const surumler = yanit.filter((s) => !s.draft && !s.prerelease && parcala(s.tag_name));
    if (!surumler.length) return { durum: 'hata' };
    const yeniler = surumler
      .filter((s) => dahaYeni(s.tag_name, surum))
      .sort((x, z) => (dahaYeni(x.tag_name, z.tag_name) ? -1 : 1))
      .map((s) => ({
        surum: String(s.tag_name).trim().replace(/^v/, ''),
        metin: String(s.body ?? '').slice(0, 5000),
      }));
    if (!yeniler.length) return { durum: 'guncel' };
    const [{ surum: son }] = yeniler;
    const paket = paketBul(surumler.find((s) => String(s.tag_name).trim().replace(/^v/, '') === son)?.assets, son);
    return { durum: 'yeni', surum: son, notlar: yeniler, paket };
  } catch {
    return { durum: 'hata' };
  }
}

/** Adresler yanıttan alınmaz, bilinen depodan kurulur. */
export const indirmeAdresi = (depo: string) => (DEPO.test(depo) ? `https://github.com/${depo}/releases/latest` : null);
export const kurulumAdresi = (depo: string, surum: string, site = 'https://github.com') =>
  `${site}/${depo}/releases/download/v${surum}/${kurulumAdi(surum)}`;
