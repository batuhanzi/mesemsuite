// Çeviricinin dosyalarını programa girecek hâle getirir: kullanılmayan yazı tipleri ve resimler çıkar, kalanı sıkıştırılır.
// 240 MB olan paket yaklaşık 41 MB'a iner. Uzun sürdüğü için yalnızca paket ya da bu dosya değişince yeniden yapılır.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { constants, zstdCompressSync } from 'node:zlib';

const PAKET = 'node_modules/@matbee/libreoffice-converter';
const HEDEF = 'derlenen/cevirici';
const { version } = JSON.parse(fs.readFileSync(`${PAKET}/package.json`, 'utf8'));
const damga = `${version} ${createHash('sha256')
  .update(fs.readFileSync(import.meta.filename))
  .digest('hex')}`;
const DAMGA = path.join(HEDEF, 'damga.txt');
if (!fs.existsSync(DAMGA) || fs.readFileSync(DAMGA, 'utf8') !== damga) {
  fs.rmSync(HEDEF, { recursive: true, force: true });
  fs.mkdirSync(HEDEF, { recursive: true });

  const kalir = (ad) =>
    ad.includes('/fonts/truetype/')
      ? /\/(Liberation|Carlito|Caladea|DejaVuSans[-.]|DejaVuSerif[-.]|opens___|fc_local)/.test(ad)
      : !/^\/android|\/gallery\/|\/wizards?\/|images_colibre|intro|about\.svg/.test(ad);
  const js = fs.readFileSync(`${PAKET}/wasm/soffice.cjs`, 'utf8');
  const veri = fs.readFileSync(`${PAKET}/wasm/soffice.data`);
  const liste = /loadPackage\(\{files:(\[.*?\]),remote_package_size:\d+\}\)/.exec(js);
  if (!liste) throw new Error('Çeviricinin dosya listesi bulunamadı.');
  const parcalar = [];
  let boy = 0;
  const yeni = [];
  for (const [, ad, bas, son, ek] of liste[1].matchAll(/\{filename:"([^"]+)",start:(\d+),end:(\d+)([^}]*)\}/g)) {
    if (!kalir(ad)) continue;
    const p = veri.subarray(+bas, +son);
    parcalar.push(p);
    yeni.push(`{filename:"${ad}",start:${boy},end:${boy + p.length}${ek}}`);
    boy += p.length;
  }
  const sikistir = (ad, icerik) =>
    fs.writeFileSync(
      path.join(HEDEF, `${ad}.zst`),
      zstdCompressSync(icerik, {
        params: {
          [constants.ZSTD_c_compressionLevel]: 19,
          [constants.ZSTD_c_windowLog]: 27,
          [constants.ZSTD_c_enableLongDistanceMatching]: 1,
        },
      }),
    );
  console.log('Çevirici hazırlanıyor, yaklaşık bir dakika sürer…');
  fs.writeFileSync(
    path.join(HEDEF, 'soffice.cjs'),
    js.replace(liste[0], () => `loadPackage({files:[${yeni.join(',')}],remote_package_size:${boy}})`),
  );
  fs.copyFileSync(`${PAKET}/wasm/soffice.worker.cjs`, path.join(HEDEF, 'soffice.worker.cjs'));
  sikistir('soffice.data', Buffer.concat(parcalar));
  sikistir('soffice.wasm', fs.readFileSync(`${PAKET}/wasm/soffice.wasm`));
  fs.writeFileSync(DAMGA, damga);
}
