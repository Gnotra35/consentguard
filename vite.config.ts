import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { crx, type ManifestV3Export } from '@crxjs/vite-plugin';
import baseManifest from './manifest.json';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const oauthClientId = env.VITE_GOOGLE_OAUTH_CLIENT_ID?.trim();

  const manifest: ManifestV3Export = {
    ...baseManifest,
    ...(oauthClientId
      ? {
          oauth2: {
            client_id: oauthClientId,
            scopes: ['openid', 'email', 'profile'],
          },
        }
      : {}),
  };

  return {
    plugins: [react(), crx({ manifest })],
    build: {
      outDir: 'dist',
      sourcemap: true,
    },
    resolve: {
      alias: {
        '@': '/src',
      },
    },
  };
});
