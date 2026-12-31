// Programın içine giren açık kaynak parçaların lisanslarını paket için tek dosyada toplar.
import fs from 'node:fs';
const metin = [
  '@cantoo/pdf-lib',
  'culori',
  'fflate',
  'html-entities',
  'node-html-better-parser',
  'pdfjs-dist',
  'react',
  'react-dom',
  'scheduler',
  'tailwindcss',
  'tslib',
].map((ad) => {
  const k = `node_modules/${ad}`;
  const { version, license } = JSON.parse(fs.readFileSync(`${k}/package.json`, 'utf8'));
  const dosya = fs.readdirSync(k).find((f) => /^licen[sc]e/i.test(f));
  if (!dosya) throw new Error(`${ad}: lisans dosyası yok`);
  return `${ad} ${version} (${license})\n\n${fs.readFileSync(`${k}/${dosya}`, 'utf8').trim()}\n`;
});
const oku = (y) => fs.readFileSync(y, 'utf8').trim();
const cevirici = JSON.parse(oku('node_modules/@matbee/libreoffice-converter/package.json'));
metin.push(
  `LibreOffice (MPL-2.0) ve @matbee/libreoffice-converter ${cevirici.version} (${cevirici.license})

Word ve Excel dosyalarını PDF'e çeviren parça, LibreOffice'in WebAssembly olarak derlenmiş hâlidir. Programa konurken
kullanılmayan yazı tipleri ve resimleri çıkarılmıştır. Kaynak kodları:
https://github.com/matbeedotcom/libreoffice-document-converter
https://git.libreoffice.org/core
LibreOffice'in içindeki öteki parçaların lisansları: https://www.libreoffice.org/about-us/licenses/

${oku('lisanslar/MPL-2.0.txt')}
`,
  `Liberation, Carlito yazı tipleri (SIL Open Font License 1.1)
Carlito: Copyright (c) 2010-2013 by tyPoland Lukasz Dziedzic with Reserved Font Name "Carlito".

${oku('node_modules/pdfjs-dist/standard_fonts/LICENSE_LIBERATION')}
`,
  `Caladea yazı tipi (Apache License 2.0)
Copyright (c) 2012 Huerta Tipografia. Lisans metni yukarıda, pdfjs-dist başlığındadır.
`,
  `DejaVu yazı tipleri\n\n${oku('lisanslar/DejaVu.txt')}\n`,
);
fs.writeFileSync('derlenen/ACIK-KAYNAK-LISANSLARI.txt', metin.join(`\n${'='.repeat(70)}\n\n`));
