// Gerçek belge ya da TC kimlik numarası içeren bir dosyanın depoya girmesini engeller.
// Kanca olarak yalnızca eklenen dosyalara, --hepsi ile depodaki bütün dosyalara bakar.
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const IZINLI =
  /(\.(mjs|cjs|js|ts|tsx|json|html|css|svg|md|yml)|(^|\/)(\.gitignore|\.gitattributes|\.prettierrc\.json|LICENSE|pre-commit))$|^simge\/(icon\.png|kurulum\.nsh)$|^docs\/paylasim\.png$|^lisanslar\/[\w.-]+\.txt$/;
/** @param {string} s */
export function gecerliTc(s) {
  if (!/^[1-9]\d{10}$/.test(s)) return false;
  const d = [...s].map(Number),
    tek = d[0] + d[2] + d[4] + d[6] + d[8],
    cift = d[1] + d[3] + d[5] + d[7];
  return (((tek * 7 - cift) % 10) + 10) % 10 === d[9] && d.slice(0, 10).reduce((a, b) => a + b) % 10 === d[10];
}
/** @param {string} ad @param {string} icerik */
export function sorun(ad, icerik) {
  if (!IZINLI.test(ad)) return 'bu türde dosya depoya konmaz';
  if (/^%PDF/.test(icerik)) return 'içinde PDF var';
  if (/JVBER[i]0/.test(icerik)) return 'içine PDF gömülmüş';
  const tc = (icerik.match(/(?<!\d)[1-9]\d{10}(?!\d)/g) || []).filter(gecerliTc).length;
  return tc ? `${tc} adet TC kimlik numarasına benzeyen sayı var` : null;
}
if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const git = (...a) => execFileSync('git', a, { maxBuffer: 1 << 28 });
  const hepsi = process.argv.includes('--hepsi');
  const adlar = git(
    ...(hepsi
      ? ['ls-files', '-z', '-co', '--exclude-standard']
      : ['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z']),
  )
    .toString()
    .split('\0')
    .filter(Boolean);
  const { readFileSync } = await import('node:fs');
  const kotu = adlar
    .map((a) => [a, sorun(a, (hepsi ? readFileSync(a) : git('show', ':' + a)).toString('latin1'))])
    .filter((x) => x[1]);
  for (const [a, s] of kotu) console.error(`ENGELLENDİ: ${a}: ${s}`);
  if (kotu.length) process.exit(1);
  console.log(`Gizlilik denetimi temiz (${adlar.length} dosya).`);
}
