import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: 'src/ekran',
  plugins: [react(), tailwindcss()],
  build: { outDir: '../../derlenen/ekran', emptyOutDir: true, target: 'chrome140', modulePreload: false },
  test: { root: '.', include: ['test/**/*.test.ts'] },
});
