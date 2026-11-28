// One pooled CPU-simulated particle system drawn as a single Points mesh (dust, chips, sparks, smoke).
import * as THREE from 'three';
import { TIER } from '../core/settings.js';

export const PART_CFG = { drag: { dust: 3.2, chip: 0.4, spark: 0.8, smoke: 1.6 }, gravity: -9.81, minSize: 1.2 };
const KIND = { dust: 0, chip: 1, spark: 2, smoke: 3 };

const VERT = `attribute vec4 aCol; attribute float aSize; uniform float uScale; varying vec4 vCol;
void main(){ vCol = aCol; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
  gl_PointSize = max(${PART_CFG.minSize.toFixed(1)}, aSize * uScale / max(0.01, -mv.z)); }`;
const FRAG = `varying vec4 vCol; void main(){ vec2 d = gl_PointCoord - 0.5; float r = dot(d, d) * 4.0; if (r > 1.0) discard;
  gl_FragColor = vec4(vCol.rgb, vCol.a * (1.0 - r * r)); }`;

export function createParticles(scene, camera) {
  const n = TIER.pools.particles;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), size = new Float32Array(n);
  const vel = new Float32Array(n * 3), life = new Float32Array(n), age = new Float32Array(n), kind = new Uint8Array(n);
  const s0 = new Float32Array(n), s1 = new Float32Array(n), a0 = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage);
  const aSize = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('aCol', aCol); geo.setAttribute('aSize', aSize);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uScale: { value: 1 } }, transparent: true, depthWrite: false });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 2;
  scene.add(points);
  let next = 0, live = 0;
  for (let i = 0; i < n; i++) col[i * 4 + 3] = 0;

  const ps = {
    /** kind: 'dust'|'chip'|'spark'|'smoke'; colour as THREE.Color; sizes in metres. */
    emit(k, px, py, pz, vx, vy, vz, lifeS, color, sizeA, sizeB = sizeA, alpha = 1) {
      const i = next; next = (next + 1) % n;
      pos[i * 3] = px; pos[i * 3 + 1] = py; pos[i * 3 + 2] = pz;
      vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      col[i * 4] = color.r; col[i * 4 + 1] = color.g; col[i * 4 + 2] = color.b; col[i * 4 + 3] = alpha;
      life[i] = lifeS; age[i] = 0; kind[i] = KIND[k]; s0[i] = sizeA; s1[i] = sizeB; a0[i] = alpha; size[i] = sizeA;
      live = n;
    },
    update(dt) {
      mat.uniforms.uScale.value = ps.pxScale;
      if (!live) return;
      let any = 0;
      const D = PART_CFG.drag, g = PART_CFG.gravity * dt;
      for (let i = 0; i < n; i++) {
        if (col[i * 4 + 3] <= 0) continue;
        age[i] += dt;
        const t = age[i] / life[i];
        if (t >= 1) { col[i * 4 + 3] = 0; size[i] = 0; continue; }
        any = 1;
        const k = kind[i], j = i * 3;
        const drag = Math.exp(-(k === 0 ? D.dust : k === 1 ? D.chip : k === 2 ? D.spark : D.smoke) * dt);
        vel[j] *= drag; vel[j + 2] *= drag;
        if (k === 3) vel[j + 1] = vel[j + 1] * drag + (1 - drag) * ps.smokeRise;
        else vel[j + 1] = vel[j + 1] * drag + g * (k === 0 ? 0.35 : 1);
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        size[i] = s0[i] + (s1[i] - s0[i]) * t;
        col[i * 4 + 3] = a0[i] * (k === 3 ? (1 - t) * Math.min(1, t * 8) : 1 - t * t);
      }
      if (!any) live = 0;
      aPos.needsUpdate = true; aCol.needsUpdate = true; aSize.needsUpdate = true;
    },
    pxScale: 1, smokeRise: 0.25, points,
  };
  const resize = () => { ps.pxScale = innerHeight * Math.min(devicePixelRatio || 1, TIER.dprCap) / (2 * Math.tan(camera.fov * Math.PI / 360)); };
  addEventListener('resize', resize); resize();
  return ps;
}
