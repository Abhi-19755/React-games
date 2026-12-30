# ASTRA – Ancient Fighting Realm

A third-person mythological fighting game built with React, Three.js and Rapier.

## Run it

Run these from this folder.

**Without installing anything** (needs Node.js 22.12 or newer):

```bash
node play.mjs            # then open http://127.0.0.1:5180
```

**For development:**

```bash
npm install
npm run dev              # then open http://localhost:5180
```

| Command | What it does |
| --- | --- |
| `npm run check` | Type check, tests and production build |
| `npm test` | Tests only |
| `npm run build` | Rebuilds `dist`, which the launcher serves |
| `npm run forge` | Regenerates models, clips and weapon paths. Takes several minutes |

## Controls

All keys can be changed in Settings.

| Action | Keyboard and mouse | Gamepad (Xbox names) |
| --- | --- | --- |
| Move, look | WASD, mouse | Left stick, right stick |
| Light attack | Left click | X or RB |
| Heavy attack, hold to charge | J or middle click | Y or RT |
| Block, or aim the bow. Press just before a hit to parry | Right click | LB |
| Sprint | Shift | Left stick click |
| Dodge, roll, jump | Space, Ctrl or X, H | A, B, D-pad up |
| Target lock | Tab | Right stick click |
| Offensive powers, ultimate | 1 to 4, 5 | LT with X, Y, B, A; LT with RB |
| Defensive powers | Q E R F C | LT with D-pad up, right, down, left; LT with right stick click |
| Switch weapon | V | View |
| Pause | P or Esc | Menu |
| Performance numbers | F3 | |

Powers open as you level up. Training mode has all of them open.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/main.tsx`, `src/App.tsx` | Where React starts, and which screen is showing |
| `src/ui` | Menus, HUD, settings |
| `src/core`, `src/combat`, `src/abilities`, `src/enemies` | The game itself |
| `src/world`, `src/realms`, `src/effects`, `src/shaders` | What you see |
| `src/data` | Numbers to tune: moves, powers, enemies, levels |
| `public/models` | Characters and animations |
| `tools/forge` | The code that generates `public/models` |
