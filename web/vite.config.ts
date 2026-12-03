import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

const api = 'http://localhost:8787'; // wrangler dev
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Dua halaman: situs publik (index.html) dan panel admin React (admin/index.html → /admin/).
  // Entri tambahan untuk widget globe di landing SSR dan chatbot halaman anak.
  build: { outDir: 'dist', emptyOutDir: true, rollupOptions: {
    input: { ...(existsSync(resolve(__dirname, 'index.html')) ? { main: resolve(__dirname, 'index.html') } : {}), admin: resolve(__dirname, 'admin/index.html'), ...(existsSync(resolve(__dirname, 'src/chat-embed.tsx')) ? { embed: resolve(__dirname, 'src/chat-embed.tsx') } : {}), jmmap: resolve(__dirname, 'src/jm-map.ts'), jmglobe: resolve(__dirname, 'src/jm-globe.tsx') },
    output: { entryFileNames: chunk => (chunk.name === 'embed' ? 'chat-embed.js' : chunk.name === 'jmmap' ? 'jm-map.js' : chunk.name === 'jmglobe' ? 'jm-globe.js' : 'assets/[name]-[hash].js'),
      // peta publik: nama tetap agar bisa dirujuk halaman SSR Worker (/jm-map.js + /jm-map.css)
      assetFileNames: a => (/^jmmap\.css$/.test(a.name || '') ? 'jm-map.css' : 'assets/[name]-[hash][extname]') },
  } },
  // ../shared dipakai bersama Worker (fakta situs + FAQ chatbot); dev server harus boleh membacanya.
  server: { fs: { allow: ['..'] }, proxy: { '/': { target: api, bypass: (r) => (r.url === '/' || /^\/(peta|tempat|destinasi|sejarah|tempat-unik|artikel|wilayah)(\/|$)/.test(r.url || '') ? undefined : r.url) }, '/api': api, '/media': api, '/articles': api, '/work': api, '/services': api, '/jasa': api, '/layanan': api, '/cara-kerja': api, '/booking': api, '/sitemap.xml': api, '/admin/config.js': api } },
});
