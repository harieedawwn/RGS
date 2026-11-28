# Research notes (done once, Nov 2026 — don't repeat)

## What makes Bodycam (Reissad Studio, UE5) read as "real footage"
- Camera is a chest-mounted body camera, not the eyes. Wide fisheye lens, chromatic aberration, image degradation (noise, over-sharpening, compression look), dark camera borders/vignette.
- "True first person": the camera does not drive the weapon. The body holds the gun; the gun points where you aim and moves inside the frame, the camera (torso) catches up with a delay. No crosshair, no ammo counter, no HUD.
- Shake modelled on real body-worn cameras (impulsive footstep jolts + handheld micro-jitter), not smooth sine bobs. v0.8 (Sep 2026) rebuilt shake to match real body cams and added procedural/stress-driven reload animation.
- Audio is loud and raw: real body-cam mics clip on gunshots → compression + soft clipping + room reverb is a big realism cue.
- Similar web attempt: three.js forum "Bodycam-inspired FPS shooter prototype" (helmet-cam look via post-processing + physics + gunplay VFX) — confirms the approach works in three.js.

## Assets decision
- Pistol + arms: **procedural in code** (`pistol-model.js`, `arms-model.js`). Reason: parts must be separate for animation (slide, mag, trigger, hands), CC0 rigged arms are rare (GDQuest arms are CC-BY-NC-SA → not allowed), and the matte-black gun against a white clay world is the art direction anyway. A GLB can replace it later behind the same interface.
- Gun sound: start with Web Audio synthesis (`synth.js`). Upgrade in P8 with **The Free Firearm Sound Library** (CC0, Still North Media, OpenGameArt "Prepared SFX Library.7z", 194 MB). Cloud sessions can't reach opengameart → the manager fetches it from the user's computer and commits trimmed .ogg files.
- Fonts: Barlow + Barlow Condensed via @fontsource (Vietnamese subsets verified).

## Libraries
- Rapier `KinematicCharacterController`: `computeColliderMovement`, `computedMovement`, `computedGrounded`, `enableAutostep`, `enableSnapToGround`, `setApplyImpulsesToDynamicBodies(true)`. Ray hits use `hit.timeOfImpact`; `castShape` hits use `time_of_impact`.
- n8ao: `N8AOPass(scene, camera, w, h)` replaces RenderPass; `setQualityMode("Performance"|"Low"|"Medium"|"High"|"Ultra")`, `configuration.{aoRadius, distanceFalloff, intensity, halfRes}`.
- `src/vendor/boot.js` is copied from the manager's multi-device kit: in-app browser stubs (Zalo), `--vh100`, `--sat/--sar/--sab/--sal`, `html.is-touch/is-mobile/...`, `Boot.guard`, `Boot.loop`, `Boot.onPause/onResume`, `Boot.store`, `Boot.watchCanvas`. Read its header comment.
