// Word ve Excel dosyalarını çeviren ayrı süreç (LibreOffice'in WebAssembly derlemesi).
// Kapanınca kullandığı bütün bellek geri verilir; belgeler yalnızca bellekte durur, diske ve internete çıkmaz.
import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { constants, zstdDecompressSync } from 'node:zlib';
import { excelHazirla } from './excel';
import { DIL, turkceYap } from './turkce';

export interface Istek {
  no: number;
  veri: Uint8Array;
  /** Noktasız uzantı: docx, doc, xlsx, xls. */
  uzanti: string;
  cikti: 'pdf' | 'html';
  sigdir: boolean;
}
export type Cevap = { no: number } & ({ veri: Uint8Array } | { hata: true });

interface Modul {
  FS: {
    mkdir: (yol: string) => void;
    writeFile: (yol: string, veri: Uint8Array | string) => void;
    readFile: (yol: string) => Uint8Array;
    unlink: (yol: string) => void;
  };
  HEAPU8: Uint8Array;
  HEAPU16: Uint16Array;
  HEAPU32: Uint32Array;
  wasmBinary?: ArrayBuffer;
  _malloc: (boy: number) => number;
  _free: (p: number) => void;
  _libreofficekit_hook: (yol: number) => number;
  _lok_documentLoadWithOptions: (ofis: number, adres: number, secenek: number) => number;
  _lok_documentSaveAs: (belge: number, adres: number, tur: number, secenek: number) => number;
  _lok_documentDestroy: (belge: number) => void;
  _lok_getError: (ofis: number) => number;
}

const KLASOR = path.join(__dirname, 'cevirici');
const TUR = process.argv.includes('excel') ? 'excel' : 'word';
// Windows'taki yazı tipleri; olmayanın yerine aynı ölçüde açık bir yazı tipi kullanılır.
const YAZI_TIPLERI =
  /^(times|arial|arialn|calibri|cambria|verdana|tahoma|segoeui|cour|georgia|trebuc|consola|comic|symbol|wingding|webdings|garamond|gara|bookos|cent|gothic|impact)[a-z0-9]{0,3}\.(ttf|ttc|otf)$/i;

// Belgenin içindeki bir bağlantı ya da uzak resim bile dışarıya istek çıkaramaz.
for (const ad of ['fetch', 'WebSocket', 'EventSource']) Reflect.deleteProperty(globalThis, ad);

const ac = (ad: string) => {
  const b = zstdDecompressSync(fs.readFileSync(path.join(KLASOR, `${ad}.zst`)), {
    params: { [constants.ZSTD_d_windowLogMax]: 27 },
  });
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
};

async function baslat() {
  const g = globalThis as unknown as Record<string, unknown>;
  g.Worker = class extends Worker {
    constructor(dosya: string, secenek?: object) {
      super(path.join(KLASOR, path.basename(dosya)), secenek);
    }
  };
  const m = await new Promise<Modul>((tamam) => {
    const modul: Record<string, unknown> = {
      wasmBinary: ac('soffice.wasm'),
      getPreloadedPackage: () => ac('soffice.data'),
      locateFile: (ad: string) => path.join(KLASOR, ad),
      print: () => {},
      printErr: () => {},
      onRuntimeInitialized: () => tamam(modul as unknown as Modul),
    };
    g.Module = modul;
    // Paketleyici bu dosyayı içine almasın; yanındaki klasörden yüklenir.
    module.require(path.join(KLASOR, 'soffice.cjs'));
  });
  delete m.wasmBinary;
  turkceYap(m, TUR);
  for (const k of ['/tmp', '/instdir/user', '/instdir/user/temp'])
    try {
      m.FS.mkdir(k);
    } catch {
      // Zaten var.
    }
  const windows = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'Fonts');
  for (const ad of fs.existsSync(windows) ? fs.readdirSync(windows) : [])
    if (YAZI_TIPLERI.test(ad))
      try {
        m.FS.writeFile(`/instdir/share/fonts/truetype/${ad}`, new Uint8Array(fs.readFileSync(path.join(windows, ad))));
      } catch {
        // Okunamayan yazı tipi atlanır.
      }

  const yaziyla = <T>(yazilar: string[], is: (...p: number[]) => T): T => {
    const p = yazilar.map((s) => {
      const b = new TextEncoder().encode(`${s}\0`);
      const yer = m._malloc(b.length);
      m.HEAPU8.set(b, yer);
      return yer;
    });
    try {
      return is(...p);
    } finally {
      p.forEach((x) => m._free(x));
    }
  };
  const ofis = yaziyla(['/instdir/program'], (p) => m._libreofficekit_hook(p));
  if (!ofis) throw new Error('Çevirici başlamadı.');
  const hata = () => {
    const p = m._lok_getError(ofis);
    let son = p;
    while (p && m.HEAPU8[son]) son++;
    return new TextDecoder().decode(m.HEAPU8.slice(p, son));
  };
  let sira = 0;
  return (veri: Uint8Array, uzanti: string, cikti: string): Uint8Array => {
    const giren = `/tmp/belge${++sira}.${uzanti}`;
    const cikan = `/tmp/sonuc${sira}.${cikti}`;
    m.FS.writeFile(giren, veri);
    try {
      const belge = yaziyla([`file://${giren}`, `Language=${DIL[TUR]}`], (a, s) =>
        m._lok_documentLoadWithOptions(ofis, a, s),
      );
      if (!belge) throw new Error(hata());
      try {
        if (!yaziyla([`file://${cikan}`, cikti, ''], (a, t, s) => m._lok_documentSaveAs(belge, a, t, s)))
          throw new Error(hata());
      } finally {
        m._lok_documentDestroy(belge);
      }
      return m.FS.readFile(cikan);
    } finally {
      for (const f of [giren, cikan])
        try {
          m.FS.unlink(f);
        } catch {
          // Oluşmamış olabilir.
        }
    }
  };
}

const basladi = baslat();
basladi.catch((e) => {
  console.error(e);
  process.exit(1);
});
process.parentPort.on('message', async ({ data }: { data: Istek }) => {
  const cevir = await basladi;
  let cevap: Cevap;
  try {
    let { veri, uzanti } = data;
    if (TUR === 'excel') {
      // Eski dosyalar önce düzenlenebilir biçime alınır.
      if (veri[0] !== 0x50 || uzanti === 'xlsb') {
        veri = cevir(veri, uzanti, 'xlsx');
        uzanti = 'xlsx';
      }
      veri = excelHazirla(veri, data.sigdir && data.cikti === 'pdf');
    }
    cevap = { no: data.no, veri: cevir(veri, uzanti, data.cikti) };
  } catch (e) {
    cevap = { no: data.no, hata: true };
    // Bellek hatasından sonra süreç güvenilir değildir; yenisi açılır.
    if (e instanceof WebAssembly.RuntimeError) {
      process.parentPort.postMessage(cevap);
      process.exit(1);
    }
  }
  process.parentPort.postMessage(cevap);
});
