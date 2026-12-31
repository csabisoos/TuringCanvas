import process from 'node:process';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// When running inside GitHub Actions the GITHUB_ACTIONS env var is set to
// the string "true". We use this to derive the correct base path so that
// the app works both locally (base: '/') and on GitHub Pages (base: '/TuringCanvas/').
const isCI = process.env.GITHUB_ACTIONS === 'true';
const base = isCI ? '/TuringCanvas/' : '/';

// https://vitejs.dev/config/
export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Inject the service worker registration script into index.html automatically
      injectRegister: 'auto',
      // Cache the built assets using generateSW strategy (workbox handles everything)
      strategies: 'generateSW',
      workbox: {
        // Cache JS, CSS, HTML, SVG, and web fonts for full offline capability
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2}'],
        // Ensure the SW takes control immediately without waiting for a reload
        clientsClaim: true,
        skipWaiting: true,
      },
      // Web App Manifest — scope and start_url follow the base path on GH Pages
      manifest: {
        name: 'TuringCanvas',
        short_name: 'TuringCanvas',
        description: 'Draw, run and convert automata and grammars in the browser.',
        theme_color: '#FFFFFF',
        background_color: '#FFFFFF',
        display: 'standalone',
        scope: base,
        start_url: base,
        // Relative to the manifest. Made by scripts/make-icons.mjs.
        icons: [
          { src: 'icons/icon-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          {
            src: 'icons/maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
    }),
  ],
});
