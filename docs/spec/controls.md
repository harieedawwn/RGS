# Controls  {#controls}

Only: move, look, fire, lean (+ automatic reload, + run). No jump, crouch, ADS, weapon switch.

## PC
- Click the canvas → pointer lock. WASD move, mouse look (default sensitivity 0.0022 rad/px, slider 0.3×–3×), LMB fire (one shot per click), Q / E hold lean, Shift run, R reload, Esc → pause sheet (pointer lock released). Invert Y off by default.

## Touch (landscape forced; portrait shows a rotate screen with a phone icon, no text tip)
Multi-touch: every pointer is tracked by `pointerId`; each control owns at most one pointer; nothing gets stuck on `pointercancel`, `lostpointercapture`, or tab hide.
- **Left 45 % of screen**: floating stick — appears where the thumb lands, radius 58 px (× `--ui`), dead zone 10 %, beyond 92 % = run. Releases snap back.
- **Right 55 %**: drag to look. Sensitivity 0.0042 rad/px (× slider), light smoothing (1-frame average), no acceleration.
- **Fire button**: right side, 84 px, centre at 13 % from right / 30 % from bottom. Press = one shot. **While held, dragging it also looks** (PUBG-style), so the right thumb can fire and aim at once.
- **Lean buttons**: two 56 px buttons left side above the stick zone (left-lean, right-lean), **toggle** (tap on / tap off; tapping the other side switches). Icon: torso tilting.
- **Second fire button** (optional, settings toggle "Nút bắn bên trái", default off): left upper area, for claw players.
- Pause button top-left (inside safe area). No other HUD controls.
- Haptics: `navigator.vibrate(12)` on fire if available and enabled.
- All buttons: pressed state scale .96 + darker fill; never block look drags that start between buttons.

## Gamepad (nice-to-have, P9)
Left stick move, right stick look, RT fire, LB/RB lean, LS click run, X reload.
