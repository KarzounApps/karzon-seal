import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    outDir: 'dist/server',
    emptyOutDir: true,
    ssr: 'worker/handler.ts',
    target: 'node22',
    rollupOptions: {
      output: {
        format: 'es',
        entryFileNames: 'handler.mjs',
      },
    },
  },
});
