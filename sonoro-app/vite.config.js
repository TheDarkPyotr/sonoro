import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Served under /app/ behind Caddy, alongside the static landing index.html at /.
  base: '/app/',
  plugins: [react()],
  server: {
    port: 5173,
    open: true,
    // Proxy the backend API in dev so the session cookie is first-party on localhost.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8788',
        changeOrigin: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
  },
});
