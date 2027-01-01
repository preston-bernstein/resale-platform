// @ts-check
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

const DEV_TENANT_ID = process.env.DEV_TENANT_ID ?? '00000000-0000-4000-8000-000000000000';
const DEV_API_TARGET = process.env.DEV_API_TARGET ?? 'http://127.0.0.1:8081';
const DEV_PROXY_SECRET = process.env.OPERATOR_API_SECRET;

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon.svg'],
      manifest: {
        name: 'Resale Operator',
        short_name: 'Resale',
        description: 'Mobile-first companion PWA for 1-of-1 resale intake, offers, Tier-2 Copy Kits, and holds',
        theme_color: '#0f172a',
        background_color: '#f8fafc',
        display: 'standalone',
        start_url: '/',
        icons: [
          { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
        ],
      },
    }),
  ],
  resolve: {
    alias: { '@': `${import.meta.dirname}/src` },
  },
  server: {
    host: '127.0.0.1',
    port: 8083,
    proxy: {
      '/api': {
        target: DEV_API_TARGET,
        changeOrigin: true,
        headers: {
          'X-Tenant-Id': DEV_TENANT_ID,
          ...(DEV_PROXY_SECRET ? { 'X-Internal-Proxy-Secret': DEV_PROXY_SECRET } : {}),
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/shared/testing/setup.ts'],
    sequence: { shuffle: true },
    clearMocks: true,
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/shared/testing/**', 'src/shared/api/openapiTypes.ts'],
      reporter: ['text-summary', 'json'],
      thresholds: { lines: 80, functions: 80, branches: 75, statements: 80 },
    },
  },
});
