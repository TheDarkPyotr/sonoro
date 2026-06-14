import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // Served under /app/ behind Caddy, alongside the static landing index.html at /.
  base: '/app/',
  plugins: [react()],
  server: { port: 5173, open: true },
});
