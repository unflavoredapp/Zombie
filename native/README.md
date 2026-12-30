# ForceFire, native

The game as a Windows program of its own: our launcher, our engine, our rules, in C++. What ships is `.exe` and `.dll` files and nothing else
(no Electron, no scripts, no style sheets). It is built here on Linux with mingw-w64 and tried under wine; the current (web) version stays as
it is until this one has caught up.

## What is where
- `src/base/` types, vectors (`vec.h`: right-handed, Y up, yaw 0 looks down -Z, matrices column after column), files, packs, JSON, jobs, log.
- `src/world/` a finished map and what it is made of: `map.*` (parts, faces, solids, props, light; turns parts into triangles), `materials.*`
  (every material: how it is drawn, what it is like to a bullet and its own weight), `surfaces.*` (the painted surfaces), `tracer.*` (rays for
  light), `sky.*`.
- `src/engine/` drawing: `gpu.*` (Direct3D 11), `render.*` (the world: shadows, depth, corners' dark, light pictures, sky, glass, smoothing over
  time, glow, film), then models, effects, screens, sound, input.
- `src/phys/` what is solid, falling pieces, what holds what up.
- `src/match/` the rules, movement, guns, bots. `src/game/` the game itself. `src/launcher/` the launcher.
- `shaders/*.hlsl` compiled ahead by `tools/shc.cpp` (each file lists its shaders in `//! profile entry DEFINES` lines).
- `tools/` run while building, never shipped: `maps.mjs` (the maps out of `shared/`, `hook.mjs` marks which part each solid is of),
  `surfaces.cpp` (paints every surface), `textures.cpp` (packs them as BC7/BC5/BC4), `cook.cpp` (hidden faces, corners, the light), `pack.py`.

## Building
`native/build.sh` does all of it (see its head). Units of light: the sun is about 18, the open sky 3-4; light pictures hold light / PI.
