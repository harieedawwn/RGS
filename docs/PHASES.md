# Phases

One phase per session. Status: [TODO] / [DONE] / [PARTIAL]. Screenshot budget = headless captures you may take and look at (`npx playwright` + Chrome with `--use-gl=swiftshader` works in cloud sessions).

## P1 · Khung, trường bắn, di chuyển vật lý [DONE]
Read: CLAUDE.md, docs/spec/world.md#physics #maps (Trường bắn), docs/spec/graphics.md#clay, docs/spec/feel.md#move, docs/spec/controls.md (PC part), src/vendor/boot.js header
Do:
- `index.html` (lang="vi", viewport-fit=cover, boot.js first), `vite.config.js` (`base: './'`), `src/main.js` with `Boot.guard`/`Boot.loop`, fixed-step physics + interpolation.
- `render/renderer.js`: clay lighting, shadows, AgX, fog, resize with DPR cap (temporary single tier = Cao values).
- `world/physics.js` + registry; `world/props/` with crate, can, bottle, bench, target-stand (hinged) as the first 5 props; `world/maps/range.js` (Trường bắn) + registries.
- `player/controller.js`: Rapier kinematic controller per feel.md#move, pushes props. Temporary simple camera at 1.36 m (camrig comes in P2). PC keyboard/mouse with pointer lock in `core/input.js` (structure it so touch can be added in P5).
- Deploy workflow is already in the repo; make sure `npm run build` output works from a sub-path.
Done when:
- [ ] `npm run build` passes; the page loads with no console errors.
- [ ] Walk around the range with WASD + mouse; can't pass through walls, crates or the bench; stepping onto a low step works; pushing a crate moves it.
- [ ] Clay look: soft shadows, rounded edges visible, no textures.
- [ ] One screenshot at 1280×720 looks clean.
Model: Sonnet 5.5 · medium — spec rõ, phần lớn là lắp thư viện
Deploy: yes · Screenshots: ≤3

## P2 · Súng, tay, camera bodycam, nghiêng người [TODO]
Read: docs/spec/feel.md#camera #lean #pistol #arms #viewmodel #10, CLAUDE.md
Do:
- `weapon/pistol-model.js` (separate parts + sockets), `weapon/arms-model.js` (gloves, sleeves, fingers, analytic 2-bone IK to sockets).
- `player/camrig.js`: aim vs torso springs, footstep impulses, micro-jitter, lean with shape-cast clamp.
- `weapon/viewmodel.js`: ready pose following aim, sway, breathing, walk bob, low-ready near walls / when running. Fire button only triggers the trigger + slide animation for now (no hitscan yet).
- Add a debug panel behind `?debug` (spring values live-editable) to tune feel quickly; hidden in normal play.
Done when:
- [ ] Flicking the mouse swings the gun across the frame and the camera catches up (record 3 frames to verify).
- [ ] Gun and both hands look solid and believable from the chest camera at 1280×720 and 2400×1080 (screenshots); hands stay attached during sway; nothing clips through the camera.
- [ ] Q/E lean at a wall corner tilts the view and stops at the wall (no noclip); low-ready triggers facing a wall.
- [ ] 60 fps on desktop with the range map.
Model: Opus 5.5 · medium — hình súng/tay và cảm giác camera là phần quyết định chất lượng
Deploy: yes · Screenshots: ≤8

