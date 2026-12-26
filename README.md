# Survive the Night

A browser first-person zombie survival game. Scavenge by day, board the cabin by night, repair the car, and get out.

Works in desktop browsers and in iPhone Safari, including touch movement, look, and a control setup screen.

## Play

```bash
npm install
npm run dev
```

Open the local URL. On iPhone, use Safari in landscape. Add to Home Screen for a fuller view.

## Controls

Desktop:

- WASD move, mouse look, click the view to capture the mouse
- Left mouse fire, right mouse aim, R reload
- E interact, F flashlight, Shift sprint, Ctrl crouch, Space jump
- 1 knife, 2 pistol, 3 rifle, I inventory, M map, B spawn
- Esc pause
- A hit flashes the crosshair red. A kill shows a red skull.

iPhone:

- Left stick moves. Push the stick to the edge to sprint
- Drag the right side of the screen to look
- On-screen buttons fire, aim, reload, jump, crouch, use, and flashlight
- Settings, then Mouse & Aim, sets touch controls to Auto, On, or Off, and changes look speed, button size, and left-handed layout

Progress, settings, and key binds save in the browser.

## Hosted paths

The same build serves two FairDump paths:

- `/zombie` is the playable game
- `/studio` opens the valley studio. Place the existing map assets, add onto Harlan Valley, or start a new map. Saved maps load into the game.

`B` still opens the in-run spawn panel during a run.

## Asset set

Painted plates, portraits, and item icons live in `public/art/`. Blender-built valley models live in `public/models/`, with JavaScript procedural meshes as the fallback until those files load.

Valley rocks, logs, barrels, crates, the tent, fence, campfire, and workbench come from Kenney's Survival Kit (CC0), packed and muted in Blender. Loot on the ground uses original Blender models for the jerry can, toolbox, battery, tire, ammo, bandage, and the rest of the kit. Rebuild those files with `blender -b -P tools/build_prop_assets.py`.

The walker is adapted from "Zombie" by jungle_jim on Sketchfab, CC BY 4.0. Credit is in `public/models/ZOMBIE.txt`. Rebuild `public/models/walker.glb` with `blender -b -P tools/pack_walker.py`.

- `load_valley.jpg` — Harlan Valley loading plate
- `menu_road.jpg`, `host_cabin.jpg`, `squad_tent.jpg` — menu backdrops
- `locker_table.jpg` — inventory, recipes, and achievement backdrop
- `portrait_*.jpg` — the six survivors
- `walker_face.jpg` — death and summary portrait
- `icons/*.jpg` — rope, jacket, medkit, and the rest of the kit
