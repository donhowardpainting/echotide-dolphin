import { defineConfig } from 'vite';

export default defineConfig({
  base: '/',
  build: { target: 'es2022', outDir: 'dist', chunkSizeWarningLimit: 1200, assetsInlineLimit: 0 },
  server: { host: true },
  /* it finds its WASM beside itself, which pre-bundling would break; and it is only ever loaded on demand */ optimizeDeps: { exclude: ['onnxruntime-web'] },
});
