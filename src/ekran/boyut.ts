const yaz = (n: number, basamak: number) => n.toLocaleString('tr-TR', { maximumFractionDigits: basamak });

/** Dosya boyutu: "14,2 MB", "350 KB". */
export const boyutYaz = (b: number) =>
  b >= 1e6 ? `${yaz(b / 1e6, 1)} MB` : `${yaz(Math.max(1, Math.round(b / 1e3)), 0)} KB`;
