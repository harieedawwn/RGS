// Muzzle flash & 3-layer gun smoke (feel.md#fx): time-based 30ms flash, randomized flare/tight orange,
// unburnt powder sparks, muzzle blast smoke, ejection-port gas puff, and lingering barrel heat wisp.
import * as THREE from 'three';
import { TIER } from '../core/settings.js';

export const MUZZLE_CFG = {
  duration: 0.030,
  size: 0.075, sideLen: 0.11, sideW: 0.05,
  scale: [0.78, 1.32], tightChance: 0.38, tightScale: [0.55, 0.85],
  variants: 4, petals: [4, 6], tex: 128,
  color: '#fff3d6', tightColor: '#ff9d3b',
  light: { color: 0xffd9a0, tightColor: 0xffa042, intensity: [4.6, 7.6], distance: 6.5, decay: 2 },
  sparks: { n: [3, 5], speed: [6, 12], spread: 0.24, life: [0.06, 0.12], size: [0.0045, 0.002], color: 0xff9a38 },
  smoke: { color: 0x9c9a96, alpha: 0.32, life: 0.95, size: [0.035, 0.25], spread: 0.14, fwd: 0.38 },
  portSmoke: { n: [2, 3], color: 0xa6a4a0, alpha: 0.30, life: [0.38, 0.65], size: [0.018, 0.12], right: [0.65, 1.25], up: [0.35, 0.75], back: 0.2, spread: 0.16 },
  wisp: { durMin: 2.5, durMax: 4.0, interval: 0.12, color: 0xb6b4b0, alphaMin: 0.065, alphaMax: 0.15, life: [0.75, 1.2], size: [0.012, 0.08], up: [0.12, 0.24], spread: 0.04, heatShots: 5 },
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

const rr = (a) => a[0] + Math.random() * (a[1] - a[0]);
const ri = (a) => a[0] + ((Math.random() * (a[1] - a[0] + 1)) | 0);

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

  // Pre-allocated scratch vectors & colors (zero per-shot / per-frame heap allocations)
  const wp = new THREE.Vector3(), wq = new THREE.Quaternion(), dir = new THREE.Vector3(), vel = new THREE.Vector3();
  const rightV = new THREE.Vector3(), upV = new THREE.Vector3();
  const smokeCol = new THREE.Color(c.smoke.color), portCol = new THREE.Color(c.portSmoke.color);
  const wispCol = new THREE.Color(c.wisp.color), sparkCol = new THREE.Color(c.sparks.color);
  const brightCol = new THREE.Color(c.color), tightCol = new THREE.Color(c.tightColor);
  let timer = 0, justFlashed = false, wispLeft = 0, wispTotal = 2.5, wispAcc = 0, barrelHeat = 0;

  return {
    flash() {
      timer = c.duration;
      justFlashed = true;
      const tight = Math.random() < c.tightChance;
      const k = tight ? rr(c.tightScale) : rr(c.scale);
      group.scale.set(k, k, tight ? k * 0.85 : k * (0.95 + Math.random() * 0.25));
      group.rotation.z = Math.random() * Math.PI * 2;
      group.visible = true;
      frontMat.map = stars[(Math.random() * stars.length) | 0];
      frontMat.color.copy(tight ? tightCol : brightCol);
      sideMat.color.copy(tight ? tightCol : brightCol);

      socket.getWorldPosition(wp); socket.getWorldQuaternion(wq);
      dir.set(0, 0, -1).applyQuaternion(wq);
      rightV.set(1, 0, 0).applyQuaternion(wq);
      upV.set(0, 1, 0).applyQuaternion(wq);

      if (light) {
        light.position.copy(wp).addScaledVector(dir, 0.05);
        light.color.setHex(tight ? c.light.tightColor : c.light.color);
        const [i0, i1] = c.light.intensity;
        light.intensity = tight ? i0 + Math.random() * (i1 - i0) * 0.45 : rr(c.light.intensity);
      }

      // Layer 1: muzzle blast smoke
      const S = c.smoke, [n0, n1] = TIER.smoke, n = n0 + ((Math.random() * (n1 - n0 + 1)) | 0);
      for (let i = 0; i < n; i++) {
        const f = S.fwd * (0.35 + Math.random());
        particles.emit('smoke', wp.x, wp.y, wp.z,
          dir.x * f + (Math.random() - 0.5) * S.spread,
          dir.y * f + (Math.random() - 0.5) * S.spread + 0.1,
          dir.z * f + (Math.random() - 0.5) * S.spread,
          S.life * (0.7 + Math.random() * 0.5), smokeCol, S.size[0], S.size[1] * (0.7 + Math.random() * 0.6), S.alpha);
      }

      // Unburnt powder sparks along forward barrel cone (6–12 m/s, 0.06–0.12s)
      const Sp = c.sparks, sn = ri(Sp.n);
      for (let i = 0; i < sn; i++) {
        const spd = rr(Sp.speed);
        const sx = (Math.random() - 0.5) * 2 * Sp.spread, sy = (Math.random() - 0.5) * 2 * Sp.spread;
        vel.copy(dir).addScaledVector(rightV, sx).addScaledVector(upV, sy).normalize().multiplyScalar(spd);
        particles.emit('spark', wp.x, wp.y, wp.z, vel.x, vel.y, vel.z, rr(Sp.life), sparkCol, Sp.size[0], Sp.size[1], 1);
      }

      // Refresh Layer 3: lingering barrel heat wisp (2.5–4.0s scaled with recent shots)
      const W = c.wisp;
      barrelHeat = Math.min(1, barrelHeat + 1 / Math.max(1, W.heatShots));
      wispTotal = W.durMin + (W.durMax - W.durMin) * barrelHeat;
      wispLeft = wispTotal;
      wispAcc = Math.min(wispAcc, W.interval * 0.5);
    },
    /** Layer 2: ejection-port gas puff right when the slide opens (~20ms after trigger break). */
    portPuff(portSocket, gunQ) {
      const P = c.portSmoke, n = ri(P.n);
      portSocket.getWorldPosition(wp);
      for (let i = 0; i < n; i++) {
        vel.set(
          rr(P.right) + (Math.random() - 0.5) * P.spread,
          rr(P.up) + (Math.random() - 0.5) * P.spread,
          P.back * (0.5 + Math.random() * 0.8)
        ).applyQuaternion(gunQ);
        particles.emit('smoke', wp.x, wp.y, wp.z, vel.x, vel.y, vel.z, rr(P.life), portCol,
          P.size[0], P.size[1] * (0.75 + Math.random() * 0.5), P.alpha);
      }
    },
    /** Time-based flash turn-off (consistent across 30/60/144Hz) + lingering barrel heat wisp. */
    update(dt) {
      if (justFlashed) {
        justFlashed = false;
      } else if (timer > 0) {
        timer -= dt;
        if (timer <= 0) {
          timer = 0;
          group.visible = false;
          if (light) light.intensity = 0;
        }
      }
      if (wispLeft > 0) {
        const W = c.wisp;
        wispLeft = Math.max(0, wispLeft - dt);
        wispAcc += dt;
        if (wispAcc >= W.interval) {
          wispAcc -= W.interval;
          socket.getWorldPosition(wp);
          const fade = wispLeft / Math.max(0.1, wispTotal);
          const alpha = (W.alphaMin + (W.alphaMax - W.alphaMin) * barrelHeat) * (0.35 + 0.65 * fade);
          particles.emit('smoke', wp.x, wp.y + 0.004, wp.z,
            (Math.random() - 0.5) * W.spread, rr(W.up), (Math.random() - 0.5) * W.spread,
            rr(W.life), wispCol, W.size[0], W.size[1] * (0.8 + Math.random() * 0.4), alpha);
        }
        if (wispLeft === 0) barrelHeat = 0;
      } else if (barrelHeat > 0) {
        barrelHeat = Math.max(0, barrelHeat - dt * 0.25);
      }
    },
    frameEnd() {},
    get active() { return timer > 0; },
    get timer() { return timer; },
    get wispLeft() { return wispLeft; },
  };
}
