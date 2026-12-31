// Araçların ürettiği PDF'leri kullanıcının seçtiği yere yazar. Açık olan dosyaların üstüne yazmaz.
import { app, type BrowserWindow, dialog, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { dosyaAdi, siraliAdlar } from './dosyaAdi';
import type { KayitSonucu } from '../ekran/kopru';

const ayniYol = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
const pdfMi = (v: unknown): v is Uint8Array =>
  v instanceof Uint8Array && v[0] === 0x25 && v[1] === 0x50 && v[2] === 0x44 && v[3] === 0x46;

function klasorAdi(klasor: string) {
  const bilinen = { documents: 'Belgeler', desktop: 'Masaüstü', downloads: 'İndirilenler' } as const;
  for (const [k, ad] of Object.entries(bilinen)) if (ayniYol(app.getPath(k as keyof typeof bilinen), klasor)) return ad;
  return path.basename(klasor) || klasor;
}

let sonKayit = '';
export const klasordeGoster = () => {
  if (sonKayit) shell.showItemInFolder(sonKayit);
};

export async function pdfKaydet(pencere: BrowserWindow, istek: unknown): Promise<KayitSonucu> {
  const { ad, dosyalar, acik } = (istek ?? {}) as Record<string, unknown>;
  if (!Array.isArray(dosyalar) || !dosyalar.length || !dosyalar.every(pdfMi)) return { durum: 'hata' };
  const kaynaklar = Array.isArray(acik) ? acik.filter((y) => typeof y === 'string' && y) : [];
  const kok = dosyaAdi(ad);
  const belgeler = app.getPath('documents');
  try {
    let klasor: string;
    let adlar: string[];
    if (dosyalar.length === 1) {
      for (;;) {
        const s = await dialog.showSaveDialog(pencere, {
          defaultPath: path.join(sonKayit ? path.dirname(sonKayit) : belgeler, `${kok}.pdf`),
          filters: [{ name: 'PDF', extensions: ['pdf'] }],
        });
        if (s.canceled || !s.filePath) return { durum: 'iptal' };
        const yol = /\.pdf$/i.test(s.filePath) ? s.filePath : `${s.filePath}.pdf`;
        if (kaynaklar.some((k) => ayniYol(k, yol))) {
          await dialog.showMessageBox(pencere, {
            type: 'warning',
            title: 'MESEMSUITE',
            message: 'Bu dosya şu an programda açık.',
            detail: 'Aslının bozulmaması için başka bir ad ya da klasör seçin.',
          });
          continue;
        }
        klasor = path.dirname(yol);
        adlar = [path.basename(yol)];
        break;
      }
      await fs.writeFile(path.join(klasor, adlar[0]), dosyalar[0]);
    } else {
      const s = await dialog.showOpenDialog(pencere, {
        title: 'Dosyaların kaydedileceği klasörü seçin',
        defaultPath: sonKayit ? path.dirname(sonKayit) : belgeler,
        properties: ['openDirectory', 'createDirectory'],
      });
      if (s.canceled || !s.filePaths[0]) return { durum: 'iptal' };
      klasor = s.filePaths[0];
      const olan = new Set((await fs.readdir(klasor)).map((x) => x.toLowerCase()));
      adlar = siraliAdlar(kok, dosyalar.length, (x) => olan.has(x.toLowerCase()));
      // "wx": o arada aynı adla bir dosya oluşursa üstüne yazmaz.
      for (const [i, d] of dosyalar.entries()) await fs.writeFile(path.join(klasor, adlar[i]), d, { flag: 'wx' });
    }
    sonKayit = path.join(klasor, adlar[0]);
    return { durum: 'tamam', klasor: klasorAdi(klasor), adlar };
  } catch {
    return { durum: 'hata' };
  }
}
