// Dev server for the perf harness. Serves /perf.html, which mounts src/perf/main.tsx.
// Not part of `vite build`: the app's index.html never imports src/perf.
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLIENT = path.resolve(HERE, '..');

const PAGE =
  '<!doctype html><html><head><meta charset="utf-8"><title>perf</title>' +
  '<style>html,body,#root{margin:0;height:100%;background:#0a0a0a}</style></head>' +
  '<body><div id="root"></div><script type="module" src="/src/perf/main.tsx"></script></body></html>';

function perfPage(): Plugin {
  return {
    name: 'perf-page',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url || !req.url.startsWith('/perf.html')) return next();
        res.setHeader('Content-Type', 'text/html');
        res.end(await server.transformIndexHtml(req.url, PAGE));
      });
    },
  };
}

export default defineConfig({
  root: CLIENT,
  plugins: [react(), tailwindcss(), perfPage()],
  resolve: { alias: { '@': path.join(CLIENT, 'src') } },
  optimizeDeps: { include: ['@thearchitect/shared'] },
  cacheDir: path.join(CLIENT, 'node_modules/.vite-perf'),
  server: { port: 3077, strictPort: true, fs: { allow: [path.resolve(CLIENT, '../..')] } },
});
