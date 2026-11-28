import RAPIER from '@dimforge/rapier3d-compat';

export const PHYS_CFG = { step: 1 / 60, maxSub: 3, gravity: -9.81, killY: -20 };
export const GROUP = { WORLD: 0x1, PROPS: 0x2, PLAYER: 0x4, CASING: 0x8, DEBRIS: 0x10 };
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
const ALL = 0xffff;

export async function createPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: PHYS_CFG.gravity, z: 0 });
  world.timestep = PHYS_CFG.step;
  const registry = new Map();      // collider.handle -> { mesh, surface, body }
  const dynamics = [];             // { body, mesh, prev:{p,q}, home }
  let acc = 0;
  const _ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

  const api = {
    RAPIER, world, registry, dynamics,
    groups: { world: groups(GROUP.WORLD, ALL), props: groups(GROUP.PROPS, ALL), player: groups(GROUP.PLAYER, GROUP.WORLD | GROUP.PROPS) },
    addStatic(mesh, desc, surface = 'clay') {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(mesh.position.x, mesh.position.y, mesh.position.z).setRotation(mesh.quaternion));
      const col = world.createCollider(desc.setCollisionGroups(api.groups.world), body);
      registry.set(col.handle, { mesh, surface, body });
      return body;
    },
    /** instance: { mesh, colliders:[ColliderDesc], mass, surface, joint? }  placed at position */
    addDynamic(inst, x, y, z, ry = 0) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z)
        .setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }).setCanSleep(true).setLinearDamping(0.1).setAngularDamping(0.3));
      const n = inst.colliders.length;
      for (const d of inst.colliders) {
        d.setMass((inst.mass ?? 1) / n).setCollisionGroups(api.groups.props).setFriction(0.7).setRestitution(0.15);
        const col = world.createCollider(d, body);
        registry.set(col.handle, { mesh: inst.mesh, surface: inst.surface, body });
      }
      const t = body.translation(), r = body.rotation();
      const rec = { body, mesh: inst.mesh, p0: { ...t }, q0: { ...r }, home: { x, y, z } };
      dynamics.push(rec);
      inst.mesh.position.set(t.x, t.y, t.z); inst.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      return rec;
    },
    /** surface key of whatever is under (x, y, z) within `len` m (world + props), or null */
    surfaceBelow(x, y, z, len = 0.6) {
      _ray.origin.x = x; _ray.origin.y = y; _ray.origin.z = z;
      const hit = world.castRay(_ray, len, true, undefined, api.groups.player);
      return hit ? registry.get(hit.collider.handle)?.surface ?? null : null;
    },
    /** advance by real dt; interpolates dynamic meshes. onStep runs before each world.step */
    update(dt, onStep) {
      acc = Math.min(acc + dt, PHYS_CFG.step * PHYS_CFG.maxSub);
      while (acc >= PHYS_CFG.step) {
        for (const d of dynamics) { const t = d.body.translation(), r = d.body.rotation(); d.p0.x = t.x; d.p0.y = t.y; d.p0.z = t.z; d.q0.x = r.x; d.q0.y = r.y; d.q0.z = r.z; d.q0.w = r.w; }
        onStep?.(PHYS_CFG.step);
        world.step();
        api.afterStep?.();
        acc -= PHYS_CFG.step;
        for (const d of dynamics) if (d.body.translation().y < PHYS_CFG.killY) { d.body.setTranslation(d.home, true); d.body.setLinvel({ x: 0, y: 0, z: 0 }, true); d.body.setAngvel({ x: 0, y: 0, z: 0 }, true); }
      }
      const a = acc / PHYS_CFG.step;
      for (const d of dynamics) {
        if (d.body.isSleeping()) continue;
        const t = d.body.translation(), r = d.body.rotation(), m = d.mesh;
        m.position.set(d.p0.x + (t.x - d.p0.x) * a, d.p0.y + (t.y - d.p0.y) * a, d.p0.z + (t.z - d.p0.z) * a);
        m.quaternion.set(d.q0.x, d.q0.y, d.q0.z, d.q0.w).slerp(_q.set(r.x, r.y, r.z, r.w), a);
      }
      return a;
    },
  };
  return api;
}
import { Quaternion } from 'three';
const _q = new Quaternion();
