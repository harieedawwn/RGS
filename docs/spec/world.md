# World: physics, props, maps

## Physics  {#physics}
- Rapier world, fixed step 1/60 with accumulator (max 3 substeps), render interpolates dynamic bodies.
- Registry in `physics.js`: `collider.handle → { mesh, surface, body }`. Static geometry = cuboid/convex colliders (never trimesh for dynamic bodies). Map walls/floors may use trimesh or cuboids.
- Dynamic bodies sleep when still; bodies falling below y −20 are reset.
- Collision groups: world, props, player, casings (casings collide with world + props, not player), debris.

## Prop kit  {#props}
One file per prop in `src/world/props/`, each exports `{ id, build(opts) → { mesh, colliders, mass, surface } }` and is registered in `props/index.js`. Detail level "medium-low poly": rounded edges, real proportions, 200–3000 tris each. White clay materials (graphics.md#clay).
Must-have list (P6 builds them):
- cafe: square table (static or heavy 25 kg), round table, chair (6 kg, compound collider: seat + back + legs as 1 hull), stool, counter, espresso machine, cups (0.25 kg), glass bottles (0.4 kg), napkin box, menu board, pendant lamp (light source), plant pot, umbrella.
- street/alley: plastic stool (Vietnamese street style, 1 kg), low plastic table, motorbike (static, simple but recognisable), trash bin (dynamic 8 kg), cardboard boxes (stackable, 1.5 kg), crates (12 kg), gas canister, AC units on walls, electric poles + cable bundles (static, thin tubes), shop shutters, signs as blank boards (no text), water barrels.
- indoor: shelves, cabinets, desk, monitor, office chair, doors (static frames; doors are dynamic hinged bodies with a revolute joint, P7), paper stacks, pallets, oil drums (20 kg), cans (0.35 kg, the classic target).
- range: target stand (paper target as white board with a subtle printed ring via geometry, hinged so it swings on hit), bench, sandbags.

## Maps  {#maps}
Each map file exports `{ id, name, acoustics, spawn, build(ctx) }`. Built from boxes + props with real dimensions (doors 0.9×2.1, ceilings 2.8–3.2, tables 0.75 high). Small (≤ 40×40 m) but dense with detail; every map has at least 3 good peek corners and 20+ shootable dynamic props.
1. **Trường bắn** (range, P1–P3 test map): 25 m lane, target stands at 5/10/15 m, a bench with cans and bottles, a wall corner with a doorway for lean tests, crates. Acoustics: indoor large.
2. **Quán cà phê** (P6): two-floor-looking street café (ground floor only walkable + stairs blocked), counter, 8 tables, plastic stools outside on the sidewalk, glass front (shootable panes break into a few pieces, P6 stretch), awning. Acoustics: indoor small / outdoor at the sidewalk (zone-based).
3. **Con hẻm** (P7): narrow Saigon-style alley 2.2–3 m wide, 35 m long with one bend and a side branch, house fronts with shutters, motorbikes, plastic stools, hanging cables, AC units, potted plants, puddles as flat glossy decals. Acoustics: outdoor alley.
4. **Nhà kho** (P7): warehouse with shelving aisles, pallets, drums, an office box with windows and a door, catwalk silhouettes (non-walkable). Acoustics: indoor large.
- Map select in the menu shows name + a live thumbnail (rendered once at load into a canvas, low res).
