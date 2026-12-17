# Architecture

## The main decision

Game rules live in `packages/shared` and never touch the DOM or Three.js. The browser and the Colyseus server run the **same classes**. Online, the server's copy is the real one.

```
keyboard ─► InputController ─► PlayerInput ─► ArenaSimulation (60 ticks/s) ─► FighterState
                                               ├ CharacterController            │
                                               └ PhysicsController (Rapier)     ▼
                                           Match interpolates ─► AnimationController, CameraController, ArenaManager
```

Data flows one way. Rendering reads `FighterState` and never writes to it.

## Modules

| Module | Location | Status |
| --- | --- | --- |
| CharacterController | `shared/src/CharacterController.ts` | Done: walk, run, jump, coyote time, jump buffering |
| PhysicsController | `shared/src/PhysicsController.ts` | Done: the only file that imports Rapier |
| AnimationController | `client/src/fighters/AnimationController.ts` | Done: blending, stride matched to distance |
| CameraController | `client/src/camera/CameraController.ts` | Done: menu, two-fighter and follow shots, wall avoidance |
| ArenaManager | `client/src/arena/ArenaManager.tsx` | Done: three arenas, two loaded on demand |
| GameStateManager | `client/src/game/GameStateManager.ts` | Done: menu, story, playing, paused, result, saved progress |
| Fighter | `shared/src/Fighter.ts` | Done: what a fighter may do now, and what a hit does to it |
| CombatSystem | `shared/src/CombatSystem.ts` | Done: hit detection, trades, projectiles |
| TrainingDummy | `shared/src/TrainingDummy.ts` | Done: stand, guard or repeat a pattern. Not the enemy AI |
| FxDirector, Effects | `client/src/effects` | Done: sparks, trails, numbers, slow motion, all driven by events |
| EnemyAI | `shared/src/EnemyAI.ts` | Done: three skill levels, four temperaments |
| MatchDirector | `shared/src/MatchDirector.ts` | Done: rounds, clock, winner, statistics |
| Campaign | `shared/src/campaign.ts` | Done: story, bosses, survival waves |
| Duel, Prediction, protocol | `shared/src` | Done: the networked match, rollback and wire format |
| DuelRoom | `server/src/DuelRoom.ts` | Done: lobby, authority, reconnection, forfeits |
| MatchmakingManager | `client/src/net/MatchmakingManager.ts` | Done: quick match, private rooms, rejoin |
| MultiplayerManager | `client/src/net/MultiplayerManager.ts` | Done: connection, inputs, predicted match |
| AudioManager, Synth, score | `client/src/audio` | Done: five themes, 31 effects, weather, all synthesised |
| InputController | `client/src/game/InputController.ts` | Done: keyboard, gamepad and touch as one set of actions |

## Combat

A move is data: startup, active and recovery ticks, hit shapes, damage, stun, push, lift, and the follow-ups it allows. `Fighter` is a state machine: free, attack, block, blockstun, dodge, roll, hit, launched, down, rise, stunned, ko.

Each tick: fighters step, physics steps, `CombatSystem` gathers every hit, then applies them together so simultaneous strikes trade fairly. What happened goes into `events`, which only the renderer reads.

| Rule | Value |
| --- | --- |
| Parry window | First 9 ticks of a block |
| Dodge | 26 ticks, untouchable on ticks 2 to 16 |
| Roll | 38 ticks, untouchable on ticks 3 to 24, open after that |
| Throw | Ignores blocking. Cannot catch anyone airborne or already reeling. Two at once cancel |
| Input buffer | 11 ticks |
| Combo damage | 9% less per hit, never below 35% |
| Guard break | Stunned for 80 ticks |
| Counter hit | 20% more damage, during the target's startup |

The forge reads the same move data to key its animations, so a fist reaches full extension on the first active tick.

## Enemy AI

The AI plays through `PlayerInput`, so it obeys every rule a person does. It never reads your buttons. It sees the fight `reaction` ticks late (28 on Easy, 15 on Normal, 9 on Hard) and its choices come from a seeded generator, so any fight can be replayed exactly.

**Skill** (per difficulty) sets reaction, defence, combo length and how often it punishes mistakes. **Temper** (per fighter) sets preferred distance, favourite plans and combos. Keep them separate: cancelling into a special helps Kiln and hurts Dolmen, so it belongs to temper.

Measured with AI against AI, 40 bouts per pairing on Hard: every match-up falls between 33% and 70%. People will not play like the AI, so treat these as a floor for fairness and not as proof of it.

## Online play

The browser sends button presses and nothing else. There is no message for health, damage, position or victory, so there is nothing to forge.

1. Each tick the browser numbers its input, sends it, and applies it at once to its own copy of the match.
2. The server applies **one input per player per tick**. Sending faster does not move anyone faster.
3. Every 3 ticks the server sends the whole match state with the last input number it used.
4. The browser replaces its copy with that state and replays the inputs the server has not seen yet. Any visible jump is faded out over a few frames.

Your own moves show immediately. Hits, blocks and knockouts show only when the server reports them, so you never see a hit that did not happen. The cost is that impact effects arrive one round trip late.

| Situation | What happens |
| --- | --- |
| Connection drops | The fight freezes for up to 20 seconds. The player is put back automatically, even after a page reload |
| Nobody returns in time, or someone quits | The other player wins by forfeit |
| Inputs stop arriving | The last input is held for 20 ticks, then released |
| Client and server versions differ | Joining is refused, with a message to reload |

`PROTOCOL` in `shared/src/protocol.ts` must go up whenever rules, moves or messages change.

## Rules worth keeping

- **Fixed ticks.** Simulate at 60 Hz and interpolate for display. Never move a fighter from `useFrame`.
- **Validate in the simulation.** `CharacterController` clamps input length and rejects NaN, because online that input comes from strangers.
- **One source for shapes.** Arena colliders are data in `shared/arenas.ts`, and the props are drawn from the same numbers.
- **No downward push on the ground.** Pressing a kinematic body into the floor makes Rapier's sweep stall at random. Ground snapping does that job.
- **Stairs are ramps.** They look like steps and collide as a slope.

## Fighter models

`tools/fighter-forge` describes each fighter as signed distance fields, then meshes, simplifies, skins to a 22-bone rig with Mixamo names, solves the clips with two-bone IK and writes a `.glb`. Surface detail (glaze, weave, stone) is drawn in a shader, so models ship without textures at 0.8 to 1.3 MB each, compressed with meshopt.

## Render order

`Match` (simulate, move camera) → `WetDeck` mirror pass at priority 0.5 → effect composer, or a plain render on Low, at priority 1.

## Phase plan

1. **Foundation.** Done.
2. **Combat.** Done.
3. **Single player.** Done.
4. **Multiplayer.** Done.
5. **Polish.** Done.
6. **Deployment.** Vercel for the client, a Node host for the server, production WebSockets.
