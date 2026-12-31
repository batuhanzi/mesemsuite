// Çeviricinin WebAssembly derlemesinde Türkçe tarih ve sayı bilgisi yok, İngilizceye düşüyor: "31 December", "1,234.50".
// Çevirici başlamadan önce bellekteki bir İngilizce bilgi tablosunun yazıları Türkçeleriyle değiştirilir.
// Adresler paketin sabitlenmiş sürümüne aittir; tablo beklenen yerde değilse hiçbir şey değiştirilmez.

export interface Bellek {
  HEAPU16: Uint16Array;
  HEAPU32: Uint32Array;
  _malloc: (boy: number) => number;
}
/** Word'de Türkçe metin doğrudan ABD tablosuna düşer. Excel'de biçim kodları o tabloyla okunduğu için başka tablo kullanılır. */
const TABLOLAR = { word: ['US', 51602224, 51605120], excel: ['AU', 51583328, 51585856] } as const;
export type Tur = keyof typeof TABLOLAR;
/** Belge açılırken çeviriciye söylenecek dil. */
export const DIL: Record<Tur, string> = { word: 'tr-TR', excel: 'en-AU' };

const GUNLER = [
  ['Sunday', 'Pazar', 'Paz'],
  ['Monday', 'Pazartesi', 'Pzt'],
  ['Tuesday', 'Salı', 'Sal'],
  ['Wednesday', 'Çarşamba', 'Çar'],
  ['Thursday', 'Perşembe', 'Per'],
  ['Friday', 'Cuma', 'Cum'],
  ['Saturday', 'Cumartesi', 'Cmt'],
];
const AYLAR = [
  ['January', 'Ocak', 'Oca'],
  ['February', 'Şubat', 'Şub'],
  ['March', 'Mart', 'Mar'],
  ['April', 'Nisan', 'Nis'],
  ['May', 'Mayıs', 'May'],
  ['June', 'Haziran', 'Haz'],
  ['July', 'Temmuz', 'Tem'],
  ['August', 'Ağustos', 'Ağu'],
  ['September', 'Eylül', 'Eyl'],
  ['October', 'Ekim', 'Eki'],
  ['November', 'Kasım', 'Kas'],
  ['December', 'Aralık', 'Ara'],
];
// Kısa adlar önce yazılır; "May" hem kısa hem uzun ad olduğu için ayrıca ele alınır.
const ADLAR = new Map(
  [...GUNLER, ...AYLAR].flatMap(([en, uzun, kisa]): [string, string][] => [
    [en.slice(0, 3), kisa],
    [en, uzun],
  ]),
);

/** Tablodaki bir yazının Türkçesi; değişmeyecekse null. `once`, tablodaki bir önceki yazıdır. */
export function turkcesi(s: string, once: string | null): string | null {
  if (s === 'May') return once === 'May' ? 'Mayıs' : null;
  const ad = ADLAR.get(s);
  if (ad) return ad;
  if (/^(\[(CURRENCY|HH)\]|#|0[.,%])/.test(s) || s === 'MM:SS.00')
    return s.replace(/[.,]/g, (c) => (c === '.' ? ',' : '.'));
  if (!/^(N{2,4},? ?)?[DMY]{1,4}[ .,/-]|^HH:MM/.test(s)) return null;
  return s
    .replace(/ ?AM\/PM/, '')
    .replace(/^NNNN(MMMM D, ?YYYY|D\.? MMMM YYYY)$/, 'D MMMM YYYY NNN')
    .replace(/\b(MM?\/DD?|DD?\/MM?)\/YY(YY)?\b/, 'DD.MM.YYYY')
    .replace(/^M\/D\b|^D\/M\b/, 'D.M')
    .replace(/(M{3,4}) D, ?/, 'D $1 ')
    .replace(/\bD\. (M+)\.? /, 'D $1 ')
    .replace(/\//g, '.');
}

export function turkceYap(b: Bellek, tur: Tur): void {
  const [ulke, bas, son] = TABLOLAR[tur];
  const u32 = (a: number) => b.HEAPU32[a >> 2];
  // Yazı düzeni: 0x40000000 (hiç silinmez), harf sayısı, harfler, sıfır.
  const oku = (adres: number) => {
    const p = u32(adres);
    if (p % 4 || p < 1e6 || p > 1e8 || u32(p) !== 0x40000000 || u32(p + 4) > 200) return null;
    return String.fromCharCode(...b.HEAPU16.slice((p + 8) >> 1, ((p + 8) >> 1) + u32(p + 4)));
  };
  const yazilan = new Map<string, number>();
  const yaz = (adres: number, s: string) => {
    let p = yazilan.get(s);
    if (!p) {
      p = (b._malloc(s.length * 2 + 16) + 3) & ~3;
      b.HEAPU32[p >> 2] = 0x40000000;
      b.HEAPU32[(p >> 2) + 1] = s.length;
      for (let i = 0; i <= s.length; i++) b.HEAPU16[((p + 8) >> 1) + i] = s.charCodeAt(i) || 0;
      yazilan.set(s, p);
    }
    b.HEAPU32[adres >> 2] = p;
  };
  const yerinde = [
    [0, 'en'],
    [8, ulke],
    [36, '/'],
    [40, ','],
    [44, '.'],
  ].every(([yer, s]) => oku(bas + (yer as number)) === s);
  if (!yerinde) throw new Error('Çeviricinin dil tablosu beklenen yerde değil.');
  yaz(bas + 36, '.');
  yaz(bas + 40, '.');
  yaz(bas + 44, ',');
  let once: string | null = null;
  for (let a = bas + 48; a < son; a += 4) {
    const s = oku(a);
    const yeni: string | null = s === null ? null : turkcesi(s, once);
    if (yeni !== null && yeni !== s) yaz(a, yeni);
    once = s;
  }
}
