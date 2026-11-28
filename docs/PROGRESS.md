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

## P2 · Súng, tay, camera bodycam, nghiêng người · DONE
- Added: `core/spring.js` (sub-stepped springs, impulse-for-amplitude, value noise), `weapon/pistol-model.js` (extruded profiles: frame+guard+rail notches, slide with port notch/serrations/sights+dots, barrel+hood+bore, trigger, magazine; sockets gripR/gripL/supportThumb/muzzle/port), `weapon/arms-model.js` (hands built in grip frame: palm, thenar, 3 wrapped fingers via rounded-rect path, index on trigger, thumbs forward; left hand wraps over; forearm glove→cuff→sleeve, upper arm; analytic 2-bone IK each frame), `player/camrig.js` (aim vs torso spring ω14, pitch share 0.55, footstep impulses, landing, 2-octave jitter, lean with Rapier sphere casts from camera + muzzle point), `weapon/viewmodel.js` (ready pose along aim around shoulder pivot, inertia sway, breathing, delayed bob, low-ready + compress near walls / running, trigger + slide cycle, rate cap 0.11 s, run fire block 0.18 s), `ui/debug-panel.js` + `styles/debug.css` (`?debug`: every number in camera/viewmodel/arms configs live-editable + fps).
- Changed: controller (camera code removed → camrig; exposes `collider`; `speedMul` for lean ×0.6; pitch clamp 80°; no per-step allocations), renderer fov 78 / near 0.02 / far 120, main.js loop (`frame(dt)` exposed on `__rgs`).
- Verified headless (manual rAF stepping): flick 0.6 rad → gun at NDC x −0.45 on frame 1, −0.23 after 100 ms, ~0 after 0.5 s; lean into side wall clamps to 0.41 (camera 2.81, wall 3.0, gun max x 2.875); corner peek reaches full lean past the edge; facing a wall at 0.18 m → low-ready 1, gun max x 2.987 < 3.0, firing blocked; at 0.86 m no low-ready; slide 0→0.024→0.013→0, trigger 0.004; 5 footsteps in 4.3 m. Logic 0.08 ms/frame, 116 draw calls, 53k tris (gun+arms 8.6k).
- Feel deviations (tune by feel later): low-ready wall trigger = ray from chest along aim < gun reach 0.62 + 0.15 (spec "0.62 from muzzle" read as reach; literal value lowers the gun 1.2 m from any wall/bench). Low-ready pitches the gun about its grip (not the shoulder pivot), plus a "compress" pose (extra −34°, back 0.26, down 0.1) when the wall is closer than the gun is long, so nothing enters the wall. Gun origin (grip web) placed at the spec's grip socket point. Pistol+hands ≈ 8.6k tris (spec < 6k for the pistol alone; pistol itself is under).
- Gotchas: `three` r187 warns PCFSoftShadowMap is removed (falls back to PCF) — fix in P4. Headless tests must pump rAF or Boot's 4 s watchdog fires. Rapier 0.21: ray hit `timeOfImpact`, shape-cast hit `time_of_impact`.
- Left: not checked on a real GPU/phone (fps), mouse flick only simulated. Hands are readable but blocky — revisit finger poses in P9 if needed.

Next: P3

## P3 · Bắn: giật, hiệu ứng, vỏ đạn, vết đạn, âm thanh · DONE
- Added: `weapon/fire.js` (hitscan from 0.25 m behind the muzzle along the barrel, 120 m, query groups exclude player/casings; 3.2 N·s `applyImpulseAtPoint` on dynamic bodies; impact sound delayed by distance/343), `fx/particles.js` (one pooled `Points` + tiny shader, CPU sim, kinds dust/chip/spark/smoke), `fx/muzzle.js` (3 crossed additive planes, 4 canvas star variants, 2-frame flash, PointLight kept in scene at intensity 0 so no shader recompiles, 3–6 smoke puffs), `fx/casings.js` (generic pooled-body helper: brass casings with CCD in the CASING group + dropped magazines, bounce detection by velocity jump → clink on first 2 hits), `fx/impacts.js` (pooled decals with canvas hole texture + polygonOffset, oldest reused, parented to dynamic props via `attach`; dust/chips/sparks per `userData.surface`), `audio/audio.js` (buses → room dry + convolver → HP 90 → peak +3 dB @3.2k → compressor → tanh clipper drive 2.2 → master; built on first gesture only; Boot pause/resume suspend/resume; distance gain + stereo pan from listener), `audio/synth.js` (shot 4 layers, dry, clink, magOut/magIn/slideRelease, magDrop, step concrete/wood + gear rattle, impact per surface), `audio/reverb.js` (generated IRs indoor-small/large, outdoor-alley).
- Changed: `viewmodel.js` recoil 6-DOF spring (ω26 ζ0.62, numbers from feel.md), aim climb +0.55° / ±0.25° with 70 % recovery, camera share via `rig.kick(ch, amplitude)` (camrig now converts amplitude → impulse), ammo 15+1, slide lock on empty, dry click → auto reload 0.3 s later, R reload (tactical 0.6 s faster, no slide release), reload pose (cant 22° right, 0.06 closer) + magazine slides out/in, seat jolt 0.008, input blocked until t 0.90. `input.js` adds `reload` (R). `physics.js`: `afterStep` hook + `surfaceBelow()` (footstep surface). `settings.js`: placeholder `TIER.pools` (casings 24, decals 96, particles 640, mags 3), `muzzleLight`, `smoke`; `PREFS.volume`. `main.js` wires events → fire/fx/audio, footsteps.
- Fix (found while testing): target-stand board hung *behind* its post (shooter side is +Z), so the post hid the bullseye. Arm + hinge anchor flipped to +Z.
- Verified headless (manual rAF pump): 5 shots → gun kicks (rotX −0.05→0), aim climbs 0.019 rad then settles to 0.0144 (30 % kept), 5 casings, 5 decals; can hit → 7.3 m/s; target board hit (surface paper) → swings; clink plays (7 for 7 shots); 16th shot locks slide, next press = dry, auto reload → 14+1, fires again; R tactical → 15+1. No console errors; AudioContext only created on first gesture. 30 rapid shots: logic+submit avg 1.2 ms/frame (swiftshader), 208 draw calls.
- Not verified: real-GPU fps, how the sound actually sounds (synth tuned by numbers only), phone.
- Gotchas: headless tests must also stub Boot's 1 s watchdog interval (screenshots under swiftshader take > 4 s without pumping). Rapier `RigidBodyDesc.setEnabled(false)` used for parked pool bodies. Rate cap 0.11 s also applies to dry clicks. Glass hits leave no decal (bottle would fly off with it), only chips.
- Left: left hand doesn't leave the gun during reload (allowed for P3; P8 does the full reload). PCFSoftShadowMap warning still → P4.

Next: P4
