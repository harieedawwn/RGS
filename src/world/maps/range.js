// Interconnected 3-Zone Clay Physics & Tactical CQB Complex (destruction / mechanical / cqb).
import * as THREE from 'three';
import { rbox, clayMat, CLAY } from '../props/clay.js';
import { spawnProp } from '../props/index.js';
import { CAN } from '../props/can.js';
import { BOTTLE } from '../props/bottle.js';

export const RANGE_CFG = {
  height: 3.4,
  wallT: 0.24,
  doorGap: 1.40,
  doorLeafW: 1.20,
  doorLeafH: 2.14,
  doorLintelY: 2.24,
  winSill: 1.05,
  winHead: 2.15,
  ramp: { cx: 11.7, cy: 0.40, cz: -2.4, w: 2.6, h: 0.12, d: 5.4, tilt: 0.16 },
  cqbLight: { color: 0xffd7a8, intensity: 5.8, distance: 14, decay: 1.65, y: 2.85 },
  zones: [
    {
      id: 'destruction',
      index: 1,
      name: 'Khu 1 · Phá hủy & đổ vỡ',
      acoustics: 'indoor-large',
      spawn: { x: 0, y: 0.1, z: 11.2, yaw: 0 },
      bounds: { minX: -4.0, maxX: 4.0, minZ: -10.0, maxZ: 13.0 },
    },
    {
      id: 'mechanical',
      index: 2,
      name: 'Khu 2 · Cơ khí & mục tiêu',
      acoustics: 'indoor-large',
      spawn: { x: 8.6, y: 0.1, z: 11.2, yaw: 0 },
      bounds: { minX: 4.0, maxX: 14.0, minZ: -10.0, maxZ: 13.0 },
    },
    {
      id: 'cqb',
      index: 3,
      name: 'Khu 3 · Phòng hẹp CQB',
      acoustics: 'indoor-small',
      spawn: { x: -6.2, y: 0.1, z: 10.8, yaw: 0 },
      bounds: { minX: -14.0, maxX: -4.0, minZ: -6.0, maxZ: 13.0 },
    },
  ],
};

/** Pure spatial lookup returning the active zone record for world position (x, z). */
export function zoneAt(x, z, zones = RANGE_CFG.zones) {
  for (let i = 0; i < zones.length; i++) {
    const b = zones[i].bounds;
    if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) return zones[i];
  }
  if (x < -4.0) return zones[2];
  if (x > 4.0) return zones[1];
  return zones[0];
}

function box(ctx, cx, cy, cz, w, h, d, color = CLAY.wall, r = 0.018) {
  const m = rbox(w, h, d, r, clayMat(color));
  m.position.set(cx, cy, cz);
  ctx.scene.add(m);
  m.updateMatrixWorld(true);
  ctx.phys.addStatic(m, ctx.phys.RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2));
  return m;
}

/** Wall segment along X from x0..x1 at fixed z, spanning y0..y1. */
function wallX(ctx, x0, x1, z, y0 = 0, y1 = RANGE_CFG.height, color = CLAY.wall) {
  const w = x1 - x0, h = y1 - y0;
  if (w <= 0.01 || h <= 0.01) return null;
  return box(ctx, (x0 + x1) / 2, (y0 + y1) / 2, z, w, h, RANGE_CFG.wallT, color);
}

/** Wall segment along Z from z0..z1 at fixed x, spanning y0..y1. */
function wallZ(ctx, z0, z1, x, y0 = 0, y1 = RANGE_CFG.height, color = CLAY.wall) {
  const d = z1 - z0, h = y1 - y0;
  if (d <= 0.01 || h <= 0.01) return null;
  return box(ctx, x, (y0 + y1) / 2, (z0 + z1) / 2, RANGE_CFG.wallT, h, d, color);
}

/** Build a tracked prop spawner that counts props per zone for diagnostics/tests. */
function makeSpawner(ctx, stats) {
  return (zoneId, propId, x, y, z, ry = 0, opts) => {
    const m = spawnProp(ctx, propId, x, y, z, ry, opts);
    stats[zoneId] = (stats[zoneId] || 0) + 1;
    stats.total++;
    return m;
  };
}

