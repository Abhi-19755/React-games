// Loopback-only launcher for the included production build. No npm install needed.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('./apps/client/dist/', import.meta.url));
const mime = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.glb': 'model/gltf-binary',
};
const server = createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = resolve(root, path === '/' ? 'index.html' : '.' + path);
    if (!file.startsWith(resolve(root) + sep) || !Object.hasOwn(mime, extname(file))) throw Error();
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': mime[extname(file)], 'X-Content-Type-Options': 'nosniff' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Missing asset');
  }
});
server.listen(5173, '127.0.0.1', () =>
  console.log('Open http://127.0.0.1:5173/ to play. Ctrl+C stops the server.'),
);
