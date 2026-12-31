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
fs.writeFileSync('derlenen/ACIK-KAYNAK-LISANSLARI.txt', metin.join(`\n${'='.repeat(70)}\n\n`));