function buildShell(ctx) {
  const H = RANGE_CFG.height, T = RANGE_CFG.wallT;
  // Continuous clay floor across all 3 zones
  box(ctx, 0, -0.25, 1.5, 34, 0.5, 28, CLAY.floor, 0.01);

  // Outer perimeter walls
  wallX(ctx, -4.0 - T, 14.0 + T, -10.0 - T / 2);                // North wall (Zones 1 & 2)
  wallX(ctx, -14.0 - T, -4.0, -6.0 - T / 2);                    // North wall (Zone 3)
  wallX(ctx, -14.0 - T, 14.0 + T, 13.0 + T / 2);                // South wall (All zones)
  wallZ(ctx, -10.0 - T, 13.0 + T, 14.0 + T / 2);                // East outer wall (Zone 2)
  wallZ(ctx, -6.0 - T, 13.0 + T, -14.0 - T / 2);                // West outer wall (Zone 3)

  // Zone 1 <-> Zone 2 divider at x = +4.0 with 2.4 m walkable doorway (z = 7.6 .. 10.0)
  wallZ(ctx, -10.0, 7.6, 4.0);
  wallZ(ctx, 10.0, 13.0, 4.0);
  wallZ(ctx, 7.6, 10.0, 4.0, 2.6, H);

  // Zone 1 <-> Zone 3 divider at x = -4.0 with 2.0 m walkable hallway doorway (z = 7.8 .. 9.8)
  wallZ(ctx, -10.0, 7.8, -4.0);
  wallZ(ctx, 9.8, 13.0, -4.0);
  wallZ(ctx, 7.8, 9.8, -4.0, 2.5, H);

  // Ceilings: Zones 1 & 2 let directional sun shafts in; Zone 3 casts shadow for CQB interior mood
  box(ctx, 5.0, H + 0.1, 1.5, 18.4, 0.2, 23.6, CLAY.wall, 0.01).castShadow = false;
  box(ctx, -9.0, H + 0.1, 3.5, 10.4, 0.2, 19.6, CLAY.wall, 0.01).castShadow = true;
}

function buildZone1(ctx, add) {
  const z = 'destruction', canH = CAN.h, botH = BOTTLE.h;

  // Workbench lined with shatterable bottles & cans
  add(z, 'bench', 1.95, 0, 6.8, 0);
  [[-0.65, 'bottle'], [-0.38, 'can'], [-0.10, 'bottle'], [0.18, 'can'], [0.46, 'bottle'], [0.70, 'can']].forEach(([dx, id]) => {
    const hh = id === 'can' ? canH / 2 : botH / 2;
    add(z, id, 1.95 + dx, 0.90 + hh + 0.002, 6.8);
  });

  // Framed twin glass-pane wall on left-front firing bay
  add(z, 'glass-pane', -2.42, 0, 5.5, 0.08);
  add(z, 'glass-pane', -1.28, 0, 5.4, -0.05);

  // Multi-tier 4-3-2-1 can pyramid (10 cans) on a low clay plinth in center lane
  const pH = 0.46, pX = 0.05, pZ = 4.2;
  box(ctx, pX, pH / 2, pZ, 0.84, pH, 0.44, CLAY.prop, 0.012);
  const dx = 0.072;
  for (let row = 0; row < 4; row++) {
    const count = 4 - row;
    const xStart = pX - ((count - 1) * dx) / 2;
    const y = pH + canH / 2 + row * (canH + 0.0015) + 0.002;
    for (let i = 0; i < count; i++) add(z, 'can', xStart + i * dx, y, pZ);
  }

  // Row of 8 tall domino slabs for chain-reaction toppling downrange along -Z
  const domH = 0.74, domD = 0.065;
  for (let i = 0; i < 8; i++) {
    add(z, 'crate', -2.15, domH / 2 + 0.002, 2.7 - i * 0.37, 0, { w: 0.36, h: domH, d: domD, mass: 1.35, radius: 0.008 });
  }

  // Two-tier breakable plank shelf holding crates, bottles, and cans
  const sx = 1.65, sz = 1.4, pilH = 0.72, plankT = 0.038;
  box(ctx, sx - 0.66, pilH / 2, sz, 0.18, pilH, 0.40, CLAY.prop, 0.01);
  box(ctx, sx + 0.66, pilH / 2, sz, 0.18, pilH, 0.40, CLAY.prop, 0.01);
  const p1Y = pilH + plankT / 2 + 0.001;
  add(z, 'plank', sx, p1Y, sz, 0, { len: 1.48, w: 0.34 });
  const cH = 0.38;
  const cY = pilH + plankT + cH / 2 + 0.003;
  add(z, 'crate', sx - 0.36, cY, sz, 0, { w: 0.36, h: cH, d: 0.32, mass: 4.2 });
  add(z, 'crate', sx + 0.36, cY, sz, 0, { w: 0.36, h: cH, d: 0.32, mass: 4.2 });
  const p2Y = pilH + plankT + cH + plankT / 2 + 0.005;
  add(z, 'plank', sx, p2Y, sz, 0, { len: 1.24, w: 0.28 });
  const topY = p2Y + plankT / 2 + 0.003;
  add(z, 'bottle', sx - 0.34, topY + botH / 2, sz);
  add(z, 'can', sx - 0.10, topY + canH / 2, sz);
  add(z, 'can', sx + 0.12, topY + canH / 2, sz);
  add(z, 'bottle', sx + 0.36, topY + botH / 2, sz);

  // Backstop target & crate stack at far end of Zone 1
  add(z, 'target-stand', -0.2, 0, -4.8, 0);
  add(z, 'crate', 2.2, 0.252, -5.6, 0.12);
  add(z, 'crate', 2.2, 0.754, -5.6, -0.08);
}

