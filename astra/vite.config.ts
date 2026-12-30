import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  // Relative URLs let the same build run at a domain root or in a subfolder.
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 4000 },
  server: { host: true, port: 5180 },
  // Some tests play minutes of combat. A busy PC needs longer than the default five seconds.
  test: { testTimeout: 60000 },
});
