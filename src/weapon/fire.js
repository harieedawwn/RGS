// Hitscan (feel.md#fx): ray from the muzzle along the barrel, impulse on dynamic props, impact FX + sound.
import * as THREE from 'three';
import { GROUP, groups } from '../world/physics.js';

export const FIRE_CFG = { range: 120, impulse: 3.2, startBack: 0.25 };
const QUERY = groups(0xffff, GROUP.WORLD | GROUP.PROPS);   // excludes player + casings + debris

export function createFire(phys, { impacts, audio }) {
  const { world, RAPIER, registry } = phys, c = FIRE_CFG;
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  const o = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), hp = new THREE.Vector3();
  const I = { x: 0, y: 0, z: 0 }, P = { x: 0, y: 0, z: 0 };
  const last = { hit: false, point: new THREE.Vector3(), surface: '', dynamic: false };

  /** muzzle: socket Object3D; gun: pistol root (−Z = barrel). Starts slightly behind the muzzle so a gun pressed into a prop still hits it. */
  function shoot(muzzle, gun) {
    muzzle.getWorldPosition(o); gun.getWorldQuaternion(q); d.set(0, 0, -1).applyQuaternion(q);
    o.addScaledVector(d, -c.startBack);
    ray.origin.x = o.x; ray.origin.y = o.y; ray.origin.z = o.z; ray.dir.x = d.x; ray.dir.y = d.y; ray.dir.z = d.z;
    const hit = world.castRayAndGetNormal(ray, c.range + c.startBack, true, undefined, QUERY);
    last.hit = !!hit;
    if (!hit) return last;
    const toi = hit.timeOfImpact;
    hp.copy(o).addScaledVector(d, toi);
    const info = registry.get(hit.collider.handle), surface = info?.surface || 'plaster', body = info?.body;
    const dynamic = !!body && body.isDynamic();
    if (dynamic) {
      I.x = d.x * c.impulse; I.y = d.y * c.impulse; I.z = d.z * c.impulse; P.x = hp.x; P.y = hp.y; P.z = hp.z;
      body.applyImpulseAtPoint(I, P, true);
    }
    impacts.spawn(hp, hit.normal, surface, dynamic ? info.mesh : null);
    audio.play('impact', { pos: hp, surface, delay: toi / 343 });
    last.point.copy(hp); last.surface = surface; last.dynamic = dynamic;
    return last;
  }
  return { shoot, last };
}
