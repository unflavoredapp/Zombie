# ForceFire native: handoff

State of 31 December 2026. Written for whoever works on this next. Folder overview and the files' own conventions: [README.md](README.md).

## 1. Where things stand

- **Installed and played: 3.9.0** (commit `612c458`). Modes: Team Deathmatch, Free-for-all, Search and Destroy, Demolition, Kill Confirmed, Conquest (60v60). Maps: Harrow, Meridian Hall, Stonewater (`valley`).
- **Not ported from the old web version:** maps Kestrel, Frostpeak and the prison island (`pelican`, mode Lockdown). Their layouts are in `shared/`, `tools/maps.mjs` writes them down, nobody has baked them for this engine.
- **After 3.9.0, in this branch but NOT in the game:** the tools that make new guns, new arms and a watch (section 4). The game itself still shows the old guns and the old hands.

## 2. Build, try, install

Everything drawn or heard is worked out ahead ("cooked") and ships inside data dlls. Those files are not in git. Get them back out of any installed copy:

    node tools/dlls.mjs unpack <game folder> <cooked folder>

### On Windows
The compiler is already on the laptop: `Documents\ForceFire-tools\mingw64` (winlibs gcc 13.3). From the repository:

    mkdir ..\build
    copy C:\Users\left4\Documents\ForceFire\*.dll ..\build
    powershell -ExecutionPolicy Bypass -File native\build.ps1 -Out ..\build

`..\build\ForceFire.exe` is then a complete game with saves of its own in `..\build\data`. With `-Cooked <cooked folder>` data dlls older than their inputs are made again too (needs node). `-Dev` builds the one that obeys `OG_DO` (below).
`build.ps1` refuses to build into the live folder. Keep it that way: build beside it, try it, then copy.

### On Linux
`apt install g++-mingw-w64-x86-64-posix wine64 xvfb`, node, python3 with numpy, Pillow and fonttools.

    OG_COOKED=<cooked folder> OG_OBJ=/tmp/obj native/build.sh game <out>          # exes and dlls
    OG_COOKED=<cooked folder> OG_OBJ=/tmp/obj-dev native/build.sh game <out> dev

### Installing on the laptop
1. Raise `OG_VERSION` in `src/base/version.h`, put what is new on top of `data/news.json` (`[date, kind, title, text]`), build.
2. The game must be closed: the last line of `Documents\ForceFire\data\log.txt` ends with `main: closed`.
3. Keep a copy of every file that gets replaced, copy only files that changed, compare hashes afterwards. Never touch `Documents\ForceFire\data`: that is the player's save.
The launcher knows the size and CRC of every other file (`build` writes them into it), so `ForceFire.exe` always goes along.

### Trying it without playing
The dev build takes `OG_DO="time:command;time:command;..."`, `OG_SIZE=1600x900`, `OG_DT=0.0333` (fixed step), `OG_SHOTS=<folder>`. Commands are in `App::dev` (`src/game/app.cpp`) and `Play::dev` (`src/game/play.cpp`). Useful ones:

    0.1:play tdm harrow 2;0.2:wait join;0.3:quality 2 100;0.5:ok 0;0.6:safe 1;0.7:wait live;0.8:bare 1;10:gun 63 0 0;11.2:snap a
    0.1:play war valley 24;0.2:wait join;0.5:ok 0;0.6:safe 1;0.7:wait live;8.5:ride 3 0        (0 Humvee, 1 bike, 2 tank, 3 helicopter, 4 jet; seat)

`gun <item> <parts> <paint>`, `hold lmb`, `let lmb`, `key v`, `wheel 1`, `look <yaw> <pitch>`, `tp x y z`, `snap <name>` (a .ppm; leave 0.3 s after it). Modes: `tdm ffa snd dem kc lock war`.
Under wine: `Xvfb :77 -screen 0 1920x1080x24`, `GALLIUM_DRIVER=llvmpipe`. Only one game at a time.

Without any screen: `tools/duel.cpp` (bots play a match), `tools/ride.cpp` (vehicles, weapons on vehicles), `tools/fall.cpp` (collapses), `tools/plan.cpp` (a map from above). Each says at its head how it is used.

### What makes which cooked file
Every tool says its arguments at its head. `raw` is a scratch folder the scripts hand things on in.

