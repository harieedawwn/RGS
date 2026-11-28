# Feel spec: camera, weapon, audio (source of truth)

Units: metres, seconds, degrees unless noted. Every number below is a starting value in a config object; tune by feel and log changes in PROGRESS.

## 1. Camera = chest-mounted body camera  {#camera}
- Mount: body centre, height **1.36** (player capsule 1.75 tall), **0.14** forward of capsule axis. Not the eyes.
- Projection: `PerspectiveCamera` vertical FOV **78** (landscape). Barrel distortion in post squeezes the edges (see graphics.md#lens) → reads as a ~120° body-cam lens. Near **0.02**, far **120**.
- Two separate rotations:
  - **Aim** (yaw/pitch) = raw input. The gun always points along aim.
  - **Torso** = what the camera shows. Torso yaw follows aim yaw with a critically damped spring, ω = **14** rad/s (≈ 0.12 s lag). Torso pitch = aim pitch × **0.55**, same spring. Pitch clamp aim −80…+80.
  - Result: a fast flick swings the gun across the frame first, the camera catches up. This is the signature; do not make the camera rigid.
- Footstep shake (impulsive, not sine): on each footfall (stride 0.72 m walking, 1.05 m running) add an impulse to a camera offset spring (ω 22, ζ 0.55): down **0.012** walk / **0.024** run, roll alternating ±**0.6°** / ±1.2°, small yaw ±0.25°. Between steps only spring motion.
- Handheld micro-jitter: 2-octave value noise on pitch/yaw/roll, amplitude **0.08°** idle, **0.25°** moving, frequency 1.3 Hz + 4.1 Hz.
- Landing / bump: when vertical speed changes by > 2 m/s, impulse down 0.03.
- Recoil camera share: each shot adds pitch +**0.35°** and a 0.004 m back-jolt to the camera spring (chest absorbs most; the gun gets the rest).

## 2. Lean / peek  {#lean}
- Hold Q / E (PC) or toggle buttons (touch, controls.md). Lean amount `l` ∈ [−1, 1], approached with spring ω 10.
- Pivot at hip height **1.0**. Full lean: roll **14°**, camera lateral offset **0.32**, slight drop 0.03. Gun rolls with the torso (+3° extra cant).
- Collision (no noclip): every frame shape-cast a sphere r **0.16** from the un-leaned camera point toward the leaned point; clamp `l` to the free fraction minus 0.03 m. Same check for the muzzle point.
- Moving while leaned: speed × 0.6. Leaning is allowed while firing.

## 3. Movement  {#move}
- Kinematic character controller (Rapier), capsule r 0.3, half-height 0.575, offset 0.02, autostep 0.32/0.2, snap-to-ground 0.3, max slope 45°, pushes dynamic bodies (`setApplyImpulsesToDynamicBodies(true)`), character mass 80.
- Walk **2.7 m/s**, run **4.4 m/s** (Shift or stick past 92 %). Accel 14 m/s², decel 18 m/s² (weighty but responsive). Gravity −9.81. No jump, no crouch.
- Running lowers the gun to low-ready (§5) and blocks firing until 0.18 s after stopping running.

## 4. Pistol model (procedural, matte black)  {#pistol}
Generic modern polymer striker pistol (no brand, no logos). Overall length 0.186, height 0.138, slide width 0.026. Build with `ExtrudeGeometry` from 2D side profiles + small bevels (bevelSize 0.0015, 2 segments), then merge per part. Origin at the grip's web (where the right hand's thumb-index web sits), +Z forward... use −Z forward to match three cameras.
Separate meshes (needed for animation):
- `frame` (polymer, grip angle 18°, trigger guard as extruded ring, accessory rail 3 notches, light stippling not needed);
- `slide` (rear serrations = 7 thin grooves via extra extrude pieces, ejection port cut-out on the right, front/rear sights as small boxes with a white dot each — the only non-black detail);
- `barrel` (visible in the ejection port, slightly lighter metal);
- `trigger`, `slideStop`, `magazine` (+ base plate), `magRelease`.
Materials: polymer `MeshStandardMaterial` color #1b1c1e roughness 0.72 metalness 0; slide #232527 roughness 0.45 metalness 0.6; barrel #6b6a66 roughness 0.35 metalness 0.9; sight dots #f2f0ea emissive 0.15. All cast + receive shadows.
Quality: `bevelSegments` 2 (Thấp/Vừa) / 3 (Cao/Tối đa). Total < 6k tris.

