# Deployment

**Nothing has been put online.** This is how it would be done.

One process serves the game and runs the fights:

```
pnpm install && pnpm build
HOST=0.0.0.0 PORT=2570 node apps/server/dist/server.mjs
```

or `docker compose -f infrastructure/docker-compose.yml up --build`. The container files have been written but not run.

Put it behind something that provides HTTPS and passes WebSocket connections on, keeping the `Host` header. The server compares it with the page's origin. If the client is hosted elsewhere, list that site in `ORIGINS` and build the client with `VITE_SERVER_URL`. Behind a proxy every player shares one address, so the limit of 12 connections per address (`maxPerAddress` in `app.ts`) needs raising.

`/api/health` answers with uptime, players, rooms and time per step. Run one process: rooms are not shared between processes. Settings are listed in `.env.example`. There are no secrets.