| Cooked | Made by |
| --- | --- |
| `shaders.bin` | `tools/shc.cpp`, a Windows program: `g++ -O2 -static -o shc.exe tools/shc.cpp -ld3dcompiler_47`, then `shc.exe shaders <cooked>\shaders.bin`. Under wine it needs Microsoft's own `d3dcompiler_47.dll` beside it |
| `<map>.map .sky .rooms`, `models.bin`, `tints.bin` | `tools/maps.mjs` (layouts: `maps/*.mjs`, `shared/`), then `tools/cook.cpp` (light: 10 to 25 minutes a map) |
| `surfaces.tex`, `more.tex`, `guns.tex` | `tools/surfaces.cpp`, then `tools/textures.cpp` |
| `craft.bin`, `craft.tex` | `tools/craft.mjs`, `tools/craft.cpp` with `craft_*.cpp` (vehicles) |
| `kit.bin`, `kit.tex` | `tools/kit.mjs`, `tools/kit.cpp` (C4, flare, blowtorch) |
| `arms.bin` | `tools/arms.mjs`, then `tools/models.cpp`: **the old guns and hands**, taken from the web version |
| `bodies.bin`, `soldiers.tex` | `tools/bodies.mjs`, `tools/pics.py`, `tools/models.cpp`, `tools/pics.cpp` |
| `rides.bin`, `rides.tex` | `tools/rides.py`, `tools/models.cpp`, `tools/pics.cpp` (parked cars) |
| `ui.pics`, `fonts.bin`, `badges.tex`, `words.json` | `tools/pics.py`, `icons.mjs`, `pics.cpp`; `fonts.py`; `badges.mjs`; `words.mjs` |
| `fx.tex`, `burst.tex`, `puff.tex`, `plants.tex`, `sounds.bin` | `sprites.cpp`, `smoke.cpp`, `plants.cpp`, `sounds.py` |

Which of them goes into which dll: the `data` lines of `build.sh`. A new data dll needs a line there and an entry in `DLLS[]` in `src/game/main.cpp`.

## 3. Conventions that bite

- Right-handed, Y up, yaw 0 looks down -Z and grows to the left. Metres. Matrices column after column.
- The match runs at 60 Hz on a thread of its own. Whatever draws (`Stage`, `hud*`) reads the snapshot and never asks the world.
- Screen units: 720 high. `ui.text` takes the baseline. `ui.ring` starts at the top and runs clockwise. `ui.lies(...)` hides what follows behind nearer things in the scene.
- Windows macros: never name anything `IN`, `OUT`, `FAR`, `NEAR`.
- Do not change a header while a build runs; do not cook while building.
- New materials and models go at the END of their lists: finished maps point at them by number.
- Every vehicle sheet is 2048, every kit sheet the same size as the others: one texture array each.
- Code style: short names, dense lines, comments in plain English that say why.

## 4. The job in hand: new hands, a watch, new guns

Wanted: real shapes for the guns, hands and fingers that truly hold them, a watch on the wrist, more firing and reload animations, more attachments, camos, avatars, borders and calling cards, every player different.

### What exists
| File | What it is |
| --- | --- |
| `tools/make.h` | shapes painted dot by dot, shared with the vehicles (lathe, plate, solid, skin, net...), laid out on a sheet, four finenesses |
| `tools/smith.h` | materials for guns (`anodised`, `parked`, `polymer`, `wood`...), prints and grooves (`Etched`), gun shapes (`rail`, `loft`, `pierced`, `strap`), `GunPlaces`, `HoldDef` |
| `tools/gun_ar.cpp` | the M4A1, in parts meant to be used again for the Honey Badger and the H6 |
| `tools/hand.h` | the hand (client/assets/hands/hand.glb, MIT), how thick a gloved one is, and `closeOn()`, which closes it on a gun's real shape |
| `tools/arm.cpp` | glove, wrist, sleeve and the watch: one sheet of 2048 for both arms |
| `tools/drill.h`, `tools/moves.cpp` | moves told by a few moments (`Key`, `HandKey`, `Knock`, `Cue`) and worked out sixty times a second; `carbineMoves` has idle, three shots, four reloads, draw, inspect, butt |
| `tools/smith.cpp`, `tools/smithview.cpp` | makes them; looks at them without the game. Their build lines are at their heads |
| `src/game/arsenal.h` | what tools and game share: bone numbers, `armBones()` (a whole arm from shoulder to fingers, and the hands of the watch from the time of day) |

    ./smith <raw> --arms [--fast]            # 40 s, fast 3 s
    ./smith <raw> --make M4A1 [--fast]
    ./smithview <raw> <out folder> script.txt

Example script: `size 1280 800 4`, `gun M4A1`, `hands right left`, `eye -0.45 0.12 -0.02 0 0 -0.27 36`, `shot a`; or `move reload 0.55`, `eye 0 0 0 0 0 -1 62`, `shot b` for the view through the player's eyes.
`<raw>/gun-print.raw` holds what is written on them (`tools/smith.mjs` draws it; needs `@resvg/resvg-js` and the fonts).

