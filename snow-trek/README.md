# Snow Trek

Four survivors against four monsters on a 12 to 16 km mountain map. Browser game: React, three.js, WebSocket.

## Run
```
npm install
npm run host
```
Open http://localhost:3000. The window also prints an address for friends on the same Wi-Fi. While editing, use `npm run dev` (http://localhost:5173); online rooms work there too. Needs Node 20.19 or newer. Tests: `npm test`.

## Rules
- **Survivors** find radio beacons, repair 3 of 5, then reach the helicopter. Two must escape. They need warmth (fires, huts, tea) and food.
- **Monsters** stop them. Knocked-down survivors can be helped up for 75 seconds.
- The map and compass work only while the signal holds, about 10 seconds a minute. Beacons are not marked until someone finds them.

## Files
- `src/shared/rules.js`: every number: speeds, damage, cold, items, loot
- `src/shared/map.js`: the world from (size, seed)
- `src/shared/match.js`: the match and computer players; `room.js`: lobby
- `server/`: online rooms and web server
- `src/world/`: terrain, forest, places, characters, weather
- `src/game/`: player control, network, sound; `src/ui/`: menus, HUD, map, challenges
- `models-hunyuan3d/Snow_Trek_Characters.ipynb`: makes the 8 characters on a free Colab GPU