## 5. Arms model (procedural, gloves + sleeves)  {#arms}
- Two arms from just behind the camera (shoulders at camera ±0.19 lateral, −0.05 up) to the gun. Two-hand "thumbs forward" grip: right hand on the grip, left hand wraps the right fingers, both thumbs along the left side of the frame.
- Build: forearm = tapered `LatheGeometry`/`CapsuleGeometry` (r 0.042 → 0.034 at wrist), sleeve cuff ring at 0.12 from wrist (fabric, slightly bigger r); upper arm mostly out of frame; palm = rounded box (`RoundedBoxGeometry` 0.085×0.03×0.09); each finger 3 capsule segments (r 0.0095, lengths 0.045/0.028/0.022) posed by fixed joint angles; thumb 2 segments. Elbow solved with a 2-bone IK (analytic) so arms stay attached when the gun moves/recoils — compute each frame from shoulder to the gun's grip sockets.
- Materials: gloves #2a2b2d roughness 0.9; sleeves #3a3d40 roughness 0.95 (dark tactical). No skin visible.
- Sockets on the pistol: `gripR`, `gripL`, `supportThumb`. Reload (§7) detaches the left hand from `gripL`.

## 6. Weapon placement and motion  {#viewmodel}
- Ready pose: grip socket at camera-space (0.0, −0.115, −0.46) for aim at torso-neutral; gun points along aim (not torso) → offset in frame follows the aim–torso difference automatically (gun pivot = shoulder midpoint, radius 0.46).
- Low-ready (running, or wall closer than **0.62** from muzzle by forward ray): pitch down 38°, pull back 0.12, 0.22 s blend. Blocks firing.
- Sway/inertia: gun position lags torso translation with spring ω 16 ζ 0.8 (max 0.025); breathing idle: pitch 0.15° at 0.25 Hz, yaw 0.1° at 0.18 Hz.
- Walk bob on gun: follows the footstep impulses at 1.4× camera amplitude, with 0.05 s delay.
- Recoil (per shot) into a 6-DOF spring (ω **26**, ζ **0.62**): back +0.045, up +0.012, pitch +**7.5°** (muzzle rise), yaw random ±1.4°, roll random ±1.8°. Aim itself climbs pitch +0.55° and yaw ±0.25° per shot; 70 % of the climb recovers over 0.35 s.
- Slide cycle: back 0.032 in **0.022 s**, forward in **0.045 s** (ease-out). Locks back after the last round (slideStop up). Trigger: pull 0.004 back on press, reset on release.
- Fire rate cap: 0.11 s between shots (semi-auto, one shot per press). Magazine 15 + 1.

## 7. Reload  {#reload}
- Auto when the mag is empty and the player presses fire again (dry click first), or R on PC. Duration **1.95 s** (0.6 s faster if a round is chambered — no slide release).
- Keys (normalised t): 0.00 gun cants right 22° and comes 0.06 closer; 0.12 mag release click, mag drops (becomes a physics body, despawns after 10 s, pooled); left hand leaves to belt (out of frame, down-left) 0.12–0.40; 0.45 left hand returns with new mag; 0.62 mag seated (click, gun jolts up 0.008); 0.78 slide release (if locked: slide snaps forward, louder click); 0.85–1.00 back to ready.
- Firing cancels nothing — input is ignored until 0.90.

