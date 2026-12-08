// Pooled Rapier3D dynamic debris shards (glass shards, wood splinters, clay chunks) with strict pool cap & auto-despawn.
import * as THREE from 'three';
import { clayGlassMat, clayWoodMat, clayMat } from './props/clay.js';

export const DEBRIS_CFG = {
  max: 48,
  life: [6.0, 8.0],
  speed: [2.2, 5.4],
  spread: 0.85,
  spin: 18,
  friction: 0.45,
  restitution: 0.24,
  mass: { glass: 0.035, wood: 0.06, clay: 0.07 },
  halfExtents: [0.028, 0.008, 0.022],
};

let shardGeos = null;
function getShardGeos() {
  if (shardGeos) return shardGeos;
  // Thin angular glass shard (triangular wedge)
  const gShape = new THREE.Shape();
  gShape.moveTo(-0.032, -0.022); gShape.lineTo(0.038, -0.012); gShape.lineTo(0.008, 0.036); gShape.closePath();
  const glassA = new THREE.ExtrudeGeometry(gShape, { depth: 0.005, bevelEnabled: false });
  glassA.center();

  const gShape2 = new THREE.Shape();
  gShape2.moveTo(-0.026, -0.028); gShape2.lineTo(0.028, -0.020); gShape2.lineTo(0.032, 0.024); gShape2.lineTo(-0.018, 0.028); gShape2.closePath();
  const glassB = new THREE.ExtrudeGeometry(gShape2, { depth: 0.005, bevelEnabled: false });
  glassB.center();

  // Elongated wood splinter chip
  const wood = new THREE.BoxGeometry(0.085, 0.014, 0.024);
  const clay = new THREE.BoxGeometry(0.042, 0.032, 0.036);
  shardGeos = { glass: [glassA, glassB], wood: [wood], clay: [clay] };
  return shardGeos;
}

/** Creates a strictly capped 48-body Rapier DEBRIS pool attached to phys.debris. */
export function createDebris(phys, scene) {
  const { world, RAPIER } = phys, c = DEBRIS_CFG;
  const geos = getShardGeos();
  const mats = { glass: clayGlassMat(), wood: clayWoodMat(), clay: clayMat() };
  const [hx, hy, hz] = c.halfExtents;
  const items = [];

  for (let i = 0; i < c.max; i++) {
    const mesh = new THREE.Mesh(geos.glass[i & 1], mats.glass);
    mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = false;
    scene.add(mesh);
    const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, -60 - i, 0)
      .setCanSleep(true).setLinearDamping(0.06).setAngularDamping(0.28).setEnabled(false));
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(hx, hy, hz)
        .setMass(c.mass.glass)
        .setCollisionGroups(phys.groups.debris)
        .setFriction(c.friction)
        .setRestitution(c.restitution),
      body
    );
    const rec = {
      body, mesh,
      p0: { x: 0, y: -60 - i, z: 0 },
      q0: { x: 0, y: 0, z: 0, w: 1 },
      home: { x: 0, y: -60 - i, z: 0 },
      homeQ: { x: 0, y: 0, z: 0, w: 1 },
      homeEnabled: false, homeVisible: false, isDebris: true,
    };
    phys.dynamics.push(rec);
    items.push({ rec, body, mesh, age: 0, maxAge: c.life[0], live: false });
  }

  let next = 0, activeCount = 0;
  const P = { x: 0, y: 0, z: 0 }, Q = { x: 0, y: 0, z: 0, w: 1 };
  const V = { x: 0, y: 0, z: 0 }, W = { x: 0, y: 0, z: 0 };
  const _dir = new THREE.Vector3(), _up = new THREE.Vector3(), _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3();
  const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

  function kill(it) {
    if (!it.live) return;
    it.live = false;
    activeCount = Math.max(0, activeCount - 1);
    it.mesh.visible = false;
    it.body.setEnabled(false);
  }

  const api = {
    items,
    get activeCount() { return activeCount; },
    /** Burst `count` tumbling shards along `dir` with tangent spread & spin. Zero per-call allocations. */
    spawnBurst({ pos, dir, count = 7, kind = 'glass', speed = c.speed, spread = c.spread, scale = 1, area = 0.04 }) {
      const mat = mats[kind] || mats.clay;
      const gList = geos[kind] || geos.clay;
      _dir.set(dir.x, dir.y, dir.z);
      if (_dir.lengthSq() < 1e-6) _dir.set(0, 0, -1);
      else _dir.normalize();
      _up.set(Math.abs(_dir.y) > 0.9 ? 1 : 0, Math.abs(_dir.y) > 0.9 ? 0 : 1, 0);
      _t1.crossVectors(_dir, _up).normalize();
      _t2.crossVectors(_dir, _t1);

      for (let i = 0; i < count; i++) {
        const it = items[next];
        next = (next + 1) % c.max;
        if (!it.live) { it.live = true; activeCount++; }
        const s = scale * (0.7 + Math.random() * 0.65);
        it.mesh.geometry = gList[i % gList.length];
        it.mesh.material = mat;
        it.mesh.scale.setScalar(s);

        const ox = (Math.random() - 0.5) * area * 2;
        const oy = (Math.random() - 0.5) * area * 2;
        const oz = (Math.random() - 0.5) * area * 0.5;
        P.x = pos.x + _t1.x * ox + _t2.x * oy + _dir.x * oz;
        P.y = pos.y + _t1.y * ox + _t2.y * oy + _dir.y * oz;
        P.z = pos.z + _t1.z * ox + _t2.z * oy + _dir.z * oz;

        _e.set(Math.random() * Math.PI * 2, Math.random() * Math.PI * 2, Math.random() * Math.PI * 2);
        _q.setFromEuler(_e);
        Q.x = _q.x; Q.y = _q.y; Q.z = _q.z; Q.w = _q.w;

        const ang = Math.random() * Math.PI * 2;
        const sp = Math.random() * spread;
        const spd = speed[0] + Math.random() * (speed[1] - speed[0]);
        _v.copy(_dir).addScaledVector(_t1, Math.cos(ang) * sp).addScaledVector(_t2, Math.sin(ang) * sp).normalize().multiplyScalar(spd);
        V.x = _v.x; V.y = _v.y + 0.55 + Math.random() * 0.6; V.z = _v.z;
        W.x = (Math.random() - 0.5) * c.spin;
        W.y = (Math.random() - 0.5) * c.spin;
        W.z = (Math.random() - 0.5) * c.spin;

        const b = it.body;
        b.setEnabled(true);
        b.setTranslation(P, true); b.setRotation(Q, true); b.setLinvel(V, true); b.setAngvel(W, true);
        it.rec.p0.x = P.x; it.rec.p0.y = P.y; it.rec.p0.z = P.z;
        it.rec.q0.x = Q.x; it.rec.q0.y = Q.y; it.rec.q0.z = Q.z; it.rec.q0.w = Q.w;
        it.mesh.position.set(P.x, P.y, P.z);
        it.mesh.quaternion.set(Q.x, Q.y, Q.z, Q.w);
        it.mesh.visible = true;
        it.age = 0;
        it.maxAge = c.life[0] + Math.random() * (c.life[1] - c.life[0]);
      }
    },
    update(dt) {
      for (let i = 0; i < c.max; i++) {
        const it = items[i];
        if (it.live && (it.age += dt) >= it.maxAge) kill(it);
      }
    },
    clear() {
      for (let i = 0; i < c.max; i++) kill(items[i]);
    },
  };
  phys.debris = api;
  return api;
}
