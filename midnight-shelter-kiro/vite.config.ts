import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Same-origin: the Node server (server/index.ts) serves dist/ and, later, /ws. In dev,
// Vite proxies /ws to the Node server so the client always talks to its own origin.
export default defineConfig({
  plugins: [react()],
  build: { outDir: 'dist', sourcemap: false, target: 'es2023' },
  server: { host: '127.0.0.1', port: 4182, proxy: { '/ws': { target: 'ws://127.0.0.1:4183', ws: true } } },
});
