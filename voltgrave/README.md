# Voltgrave

A browser-based 3D superhero fighting game with an original cast, built with React, Three.js and Rapier.

**Status: Phase 6 of 6.** Single player and online 1v1, three arenas, original music and sound, and keyboard, gamepad or touch controls. Ready to deploy to Vercel.

| Mode | What it is |
| --- | --- |
| Story | Five chapters per fighter, best of three rounds, ending with the final boss. Finishing any story unlocks Voltgrave |
| Survival | Endless waves. You recover 35% health between them, and every fifth wave is a boss |
| Bosses | Four bosses that change behaviour at half health |
| Online | One against one with a stranger or a friend, best of three. Needs the game server |
| Training | A sparring partner that stands, guards or attacks |

Story, survival and bosses have Easy, Normal and Hard. Progress is saved in the browser.

## Run it

Needs [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm run dev        # then open http://localhost:5173
```

That is enough for single player. For online play, start the server in a second terminal:

```bash
npm run dev:server
```

### Play against a friend on the same network

```bash
npm run play       # builds everything, then serves game and matches on port 2567
```

Both of you open `http://YOUR-COMPUTER-IP:2567`. One creates a private room and reads out the code, the other types it in. To try it alone, use two different browsers, or one normal window and one private window.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development client with hot reload |
| `npm run dev:server` | Development game server, on port 2567 |
| `npm run play` | Build and serve the whole game from one process |
| `npm run check` | Type check, all tests, then both production builds |
| `npm test` | Tests only |
| `npm run build` | Production build into `apps/client/dist` |
| `npm run preview` | Serve that build locally |
| `npm run forge` | Rebuild all fighter models (about two minutes) |
| `npm run forge -- kiln` | Rebuild one fighter |

## Controls

| Action | Keyboard | Gamepad |
| --- | --- | --- |
| Move. Forward is always towards the opponent | W A S D or arrows | Left stick or D-pad |
| Sprint, and make attacks heavy | Shift | LT |
| Punch / kick | J / K | X / Y |
| Block. Tapped just before a hit, it parries | L | LB |
| Dodge with a direction. Otherwise jump | Space | A |
| Low kick. With a direction: roll. Sprinting: slide. In the air: dive kick | C | B |
| Throw. Goes through a block | F | RB |
| Special / ultimate | U / I | RT / click a stick |
| Camera | Drag, or Q and E, and the wheel | Right stick |
| Pause | Esc | Start |

On a touchscreen, a stick and buttons appear. Push the stick past its rim to sprint. Gamepad names are for Xbox-style pads; other pads use the buttons in the same positions.

**Combos:** J J J, J J K, J K K, K J and K K.

Quillon also links Wing Elbow into Comet Tail with
J J J K, K J K or J K J K.

Any strike that connects can be cancelled into U or I.
C or K at the end of a roll rises into a low kick.
## Where things go

| Path | Contents |
| --- | --- |
| `packages/shared` | Game rules: movement, physics, fighter and arena data. No browser code |
| `apps/client` | Rendering, camera, input, menus and networking |
| `apps/server` | Colyseus game server: matchmaking, rooms and the real match |
| `apps/client/public/models` | Fighter models, as `.glb` |
| `tools/fighter-forge` | Generates the fighter models from code |
| `docs/ARCHITECTURE.md` | How the parts fit together, and the plan for later phases |

### Adding or replacing a fighter

1. Put a `.glb` in `apps/client/public/models/`. It should face +Z, stand on the origin and be in metres.
2. Give it clips named `idle walk run jump fall land stepF stepB stepL stepR block dodgeF dodgeB dodgeL dodgeR hitA hitB hitHeavy launched down rise stunned roll p1 p2 p3 k1 k2 hp hk air low slide dive throw special ultimate`, all animated in place. Strike clips are stretched to the length of the move, so contact should fall at the same fraction as the move's `startup`.
3. Put this in the custom properties (glTF `extras`) of a node named `Armature`. List every clip. `speed` is the ground speed in m/s that a walking or running clip was animated at, and 0 for the rest:
   ```json
   { "clips": { "idle": { "loop": true, "speed": 0 }, "walk": { "loop": true, "speed": 2.3 }, "run": { "loop": true, "speed": 6 },
                "jump": { "loop": false, "speed": 0 }, "fall": { "loop": true, "speed": 0 }, "land": { "loop": false, "speed": 0 }, "...": {} } }
   ```
4. Add an entry in `packages/shared/src/fighters.ts`, its moves in `moves.ts`, and the new id to `FighterId` in `types.ts` and to `FIGHTER_ORDER`.

### Story, bosses and AI

Chapters, dialogue, bosses and survival growth are in `packages/shared/src/campaign.ts`. Difficulty and each fighter's habits are the `SKILL` and `TEMPER` tables in `EnemyAI.ts`. The tests make the AIs fight each other, so a change that breaks the balance fails `npm test`.

### Arenas, music and sound

An arena is its collision data in `packages/shared/src/arenas.ts` plus a scene in `apps/client/src/arena`. Music is written as note patterns in `apps/client/src/audio/score.ts`, and every sound effect is in `Synth.ts`. Nothing is sampled, so there are no audio files. To check levels after a change, run `npm run dev` and open `http://localhost:5173/lab/audio.html`, then read `report` in the console.

### Tuning combat

Every damage, timing, reach and knockback value is in `packages/shared/src/moves.ts`. Damage and knockback take effect at once. After changing a move's timing, run `npm run forge` so the animation matches.

**Using Mixamo:** upload your own character to Mixamo, download the clips "In Place", combine and rename them in Blender, and export as `.glb`. Bones here use Mixamo's names, but Mixamo's rest pose differs, so clips downloaded for another character need retargeting first.

Textures baked into a `.glb` are not used yet: every material is replaced by the procedural shader in `fighters/surface.ts`.

To check a model, run `npm run dev` and open `http://localhost:5173/lab/?f=kiln&clip=run&yaw=90`, or `?f=kiln&yaw=70&moves=p1,k2,hp` for contact frames.

## Deploy

### Vercel (game and online play together)

1. Push this folder to GitHub.
2. In Vercel: Add New, Project, import the repository. If this folder is inside a larger repository, set **Root Directory** to it (for example `voltgrave`). `vercel.json` supplies everything else. No environment variables are needed.
3. Deploy, then open `https://YOUR-PROJECT.vercel.app/health`. It should show `"game":"voltgrave"`.

Share the production address, not the long per-deployment one, which asks visitors to sign in to Vercel.

`api/server.mjs` is the online server bundled into one file, and it is committed on purpose. After changing anything in `apps/server` or `packages/shared`, run `npm run build:vercel` and commit the result.

Limits: rooms live in one server copy's memory. With a few players that is fine; under load Vercel may start a second copy, and players on different copies cannot see each other. Vercel's free plan also closes each connection after 5 minutes. The game reconnects by itself, which works only if it reaches the same copy. For a busier game use a separate server, below. `regions` in `vercel.json` is `bom1` (Mumbai); change it to be near your players.

### A server that stays on

**Simplest: one host for everything.** The server also serves the built game, so a single Node.js host is a complete deployment. Any host that runs a Docker container and allows WebSockets will do. The `Dockerfile` is ready; it listens on `PORT`, or 2567.

**Frontend on Vercel, server elsewhere:**

1. Deploy the server from the `Dockerfile`. Opening `https://YOUR-SERVER/health` should show `"game":"voltgrave"`.
2. Import the repository into Vercel, keeping the root directory as it is.
3. In Vercel, set `VITE_SERVER_URL` to `https://YOUR-SERVER` and redeploy. It is read when the game is built, not when it runs.

Use `https` for both, because browsers block insecure connections from a secure page.

Run **one** server instance. Rooms live in memory, so two instances would not see each other's players without adding Redis. Restarting the server ends matches in progress. Deploy client and server together: they compare protocol versions and refuse to mix.

| Variable | Where | Purpose |
| --- | --- | --- |
| `PORT` | Server | Port to listen on. Default 2567 |
| `CLIENT_DIR` | Server | Folder of the built game, if not `apps/client/dist` |
| `VITE_SERVER_URL` | Client build | Address of the server, when it is on another host |
| `VITE_MODEL_URLS` | Client build | Optional JSON map of fighter id to model URL, for a CDN |

## Assets and licences

Fighters, arenas, signs, effects, music and sounds are original and generated by the code in this repository. Fonts are Barlow and Big Shoulders Display, both under the SIL Open Font License.