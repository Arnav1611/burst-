import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize, sep } from 'node:path';

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
};

/** Serves the browser version of the game. Unknown paths get the app, which does its own routing. */
export function serveStatic(root: string, req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405).end();
  let path: string;
  try {
    path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  } catch {
    return void res.writeHead(400).end();
  }
  let file = normalize(join(root, path));
  const inside = file === root || file.startsWith(root + sep);
  if (!inside || path.includes('\0')) return void res.writeHead(400).end();
  if (!existsSync(file) || !statSync(file).isFile()) {
    if (extname(path)) return void res.writeHead(404).end('Not found');
    file = join(root, 'index.html');
    if (!existsSync(file))
      return void res
        .writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
        .end('The Burst server is running. Run "npm run build:web" to serve the game here too.');
  }
  const hashed = path.startsWith('/_expo/') || path.startsWith('/assets/');
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'cache-control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
  });
  if (req.method === 'HEAD') return void res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}
