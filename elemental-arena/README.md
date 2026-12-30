# Elemental Arena: War of the Five

A 3D martial arts game for the browser. Five warriors, five elements, five arenas. Play against the computer, or one against one over a network.

![A duel in the temple](docs/pictures/temple.jpg)

## Play

Double-click `Play.cmd`, or run `node play.mjs`. It needs Node 22 or later and nothing else: the built game is included. Your browser opens at http://localhost:2570.

`node play.mjs --lan` also lets people on the same network join. It prints the address to give them. Windows may ask whether Node may use the network.

| Do | Keys | Pad |
|---|---|---|
| Move, sprint, jump, dodge | WASD, Shift, Space, Ctrl | see Settings, Controls |
| Light attack, heavy attack (hold to charge) | Left mouse, F | |
| Block. Pressed just before a blow lands, it parries | Right mouse | |
| Four abilities, ultimate | Q E R C, X | |
| Target lock, pause | Middle mouse, Esc | |

Every key can be changed in Settings. The full list of moves is in the pause menu.

## What is in it

- Agni (fire), Varuna (water), Prithvi (earth), Vayu (wind), Vidyut (lightning). Each has a passive, four abilities, an ultimate and their own blows.
- Eight reactions between elements, such as fire meeting water and turning to steam.
- Temple, monastery, volcano, sky islands and forest, with their own hazards and things that break.
- Duel, five trials, survival, team battle, eight-fighter free for all, training.
- Online duels by room code or quick match, on a server that decides everything.

Accounts, ranked play, a database, and online teams or free for all are **not built**. See [docs/KNOWN_ISSUES.md](docs/KNOWN_ISSUES.md).

## Change it

```
pnpm install
pnpm dev          # the client, http://localhost:5190
pnpm dev:server   # the game server, for online play
pnpm check        # types, lint, tests, build
pnpm test:e2e     # plays the built game in a real browser
```

Start with [CLAUDE.md](CLAUDE.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
