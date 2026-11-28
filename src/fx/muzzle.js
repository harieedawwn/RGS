// Muzzle flash (feel.md#fx): 3 crossed additive planes with procedural star textures, 2-frame point light, muzzle smoke.
import * as THREE from 'three';
import { TIER } from '../core/settings.js';

export const MUZZLE_CFG = {
  frames: 2, size: 0.075, sideLen: 0.11, sideW: 0.05, scale: [0.8, 1.2], variants: 4, petals: [4, 6], tex: 128,
  color: '#fff3d6', light: { color: 0xffd9a0, intensity: 6, distance: 6, decay: 2 },
  smoke: { color: 0x9c9a96, alpha: 0.32, life: 0.9, size: [0.03, 0.22], spread: 0.12, fwd: 0.35 },
};

function starTexture(petals, seed) {
  const s = MUZZLE_CFG.tex, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const g = cv.getContext('2d'), c = s / 2;
  g.globalCompositeOperation = 'lighter';
  const grad = (r, a) => { const gr = g.createRadialGradient(c, c, 0, c, c, r); gr.addColorStop(0, `rgba(255,243,214,${a})`); gr.addColorStop(0.35, `rgba(255,220,160,${a * 0.5})`); gr.addColorStop(1, 'rgba(255,200,120,0)'); return gr; };
  g.fillStyle = grad(c * 0.45, 1); g.fillRect(0, 0, s, s);
  for (let i = 0; i < petals; i++) {
    const ang = (i / petals) * Math.PI * 2 + Math.sin(seed * 9.1 + i * 3.7) * 0.5, len = c * (0.6 + 0.4 * Math.abs(Math.sin(seed * 5.3 + i * 1.9)));
    g.save(); g.translate(c, c); g.rotate(ang); g.scale(1, 0.18);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, len); gr.addColorStop(0, 'rgba(255,243,214,0.95)'); gr.addColorStop(1, 'rgba(255,210,140,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, len, 0, Math.PI * 2); g.fill(); g.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function sideTexture() {
  const s = MUZZLE_CFG.tex, cv = document.createElement('canvas'); cv.width = s; cv.height = s / 2;
  const g = cv.getContext('2d');
  const gr = g.createRadialGradient(s * 0.1, s / 4, 0, s * 0.1, s / 4, s * 0.9); gr.addColorStop(0, 'rgba(255,243,214,1)'); gr.addColorStop(0.3, 'rgba(255,215,150,0.6)'); gr.addColorStop(1, 'rgba(255,190,110,0)');
  g.save(); g.scale(1, 0.32); g.translate(0, s * 0.53); g.fillStyle = gr; g.fillRect(0, -s, s, s * 2); g.restore();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** socket: muzzle Object3D on the pistol (gun space, −Z forward). */
export function createMuzzle(scene, socket, particles) {
  const c = MUZZLE_CFG;
  const mk = (map) => new THREE.MeshBasicMaterial({ map, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
  const stars = [];
  for (let i = 0; i < c.variants; i++) stars.push(starTexture(c.petals[0] + (i % (c.petals[1] - c.petals[0] + 1)), i + 1));
  const frontMat = mk(stars[0]), sideMat = mk(sideTexture());
  const group = new THREE.Group(); group.visible = false; socket.add(group);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(c.size, c.size), frontMat); group.add(front);   // faces −Z (towards/away from camera)
  const sideGeo = new THREE.PlaneGeometry(c.sideLen, c.sideW); sideGeo.rotateY(Math.PI / 2); sideGeo.translate(0, 0, -c.sideLen / 2);
  const sideA = new THREE.Mesh(sideGeo, sideMat), sideB = new THREE.Mesh(sideGeo, sideMat); sideB.rotation.z = Math.PI / 2;
  group.add(sideA, sideB);
  for (const m of group.children) { m.renderOrder = 3; m.castShadow = false; m.receiveShadow = false; }
  // light stays in the scene with intensity 0 (toggling lights would recompile shaders)
  const light = TIER.muzzleLight ? new THREE.PointLight(c.light.color, 0, c.light.distance, c.light.decay) : null;
  if (light) scene.add(light);
  const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), dir = new THREE.Vector3(), smokeCol = new THREE.Color(c.smoke.color);
  let frames = 0;

  return {
    flash() {
      frames = c.frames;
      const k = c.scale[0] + Math.random() * (c.scale[1] - c.scale[0]);
      group.scale.setScalar(k); group.rotation.z = Math.random() * Math.PI * 2; group.visible = true;
      frontMat.map = stars[(Math.random() * stars.length) | 0];
      socket.getWorldPosition(wp); socket.getWorldQuaternion(wq); dir.set(0, 0, -1).applyQuaternion(wq);
      if (light) { light.position.copy(wp).addScaledVector(dir, 0.05); light.intensity = c.light.intensity; }
      const S = c.smoke, [n0, n1] = TIER.smoke, n = n0 + ((Math.random() * (n1 - n0 + 1)) | 0);
      for (let i = 0; i < n; i++) {
        const f = S.fwd * (0.3 + Math.random());
        particles.emit('smoke', wp.x, wp.y, wp.z, dir.x * f + (Math.random() - 0.5) * S.spread, dir.y * f + (Math.random() - 0.5) * S.spread + 0.1, dir.z * f + (Math.random() - 0.5) * S.spread,
          S.life * (0.7 + Math.random() * 0.5), smokeCol, S.size[0], S.size[1] * (0.7 + Math.random() * 0.6), S.alpha);
      }
    },
    /** call once per rendered frame, after render */
    frameEnd() {
      if (frames > 0 && --frames === 0) { group.visible = false; if (light) light.intensity = 0; }
    },
  };
}
