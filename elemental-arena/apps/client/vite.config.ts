import tailwind from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const pkg = (p: string) => fileURLToPath(new URL(`../../packages/${p}/src/index.ts`, import.meta.url));
export default defineConfig({
  base: './', plugins: [react(), tailwind()],
  resolve: { alias: { '@ea/shared': pkg('shared'), '@ea/config': pkg('game-config'), '@ea/simulation': pkg('simulation'), '@ea/protocol': pkg('protocol') }, dedupe: ['three', 'react', 'react-dom'] },
  server: { port: 5190, proxy: { '/socket.io': { target: 'http://localhost:2570', ws: true }, '/api': 'http://localhost:2570' } },
  build: { chunkSizeWarningLimit: 3000, rollupOptions: { output: { manualChunks: (id: string) => (id.includes('rapier') ? 'physics' : /node_modules.*(three|@react-three|postprocessing|n8ao)/.test(id) ? 'engine' : undefined) } } },
});
