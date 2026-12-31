// Dosyanın türünü adından değil içeriğinden bulur; adı yanlış yazılmış belgeler de tanınır.
export type BelgeTuru = 'pdf' | 'word' | 'excel' | 'resim';
export interface TurBilgisi {
  tur: BelgeTuru | null;
  /** Çeviriciye verilecek uzantı. */
  uzanti: string;
  /** Parolalı Word ya da Excel. */
  parolali?: boolean;
  /** iPhone'un fotoğraf biçimi; desteklenmez, nedeni söylenir. */
  heic?: boolean;
}

const utf16 = (s: string) => [...s].map((c) => `${c}\0`).join('');
export function turBul(veri: Uint8Array, ad: string): TurBilgisi {
  const uzanti = /\.([a-z0-9]+)$/i.exec(ad)?.[1].toLowerCase() ?? '';
  const metin = (bas: number, son: number) => new TextDecoder('latin1').decode(veri.subarray(Math.max(0, bas), son));
  const ilk = metin(0, 1024);
  if (ilk.includes('%PDF-')) return { tur: 'pdf', uzanti: 'pdf' };
  if (ilk.startsWith('\xff\xd8\xff') || ilk.startsWith('PNG', 1))
    return { tur: 'resim', uzanti: ilk.startsWith('PNG', 1) ? 'png' : 'jpg' };
  if (/^....ftyp(heic|heix|hevc|heim|heis|mif1|msf1|avif)/s.test(ilk)) return { tur: null, uzanti, heic: true };
  if (ilk.startsWith('PK')) {
    // Zip'in içindeki dosya adları sondaki dizinde yazar.
    const dizin = metin(veri.length - 200_000, veri.length);
    if (dizin.includes('word/document')) return { tur: 'word', uzanti: uzanti === 'docm' ? 'docm' : 'docx' };
    if (dizin.includes('xl/workbook.bin')) return { tur: 'excel', uzanti: 'xlsb' };
    if (dizin.includes('xl/workbook')) return { tur: 'excel', uzanti: uzanti === 'xlsm' ? 'xlsm' : 'xlsx' };
  }
  if (ilk.startsWith('\xd0\xcf\x11\xe0')) {
    const hepsi = metin(0, veri.length);
    if (hepsi.includes(utf16('EncryptedPackage')))
      return { tur: uzanti.startsWith('xls') ? 'excel' : 'word', uzanti, parolali: true };
    if (hepsi.includes(utf16('WordDocument'))) return { tur: 'word', uzanti: 'doc' };
    if (hepsi.includes(utf16('Workbook')) || hepsi.includes(utf16('Book'))) return { tur: 'excel', uzanti: 'xls' };
  }
  if (ilk.startsWith('{\\rtf')) return { tur: 'word', uzanti: 'rtf' };
  // Bazı sistemler Excel listesi diye web sayfası verir.
  if (/^xls/.test(uzanti) && /<(html|table|meta)\b/i.test(ilk)) return { tur: 'excel', uzanti: 'xls' };
  return { tur: null, uzanti };
}
