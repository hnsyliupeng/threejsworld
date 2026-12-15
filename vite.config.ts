import { defineConfig } from 'vite'

// The app is served inside the Arena preview iframe (https://<port>-<sandbox>.e2b.app),
// so the dev server must accept that Host header and allow embedding.
export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: true,
    cors: true,
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    allowedHosts: true,
  },
  build: {
    target: 'es2022',
    assetsInlineLimit: 0,
    // two pages: the film, and the beach shore-break scene built on the same
    // WebGPU field
    rollupOptions: {
      input: { main: 'index.html', beach: 'beach.html' },
    },
  },
})
