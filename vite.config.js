import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const DEFAULT_BACKEND_ORIGIN = 'https://europe-west1-fb-hub-ed9de.cloudfunctions.net';
const APP_BASE = '/fenerbahce-fan-hub/';
const APP_VERSION = JSON.parse(
  readFileSync(new URL('./package.json', import.meta.url), 'utf8')
).version;

const normalizeBaseUrl = (value = '') => value.replace(/\/+$/g, '');
const escapeRegex = (value = '') => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Lets the browser fetch the site font and greet the data servers before the script runs. */
const speedUpFirstLoad = (backendOrigin, databaseUrl) => ({
  name: 'speed-up-first-load',
  apply: 'build',
  transformIndexHtml: {
    order: 'post',
    handler: (_html, { bundle }) => [
      ...Object.keys(bundle ?? {})
        .filter((file) => /outfit-latin(-ext)?-.*\.woff2$/.test(file))
        .map((file) => ({ rel: 'preload', as: 'font', type: 'font/woff2', crossorigin: '', href: APP_BASE + file })),
      ...[backendOrigin, databaseUrl]
        .filter(Boolean)
        .map((href) => ({ rel: 'preconnect', crossorigin: '', href })),
    ].map((attrs) => ({ tag: 'link', attrs, injectTo: 'head' })),
  },
});

/** Libraries change far less often than the site, so a release does not make fans fetch them again. */
const splitLibraries = (id) => {
  if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
  if (/node_modules\/(@firebase\/(app|auth|component|database|logger|util)|firebase\/(app|auth|database)|idb)\//.test(id)) return 'firebase';
  return undefined;
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendOrigin = normalizeBaseUrl(env.VITE_BACKEND_ORIGIN || DEFAULT_BACKEND_ORIGIN);
  const backendPattern = escapeRegex(backendOrigin);

  return {
    plugins: [
      react(),
      speedUpFirstLoad(backendOrigin, env.VITE_FIREBASE_DATABASE_URL),
      VitePWA({
        registerType: 'autoUpdate',
        devOptions: {
          enabled: true
        },
        includeAssets: ['pwa-192.png', 'icons/fenerbahce.png', 'icons/fenerbahce-120.png'],
        // The system fetches these once, when the app is installed.
        includeManifestIcons: false,
        manifest: {
          name: 'Fenerbahçe Fan Hub',
          short_name: 'FB Hub',
          description: 'Fenerbahçe taraftarı için maç, kadro ve formasyon merkezi',
          theme_color: '#040919',
          background_color: '#040919',
          display: 'standalone',
          scope: APP_BASE,
          start_url: APP_BASE,
          lang: 'tr',
          icons: [
            {
              src: 'pwa-192.png',
              sizes: '192x192',
              type: 'image/png'
            },
            {
              src: 'pwa-512.png',
              sizes: '512x512',
              type: 'image/png'
            },
            {
              src: 'pwa-maskable.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable any'
            }
          ]
        },
        workbox: {
          importScripts: [`${APP_BASE}firebase-messaging-sw.js`],
          // Everything the site needs to open offline, and nothing a fan may never see.
          globPatterns: ['**/*.{js,css,html,woff2}'],
          globIgnores: [
            '**/firebase-messaging-sw.js',
            '**/firebase-messaging-sw-template.js',
            '**/AdminPanel-*.js',
            '**/*Composer-*.js'
          ],
          runtimeCaching: [
            {
              // The match, squad and fixtures are kept by src/utils/savedData.ts, which also knows their age.
              urlPattern: new RegExp(`${backendPattern}/api/uefa-journey`),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'fb-api-cache',
                networkTimeoutSeconds: 10,
                expiration: {
                  maxEntries: 30,
                  maxAgeSeconds: 60 * 5
                },
                cacheableResponse: {
                  statuses: [0, 200]
                }
              }
            },
            {
              urlPattern: new RegExp(`^(${backendPattern}/api/(player|team)-image/\\d+|https://a\\.espncdn\\.com/(combiner/i|i/teamlogos/))`),
              handler: 'CacheFirst',
              options: {
                cacheName: 'fb-images',
                // Readable answers only: browsers count an opaque one as several megabytes.
                fetchOptions: { mode: 'cors', credentials: 'omit' },
                expiration: {
                  maxEntries: 250,
                  maxAgeSeconds: 60 * 60 * 24 * 14,
                  purgeOnQuotaError: true
                },
                cacheableResponse: {
                  statuses: [200]
                }
              }
            },
            {
              // Still backdrops for the fans who use them.
              urlPattern: new RegExp(`${APP_BASE}(assets|icons)/.*\\.(png|jpg|webp)$`),
              handler: 'CacheFirst',
              options: {
                cacheName: 'fb-site-images',
                expiration: { maxEntries: 12, purgeOnQuotaError: true },
                cacheableResponse: { statuses: [200] }
              }
            }
          ]
        }
      })
    ],
    build: {
      // Few fans see these digits, so the page does not wait for them inside the stylesheet.
      assetsInlineLimit: (file) => (file.includes('barlow-condensed') ? false : undefined),
      rollupOptions: { output: { manualChunks: splitLibraries } }
    },
    define: {
      __APP_VERSION__: JSON.stringify(APP_VERSION)
    },
    base: APP_BASE
  };
});
