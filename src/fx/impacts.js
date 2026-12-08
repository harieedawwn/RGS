// Bullet impacts (feel.md#fx): pooled decals (oldest reused) + dust / chips / sparks per surface.
import * as THREE from 'three';
import { TIER } from '../core/settings.js';

export const IMPACT_CFG = {
  hole: 0.006, ring: 0.02, offset: 0.0012, tex: 64,
  dust: { n: [10, 18], speed: [0.5, 2.2], spread: 0.65, life: [0.8, 1.5], size: [0.024, 0.11], alpha: 0.88 },
  chip: { n: [3, 5], speed: [1.3, 3.4], spread: 0.82, life: [0.5, 0.95], size: 0.0065 },
  spark: { n: [7, 12], speed: [4.5, 10.5], spread: 0.95, life: [0.07, 0.16], size: [0.0055, 0.002], color: 0xffd07a },
  // dust colour per surface (pre-darkened: particles are unlit); 'clay' = map plaster
  surface: {
    plaster: { dust: 0xc9c5bd, chip: 0xd8d4cc }, clay: { dust: 0xc9c5bd, chip: 0xd8d4cc }, wood: { dust: 0xa8936f, chip: 0xb9a37f },
    metal: { dust: 0x8d8c88, chip: 0x6f6e6a, sparks: true }, glass: { dust: 0xd9e0e2, chip: 0xe6eef0, chips: 2 },
    fabric: { dust: 0x9d9a94, chip: 0x9d9a94, chips: 0 }, paper: { dust: 0xdedbd4, chip: 0xe8e6e0 },
  },
};

function holeTexture() {
  const c = IMPACT_CFG, s = c.tex, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const g = cv.getContext('2d'), m = s / 2, k = m / c.ring;
  const gr = g.createRadialGradient(m, m, 0, m, m, m);
  gr.addColorStop(0, 'rgba(10,9,8,1)'); gr.addColorStop((c.hole * k) / m * 0.85, 'rgba(14,12,10,1)');
  gr.addColorStop((c.hole * k) / m * 1.25, 'rgba(60,55,48,0.75)'); gr.addColorStop(0.6, 'rgba(90,84,76,0.28)'); gr.addColorStop(1, 'rgba(110,104,96,0)');
  g.fillStyle = gr; g.fillRect(0, 0, s, s);
  // a few radial cracks / grain so holes don't look stamped
  g.strokeStyle = 'rgba(30,27,24,0.35)'; g.lineWidth = 1;
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + Math.sin(i * 7.3), r0 = c.hole * k, r1 = r0 + (m - r0) * (0.4 + 0.4 * Math.abs(Math.sin(i * 3.1))); g.beginPath(); g.moveTo(m + Math.cos(a) * r0, m + Math.sin(a) * r0); g.lineTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createImpacts(scene, particles) {
  const c = IMPACT_CFG, n = TIER.pools.decals;
  const geo = new THREE.PlaneGeometry(c.ring * 2, c.ring * 2);
  const mat = new THREE.MeshStandardMaterial({ map: holeTexture(), transparent: true, depthWrite: false, roughness: 1,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const decals = [];
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(geo, mat); m.visible = false; m.receiveShadow = true; m.matrixAutoUpdate = true; m.renderOrder = 1; scene.add(m); decals.push(m); }
  let next = 0;
  const nrm = new THREE.Vector3(), tmp = new THREE.Vector3(), up = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  const colA = new THREE.Color(), colB = new THREE.Color(), sparkCol = new THREE.Color(c.spark.color), q = new THREE.Quaternion(), z = new THREE.Vector3(0, 0, 1);
  const rr = (a) => a[0] + Math.random() * (a[1] - a[0]);
  const ri = (a) => a[0] + ((Math.random() * (a[1] - a[0] + 1)) | 0);

  function burst(kind, p, n0, cfg, color, size) {
    for (let i = 0; i < n0; i++) {
      // direction = normal + tangent spread
      const a = Math.random() * Math.PI * 2, s = Math.random() * cfg.spread;
      tmp.copy(nrm).addScaledVector(t1, Math.cos(a) * s).addScaledVector(t2, Math.sin(a) * s).normalize().multiplyScalar(rr(cfg.speed));
      particles.emit(kind, p.x + nrm.x * 0.01, p.y + nrm.y * 0.01, p.z + nrm.z * 0.01, tmp.x, tmp.y, tmp.z, rr(cfg.life), color,
        Array.isArray(size) ? size[0] : size, Array.isArray(size) ? size[1] * (0.6 + Math.random() * 0.6) : size, cfg.alpha ?? 1);
    }
  }

  return {
    decals,
    /** p: hit point (Vector3), normal: {x,y,z}, surface key, parent: mesh to stick to (dynamic prop) or null */
    spawn(p, normal, surface, parent, skipDecal = false) {
      nrm.set(normal.x, normal.y, normal.z).normalize();
      up.set(Math.abs(nrm.y) > 0.9 ? 1 : 0, Math.abs(nrm.y) > 0.9 ? 0 : 1, 0);
      t1.crossVectors(nrm, up).normalize(); t2.crossVectors(nrm, t1);
      const S = c.surface[surface] || c.surface.plaster;
      if (surface !== 'glass' && !skipDecal) {
        const d = decals[next]; next = (next + 1) % n;
        if (d.parent !== scene) scene.add(d);
        d.position.copy(p).addScaledVector(nrm, c.offset);
        q.setFromUnitVectors(z, nrm); d.quaternion.copy(q); d.rotateZ(Math.random() * Math.PI * 2);
        d.scale.setScalar(0.85 + Math.random() * 0.3); d.visible = true;
        d.updateMatrixWorld();
        if (parent) parent.attach(d);
      }
      colA.setHex(S.dust); colB.setHex(S.chip);
      burst('dust', p, ri(c.dust.n), c.dust, colA, c.dust.size);
      const chips = S.chips ?? ri(c.chip.n);
      if (chips) burst('chip', p, surface === 'glass' ? ri([4, 8]) : chips, c.chip, colB, c.chip.size);
      if (S.sparks) burst('spark', p, ri(c.spark.n), c.spark, sparkCol, c.spark.size);
    },
    clear() {
      for (let i = 0; i < decals.length; i++) {
        const d = decals[i];
        d.visible = false;
        if (d.parent !== scene) scene.add(d);
      }
    },
  };
}
