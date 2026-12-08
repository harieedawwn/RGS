// Pooled physics debris: ejected brass casings (feel.md#fx) and dropped magazines (feel.md#reload).
import * as THREE from 'three';
import { TIER } from '../core/settings.js';
import { GROUP, groups } from '../world/physics.js';

export const CASING_CFG = {
  r: 0.0045, len: 0.019, mass: 0.008, color: 0xc29e5e, metalness: 0.9, roughness: 0.24,
  vel: { right: [2.2, 0.4], up: [1.6, 0.3], back: 0.4 }, spin: 34, ejectDelay: 0.020, life: 30,
  clink: { dv: 0.9, max: 2 }, friction: 0.5, restitution: 0.35,
  mag: { size: [0.021, 0.095, 0.045], center: [0, -0.056, 0.004], mass: 0.08, life: 10, drop: -0.6 },
};
const CAST = groups(GROUP.CASING, GROUP.WORLD | GROUP.PROPS);

/** Generic pool of small dynamic bodies. hit(i, speed) fires on the first `maxHits` bounces of each spawn. */
function createPool(phys, scene, n, makeMesh, colliderDesc, mass, opts) {
  const { world, RAPIER } = phys, items = [];
  for (let i = 0; i < n; i++) {
    const mesh = makeMesh(); mesh.visible = false; scene.add(mesh);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -50 - i, 0).setCcdEnabled(true).setCanSleep(true)
      .setLinearDamping(0.05).setAngularDamping(0.4).setEnabled(false));
    world.createCollider(colliderDesc().setMass(mass).setCollisionGroups(CAST).setFriction(opts.friction).setRestitution(opts.restitution), body);
    const rec = { body, mesh, p0: { x: 0, y: -50, z: 0 }, q0: { x: 0, y: 0, z: 0, w: 1 }, home: { x: 0, y: -50 - i, z: 0 } };
    items.push({ rec, body, mesh, age: 0, live: false, hits: 0, lvx: 0, lvy: 0, lvz: 0 });
  }
  opts.g = phys.world.gravity.y * phys.world.timestep;
  let next = 0;
  const pool = {
    items,
    spawn(p, q, v, w) {
      const it = items[next]; next = (next + 1) % n;
      if (!it.live) phys.dynamics.push(it.rec);
      const b = it.body;
      b.setEnabled(true);
      b.setTranslation(p, true); b.setRotation(q, true); b.setLinvel(v, true); b.setAngvel(w, true);
      it.rec.p0.x = p.x; it.rec.p0.y = p.y; it.rec.p0.z = p.z; Object.assign(it.rec.q0, q);
      it.mesh.position.set(p.x, p.y, p.z); it.mesh.quaternion.set(q.x, q.y, q.z, q.w); it.mesh.visible = true;
      it.age = 0; it.live = true; it.hits = 0; it.lvx = v.x; it.lvy = v.y; it.lvz = v.z;
      return it;
    },
    kill(it) {
      it.live = false; it.mesh.visible = false; it.body.setEnabled(false);
      const k = phys.dynamics.indexOf(it.rec); if (k >= 0) phys.dynamics.splice(k, 1);
    },
    /** once per physics step (after world.step): bounce detection */
    step() {
      for (const it of items) {
        if (!it.live || it.hits >= opts.maxHits || it.body.isSleeping()) continue;
        const v = it.body.linvel(), dx = v.x - it.lvx, dy = v.y - it.lvy, dz = v.z - it.lvz;
        const gy = dy - opts.g, dv = Math.sqrt(dx * dx + gy * gy + dz * dz);
        if (dv > opts.dv) { it.hits++; opts.onHit?.(it, dv); }
        it.lvx = v.x; it.lvy = v.y; it.lvz = v.z;
      }
    },
    update(dt) { for (const it of items) if (it.live && (it.age += dt) > opts.life) pool.kill(it); },
  };
  return pool;
}

