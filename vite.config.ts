import { defineConfig, type Plugin } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SHOWCASE = resolve(ROOT, 'showcase');

/** Nur im Dev-Server: Präsentationsbilder direkt nach ./showcase schreiben (POST /__showcase-save) */
function showcaseSave(): Plugin {
  return {
    name: 'showcase-save',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__showcase-save', (req, res) => {
        if (req.method !== 'POST') { res.statusCode = 405; res.end(); return; }
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
          try {
            const { path, data, text } = JSON.parse(Buffer.concat(chunks).toString()) as { path: string; data?: string; text?: string };
            const out = resolve(SHOWCASE, path);
            if (!out.startsWith(SHOWCASE + '/')) throw new Error('Pfad außerhalb von showcase/');
            mkdirSync(dirname(out), { recursive: true });
            if (text !== undefined) writeFileSync(out, text);
            else writeFileSync(out, Buffer.from((data ?? '').split(',')[1] ?? '', 'base64'));
            res.end('ok');
          } catch (e) {
            res.statusCode = 400;
            res.end(String(e));
          }
        });
      });
    },
  };
}

export default defineConfig({
  // Relative Pfade: läuft unter https://<name>.github.io/<repo>/ ebenso wie lokal
  base: './',
  server: { port: 5183, open: false },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (id.endsWith('/src/config/siteData.ts')) return 'wg-site';
        },
      },
    },
  },
  plugins: [showcaseSave()],
});
