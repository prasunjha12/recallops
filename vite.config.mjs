import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig(({ command }) => {
  if (command !== 'serve') throw new Error('Fixture preview is local only. Use npm run build for Forge.');
  return {
    publicDir: false,
    envDir: false,
    resolve: {
      alias: {
        '@forge/react': fileURLToPath(new URL('./tools/base/ui-kit.jsx', import.meta.url)),
        '@forge/bridge': fileURLToPath(new URL('./tools/base/bridge.mjs', import.meta.url))
      }
    },
    server: {
      host: '127.0.0.1', port: 4173, strictPort: true,
      headers: {
        'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:4173; object-src 'none'; form-action 'none'; base-uri 'none'"
      }
    }
  };
});
