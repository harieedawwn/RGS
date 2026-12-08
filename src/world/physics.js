import RAPIER from '@dimforge/rapier3d-compat';
import { Quaternion } from 'three';

export const PHYS_CFG = { step: 1 / 60, maxSub: 3, gravity: -9.81, killY: -20 };
export const GROUP = { WORLD: 0x1, PROPS: 0x2, PLAYER: 0x4, CASING: 0x8, DEBRIS: 0x10 };
export const groups = (member, filter) => ((member << 16) | filter) >>> 0;
const ALL = 0xffff;
const _q = new Quaternion();
const _zero = { x: 0, y: 0, z: 0 };

export async function createPhysics() {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: PHYS_CFG.gravity, z: 0 });
  world.timestep = PHYS_CFG.step;
  const registry = new Map();      // collider.handle -> { mesh, surface, body, onHit? }
  const dynamics = [];             // { body, mesh, p0, q0, home, homeQ, homeEnabled, homeVisible, isDebris }
  const resets = [];               // prop-specific reset hooks
  let acc = 0;
  const _ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });

  const api = {
    RAPIER, world, registry, dynamics, debris: null,
    groups: {
      world: groups(GROUP.WORLD, ALL),
      props: groups(GROUP.PROPS, ALL),
      player: groups(GROUP.PLAYER, GROUP.WORLD | GROUP.PROPS),
      debris: groups(GROUP.DEBRIS, GROUP.WORLD | GROUP.PROPS),
    },
    addStatic(mesh, desc, surface = 'clay', onHit = null) {
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.fixed()
        .setTranslation(mesh.position.x, mesh.position.y, mesh.position.z)
        .setRotation(mesh.quaternion));
      const col = world.createCollider(desc.setCollisionGroups(api.groups.world), body);
      registry.set(col.handle, { mesh, surface, body, onHit });
      return body;
    },
    /** instance: { mesh, colliders:[ColliderDesc], mass, surface, onHit?, friction?, restitution?, linearDamping?, angularDamping?, rot?, enabled?, isDebris? } */
    addDynamic(inst, x, y, z, ry = 0) {
      const rot = inst.rot || { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) };
      const enabled = inst.enabled !== false;
      const body = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, y, z)
        .setRotation(rot)
        .setCanSleep(true)
        .setLinearDamping(inst.linearDamping ?? 0.1)
        .setAngularDamping(inst.angularDamping ?? 0.3)
        .setEnabled(enabled));
      const n = inst.colliders.length;
      const fric = inst.friction ?? 0.7;
      const rest = inst.restitution ?? 0.15;
      const cgroup = inst.collisionGroups ?? api.groups.props;
      const cols = [];
      for (const d of inst.colliders) {
        d.setMass((inst.mass ?? 1) / n).setCollisionGroups(cgroup).setFriction(fric).setRestitution(rest);
        const col = world.createCollider(d, body);
        cols.push(col);
        registry.set(col.handle, { mesh: inst.mesh, surface: inst.surface, body, onHit: inst.onHit || null });
      }
      const t = body.translation(), r = body.rotation();
      const rec = {
        body, mesh: inst.mesh, cols,
        p0: { x: t.x, y: t.y, z: t.z },
        q0: { x: r.x, y: r.y, z: r.z, w: r.w },
        home: { x, y, z },
        homeQ: { x: rot.x, y: rot.y, z: rot.z, w: rot.w },
        homeEnabled: enabled,
        homeVisible: inst.mesh.visible,
        isDebris: !!inst.isDebris,
      };
      dynamics.push(rec);
      inst.mesh.position.set(t.x, t.y, t.z);
      inst.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      return rec;
    },
    addReset(fn) {
      if (typeof fn === 'function') resets.push(fn);
    },
    /** Instantly restore all dynamic props, jointed assemblies, shattered glass, and broken planks back to spawn state. */
    resetAll() {
      api.debris?.clear();
      for (let i = 0; i < resets.length; i++) resets[i]();
      for (let i = 0; i < dynamics.length; i++) {
        const d = dynamics[i];
        if (d.isDebris) continue;
        const b = d.body;
        b.setEnabled(d.homeEnabled);
        b.setTranslation(d.home, true);
        b.setRotation(d.homeQ, true);
        b.setLinvel(_zero, true);
        b.setAngvel(_zero, true);
        d.p0.x = d.home.x; d.p0.y = d.home.y; d.p0.z = d.home.z;
        d.q0.x = d.homeQ.x; d.q0.y = d.homeQ.y; d.q0.z = d.homeQ.z; d.q0.w = d.homeQ.w;
        d.mesh.position.set(d.home.x, d.home.y, d.home.z);
        d.mesh.quaternion.set(d.homeQ.x, d.homeQ.y, d.homeQ.z, d.homeQ.w);
        d.mesh.visible = d.homeVisible;
      }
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
        for (let i = 0; i < dynamics.length; i++) {
          const d = dynamics[i];
          if (!d.body.isEnabled()) continue;
          const t = d.body.translation(), r = d.body.rotation();
          d.p0.x = t.x; d.p0.y = t.y; d.p0.z = t.z;
          d.q0.x = r.x; d.q0.y = r.y; d.q0.z = r.z; d.q0.w = r.w;
        }
        onStep?.(PHYS_CFG.step);
        world.step();
        api.afterStep?.();
        acc -= PHYS_CFG.step;
        for (let i = 0; i < dynamics.length; i++) {
          const d = dynamics[i];
          if (d.isDebris || !d.body.isEnabled()) continue;
          if (d.body.translation().y < PHYS_CFG.killY) {
            d.body.setTranslation(d.home, true);
            d.body.setRotation(d.homeQ, true);
            d.body.setLinvel(_zero, true);
            d.body.setAngvel(_zero, true);
          }
        }
      }
      const a = acc / PHYS_CFG.step;
      for (let i = 0; i < dynamics.length; i++) {
        const d = dynamics[i];
        if (!d.body.isEnabled() || d.body.isSleeping()) continue;
        const t = d.body.translation(), r = d.body.rotation(), m = d.mesh;
        m.position.set(d.p0.x + (t.x - d.p0.x) * a, d.p0.y + (t.y - d.p0.y) * a, d.p0.z + (t.z - d.p0.z) * a);
        m.quaternion.set(d.q0.x, d.q0.y, d.q0.z, d.q0.w).slerp(_q.set(r.x, r.y, r.z, r.w), a);
      }
      return a;
    },
  };
  return api;
}