export function createCasings(phys, scene, { onClink } = {}) {
  const c = CASING_CFG, R = phys.RAPIER;
  const geo = new THREE.CylinderGeometry(c.r, c.r, c.len, 10, 1); geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: c.color, metalness: c.metalness, roughness: c.roughness });
  const pool = createPool(phys, scene, TIER.pools.casings, () => { const m = new THREE.Mesh(geo, mat); m.castShadow = true; return m; },
    () => R.ColliderDesc.cylinder(c.len / 2, c.r).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }), c.mass,
    { friction: c.friction, restitution: c.restitution, dv: c.clink.dv, maxHits: c.clink.max, life: c.life, onHit: (it, dv) => onClink?.(it.mesh.position, dv, it.hits) });
  const v = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Quaternion(), qLive = new THREE.Quaternion();
  const P = { x: 0, y: 0, z: 0 }, Q = { x: 0, y: 0, z: 0, w: 1 }, V = { x: 0, y: 0, z: 0 }, W = { x: 0, y: 0, z: 0 };
  // Zero-allocation slide-synced ejection queue
  const pending = new Float32Array(8);
  let pendingCount = 0, queuedFresh = 0;

  const api = {
    pool,
    /** port: Object3D on the gun; gunQ: gun world quaternion; base: shooter velocity (THREE.Vector3) */
    eject(port, gunQ, base) {
      const C = c.vel, rnd = (a, s) => a + (Math.random() * 2 - 1) * s;
      port.getWorldPosition(p);
      v.set(rnd(C.right[0], C.right[1]), rnd(C.up[0], C.up[1]), C.back).applyQuaternion(gunQ).add(base);
      q.copy(gunQ);
      P.x = p.x; P.y = p.y; P.z = p.z; Q.x = q.x; Q.y = q.y; Q.z = q.z; Q.w = q.w; V.x = v.x; V.y = v.y; V.z = v.z;
      v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(c.spin);
      W.x = v.x; W.y = v.y; W.z = v.z;
      pool.spawn(P, Q, V, W);
    },
    queueEject(delay = c.ejectDelay) {
      if (pendingCount < pending.length) {
        pending[pendingCount++] = Math.max(0, delay);
        queuedFresh++;
      }
    },
    tickEject(dt, port, gunRoot, base, onPortOpen) {
      const mature = pendingCount - queuedFresh;
      queuedFresh = 0;
      if (mature <= 0) return;
      let i = 0, limit = mature;
      while (i < limit) {
        pending[i] -= dt;
        if (pending[i] <= 0) {
          gunRoot.getWorldQuaternion(qLive);
          api.eject(port, qLive, base);
          onPortOpen?.(port, qLive);
          pending[i] = pending[--limit];
          pending[limit] = pending[--pendingCount];
        } else {
          i++;
        }
      }
    },
    get pendingCount() { return pendingCount; },
  };
  return api;
}

/** Dropped magazines: a copy of the pistol's magazine part becomes a physics body for `mag.life` seconds. */
export function createMagDrops(phys, scene, magPart, { onHit } = {}) {
  const c = CASING_CFG.mag, R = phys.RAPIER, [w, h, d] = c.size;
  const make = () => { const g = new THREE.Group(); const inner = magPart.clone(true); inner.position.set(-c.center[0], -c.center[1], -c.center[2]); g.add(inner); g.traverse((o) => { o.castShadow = true; }); return g; };
  const pool = createPool(phys, scene, TIER.pools.mags, make, () => R.ColliderDesc.cuboid(w / 2, h / 2, d / 2), c.mass,
    { friction: 0.6, restitution: 0.2, dv: 1.0, maxHits: 1, life: c.life, onHit: (it, dv) => onHit?.(it.mesh.position, dv) });
  const p = new THREE.Vector3(), q = new THREE.Quaternion(), v = new THREE.Vector3();
  const P = { x: 0, y: 0, z: 0 }, Q = { x: 0, y: 0, z: 0, w: 1 }, V = { x: 0, y: 0, z: 0 }, W = { x: 0, y: 0, z: 0 };
  return {
    pool,
    drop(gunRoot, base) {
      p.set(c.center[0], c.center[1], c.center[2]); magPart.localToWorld(p); gunRoot.getWorldQuaternion(q);
      v.set(0, c.drop, 0).applyQuaternion(q).add(base);
      P.x = p.x; P.y = p.y; P.z = p.z; Q.x = q.x; Q.y = q.y; Q.z = q.z; Q.w = q.w; V.x = v.x; V.y = v.y; V.z = v.z;
      W.x = (Math.random() - 0.5) * 3; W.y = (Math.random() - 0.5) * 2; W.z = (Math.random() - 0.5) * 3;
      pool.spawn(P, Q, V, W);
    },
  };
}
