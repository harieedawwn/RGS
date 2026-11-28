# Graphics: clay look, bodycam lens, 4 tiers

## Clay look  {#clay}
- World: no textures. `MeshStandardMaterial` white #ecebe7 (walls), #e4e2dd (floor), #f4f3f0 (props), roughness 0.85–0.95, metalness 0. Variation comes only from light, AO and shape. Props may use a slightly different white so silhouettes read. Glass: `MeshPhysicalMaterial` transmission off (too costly) → opacity 0.25, roughness 0.05.
- Bevels everywhere (rounded edges catch light — this is what makes clay look expensive). Use `RoundedBoxGeometry` for boxes, radius 0.006–0.02.
- Lights: one directional "sun" (warm #fff4e6, intensity 2.6) with shadows; `HemisphereLight` sky #dfe8f2 / ground #b9b3a8 intensity 0.9; interiors add 1–3 `SpotLight`s (no shadows below Cao). Tone mapping `AgXToneMapping` (fallback ACES), exposure 1.0. Background: pale sky #dfe5ea + `Fog` matching.
- AO (n8ao) is what sells the clay; on tiers without AO add a cheap contact darkening: dark radial-gradient planes under props (static, baked at map load).

## Bodycam lens pass  {#lens}
One `ShaderPass` (`bodycam-shader.js`), after AO and before output. Order inside the shader:
1. **Barrel distortion** k1 = **0.20**, k2 = 0.05 with zoom compensation so corners stay filled; tiers Thấp use k1 only.
2. **Chromatic aberration**: R/B offset scaled by r², max **0.0035** UV at corners (0 on Thấp).
3. **Motion blur** (rotation): screen-space vector from camera angular velocity this frame (uniform), N samples (0/0/6/10 by tier), clamp 0.03 UV.
4. **Sharpen** (4-tap unsharp, amount 0.35) — body cams over-sharpen.
5. **Sensor curve**: slight desaturation 0.12, lifted blacks +0.015, highlight roll-off, faint cool tint in shadows.
6. **Vignette**: smooth, strong corners (0.45 at corner), plus a dark lens border ring at r > 0.98 (mask of the housing).
7. **Grain**: animated noise σ 0.025 (Thấp 0, Vừa 0.015).
No bloom, no glow.

## Tiers  {#tiers}
| | Thấp (old phones) | Vừa (cheap gaming phones) | Cao (good phones) | Tối đa (laptops, flagships) |
|---|---|---|---|---|
| Render scale × DPR cap | 0.7 × 1 | 0.85 × 1.25 | 1 × 1.5 | 1 × 2 |
| Shadows | 1024 map, updated only when the map loads + every 1 s | 1024, every 2nd frame | 2048 PCFSoft every frame | 4096 PCFSoft (VSM optional) |
| AO (n8ao) | off (contact planes) | off (contact planes) | "Performance", halfRes | "Medium" full res |
| Lens pass | distortion + vignette | + CA + sharpen + grain | + motion blur 6 | + motion blur 10 |
| Antialias | none | FXAA in lens pass | SMAA or MSAA 4 | MSAA 4 + SMAA |
| Particles / decals / casings | 40% / 24 / 6 | 60% / 60 / 12 | 100% / 100 / 24 | 120% / 160 / 40 |
| Muzzle light, prop shadows | no / static only | yes / yes | yes / yes | yes / yes |
| Pistol bevel segments | 2 | 2 | 3 | 3 |

- Auto-pick on first run: Tối đa if desktop (not mobile) and `renderer.capabilities` suggests a discrete GPU or `navigator.hardwareConcurrency ≥ 8`; mobile: `deviceMemory ≥ 8` and cores ≥ 8 → Cao; `deviceMemory ≥ 4` → Vừa; else Thấp. Then a 6 s FPS probe in game: if median < 40 fps, step down one tier once and show a toast "Đã giảm đồ hoạ xuống Vừa". User choice in settings always wins and is persisted (`Boot.store`).
- Changing tier at runtime must not reload the page (rebuild composer, shadow maps, pools).
