// Serves the built game and its online rooms: npm run host
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { fileURLToPath } from 'node:url';
import { attachRooms } from './rooms.js';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../dist'), port = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; } const f = path.join(root, p === '/' ? 'index.html' : p);
  if (!f.startsWith(root + path.sep)) { res.writeHead(403).end(); return; } fs.readFile(f, (e, d) => { if (e) { res.writeHead(404).end('Not found'); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(d); });
});
attachRooms(server);
server.listen(port, () => { console.log(`\nSnow Trek is running.\n  On this computer:  http://localhost:${port}`); for (const list of Object.values(os.networkInterfaces())) for (const n of list) if (n.family === 'IPv4' && !n.internal) console.log(`  Friends on the same Wi-Fi:  http://${n.address}:${port}`); });