## P3 · Bắn: giật, hiệu ứng, vỏ đạn, vết đạn, âm thanh [TODO]
Read: docs/spec/feel.md#viewmodel (recoil, slide) #fx #audio #reload, docs/spec/world.md#physics
Do:
- `weapon/fire.js` hitscan + impulses; `fx/muzzle.js`, `fx/casings.js` (pooled physics casings), `fx/impacts.js` (pooled decals + dust/chips/sparks), `fx/particles.js` (one pooled GPU-friendly system).
- Recoil springs + aim climb, slide lock on empty, simple reload (gun cant + mag swap, timings from #reload; the left hand may stay on the gun for now), magazine 15+1.
- `audio/audio.js` (mic chain), `audio/synth.js` (gunshot, dry fire, clinks, mag clicks, impacts, footsteps), `audio/reverb.js` (generated IRs). Audio unlock on first gesture, pause on hide.
- Tiers aren't built yet: read pool sizes from a placeholder config in `core/settings.js`.
Done when:
- [ ] 5 fast shots: gun climbs and settles, camera jolts slightly, casings fly right and clink, holes stay on walls, cans/bottles fly, targets swing.
- [ ] Gunshot sounds loud, punchy and slightly clipped like body-cam audio, with room tail; no audio errors before the first tap.
- [ ] Empty mag → dry click → reload → fires again.
- [ ] No per-shot allocations (pools), 60 fps during 30 rapid shots on desktop.
Model: Opus 5.5 · medium — độ "đã tay" khi bắn và âm thanh cần gu
Deploy: yes · Screenshots: ≤5

## P4 · Ống kính bodycam + 4 mức đồ hoạ [TODO]
Read: docs/spec/graphics.md (all), docs/spec/feel.md#camera
Do:
- `render/bodycam-shader.js` (single pass, defines per tier), `render/post.js` (n8ao + lens + AA per tier).
- `core/settings.js`: 4 tiers exactly as the table, auto-pick, FPS probe step-down with toast, runtime switch without reload, persisted.
- Contact-shadow planes for tiers without AO.
Done when:
- [ ] Screenshots of the same view on all 4 tiers: all look intentional; Tối đa reads like real body-cam footage of a clay world.
- [ ] Switching tier at runtime works with no leaks (renderer.info memory stable after 10 switches).
- [ ] Thấp tier at 640×360 render ≥ 55 fps in headless swiftshader (rough proxy for old phones).
Model: Sonnet 5.5 · medium — spec shader đã có số cụ thể
Deploy: yes · Screenshots: ≤6

## P5 · Điều khiển cảm ứng + UI (menu, OSD, cài đặt) [TODO]
Read: docs/spec/controls.md, docs/DESIGN.md, src/styles/tokens.css, scripts/check_devices.mjs usage (top of file)
Do:
- `ui/touch-controls.js` multi-touch per controls.md (floating stick, look zone, fire-drag-look, lean toggles, optional left fire), forced landscape + rotate screen.
- `ui/menu.js` (wordmark, map list with live thumbnails, Vào bắn, Cài đặt) over the live drifting render; `ui/hud.js` OSD (REC + live timestamp + device id), pause button; `ui/settings-sheet.js` (tier, sensitivity, volume, vibration, left fire); "start recording" transition; UI tap sounds.
- Fullscreen button where supported (hidden on iPhone); `screen.orientation.lock('landscape')` attempt after fullscreen, silent failure.
Done when:
- [ ] `node scripts/check_devices.mjs dist/index.html` (after build, served) passes with no FAIL; contact sheet looks clean on every profile.
- [ ] Two thumbs at once: move + look; three: move + fire-drag-look + lean tap — no stuck input after lifting fingers or switching tabs.
- [ ] Menu → game → pause → menu works on PC and touch; settings persist after reload.
Model: Opus 5.5 · medium — cảm giác chạm đa ngón + UI đẹp lần đầu
Deploy: yes · Screenshots: ≤8

## P6 · Bộ đồ vật + map Quán cà phê [TODO]
Read: docs/spec/world.md#props #maps, docs/spec/graphics.md#clay
Do: build the cafe + shared props from world.md (one file each, registry), the Quán cà phê map with zone acoustics, map select entry + thumbnail.
Done when:
- [ ] ≥ 20 dynamic props in the café react to shots and pushing; chairs tip over believably.
- [ ] 3+ good peek corners; walking every walkable area finds no holes or stuck spots.
- [ ] Vừa tier stays ≥ 50 fps in headless at 960×540 in the busiest view.
Model: Sonnet 5.5 · medium — lắp ráp theo spec
Deploy: no · Screenshots: ≤5

## P7 · Map Con hẻm + Nhà kho + cửa [TODO]
Read: docs/spec/world.md#props #maps
Do: street + indoor props, hinged doors (revolute joints, push open, shots swing them), Con hẻm and Nhà kho maps, acoustics.
Done when:
- [ ] Both maps playable end to end, no holes; doors open by walking into them and by shots.
- [ ] Each map has its own look from layout and light (alley: hard sun stripe; warehouse: high windows + spotlights).
Model: Sonnet 5.5 · medium
Deploy: yes · Screenshots: ≤6

## P8 · Nạp đạn hoàn chỉnh + âm thanh thật [TODO]
Read: docs/spec/feel.md#reload #audio, assets/CREDITS.md
Has: `public/sfx/shot-ppq-1..5.m4a` (main pistol, 5 takes) and `shot-1911-1..2.m4a` (spare). Real recordings, ~1.3 s each incl. natural outdoor tail → use a lower reverb send than synth. The library has NO mechanical sounds (slide, mag, casings): keep those synthesized.
Do: full reload animation with the left hand leaving to the belt and returning with a mag; switch shot/mechanics to recordings with variation (3+ takes, random pitch ±3 %), distance/occlusion-free simple stereo panning for impacts, keep synth fallback.
Done when:
- [ ] Reload reads clearly from the chest cam and matches the sound timing.
- [ ] Shots never sound identical twice in a row; no clicks/pops at sound starts.
Model: Sonnet 5.5 · medium — tay rời súng là phần khó, nếu fail 2 lần thì lên Opus
Deploy: no · Screenshots: ≤4

## P9 · Tối ưu, kiểm tra thiết bị, hoàn thiện [TODO]
Read: CLAUDE.md, docs/INBOX.md, docs/spec/graphics.md#tiers
Do: profile each map per tier (draw calls via `renderer.info`, merge static geometry per material, instancing for repeated props), PWA manifest + icons (brand icon: REC dot inside a square lens frame), gamepad, `?v=` cache busting, final device check, fix INBOX.
Done when:
- [ ] Draw calls: ≤ 150 on Thấp/Vừa in the busiest view of every map.
- [ ] check_devices passes; installable as PWA; no console errors across all maps.
Model: Sonnet 5.5 · medium
Deploy: yes · Screenshots: ≤6
