// Araçların ürettiği PDF'leri kullanıcının seçtiği yere yazar. Açık olan dosyaların üstüne yazmaz.
import { app, type BrowserWindow, dialog, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { bosAd, dosyaAdi, siraliAdlar } from './dosyaAdi';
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

/** Kullanıcının açtığı bir dosyayı klasöründe gösterir. */
export async function dosyayiGoster(yol: unknown): Promise<boolean> {
  if (typeof yol !== 'string' || !path.isAbsolute(yol)) return false;
  try {
    await fs.access(yol);
  } catch {
    return false;
  }
  shell.showItemInFolder(yol);
  return true;
}

const sonKlasor = () => (sonKayit ? path.dirname(sonKayit) : app.getPath('documents'));
async function klasorSor(pencere: BrowserWindow): Promise<string | null> {
  const s = await dialog.showOpenDialog(pencere, {
    title: 'Dosyaların kaydedileceği klasörü seçin',
    defaultPath: sonKlasor(),
    properties: ['openDirectory', 'createDirectory'],
  });
  return s.canceled ? null : (s.filePaths[0] ?? null);
}

// Dönüştürme: klasör bir kez seçilir, dosyalar bittikçe yazılır. Ekran yolu bilmez.
let hedef = '';
const yazilanlar = new Map<string, string>();
export async function klasorSec(pencere: BrowserWindow): Promise<string | null> {
  const klasor = await klasorSor(pencere);
  if (!klasor) return null;
  hedef = klasor;
  return klasorAdi(klasor);
}
export async function klasoreYaz(istek: unknown): Promise<{ no: string; ad: string } | null> {
  const { ad, uzanti, veri } = (istek ?? {}) as Record<string, unknown>;
  const zipMi = veri instanceof Uint8Array && veri[0] === 0x50 && veri[1] === 0x4b;
  if (!hedef || !(uzanti === 'pdf' ? pdfMi(veri) : uzanti === 'docx' && zipMi)) return null;
  const kok = dosyaAdi(ad);
  try {
    const olan = new Set((await fs.readdir(hedef)).map((x) => x.toLowerCase()));
    const yeni = bosAd(kok, uzanti as string, (x) => olan.has(x.toLowerCase()));
    const yol = path.join(hedef, yeni);
    await fs.writeFile(yol, veri as Uint8Array, { flag: 'wx' });
    const no = crypto.randomUUID();
    yazilanlar.set(no, yol);
    sonKayit = yol;
    return { no, ad: yeni };
  } catch {
    return null;
  }
}
/** Yalnızca bu oturumda yazılmış bir dosyayı kendi programında açar. */
export async function dosyaAc(no: unknown): Promise<boolean> {
  const yol = yazilanlar.get(String(no));
  return !!yol && !(await shell.openPath(yol));
}

export async function pdfKaydet(pencere: BrowserWindow, istek: unknown): Promise<KayitSonucu> {
  const { ad, dosyalar, acik } = (istek ?? {}) as Record<string, unknown>;
  if (!Array.isArray(dosyalar) || !dosyalar.length || !dosyalar.every(pdfMi)) return { durum: 'hata' };
  const kaynaklar = Array.isArray(acik) ? acik.filter((y) => typeof y === 'string' && y) : [];
  const kok = dosyaAdi(ad);
  try {
    let klasor: string;
    let adlar: string[];
    if (dosyalar.length === 1) {
      for (;;) {
        const s = await dialog.showSaveDialog(pencere, {
          defaultPath: path.join(sonKlasor(), `${kok}.pdf`),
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
      const secilen = await klasorSor(pencere);
      if (!secilen) return { durum: 'iptal' };
      klasor = secilen;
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
