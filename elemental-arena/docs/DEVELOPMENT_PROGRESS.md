# Development progress

Last updated 30 December 2026.

## Where it stands

| Phase of the brief | State |
|---|---|
| 1. First playable duel | Done |
| 2. Five warriors, reactions, combat depth | Done |
| 3. Five arenas, modes against the computer, menus, settings, sound | Done |
| 4. Online | One against one done: rooms by code, quick match, prediction, lag compensation, coming back after a drop. Teams and free for all online are not built |
| 5. Accounts, database, ranked | Not started |
| 6 to 8. Tuning on real machines, deployment, launch | Launcher, container files and CI are written. Nothing is deployed |

## Test results

| Check | Result |
|---|---|
| Types, lint | Clean |
| `pnpm test` | 169 of 169 passed |
| `pnpm test:e2e` | Menus, a whole duel with rematch and defeat, every ability of all five warriors in the five arenas, the other modes, saved settings, online with a reload: each passed |
| Built game run from a clean folder without installing | Serves the game and answers |

The last complete browser run passed five of six parts. The sixth, online, showed that a dropped player's stage was rebuilt on every return. That was fixed and the online part then passed on its own. The other five were not run again after that fix.

## Measured

- One tick of a duel: about 6 microseconds on the build machine.
- Arenas: 116 to 172 draw calls, 231,000 to 650,000 triangles, before later haze changes.
- The computer against itself, advanced level: Agni 57%, Varuna 45%, Prithvi 50%, Vayu 55%, Vidyut 43% of matches won. A round has about 29 s of fighting.
- Frame rate on a real graphics card: **not measured**.
- Online: see MULTIPLAYER.md.

## Next

1. Play it on a real graphics card, read the frame rate, adjust the quality levels.
2. Listen to the sound and set the levels.
3. Play online between two computers.
4. Team battle online, then accounts and a database, then ranked.

Known problems and everything not built: KNOWN_ISSUES.md. Files changed: all of them are new; nothing outside this folder was touched.
