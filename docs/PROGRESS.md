# Progress (append-only)

## P0 · Manager setup · DONE
- Repo scaffold: package.json (three, rapier compat, n8ao, fontsource Barlow), .gitignore, deploy workflow, CLAUDE.md, docs/spec/*, docs/DESIGN.md, src/styles/tokens.css, src/vendor/boot.js, scripts/check_devices.mjs.
- Decisions: procedural pistol + arms (see docs/spec/notes.md), synth audio first, CC0 recordings in P8.
- User must enable GitHub Pages → Source: GitHub Actions (one time).

Next: P2

## P1 · Khung, trường bắn, di chuyển vật lý · DONE
- Added: index.html, vite.config.js (base './'), src/main.js (Boot.guard/loop, fixed-step physics + interpolation), core/{input,settings}.js, render/renderer.js (clay lights, PCFSoft shadows, AgX, fog, DPR cap, single "Cao" tier), world/physics.js (registry, groups, interpolation, kill-Y), props crate/can/bottle/bench/target-stand (hinged board) + props/index.js (`spawnProp`), maps/range.js (+ index), player/controller.js (Rapier KCC per feel.md#move, pushes props).
- Verified headless: build ok, no console errors, walls block, crate pushed (7.20→6.81 m), step autostep, screenshot clean.
- Gotchas: boot.js must be `<script type="module">` or Vite doesn't bundle it (404). Range ceiling slab has castShadow=false so the sun lights the lane. No AO yet (P4). `core/time.js` not created (dt handled in physics.update). Walk-speed in swiftshader is low-fps; not a bug. Debug handle `window.__rgs`.
- Left: nothing for P1. Mouse-look/pointer-lock only tested via direct state, not real mouse.

## P0b · Manager · DONE
- Added CC0 gunshot recordings to public/sfx (Walther PPQ ×5, 1911 ×2) for P8. Credits updated.

Next: P2
