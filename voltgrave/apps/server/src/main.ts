import { startServer } from './app';

const port = Number(process.env.PORT ?? 2567), { servesClient } = await startServer(port);
console.log(`Voltgrave server on port ${port}. ${servesClient ? `Open http://localhost:${port} to play.` : 'No built client found: only online matches are served here.'}`);
