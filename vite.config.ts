import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          // Libraries change rarely, so they stay in the browser's cache when the site is updated
          manualChunks: (id: string) =>
            /node_modules\/(@firebase|firebase|idb)\//.test(id) ? 'firebase'
            : /node_modules\/(react|react-dom|react-router|react-router-dom|scheduler|cookie|set-cookie-parser)\//.test(id) ? 'react'
            : undefined,
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modifyâfile watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // The learning-zone notes and images are served only through /api/learn (sign-in required)
      fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/content/**'] },
    },
  };
});