function buildZone2(ctx, add) {
  const z = 'mechanical', R = RANGE_CFG.ramp, canH = CAN.h, botH = BOTTLE.h;

  // 3 staggered reactive steel poppers
  add(z, 'steel-target', 5.4, 0, 3.4, 0, { mode: 'popper' });
  add(z, 'steel-target', 6.9, 0, -0.8, 0, { mode: 'popper' });
  add(z, 'steel-target', 5.6, 0, -5.4, 0, { mode: 'popper' });

  // 2 top-hinged swinging steel pendulums
  add(z, 'steel-target', 8.6, 0, 1.2, 0, { mode: 'pendulum' });
  add(z, 'steel-target', 7.9, 0, -4.4, 0, { mode: 'pendulum' });

  // 2 overhead 2-link chained hanging targets
  add(z, 'hanging-target', 6.1, 0, -2.8, 0.08);
  add(z, 'hanging-target', 9.2, 0, -6.2, -0.08);

  // 2 classic hinged target stands
  add(z, 'target-stand', 5.4, 0, 0.4, 0.05);
  add(z, 'target-stand', 7.4, 0, -7.8, 0);

  // Inclined clay rolling ramp (slopes down toward +Z shooter) with side guide curbs & back plinth
  const ramp = rbox(R.w, R.h, R.d, 0.012, clayMat(CLAY.prop));
  ramp.position.set(R.cx, R.cy, R.cz);
  ramp.rotation.x = R.tilt;
  ctx.scene.add(ramp);
  ramp.updateMatrixWorld(true);
  ctx.phys.addStatic(ramp, ctx.phys.RAPIER.ColliderDesc.cuboid(R.w / 2, R.h / 2, R.d / 2));

  // Visual support plinth under the elevated uphill end of the ramp
  box(ctx, R.cx, 0.36, R.cz - R.d / 2 + 0.35, R.w - 0.1, 0.72, 0.65, CLAY.prop, 0.01);

  // Side guide curbs along ramp so rolling barrels track cleanly into the bowling pins
  for (const sx of [-1, 1]) {
    const curb = rbox(0.08, 0.14, R.d, 0.008, clayMat(CLAY.prop));
    curb.position.set(R.cx + sx * (R.w / 2 + 0.04), R.cy + 0.07, R.cz);
    curb.rotation.x = R.tilt;
    ctx.scene.add(curb);
    curb.updateMatrixWorld(true);
    ctx.phys.addStatic(curb, ctx.phys.RAPIER.ColliderDesc.cuboid(0.04, 0.07, R.d / 2));
  }

  // Exact ramp top surface helper: yTop(worldZ)
  const cosT = Math.cos(R.tilt), tanT = Math.tan(R.tilt);
  const rampTop = (wz) => R.cy + (R.h / 2) / cosT - (wz - R.cz) * tanT;

  // 2 laying 14 kg barrels held uphill by 2 shootable wooden chock wedges
  const bz = -4.0, wz = -3.68;
  const barrelY = rampTop(bz) + 0.27 / cosT + 0.002;
  const wedgeY = rampTop(wz) + 0.075 / cosT + 0.002;
  for (const bx of [R.cx - 0.56, R.cx + 0.56]) {
    add(z, 'barrel', bx, barrelY, bz, 0, { laying: true });
    add(z, 'wedge', bx, wedgeY, wz, Math.PI);
  }

  // Bowling cluster of cans and bottles downrange at bottom of ramp (z = 2.0 .. 3.1)
  const pins = [
    [R.cx, 2.0, 'bottle'],
    [R.cx - 0.36, 2.45, 'can'], [R.cx, 2.45, 'bottle'], [R.cx + 0.36, 2.45, 'can'],
    [R.cx - 0.64, 2.90, 'bottle'], [R.cx - 0.22, 2.90, 'can'], [R.cx + 0.22, 2.90, 'can'], [R.cx + 0.64, 2.90, 'bottle'],
    [R.cx - 0.42, 3.32, 'can'], [R.cx + 0.42, 3.32, 'can'],
  ];
  for (const [px, pz, id] of pins) {
    add(z, id, px, (id === 'can' ? canH / 2 : botH / 2) + 0.002, pz);
  }
}

