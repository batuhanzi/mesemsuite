/** Windows'un kabul etmediği adları düzeltir. */
export function dosyaAdi(ad: unknown): string {
  const temiz = String(ad ?? '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\.pdf$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s.]+|[\s.]+$/g, '')
    .slice(0, 120)
    .trim();
  return !temiz || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(temiz) ? 'Belge' : temiz;
}

/** Hiçbiri klasörde bulunmayan sıralı adlar: "Evrak 1.pdf", doluysa "Evrak (2) 1.pdf". */
export function siraliAdlar(ad: string, adet: number, varMi: (ad: string) => boolean): string[] {
  for (let tur = 1; ; tur++) {
    const kok = tur === 1 ? ad : `${ad} (${tur})`;
    const adlar = Array.from({ length: adet }, (_, i) => `${kok} ${i + 1}.pdf`);
    if (!adlar.some(varMi)) return adlar;
  }
}

/** Klasörde bulunmayan ad: "Liste.pdf", doluysa "Liste (2).pdf". */
export function bosAd(ad: string, uzanti: string, varMi: (ad: string) => boolean): string {
  for (let tur = 1; ; tur++) {
    const yeni = `${ad}${tur > 1 ? ` (${tur})` : ''}.${uzanti}`;
    if (!varMi(yeni)) return yeni;
  }
}
