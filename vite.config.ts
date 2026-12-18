import { defineConfig, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

const ROOT = resolve(import.meta.dirname, 'library');
const TYPES: Record<string, string> = { '.json': 'application/json; charset=utf-8', '.flac': 'audio/flac', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.txt': 'text/plain; charset=utf-8' };

// Serve a pasta library/ (com suporte a Range, necessário para buscar posição no áudio).
function serve(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const path = resolve(join(ROOT, decodeURIComponent((req.url ?? '').split('?')[0])));
  if (!path.startsWith(ROOT + sep)) return next();
  let size: number;
  try { const s = statSync(path); if (!s.isFile()) return next(); size = s.size; } catch { res.statusCode = 404; return res.end('não encontrado'); }
  res.setHeader('Content-Type', TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream');
  res.setHeader('Accept-Ranges', 'bytes');
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
  const start = range?.[1] ? +range[1] : 0;
  const end = range?.[2] ? Math.min(+range[2], size - 1) : size - 1;
  if (range) { res.statusCode = 206; res.setHeader('Content-Range', `bytes ${start}-${end}/${size}`); }
  res.setHeader('Content-Length', end - start + 1);
  createReadStream(path, { start, end }).pipe(res);
}

const library: Plugin = {
  name: 'groovelab-library',
  configureServer: s => void s.middlewares.use('/library', serve),
  configurePreviewServer: s => void s.middlewares.use('/library', serve),
};

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/GrooveFunkWalkinBass/' : '/',
  plugins: [react(), library],
  server: { host: '127.0.0.1' },
  preview: { host: '127.0.0.1' },
});
