import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // «prompt»: la versión nueva espera a que src/actualizacion.ts le dé paso.
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: 'Flexiones',
        short_name: 'Flexiones',
        description: 'Cuenta tus flexiones con la cámara y sigue tu progreso.',
        lang: 'es',
        id: '/',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        background_color: '#fafafa',
        theme_color: '#fafafa',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{html,js,css,woff2,png,wasm,task}'],
        maximumFileSizeToCacheInBytes: 30 * 1024 * 1024,
        // Estas rutas llevan la versión en el nombre: sirve la copia que ya tenga el navegador.
        dontCacheBustURLsMatching: /^(assets|mediapipe-[\d.]+|modelos)\//,
        clientsClaim: true,
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//],
      },
    }),
  ],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { proxy: { '/api': 'http://127.0.0.1:8000' } },
  test: { environment: 'jsdom', include: ['src/**/*.test.ts'] },
});
