import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png', 'data/*.json'],
      manifest: {
        name: '默',
        short_name: '默',
        description: '安静地记单词',
        start_url: '/',
        display: 'standalone',
        background_color: '#FFFFFF',
        theme_color: '#FFFFFF',
        orientation: 'portrait',
        icons: [
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        // iSH/Alpine 上 terser 压缩 Service Worker 会挂住；不压缩 SW 影响很小
        mode: 'development',
        globPatterns: ['**/*.{js,css,html,json,png}'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024, // 5MB for large JSON files
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/api\.deepseek\.com\//,
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  test: {
    environment: 'node',  // iSH 上 jsdom 会拖慢启动；需要 DOM 的用例单独加 // @vitest-environment jsdom
    globals: true,
    css: false,
    coverage: {
      reporter: ['text'],
    },
  },
});
