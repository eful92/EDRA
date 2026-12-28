import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  server: { port: 5173 },
  build: {
    target: 'es2020',
    cssCodeSplit: false,  // single CSS file — biar cache-able sekali
    rollupOptions: {
      output: {
        manualChunks(id) {
          // Vendor split by package
          if (id.includes('node_modules')) {
            if (id.includes('react-router')) return 'router';
            if (id.includes('react') || id.includes('scheduler')) return 'react';
            if (id.includes('supabase') || id.includes('@supabase')) return 'supabase';
            if (id.includes('/xlsx/')) return 'xlsx';  // own chunk — lazy loaded
            return 'vendor';
          }
          // Shared app internals
          if (id.includes('/src/components/')) return 'ui';
          if (id.includes('/src/lib/')) return 'lib';
        }
      }
    }
  }
});
