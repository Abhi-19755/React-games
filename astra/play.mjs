// Plays the built game without installing anything: node play.mjs
// Serves dist to this computer only.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(fileURLToPath(new URL('./dist/', import.meta.url))), port = Number(process.env.PORT) || 5180;
const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.woff': 'font/woff', '.glb': 'model/gltf-binary' };
createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname), file = resolve(root, path === '/' ? 'index.html' : `.${path}`), type = mime[extname(file)];
    if (!file.startsWith(root + sep) || !type) throw new Error('Not served');
    const data = await readFile(file); res.writeHead(200, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' }); res.end(data);
  } catch { res.writeHead(404); res.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`ASTRA is ready. Open http://127.0.0.1:${port}/  (Ctrl+C stops it)`));
