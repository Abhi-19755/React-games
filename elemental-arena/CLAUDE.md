# Working on Elemental Arena

Read docs/DEVELOPMENT_PROGRESS.md first for where things stand.

## Rules

- `packages/simulation` knows nothing about React, Three.js, the DOM or the clock. It uses no `Math.random`; chance comes from the seed in the world.
- Every number that decides a fight is in `packages/game-config`. Do not put one in a component.
- The world is plain data. Anything that cannot survive `JSON.stringify` does not belong in it.
- The picture reads the world and the events. It never writes to them.
- The server trusts nothing but button presses. A new message needs a strict schema in `packages/protocol`.
- No button without an action. Something unfinished is left out or said to be unavailable.

## After a change

| Changed | Run |
|---|---|
| Move timings or blows (`moves.ts`, `tools/forge/fighters/blows.ts`) | `pnpm forge clips`, which bakes new limb paths into `strikePaths.json`. Hits follow those paths |
| A warrior's body or clothes | `pnpm forge agni` (about 90 s each) |
| Damage or timing | `pnpm balance`, which plays the computer against itself |
| Anything | `pnpm check` |
| Screens, controls, online | `pnpm build && pnpm test:e2e` |

`apps/client/lab/` has two pages for looking at one warrior or one arena alone, with `pnpm dev`.

Adding `?test` to the address exposes `window.ea` for the browser tests. It cannot change an online fight: the server owns that.
