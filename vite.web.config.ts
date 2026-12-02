import { defineConfig, loadEnv, mergeConfig } from 'vite';
import { nimiWebViteConfig } from '@nimiplatform/app-tools/web';
import base from './vite.config.ts';
export default defineConfig(({ command, mode }) =>
  mergeConfig(
    mergeConfig(base, {
      cacheDir: 'node_modules/.vite-vane-web',
      plugins: [
        {
          name: 'vane-web-entry',
          transformIndexHtml: {
            order: 'pre',
            handler: (html: string) =>
              html.replace('/src/main.tsx', '/src/main.web.tsx'),
          },
        },
      ],
      build: { outDir: 'dist-web' },
    }),
    nimiWebViteConfig({
      root: import.meta.dirname,
      credentialMode: 'same-origin-cookie',
      env: { ...loadEnv(mode, import.meta.dirname, ''), ...process.env },
      serve: command === 'serve',
      release: mode === 'web-release',
    }),
  ),
);
