# Architecture

```
apps/client          React, Three.js. Draws the world, plays sound, reads input
apps/server          Fastify, Socket.IO. Rooms, and the one true copy of each online fight
packages/simulation  The fight. World in, inputs in, next world and events out
packages/game-config Every combat number, warrior, arena and difficulty
packages/protocol    Messages between client and server, with their checks
packages/shared      Small maths and the seeded generator
tools/forge          Builds the warriors and their animations
tools/balance        Plays the computer against itself
```

`stepWorld(world, inputs)` moves everything on by one sixtieth of a second and returns what happened. The same world and inputs always give the same result, so one function serves offline play, the server, client prediction and the tests.

**A frame.** `FightScene` asks the `Session` to advance. `LocalSession` steps the world here; `OnlineSession` predicts it. After each step, events go to effects, sound and the interface. Fighters are drawn between the last two steps, so motion is smooth at any frame rate.

**React** handles menus and mounts the stage. Bars, cooldowns and numbers are written straight to the page each frame, without a React render.

**Hits** are not boxes. The forge records where each striking limb goes during its animation, and the simulation sweeps that path against the opponent. What looks like a hit is one.

**Rapier** is used only for rubble and splinters, on the client, in a chunk loaded after the first screen. The fight itself uses simple exact shapes, because a server needs it to be cheap and repeatable.
