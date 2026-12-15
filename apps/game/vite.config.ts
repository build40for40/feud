import { fileURLToPath, URL } from 'node:url'

import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

export default defineConfig({
  base: '/feud/play/',
  build: {
    outDir: 'dist/feud/play',
  },
  server: {
    fs: { allow: ['../..'] },
    proxy: {
      '/feud/play/api': { target: 'http://localhost:8787', ws: true },
    },
  },
  plugins: [vue()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@branding': fileURLToPath(new URL('../../branding', import.meta.url)),
    },
  },
})
