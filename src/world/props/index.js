import crate from './crate.js';
import can from './can.js';
import bottle from './bottle.js';
import bench from './bench.js';
import targetStand from './target-stand.js';
import glassPane from './glass-pane.js';
import plank from './plank.js';
import steelTarget from './steel-target.js';
import hangingTarget from './hanging-target.js';
import barrel from './barrel.js';
import wedge from './wedge.js';
import door from './door.js';
import { createDebris } from '../debris.js';

export const PROPS = Object.fromEntries(
  [crate, can, bottle, bench, targetStand, glassPane, plank, steelTarget, hangingTarget, barrel, wedge, door].map((p) => [p.id, p])
);

/** Build a prop and add it to the scene + physics. Returns the root mesh. */
export function spawnProp(ctx, id, x, y, z, ry = 0, opts = {}) {
  const def = PROPS[id], { phys, scene } = ctx, R = phys.RAPIER;
  if (!def) throw new Error(`Unknown prop id: ${id}`);
  if (!phys.debris && scene) createDebris(phys, scene);
  if (def.spawn) return def.spawn(ctx, x, y, z, ry, opts);

  const inst = def.build({ R, opts });
  scene.add(inst.mesh);
  if (def.static || !inst.mass) {
    inst.mesh.position.set(x, y, z); inst.mesh.rotation.y = ry; inst.mesh.updateMatrixWorld(true);
    const body = phys.world.createRigidBody(
      R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) })
    );
    for (const d of inst.colliders) {
      const c = phys.world.createCollider(d.setCollisionGroups(phys.groups.world).setFriction(0.8), body);
      phys.registry.set(c.handle, { mesh: inst.mesh, surface: inst.surface, body, onHit: inst.onHit || null });
    }
    if (inst.hinge) hinge(ctx, inst.hinge, body, x, y, z, ry);
    return inst.mesh;
  }
  phys.addDynamic(inst, x, y, z, ry);
  return inst.mesh;
}

function hinge({ phys, scene }, h, parent, x, y, z, ry) {
  const R = phys.RAPIER, s = Math.sin(ry), c = Math.cos(ry);
  const [ax, ay, az] = h.anchor, wx = x + ax * c + az * s, wz = z - ax * s + az * c;
  const rec = phys.addDynamic({
    mesh: h.mesh, colliders: h.colliders, mass: h.mass, surface: h.surface,
    angularDamping: h.damping ?? 1.5, onHit: h.onHit || null,
  }, wx, y + ay, wz, ry);
  scene.add(h.mesh);
  const axis = h.axis || [1, 0, 0];
  const joint = R.JointData.revolute({ x: ax, y: ay, z: az }, { x: 0, y: 0, z: 0 }, { x: axis[0], y: axis[1], z: axis[2] });
  joint.limitsEnabled = true; joint.limits = [-h.limit, h.limit];
  phys.world.createImpulseJoint(joint, parent, rec.body, true).setContactsEnabled(false);
}
