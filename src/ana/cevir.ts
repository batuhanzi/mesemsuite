// Çevirici sürecini gerektiğinde açar, iş bitince kapatır. Word ve Excel ayrı süreç ister (bkz. cevirici/turkce.ts).
import { type UtilityProcess, utilityProcess } from 'electron';
import path from 'node:path';
import type { Cevap, Istek } from '../cevirici/cevirici';
import type { CeviriIstegi } from '../ekran/kopru';

const UZANTI = /^(docx?|docm|rtf|xls[xmb]?)$/;
/** Bundan uzun süren çeviri takılmış sayılır. */
const SURE = 5 * 60_000;
/** Bir süre iş gelmezse bellek geri verilir. */
const BOSTA = 60_000;

let surec: { tur: CeviriIstegi['tur']; u: UtilityProcess } | undefined;
let sayac = 0;
let bosta: NodeJS.Timeout | undefined;

export function ceviriciKapat() {
  clearTimeout(bosta);
  surec?.u.kill();
  surec = undefined;
}

export async function cevir(gelen: unknown): Promise<Uint8Array | null> {
  const { veri, tur, uzanti, cikti, sigdir } = (gelen ?? {}) as Partial<CeviriIstegi>;
  if (!(veri instanceof Uint8Array) || !uzanti || !UZANTI.test(uzanti)) return null;
  if ((tur !== 'word' && tur !== 'excel') || (cikti !== 'pdf' && cikti !== 'html')) return null;
  clearTimeout(bosta);
  if (surec?.tur !== tur) {
    ceviriciKapat();
    const u = utilityProcess.fork(path.join(__dirname, 'cevirici.cjs'), [tur], {
      serviceName: 'MESEMSUITE çevirici',
      stdio: 'ignore',
    });
    u.once('exit', () => {
      if (surec?.u === u) surec = undefined;
    });
    surec = { tur, u };
  }
  const { u } = surec!;
  const no = ++sayac;
  return new Promise((tamam) => {
    const bitir = (sonuc: Uint8Array | null) => {
      clearTimeout(sinir);
      u.off('message', dinle);
      u.off('exit', cikti_);
      if (surec?.u === u) bosta = setTimeout(ceviriciKapat, BOSTA);
      tamam(sonuc);
    };
    const dinle = (c: Cevap) => {
      if (c.no === no) bitir('veri' in c ? c.veri : null);
    };
    const cikti_ = () => bitir(null);
    const sinir = setTimeout(ceviriciKapat, SURE);
    u.on('message', dinle);
    u.on('exit', cikti_);
    u.postMessage({ no, veri, uzanti, cikti, sigdir: sigdir === true } satisfies Istek);
  });
}
