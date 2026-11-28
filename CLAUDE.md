# RGS — Realistic Gun Simulator

Small, polished, browser-based first-person gun *simulation* (not a campaign: no story, enemies, bosses). Bodycam-style camera (inspired by the game "Bodycam" by Reissad Studio). Untextured white "clay" world with real shadows/AO, physical props you can shoot and push. The core value is the feel: chest camera, arms + pistol, recoil, effects, sound, lean/peek. Runs on PC and phones (landscape).

## Stack
- Vite 8 (vanilla JS, ES modules) · three r187 · @dimforge/rapier3d-compat (physics, WASM inlined) · n8ao (AO) · @fontsource Barlow / Barlow Condensed.
- No frameworks, no backend, no accounts. Deploy: GitHub Pages via `.github/workflows/deploy.yml` (runs only when the commit message contains `[deploy]`, or manual dispatch).

## Commands
- `npm ci` · `npm run dev` (LAN on phone: open the printed Network URL) · `npm run build` (must pass before commit).

## Code map (target; keep it true when you add files)
- `index.html` — loads `src/vendor/boot.js` first (in-app browser stubs, `--vh100`, safe areas, `Boot.guard/loop/onPause`), then `src/main.js`.
- `src/main.js` — boot, game loop, state (menu / playing / paused).
- `src/core/` — `settings.js` (4 graphics tiers + persisted prefs), `input.js` (keyboard/mouse/pointer-lock + multi-touch), `spring.js` (damped springs, value noise).
- `src/render/` — `renderer.js` (renderer, lights, shadows), `post.js` (composer), `bodycam-shader.js` (lens pass).
- `src/world/` — `physics.js` (Rapier world, collider↔mesh registry), `props/*.js` (one file per prop type, registered in `props/index.js`), `maps/*.js` (one file per map, registered in `maps/index.js`).
- `src/player/` — `controller.js` (kinematic character controller), `camrig.js` (chest camera, bob, shake, lean).
- `src/weapon/` — `pistol-model.js`, `arms-model.js`, `viewmodel.js` (sway, recoil springs, slide, reload), `fire.js` (hitscan, impacts).
- `src/fx/` — `muzzle.js`, `casings.js`, `impacts.js`, `particles.js`.
- `src/audio/` — `audio.js` (context, buses, limiter), `synth.js` (gunshot etc.), `reverb.js`.
- `src/ui/` — `menu.js`, `hud.js`, `settings-sheet.js`, `touch-controls.js`, `debug-panel.js` (`?debug` live config editor); `src/styles/tokens.css` + per-screen CSS.

## Hard rules
- Read `docs/spec/feel.md` before touching camera/weapon/audio; numbers there are the source of truth. Tweak only with a note in PROGRESS.
- UI follows `docs/DESIGN.md` (tokens, bans). Vietnamese UI text, sentence case.
- No noclip anywhere: player, lean, and viewmodel all respect colliders.
- Every tunable lives in a config object at the top of its module (or `settings.js`), never magic numbers inside logic.
- Files ≤ ~300 lines, single purpose. New prop/map = 1 file + 1 registry line.
- Phones: cap DPR per tier, no per-frame allocations in hot loops (reuse vectors), pool particles/decals/casings.
- Never use `alert/confirm`. Wrap init and loop in `Boot.guard` / `Boot.loop`.
- Third-party assets → `assets/CREDITS.md` (source, license). CC0 preferred; no NC licenses.

## Pointers
- Phases: `docs/PHASES.md` · log: `docs/PROGRESS.md` · user notes: `docs/INBOX.md`
- Specs: `docs/spec/feel.md` (camera, weapon, audio), `docs/spec/world.md` (physics, props, maps), `docs/spec/graphics.md` (tiers, post), `docs/spec/controls.md`, `docs/spec/notes.md` (research).
