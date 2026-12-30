import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { attachRooms } from './server/rooms.js';
// online rooms also work while developing
const rooms = { name: 'rooms', configureServer(s) { if (s.httpServer) attachRooms(s.httpServer); } };
export default defineConfig({ base: './', plugins: [react(), rooms], server: { host: true }, worker: { format: 'es' }, build: { chunkSizeWarningLimit: 2000 } });
