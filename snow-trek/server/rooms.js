// Online rooms over WebSocket.
import { WebSocketServer } from 'ws';
import { Room } from '../src/shared/room.js';
export function attachRooms(httpServer) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 }), rooms = new Map(); let next = 1;
  httpServer.on('upgrade', (req, sock, head) => { if (new URL(req.url, 'http://x').pathname === '/ws') wss.handleUpgrade(req, sock, head, (ws) => wss.emit('connection', ws)); });
  wss.on('connection', (ws) => {
    const id = `p${next++}`; let room = null, budget = 90; const refill = setInterval(() => { budget = 90; }, 1000); const send = (m) => ws.readyState === 1 && ws.bufferedAmount < 1e6 && ws.send(JSON.stringify(m));
    ws.on('message', (raw) => {
      if (budget-- < 0) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
      if (m.t === 'create' && !room) { let code; do code = Array.from({ length: 4 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ'[Math.floor(Math.random() * 24)]).join(''); while (rooms.has(code)); room = new Room(code); rooms.set(code, room); room.join(id, m.name, send); }
      else if (m.t === 'join' && !room) { const r = rooms.get(String(m.code || '').toUpperCase()); if (!r) send({ t: 'no', why: 'No room has that code.' }); else if (r.join(id, m.name, send)) room = r; }
      else if (m.t === 'ready') room?.ready(id); else room?.message(id, m);
    });
    ws.on('error', () => {}); ws.on('close', () => { clearInterval(refill); room?.leave(id); if (room && !room.people.size) rooms.delete(room.code); });
  });
  return rooms;
}