function buildZone3(ctx, add) {
  const z = 'cqb', H = RANGE_CFG.height, sill = RANGE_CFG.winSill, head = RANGE_CFG.winHead;
  const dw = RANGE_CFG.doorLeafW, dh = RANGE_CFG.doorLeafH, dl = RANGE_CFG.doorLintelY, halfGap = RANGE_CFG.doorGap / 2;

  // Partition Wall A (z = 6.2): Peek window [-11.4..-9.2] + Breach Door 1 at x = -6.2
  const d1x = -6.2;
  wallX(ctx, -14.0, -11.4, 6.2);
  wallX(ctx, -11.4, -9.2, 6.2, 0, sill);
  wallX(ctx, -11.4, -9.2, 6.2, head, H);
  wallX(ctx, -9.2, d1x - halfGap, 6.2);
  wallX(ctx, d1x - halfGap, d1x + halfGap, 6.2, dl, H);
  wallX(ctx, d1x + halfGap, -4.0, 6.2);
  add(z, 'door', d1x, 0, 6.2, 0, { w: dw, h: dh, swingDir: 1 });

  // Mid CQB corridor (z = 0.8 .. 6.2): tight corner baffle + interior glass partition + half-wall + popper
  wallX(ctx, -6.5, -4.0, 3.5);                                  // East corner baffle for Q/E pieing
  box(ctx, -11.5, 0.55, 3.5, 1.5, 1.10, 0.24, CLAY.prop, 0.012); // Waist-high cover
  add(z, 'glass-pane', -8.3, 0, 3.5, Math.PI / 2);              // Interior shatterable glass partition
  add(z, 'steel-target', -12.1, 0, 2.2, 0.22, { mode: 'popper' });

  // Partition Wall B (z = 0.8): Breach Door 2 at x = -10.2 + Peek window [-7.4..-5.4]
  const d2x = -10.2;
  wallX(ctx, -14.0, d2x - halfGap, 0.8);
  wallX(ctx, d2x - halfGap, d2x + halfGap, 0.8, dl, H);
  wallX(ctx, d2x + halfGap, -7.4, 0.8);
  wallX(ctx, -7.4, -5.4, 0.8, 0, sill);
  wallX(ctx, -7.4, -5.4, 0.8, head, H);
  wallX(ctx, -5.4, -4.0, 0.8);
  add(z, 'door', d2x, 0, 0.8, 0, { w: dw, h: dh, swingDir: 1 });

  // Back killhouse room (z = -6.0 .. 0.8): center divider baffle + CQB targets & crates
  wallZ(ctx, -3.8, -1.6, -8.6);
  add(z, 'target-stand', -6.2, 0, -4.3, 0);
  add(z, 'target-stand', -11.8, 0, -4.4, 0.16);
  add(z, 'steel-target', -12.2, 0, -1.7, 0.26, { mode: 'popper' });
  add(z, 'crate', -6.4, 0.252, -1.5, 0.2);
  add(z, 'crate', -10.6, 0.252, -4.6, 0);
  add(z, 'bottle', -10.72, 0.502 + BOTTLE.h / 2 + 0.002, -4.6);
  add(z, 'bottle', -10.48, 0.502 + BOTTLE.h / 2 + 0.002, -4.6);

  // Subtle warm interior point lights so muzzle flash & bodycam auto-exposure contrast sharply inside CQB
  const L = RANGE_CFG.cqbLight;
  for (const [lx, lz] of [[-8.6, 8.0], [-9.2, -2.2]]) {
    const pt = new THREE.PointLight(L.color, L.intensity, L.distance, L.decay);
    pt.position.set(lx, L.y, lz);
    pt.name = 'cqb_light';
    ctx.scene.add(pt);
  }
}

export default {
  id: 'range',
  name: 'Tổ hợp Trường bắn 3 Khu',
  acoustics: RANGE_CFG.zones[0].acoustics,
  spawn: RANGE_CFG.zones[0].spawn,
  zones: RANGE_CFG.zones,
  zoneAt,
  build(ctx) {
    const stats = { destruction: 0, mechanical: 0, cqb: 0, total: 0 };
    const add = makeSpawner(ctx, stats);
    buildShell(ctx);
    buildZone1(ctx, add);
    buildZone2(ctx, add);
    buildZone3(ctx, add);
    ctx.sun?.target.position.set(0, 0, 0);
    return stats;
  },
};
