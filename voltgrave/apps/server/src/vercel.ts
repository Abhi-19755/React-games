import { exportServer } from './app';

/** Entry point for Vercel. `npm run build:vercel` bundles this into api/server.mjs. */
export default await exportServer();
