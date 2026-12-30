# ASTRA – Ancient Fighting Realm: development progress

Last updated 28 December 2026. This is a standalone project. It began inside the Voltgrave repo and no longer needs it.

## Current development phase

All ten phases have a playable implementation. The project is at the end of phase 10 (testing and optimisation). What is left needs a real graphics card, a real player, or real art; see Pending tasks.

| Phase | State |
| --- | --- |
| 1 Repository analysis | Done |
| 2 Characters, camera, controller | Done |
| 3 Combat and hit detection | Done |
| 4 Four weapons, 40 powers | Done |
| 5 Enemy AI and bosses | Done |
| 6 Realms, lighting, weather | Done |
| 7 Effects and shaders | Done |
| 8 UI, HUD, menus | Done |
| 9 Story, survival, bosses, training, upgrades, saving | Done |
| 10 Testing and optimisation | Automated checks done. Real-GPU profiling and balance by hand are open |

## Completed features

- **Fighters.** Four warriors, four enemy types and five bosses (13 skinned models, 32,000 to 46,000 triangles each), with clips for each weapon. Capes are simulated cloth.
- **Combat.** Fixed 60 Hz simulation. Weapons hit where the blade really sweeps: the blade path is baked from the same animation you see. Combos, charged heavies, block, parry, guard break, stagger, launch, dodge, roll, executions, status effects, target lock.
- **Powers.** Khadga, Gadha, Dhanush and Shula each have five offensive and five defensive powers. Each of the 40 has its own test.
- **Enemies.** Behaviour tree with attack turns, spacing, blocking and dodging. Five difficulties. Bosses change behaviour by phase.
- **Realms.** Forgotten Temple, Golden Kingdom, Heavenly Arena, Cursed Forest, Realm of Destruction. Chunked terrain, instanced scenery, day cycle, weather.
- **Modes.** Story, survival, single boss fights, training. Levels, essence, weapon and armour upgrades. Saved in the browser, with damaged saves repaired.
- **Interface.** Menus, HUD, settings, key rebinding, gamepad, pause when the mouse is released.
- **Audio.** Synthesised with WebAudio. There are no sound files.

## Architecture

```
input -> core/GameEngine (60 Hz, no Three.js, no DOM) -> state + typed events
                                                          |
                    core/GameStage reads it: characters, effects, camera, audio, ui
```

- `src/data` holds the numbers: moves, weapons, powers, enemies, levels.
- `src/abilities/<weapon>` holds what each power does.
- `src/data/assets.ts` is the only place that names model files.
- `tools/forge` generates the models, the clips and `src/data/weaponPaths.json`. **If you change an attack animation, run `npm run forge`**, or hits will no longer match the picture.

### Replacing a character with your own model

1. Rig it to the Mixamo skeleton (bones named `mixamorig…`), facing +Z, feet at the origin, metres.
2. Put the `.glb` in `public/models` and point its entry in `src/data/assets.ts` to it.
3. The existing clips will play on it. Very different body proportions will shift the hands; check in `http://localhost:5180/lab/`.

## Modified files

Changes made when ASTRA became its own project:

| Path | Change |
| --- | --- |
| `package.json`, `package-lock.json`, `tsconfig.json`, `.gitignore` | Standalone versions |
| `src/shared` | The maths and random-number helpers, copied from Voltgrave |
| `tools/forge` | The model generator, copied from Voltgrave without Voltgrave's own fighters |
| `play.mjs` | Launcher |
| Files that used `@voltgrave/...` | Imports now point inside this project. No game logic changed |

## Problems found and fixed in the last pass

- **Blank page on Windows.** `src/world/props.ts` and `src/world/Props.tsx` differ only in case, so Windows loaded the wrong one. The first is now `propLayout.ts`, and a test stops it happening again.
- Integrated graphics started on High. The first run now picks a preset from the graphics chip.
- Automatic resolution kept lowering the picture even when that did not help. It now gives the sharpness back.
- Each fight left 41 textures in graphics memory (bone data was never released) and two capes in the scene. Both are released now. Body parts also share one skeleton, so a boss fight uses 34 textures instead of 73.
- Deep red cloth turned black. The stock saturation and contrast effects pushed colours below zero; `PostEffects.tsx` now has one clamped grading step.
- The health bar overlapped the powers in windows narrower than 1000 px.

## Checks

Run on 28 December 2026 on Linux with Node:

| Check | Result |
| --- | --- |
| Type check, production build | Pass |
| Tests | 207 of 207 pass |
| Browser | Built game opened from the launcher and played to the first scene. Keys, mouse, pause, menus and all five realms checked in headless Chrome with no page errors |

Not checked: a real graphics card, Firefox, Safari, a physical gamepad, sound by ear, and a full story run by a human. An automated run plays the story from start to victory in the simulation.

## Performance measurements

Measured in headless Chrome with **software rendering**, so there is no meaningful frame rate to report.

| Measure | Value |
| --- | --- |
| Draw calls, shadows included | 215 to 290 |
| Triangles per frame | 0.41 to 0.91 million |
| Simulation per frame | 1.8 to 3.3 ms on a slow shared CPU |
| Four boss fights in a row | 268 geometries and 34 textures each time, no growth |
| Download | 6.3 MB script (2.3 MB compressed) and about 6 MB of models |

Press F3 in a fight to see live numbers on your machine.

## Pending tasks

- Measure frame rate on real hardware and tune the four quality presets.
- Balance damage and boss health from human play. The numbers are only proven winnable by a scripted player.
- Replace generated characters with sculpted ones if you want photographic realism.
- Split the script so the menu loads before the fight code.

## Known issues

- Characters are generated from mathematical shapes. They are detailed but stylised, not scanned or sculpted.
- The brief mentioned reference images, but none were attached. The look follows the written brief and the art already in Voltgrave's `apps/client/public/realm`, which ASTRA does not ship.
- Textures are computed when the game loads, so KTX2 compression does not apply.
- Browsers close the tab on Ctrl+W and a page cannot stop that. Roll is also on X.
- One black frame was seen once early on and never reproduced. Invalid pixels are now cleaned before bloom.
- gsap uses its own free licence, not an open-source one. See `CREDITS.md`.

## Next implementation steps

1. Play each realm on your PC with F3 open and note frame rate and anything that feels unfair.
2. Tune `src/data/enemies.ts` and the presets in `src/store/settingsStore.ts` from those notes.
3. Decide whether to commission or source sculpted characters, starting with the four warriors.
