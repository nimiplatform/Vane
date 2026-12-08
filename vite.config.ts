import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig, type UserConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { parseAppManifestV2, projectShellBootstrapFromManifest } from '@nimiplatform/app-tools/vite';

const manifest = parseAppManifestV2(
  readFileSync(new URL('./nimi.app.yaml', import.meta.url), 'utf8'),
);
const desktopBootstrap = projectShellBootstrapFromManifest(manifest, { carrier: 'native' });

export const baseViteConfig: UserConfig = {
  base: './',
  cacheDir: '.vite',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react/jsx-dev-runtime'],
  },
};

export default defineConfig(
  mergeConfig(baseViteConfig, {
    define: {
      __NIMI_APP_SHELL_BOOTSTRAP__: JSON.stringify(desktopBootstrap),
    },
  }),
);
