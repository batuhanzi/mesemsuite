import { contextBridge, ipcRenderer } from 'electron';
import type { Kopru } from '../ekran/kopru';

contextBridge.exposeInMainWorld('mesem', {
  surum: () => ipcRenderer.invoke('surum'),
  guncelleme: (elle) => ipcRenderer.invoke('guncelleme', elle),
  otomatikDenetimKaydet: (acik) => ipcRenderer.invoke('otomatikDenetim', acik),
  bilgiOkundu: () => ipcRenderer.invoke('bilgiOkundu'),
  temaKaydet: (tema) => ipcRenderer.invoke('tema', tema),
  sayfaAc: (sayfa) => ipcRenderer.invoke('sayfaAc', sayfa),
  indir: () => ipcRenderer.invoke('indir'),
} satisfies Kopru);
