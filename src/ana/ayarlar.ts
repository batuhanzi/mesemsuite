import fs from 'node:fs';

export type Tema = 'acik' | 'koyu';
export interface Ayar {
  tema: Tema;
  /** Kapalıyken program yalnızca kullanıcı düğmeye basınca internete bağlanır. */
  otomatikDenetim: boolean;
  /** Bilgilendirmenin en son hangi sürümde onaylandığı; sürüm değişince yeniden gösterilir. */
  bilgiSurumu: string;
}

/** Yalnızca bu tercihler saklanır; belgelerle ilgili hiçbir şey yazılmaz. */
export function ayarOku(dosya: string): Ayar {
  let a: Partial<Record<keyof Ayar, unknown>> | null = null;
  try {
    a = JSON.parse(fs.readFileSync(dosya, 'utf8'));
  } catch {
    // Dosya yoksa ya da bozuksa varsayılanlar geçerli.
  }
  return {
    tema: a?.tema === 'koyu' ? 'koyu' : 'acik',
    otomatikDenetim: a?.otomatikDenetim !== false,
    bilgiSurumu: typeof a?.bilgiSurumu === 'string' ? a.bilgiSurumu : '',
  };
}
export function ayarYaz(dosya: string, ayar: Ayar) {
  try {
    fs.writeFileSync(dosya, JSON.stringify(ayar));
  } catch {
    // Yazılamazsa tercih yalnızca bu açılışta geçerli olur.
  }
}