## 8. Shot effects  {#fx}
- Muzzle flash: 2 frames visible (~33 ms). 3 crossed planes (one facing camera, two side) with a procedural canvas texture (star 4–6 random petals, warm white #fff3d6 → transparent), additive blending, random roll and scale 0.8–1.2. Plus a `PointLight` #ffd9a0 intensity 6, distance 6, decay 2, 2 frames (Thấp: no light, flash only). Never a glow sprite left on screen.
- Smoke: 3–6 soft grey particles from the muzzle, rising 0.25 m/s, fade over 0.9 s (Thấp: 2).
- Casing: brass cylinder (r 0.0045, l 0.019, #b08d57 metalness 0.85 roughness 0.35) ejected from the port: velocity right 2.2±0.4, up 1.6±0.3, back 0.4, spin 25 rad/s random axis. Physics body, CCD on, pooled (Thấp 6, Vừa 12, Cao 24, Tối đa 40). Clink sound on first 2 impacts (§9).
- Hitscan: ray from muzzle along barrel direction, max 120 m, excludes player. On hit:
  - static: decal (dark hole r 0.006 + soft scorched ring r 0.02, procedural canvas texture, `polygonOffset`), plus 6–14 clay-coloured dust particles along the normal, 2–4 tiny chips with gravity; pooled decals (Thấp 24 … Tối đa 160), oldest reused.
  - dynamic prop: impulse 3.2 N·s along ray at the hit point (`applyImpulseAtPoint`), decal parented to the prop mesh.
  - materials (`userData.surface`: plaster, wood, metal, glass, fabric) change dust colour and impact sound; metal adds 3–5 short sparks (no glow).
- No tracers for the pistol.

## 9. Audio  {#audio}
Web Audio graph: sources → per-category gain → **room bus** (dry + `ConvolverNode` wet) → **bodycam mic chain**: highpass 90 Hz → peaking +3 dB @ 3.2 kHz → `DynamicsCompressor` (threshold −20, ratio 6, attack 0.002, release 0.12) → soft clipper (`WaveShaper` tanh, drive 2.2) → master gain (default 0.8) → destination. The mic chain clipping on gunshots is intentional (real body cams clip).
Unlock on first gesture, suspend on `Boot.onPause`.
- Gunshot (synth, 4 layers, all randomised ±4 % pitch/±1.5 dB):
  1. crack: white noise 18 ms, highpass 1.8 kHz, exp decay τ 4 ms, gain 1.0;
  2. body: noise 140 ms, bandpass 700 Hz Q 0.8, decay τ 35 ms, gain 0.9;
  3. thump: sine 72 → 38 Hz over 90 ms, decay τ 45 ms, gain 0.8;
  4. mech: slide clack at +12 ms: noise 10 ms bandpass 4.5 kHz Q 3 + sine 1.9 kHz 15 ms, gain 0.25.
  Wet send 0.55 indoor / 0.35 outdoor.
- Reverb IR generated at map load (`reverb.js`): indoor small (1.1 s, early reflections at 7/13/21 ms, damping lowpass 5 kHz), indoor large (1.8 s), outdoor alley (slap echoes at 90/160 ms + 1.4 s tail). Map declares `acoustics`.
- Dry fire: click 2 layers (noise 6 ms @ 3 kHz + sine 2.4 kHz 8 ms).
- Casing clink: 3 inharmonic sines (3.1, 5.4, 7.9 kHz ±8 %), decay 60–140 ms; second bounce −8 dB.
- Mag out / mag in / slide release: short layered clicks (noise bursts 5–15 ms band 2–5 kHz + low body 180 Hz 30 ms for "in").
- Footsteps per surface: concrete = noise 60 ms lowpass 900 Hz + click 2 kHz; wood = lowpass 600 Hz + body 140 Hz; run 1.3× louder. Gear rattle (tiny 3 kHz noise ticks) on every second step.
- Impacts per surface: short filtered noise + body (metal: ring 1.2/2.7 kHz 200 ms).
- P8 replaces gunshot/mechanics with CC0 recordings (Free Firearm Sound Library) through the same API: `audio.play('shot', {pos})` etc. Keep the synth as fallback.

## 10. What "done" feels like
- Flick the mouse: gun swings, camera follows — never rigid.
- Fire 5 fast shots: gun climbs and settles, camera jolts slightly, 5 casings ring on the floor, holes stay on the wall, a can flies off the table.
- Walk to a wall corner, lean: the view tilts around the corner, never passes through the wall; the gun goes low-ready when pressed against the wall.
