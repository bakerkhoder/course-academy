import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    // Same-origin in development too: the API and its cookies are reached through this proxy
    proxy: {
      '/api': { target: 'http://localhost:5000', changeOrigin: false },
      '/uploads': { target: 'http://localhost:5000' },
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) return 'charts';
        },
      },
    },
  },
});
