import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import path from 'path'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'robots.txt'],
      manifest: {
        name: 'ClassPay - Class Payment Tracker',
        short_name: 'ClassPay',
        description: 'Class payment monitoring and record-keeping system. Does not collect, process, or transfer payments.',
        theme_color: '#1d5ce5',
        background_color: '#f5f7fb',
        display: 'standalone',
        orientation: 'portrait-primary',
        icons: [
          {
            src: '/favicon.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: '/favicon.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: '/favicon.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/[\w-]+\.supabase\.co\/rest\/v1\//,
            method: 'GET',
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^https:\/\/[\w-]+\.supabase\.co\/realtime\//,
            method: 'GET',
            handler: 'NetworkOnly',
          },
        ],
      },
      devOptions: {
        enabled: true,
      },
    }),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
    host: true,
  },
  build: {
    outDir: 'dist',
    // Never ship production source maps by default. They expose original
    // source code and can leak internal implementation details. Enable only
    // in an explicitly approved local debug build.
    sourcemap: false,
  },
})