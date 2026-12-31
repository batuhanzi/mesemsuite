import { app, BrowserWindow, ipcMain, type IpcMainInvokeEvent, Menu, protocol, session, shell } from 'electron';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import paket from '../../package.json';
import type { Sayfa } from '../ekran/kopru';
import { ayarOku, ayarYaz, type Tema } from './ayarlar';
import { dahaYeni, denetle, type Durum, indirmeAdresi, kurulumAdresi } from './guncelleme';
import { guncelleyici } from './guncelleyici';
import { cevir, ceviriciKapat } from './cevir';
import { dosyaAc, dosyayiGoster, klasordeGoster, klasoreYaz, klasorSec, pdfKaydet } from './kaydet';

// Derlenmiş hâli derlenen/ana.cjs olarak çalışır.
const EKRAN = path.join(__dirname, 'ekran');
const TUR: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  // pdf.js'in yazı tipi ve harf tabloları
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
};
const CSP =
  "default-src 'none';script-src 'self';worker-src 'self';style-src 'self';img-src 'self' data:;font-src 'self' data: blob:;connect-src 'self';base-uri 'none';form-action 'none'";
// Geliştirirken sahte sürüm sunucusuyla denemek için; paketlenmiş programda yok sayılır.
const dene = app.isPackaged
  ? {}
  : { depo: process.env.MESEM_DEPO, api: process.env.MESEM_API, site: process.env.MESEM_SITE };
const depo = dene.depo || paket.guncellemeDeposu;
// Hakkında penceresindeki bağlantılar. Ekran yalnızca adı söyler, adres buradan gelir.
const SAYFALAR = new Map<unknown, string>([
  ['kaynak', 'https://github.com/batuhanzi/mesemsuite'],
  ['notlar', 'https://batuhanzi.github.io/mesemsuite/notlar.html'],
] satisfies [Sayfa, string][]);
const AYAR = path.join(app.getPath('userData'), 'ayarlar.json');
const ayar = ayarOku(AYAR);
let pencere: BrowserWindow | undefined;
// Ayrı oturum: Windows'un vekil sunucu ve sertifika ayarlarını kullanır (okul ağları için).
const getir = (adres: string, istek: RequestInit) =>
  session.fromPartition('guncelleme').fetch(adres, { ...istek, credentials: 'omit', cache: 'no-store' });
const guncelle = guncelleyici({
  klasor: path.join(app.getPath('userData'), 'guncelleme'),
  surum: app.getVersion(),
  // Kaldırma programı yalnızca kurulumla gelir; kurulumsuz sürümün yanında bulunmaz.
  kurulu: existsSync(path.join(path.dirname(app.getPath('exe')), `Uninstall ${app.getName()}.exe`)) || !!dene.site,
  denetle: () => denetle({ depo, surum: app.getVersion(), api: dene.api, getir }),
  getir: (surum, signal) => getir(kurulumAdresi(depo, surum, dene.site), { signal }),
  baslat: async (dosya) => {
    // Kurulum programı eskisinin kapanmasını bekler, soru sormadan kurar ve programı yeniden açar.
    const kurulum = spawn(dosya, ['--updated'], { detached: true, stdio: 'ignore' });
    await new Promise((tamam, hata) => kurulum.once('spawn', tamam).once('error', hata));
    kurulum.unref();
    app.quit();
  },
  bildir: (d) => {
    if (pencere && !pencere.isDestroyed()) pencere.webContents.send('guncellemeDurumu', d);
  },
});
/** Bu sürüm ilk kez açılıyorsa ve öncesinde daha eskisi kullanıldıysa program güncellenmiştir. */
const guncellendi = !!ayar.bilgiSurumu && dahaYeni(app.getVersion(), ayar.bilgiSurumu);
const kurulanNotlar = guncelle.kurulanNotlar();
// src/ekran/stil.css içindeki menü ve zemin renkleriyle aynı.
const RENK = { acik: { menu: '#1B2A41', zemin: '#F4F6F8' }, koyu: { menu: '#0B121C', zemin: '#111927' } };
const baslikCubugu = (tema: Tema) => ({ color: RENK[tema].menu, symbolColor: '#FFFFFF', height: 36 });

