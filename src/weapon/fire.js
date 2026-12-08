// Hitscan (feel.md#fx): ray from the muzzle along the barrel, prop onHit callbacks, impulse on dynamic props, impact FX + sound.
import * as THREE from 'three';
import { GROUP, groups } from '../world/physics.js';

export const FIRE_CFG = { range: 120, impulse: 3.2, startBack: 0.25 };
const QUERY = groups(0xffff, GROUP.WORLD | GROUP.PROPS);   // excludes player + casings + debris

export function createFire(phys, { impacts, audio }) {
  const { world, RAPIER, registry } = phys, c = FIRE_CFG;
  const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 });
  const o = new THREE.Vector3(), d = new THREE.Vector3(), q = new THREE.Quaternion(), hp = new THREE.Vector3(), nrm = new THREE.Vector3();
  const I = { x: 0, y: 0, z: 0 }, P = { x: 0, y: 0, z: 0 };
  const last = { hit: false, point: new THREE.Vector3(), surface: '', dynamic: false };
  const hitEvent = { point: hp, dir: d, normal: nrm, impulse: c.impulse, collider: null, audio, impacts, phys };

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
    nrm.set(hit.normal.x, hit.normal.y, hit.normal.z);
    const info = registry.get(hit.collider.handle), surface = info?.surface || 'plaster', body = info?.body;
    const dynamic = !!body && body.isDynamic();

    hitEvent.impulse = c.impulse;
    hitEvent.collider = hit.collider;
    const res = info?.onHit ? info.onHit(hitEvent) : null;

    if (dynamic && !res?.skipImpulse && body.isEnabled()) {
      const imp = res?.impulse ?? c.impulse;
      I.x = d.x * imp; I.y = d.y * imp; I.z = d.z * imp; P.x = hp.x; P.y = hp.y; P.z = hp.z;
      body.applyImpulseAtPoint(I, P, true);
    }
    const surf = res?.surface || surface;
    if (!res?.skipImpact) {
      impacts.spawn(hp, hit.normal, surf, dynamic && !res?.skipDecal ? info.mesh : null, !!res?.skipDecal);
    }
    if (!res?.skipSound) {
      audio.play('impact', { pos: hp, surface: surf, delay: toi / 343 });
    }
    last.point.copy(hp); last.surface = surf; last.dynamic = dynamic;
    return last;
  }
  return { shoot, last };
}
