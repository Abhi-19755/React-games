# Assets and credits

| In the game | Source | Author | Licence |
|---|---|---|---|
| Body shape under all five warriors | [MakeHuman](https://github.com/makehumancommunity/makehuman) | MakeHuman community | CC0 1.0 |
| Some kung fu movements | `Game-repos/KungFuAthleteBot` | Zhongxiang Lei and others | MIT, see below |
| Walk, run, sprint and fall | Universal Animation Library, from `Game-repos/ecctrl` | Quaternius | CC0 1.0 |
| Rock and soil surfaces | Rock023 and Ground037, from the demo in `Game-repos/Terrain3D` | ambientCG | CC0 1.0 |
| Cinzel, EB Garamond, Tiro Devanagari Sanskrit | Fontsource | Their designers | SIL OFL 1.1 |
| Clothes, hair, armour, all other movements, buildings, plants, effects, icons, music, sounds | Made by the code here. The generator and several shaders began in your own game ASTRA | This project | This project |

No model, texture or sound was bought or downloaded from an asset store. There is no recorded sound: all of it is synthesised while playing.

## Check before selling

KungFuAthleteBot's licence file is MIT, copyright (c) 2026 Zhongxiang Lei. Its README also asks users to review the licences of third-party work it depends on, does not name them, and says the movements were recovered from training videos. Ask its authors before selling a game that uses them. The MIT text:

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:
>
> The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.
>
> THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

## The folders in Game-repos

| Used | How |
|---|---|
| ecctrl | Its CC0 animation library |
| KungFuAthleteBot | Captured movements |
| Terrain3D | Two CC0 ground surfaces |
| drei, react-postprocessing, react-three-rapier, zustand | As their published npm packages (from react-three-rapier, the Rapier engine it wraps) |

| Not used | Why |
|---|---|
| COMBAT, map-anything, ProtoMotions, NOCA | Research code that does not produce anything a browser game can load |
| Hunyuan3D-2 | Needs an NVIDIA graphics card, and its licence leaves out the EU, the UK and South Korea |
| PrivateAssets, humanoit | MetaHuman data, whose licence does not clearly allow this use |
| JoltPhysics, Effekseer | Other engines for jobs Rapier and the effects here already do |
| polyhavenassets, game-assets, mcp-for-blender, openscad | Tools that fetch or make assets elsewhere. The asset sites could not be reached from where this was built |
| ProceduralTerrains, awesome-gamedev-agent-skills | Read for reference only |
