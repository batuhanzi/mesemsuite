import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { Kopru } from '../ekran/kopru';

contextBridge.exposeInMainWorld('mesem', {
  surum: () => ipcRenderer.invoke('surum'),
  guncelleme: (elle) => ipcRenderer.invoke('guncelleme', elle),
  guncellemeDurumu: (bildir) => void ipcRenderer.on('guncellemeDurumu', (_e, d) => bildir(d)),
  guncellendi: () => ipcRenderer.invoke('guncellendi'),
  guncelle: () => ipcRenderer.invoke('guncelle'),
  guncellemeVazgec: () => ipcRenderer.invoke('guncellemeVazgec'),
  guncellemeKur: () => ipcRenderer.invoke('guncellemeKur'),
  otomatikDenetimKaydet: (acik) => ipcRenderer.invoke('otomatikDenetim', acik),
  bilgiOkundu: () => ipcRenderer.invoke('bilgiOkundu'),
  temaKaydet: (tema) => ipcRenderer.invoke('tema', tema),
  pdfKaydet: (ad, dosyalar, acik) =>
    ipcRenderer.invoke('pdfKaydet', { ad, dosyalar, acik: acik.map((f) => webUtils.getPathForFile(f)) }),
  dosyaYolu: (dosya) => webUtils.getPathForFile(dosya),
  dosyayiGoster: (dosya) => ipcRenderer.invoke('dosyayiGoster', webUtils.getPathForFile(dosya)),
  klasordeGoster: () => ipcRenderer.invoke('klasordeGoster'),
  cevir: (istek) => ipcRenderer.invoke('cevir', istek),
  ceviriciKapat: () => ipcRenderer.invoke('ceviriciKapat'),
  klasorSec: () => ipcRenderer.invoke('klasorSec'),
  klasoreYaz: (ad, uzanti, veri) => ipcRenderer.invoke('klasoreYaz', { ad, uzanti, veri }),
  dosyaAc: (no) => ipcRenderer.invoke('dosyaAc', no),
  sayfaAc: (sayfa) => ipcRenderer.invoke('sayfaAc', sayfa),
  indir: () => ipcRenderer.invoke('indir'),
} satisfies Kopru);
