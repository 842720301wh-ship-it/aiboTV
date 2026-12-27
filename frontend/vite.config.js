import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { version } from '../package.json';
export default defineConfig({
  plugins: [vue()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  define: { __APP_VERSION__: JSON.stringify(version) },
  build: { outDir: '../backend/internal/webui/dist', emptyOutDir: true },
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:17628', changeOrigin: true } },
  },
});
