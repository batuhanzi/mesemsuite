import { contextBridge, ipcRenderer } from 'electron';
import type { Kopru } from '../ekran/kopru';

contextBridge.exposeInMainWorld('mesem', {
  surum: () => ipcRenderer.invoke('surum'),
  guncelleme: () => ipcRenderer.invoke('guncelleme'),
  temaKaydet: (tema) => ipcRenderer.invoke('tema', tema),
  indir: () => ipcRenderer.invoke('indir'),
} satisfies Kopru);
