# Testing

| Command | What it does |
|---|---|
| `pnpm typecheck`, `pnpm lint` | Types and rules |
| `pnpm test` | The fight, every ability, matches, rooms, the lobby, and real sockets with added delay |
| `pnpm test:e2e` | Plays the built game in Chrome or Edge. Run `pnpm build` first |
| `pnpm balance` | The computer against itself, every pairing |

The browser test draws in software by default and takes about half an hour. `GPU=1` uses the graphics card and should be far quicker. `ONLY=online` runs one part. `SHOTS=folder` keeps pictures.

To see an ending without waiting for a whole match, the browser test lowers health before the last blow of a round. The blow itself is a real one.

By hand, still to do: listen to the sound, use a gamepad, try Firefox and Safari, play online from two computers, and read the frame rate on real graphics cards (Settings, Accessibility).
