// Electron tarafını (ana süreç ve köprü) derler; ekranı Vite derler.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/ana/ana.ts', 'src/ana/onyukleme.ts'],
  outdir: 'derlenen',
  outExtension: { '.js': '.cjs' },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  external: ['electron'],
  logLevel: 'warning',
});
