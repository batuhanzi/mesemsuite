import fs from 'node:fs';

export type Tema = 'acik' | 'koyu';

/** Yalnızca görünüm tercihi saklanır; belgelerle ilgili hiçbir şey yazılmaz. */
export function temaOku(dosya: string): Tema {
  try {
    return JSON.parse(fs.readFileSync(dosya, 'utf8')).tema === 'koyu' ? 'koyu' : 'acik';
  } catch {
    return 'acik';
  }
}
export function temaYaz(dosya: string, tema: Tema) {
  try {
    fs.writeFileSync(dosya, JSON.stringify({ tema }));
  } catch {
    // Yazılamazsa tercih yalnızca bu açılışta geçerli olur.
  }
}