// Tarih alanları gün.ay.yıl biçiminde görünsün.
app.commandLine.appendSwitch('lang', 'tr');
protocol.registerSchemesAsPrivileged([
  { scheme: 'mesem', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

async function sun(istek: Request) {
  const u = new URL(istek.url);
  const dosya = path.join(EKRAN, decodeURIComponent(u.pathname));
  const tur = TUR[path.extname(dosya)];
  if (u.host !== 'app' || !tur || !dosya.startsWith(EKRAN + path.sep)) return new Response(null, { status: 404 });
  try {
    return new Response(new Uint8Array(await fs.readFile(dosya)), {
      headers: { 'Content-Type': `${tur}; charset=utf-8`, 'Content-Security-Policy': CSP },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}

function pencereAc() {
  // "persist:" olmayan oturum yalnızca bellekte yaşar, diske bir şey yazmaz.
  const oturum = session.fromPartition('mesem');
  oturum.protocol.handle('mesem', sun);
  // İnternet kilidi: ekranların ve araçların dışarıya çıkışı tümüyle kapalı.
  oturum.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(mesem|blob|data|devtools):/.test(d.url) }));
  const izinli = (izin: string) => izin === 'clipboard-sanitized-write';
  oturum.setPermissionRequestHandler((_w, izin, cb) => cb(izinli(izin)));
  oturum.setPermissionCheckHandler((_w, izin) => izinli(izin));

  const { tema, otomatikDenetim } = ayar;
  pencere = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 820,
    minHeight: 560,
    show: false,
    backgroundColor: RENK[tema].zemin,
    titleBarStyle: 'hidden',
    titleBarOverlay: baslikCubugu(tema),
    title: 'MESEMSUITE',
    webPreferences: {
      session: oturum,
      preload: path.join(__dirname, 'onyukleme.cjs'),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      devTools: !app.isPackaged,
    },
  });
  pencere.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  pencere.webContents.on('will-frame-navigate', (e) => {
    if (!e.url.startsWith('mesem://app/')) e.preventDefault();
  });
  pencere.once('ready-to-show', () => pencere?.show());
  const bilgi = ayar.bilgiSurumu === app.getVersion() ? 'okundu' : 'goster';
  void pencere.loadURL(
    `mesem://app/index.html?tema=${tema}&denetim=${otomatikDenetim ? 'acik' : 'kapali'}&bilgi=${bilgi}`,
  );
}

function dinle<T>(kanal: string, is: (veri: unknown) => T) {
  ipcMain.handle(kanal, (e: IpcMainInvokeEvent, veri: unknown) => {
    if (e.senderFrame !== pencere?.webContents.mainFrame) throw new Error('izinsiz');
    return is(veri);
  });
}
dinle('surum', () => app.getVersion());
dinle('guncelleme', async (elle): Promise<Durum> => {
  await kurulanNotlar;
  // Karar burada verilir: ayar kapalıyken kendiliğinden hiçbir istek çıkmaz.
  return guncelle.denetle(elle === true || ayar.otomatikDenetim);
});
dinle('guncellendi', async () => (guncellendi ? await kurulanNotlar : null));
dinle('guncelle', () => void guncelle.indir());
dinle('guncellemeVazgec', () => guncelle.vazgec());
dinle('guncellemeKur', () => guncelle.kur());
dinle('bilgiOkundu', () => {
  ayar.bilgiSurumu = app.getVersion();
  ayarYaz(AYAR, ayar);
  // Açılışta kurulum programı hâlâ çalıştığı için silinemeyen dosya artık silinebilir.
  void guncelle.kurulanNotlar();
});
dinle('otomatikDenetim', (veri) => {
  ayar.otomatikDenetim = veri === true;
  ayarYaz(AYAR, ayar);
});
dinle('tema', (veri) => {
  const tema: Tema = veri === 'koyu' ? 'koyu' : 'acik';
  ayar.tema = tema;
  ayarYaz(AYAR, ayar);
  pencere?.setTitleBarOverlay(baslikCubugu(tema));
  pencere?.setBackgroundColor(RENK[tema].zemin);
});
dinle('pdfKaydet', (istek) => pdfKaydet(pencere!, istek));
dinle('klasordeGoster', () => klasordeGoster());
dinle('dosyayiGoster', dosyayiGoster);
dinle('cevir', cevir);
dinle('ceviriciKapat', ceviriciKapat);
dinle('klasorSec', () => klasorSec(pencere!));
dinle('klasoreYaz', klasoreYaz);
dinle('dosyaAc', dosyaAc);
dinle('sayfaAc', async (sayfa) => {
  const adres = SAYFALAR.get(sayfa);
  if (adres) await shell.openExternal(adres);
});
dinle('indir', async () => {
  const adres = indirmeAdresi(depo);
  if (adres) await shell.openExternal(adres);
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => {
    if (pencere?.isMinimized()) pencere.restore();
    pencere?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  app.on('quit', ceviriciKapat);
  void app.whenReady().then(() => {
    if (app.isPackaged) Menu.setApplicationMenu(null);
    pencereAc();
  });
}
