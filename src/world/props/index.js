import crate from './crate.js';
import can from './can.js';
import bottle from './bottle.js';
import bench from './bench.js';
import targetStand from './target-stand.js';

export const PROPS = Object.fromEntries([crate, can, bottle, bench, targetStand].map((p) => [p.id, p]));

/** Build a prop and add it to the scene + physics. Returns the root mesh. */
export function spawnProp(ctx, id, x, y, z, ry = 0) {
  const def = PROPS[id], { phys, scene } = ctx, R = phys.RAPIER;
  const inst = def.build({ R });
  scene.add(inst.mesh);
  if (def.static || !inst.mass) {
    inst.mesh.position.set(x, y, z); inst.mesh.rotation.y = ry; inst.mesh.updateMatrixWorld(true);
    const body = phys.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x, y, z).setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }));
    for (const d of inst.colliders) { const c = phys.world.createCollider(d.setCollisionGroups(phys.groups.world).setFriction(0.8), body); phys.registry.set(c.handle, { mesh: inst.mesh, surface: inst.surface, body }); }
    if (inst.hinge) hinge(ctx, inst.hinge, body, x, y, z, ry);
    return inst.mesh;
  }
  phys.addDynamic(inst, x, y, z, ry);
  return inst.mesh;
}

function hinge({ phys, scene }, h, parent, x, y, z, ry) {
  const R = phys.RAPIER, s = Math.sin(ry), c = Math.cos(ry);
  const [ax, ay, az] = h.anchor, wx = x + ax * c + az * s, wz = z - ax * s + az * c;
  const rec = phys.addDynamic({ mesh: h.mesh, colliders: h.colliders, mass: h.mass, surface: h.surface }, wx, y + ay, wz, ry);
  scene.add(h.mesh);
  const joint = R.JointData.revolute({ x: ax, y: ay, z: az }, { x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 });
  joint.limitsEnabled = true; joint.limits = [-h.limit, h.limit];
  phys.world.createImpulseJoint(joint, parent, rec.body, true);
  rec.body.setAngularDamping(1.5);
}
