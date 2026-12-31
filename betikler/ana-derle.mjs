// Electron tarafını (ana süreç ve köprü) derler, pdf.js'in ek dosyalarını koyar; ekranı Vite derler.
import { build } from 'esbuild';
import fs from 'node:fs';

await build({
  entryPoints: ['src/ana/ana.ts', 'src/ana/onyukleme.ts', 'src/cevirici/cevirici.ts'],
  outdir: 'derlenen',
  entryNames: '[name]',
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  external: ['electron'],
  logLevel: 'warning',
});

for (const k of ['cmaps', 'standard_fonts', 'wasm'])
  fs.cpSync(`node_modules/pdfjs-dist/${k}`, `derlenen/ekran/pdfjs/${k}`, {
    recursive: true,
    filter: (yol) => !/\.wasm$|quickjs/i.test(yol),
  });