Units: guns and arms are modelled in tenths of a metre (1 mm = 0.01), barrel along z with its mouth at -z, and written out in metres, guns measured from the middle of the right fist (`GunPlaces::grip`).

Files it writes to `<raw>/guns`:
- `<key>.mesh` a `MeshBank`, then a list of ids: guns 4 solid finenesses + 2 of glass; `ARM` arm, arm glass, watch, watch glass.
- `<key>.tex` `u32 size, mips`, then per mip BC7 colour + roughness, BC5 slope, BC7 (metal, light in hollows, how much takes a camo, how light the camo is there).
- `<key>.at` guns: `GunPlaces`, then the holds (name, side, bone, place, turn, elbow, pose, 25 matrices), then the moves (name, seconds, sound cues, frames). `ARM.at` is an `ArmPlaces`.
- `<key>.dots` the sheet uncompressed, for the viewer only.

Arm corners carry what they are in `SVert::a`: 1 cloth, 2 skin. Nothing reads it yet.

### What is left, in this order
1. **The forefinger.** The right hand sits well now, but its forefinger passes outside the trigger guard. In `makeM4` it should bend in front of the guard's rear and lie on the trigger (`r.wish.to[1]`). The hold for the magazine and the two for the bolt also want a look (`smith` prints how deep each finger goes in; under 3 mm is done, see `docs/clippy.md`).
2. **The glove's tab** says FORCEFIRE: on the left hand that is mirrored. Take the word off or draw a sign that reads both ways (`gloveLook`, piece 3).
3. **Into the engine.** A new bank in `src/engine/models.*` for arms and new guns with its own sheets, and a shader like `kit_ps` in `shaders/model.hlsl`: colour and slope from the sheet, camo from `paint()` where the sheet says so, a little softer light for skin and cloth. `smith --pack` (not written) should lay the files out as one or more data dlls.
4. **Arms::draw** (`src/game/arms.cpp`): replace the two sleeve pieces and the hand by one skinned mesh through `armBones()`, the watch only on the left, the time from the clock of the computer. All present guns can use the new arms at once: their hand poses are for the same 25 bones. Their grips can be closed anew with `closeOn()` on their old meshes.
   An arm has 51,000 triangles, most of them in the hand: make a coarser one for low quality (one `finer()` instead of two, fewer rows in the sleeve).
5. **Show and install that much**, then go on with the guns.
6. **The M4A1 in the game:** a `Held` that is one skinned mesh of `GB_COUNT` bones. Everything that draws guns has to learn it: `arms.cpp`, `bodies.cpp`, `gallery.cpp` (shop pictures), `stage.cpp` (dropped guns). Then its moves and sounds.
7. **The other guns** after real ones: AK-47, MP5, SAK-21, Honey Badger, H6, hunting rifle, pistol, G34, revolver, Desert Eagle, shotgun, double barrel, AA-12, crossbow, rocket launcher. Pistols in both hands.
8. **Attachments, camos, avatars, borders, calling cards**, and bots that each have a gun of their own. What is on a gun is two bits a slot today (`parts`): more choices need wider fields and a step that carries old saves over.

First-person placing of the M4A1 is a first guess (`GunPlaces::carry`): the stock shows at the lower right, which looks odd. Nearer to the eye and a little more to the middle would be better.

## 5. After that
- Six more maps. Breaking the dam, more detail on Stonewater.
- Nobody has checked: joining a clan and its answers, clan chat, promoting, kicking and disbanding, the change of the week; C4 on walls and picking it up; radar boxes on enemy aircraft; running out of fuel; the kill cam out of a vehicle; whether one can leave a map anywhere; the frame rate with many vehicles on the laptop.
- Known: the end screen says "1 kills"; bots stand about in Free-for-all; voices of the bots over the radio are missing; about 20 ms steps in the first seconds of Conquest.

## 6. Checked for this handoff
- Cooked files taken out of the installed dlls with `dlls.mjs` are the same, byte for byte, as the ones they were made from.
- `shc.cpp` built anew gives the same `shaders.bin`.
- `smith` and `smithview` build with the lines at their heads; `smith` also as a Windows program.
- The game builds from a fresh clone with nothing but this repository and those cooked files (about two minutes of compiling on two cores), starts and comes up to its menu without an error, under wine.
- `build.ps1` was only checked for its syntax after its last change; it has not been run on Windows since.
