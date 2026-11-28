# Design (locked)

## Concept
**"Footage"** — the whole product is the body camera itself. The world is a clean white clay model; the only HUD is the camera's own on-screen display (OSD): a timestamp, device id and a red recording dot, like evidence footage. Menus are the camera's minimal settings screens. One signature: the **REC dot + live timestamp**, which also turns into the transition (menu → game: the frame "starts recording": a 420 ms black-to-image fade with the OSD typing in its numbers).

## Tokens (`src/styles/tokens.css` — already written, extend there)
- Ink #111214 · Paper #f2f1ee · Fog #c9c7c1 · Line rgba(17,18,20,.14) · Rec #e5372b (the only accent; used for REC dot, primary button focus ring, danger) .
- Fonts: Barlow Condensed 600 (display, wordmark, OSD), Barlow 400/500/600 (text). Tabular numbers for all readouts.
- Radius: 6 (buttons, segmented), 12 (sheets). Shape language: squared, thin 1 px lines, no shadows except the sheet (one soft neutral shadow).
- Motion: entrances `cubic-bezier(.16,1,.3,1)` 380 ms, UI feedback 160 ms, exits 220 ms; reduced motion → crossfade 120 ms.
- Touch targets ≥ 44 px; on-screen game buttons are translucent ink circles (rgba(17,18,20,.32)) with a 1.5 px paper stroke icon; pressed = .46 fill + scale .96.

## Screens
- **Menu** (over a slow-drifting live render of the selected map through the lens pass): left column — wordmark "RGS" (Barlow Condensed 600, 18vh), one-line subtitle "Realistic Gun Simulator", map list (name + small live thumbnail, selected = 1 px ink outline + REC dot), primary button "Vào bắn", secondary "Cài đặt". Right side stays open to the image.
- **In game OSD** (top-right, small, paper text with 1 px ink shadow for legibility — not a glow): `● REC  2026-11-28  14:05:33`, second line `RGS BODY 1 · X1`. Top-left: pause icon button. Nothing else (no crosshair, no ammo).
- **Pause sheet** (side panel on landscape): "Tiếp tục", "Đồ hoạ" segmented (Thấp · Vừa · Cao · Tối đa) with a one-line current FPS readout, "Độ nhạy" slider, "Âm lượng" slider, "Rung" switch (touch only), "Nút bắn bên trái" switch (touch only), "Về menu".
- **Rotate screen** (portrait phones): phone outline icon rotating 90°, no text needed beyond "Xoay ngang".
- Loading: thin progress line under the wordmark, no spinner.

## Bans (from the user's art direction)
No gradients, neon, glow, bloom, coloured shadows, glassmorphism/backdrop-filter, emoji, decorative blobs/grids/dots, pill buttons everywhere, "01/02/03" labels, decorative mono or wide-tracked caps (the OSD is functional, keep it small), italic accent words, centred hero slogans, a column of buttons in the middle of the screen, hint/tip boxes or text explaining controls. Sound: no arcade blips, no music.

## UI sounds
Menu taps use the same mic chain with a quiet dry "tách + cộc" (art-direction recipe: noise 4 ms HP 3 kHz + sine 160 Hz dropping 15 % in 60 ms). Keep very low (−18 dB).
