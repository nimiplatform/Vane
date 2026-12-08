import { readFileSync } from 'node:fs';
import { defineConfig, mergeConfig } from 'vite';
import { parseAppManifestV2, projectShellBootstrapFromManifest } from '@nimiplatform/app-tools/vite';
import { baseViteConfig } from './vite.config.ts';
import { mobileAccess } from './capacitor.config.ts';

const manifest = parseAppManifestV2(
  readFileSync(new URL('./nimi.app.yaml', import.meta.url), 'utf8'),
);
const mobileBootstrap = projectShellBootstrapFromManifest(manifest, { carrier: 'mobile' });

export default defineConfig(mergeConfig(baseViteConfig, {
  cacheDir: '.nimi/local/vite-mobile',
  plugins: [{ name: 'vane-mobile-entry', transformIndexHtml: { order: 'pre', handler: (html: string) => html.replace('/src/main.tsx', '/src/main.mobile.tsx') } }],
  define: {
    __NIMI_APP_MOBILE_CONFIG__: JSON.stringify(mobileAccess),
    __NIMI_APP_SHELL_BOOTSTRAP__: JSON.stringify(mobileBootstrap),
  },
  build: { outDir: 'dist-mobile' },
}));
