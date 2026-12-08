// One pooled CPU-simulated particle system drawn as a single Points mesh (dust, chips, sparks, smoke).
import * as THREE from 'three';
import { TIER } from '../core/settings.js';

export const PART_CFG = { drag: { dust: 3.0, chip: 0.4, spark: 0.9, smoke: 1.5 }, gravity: -9.81, minSize: 1.2, cloudTex: 128 };
const KIND = { dust: 0, chip: 1, spark: 2, smoke: 3 };

function buildCloudTexture() {
  const s = PART_CFG.cloudTex, cv = document.createElement('canvas'); cv.width = cv.height = s;
  const g = cv.getContext('2d'), c = s * 0.5;
  g.clearRect(0, 0, s, s);
  // Multi-lobe soft wispy cloud silhouette so smoke & dust never look like plain dots
  const lobes = [
    [0.00, 0.00, 0.34, 0.55], [-0.15, -0.10, 0.28, 0.45], [0.16, -0.06, 0.26, 0.42],
    [-0.10, 0.16, 0.25, 0.40], [0.14, 0.15, 0.23, 0.36], [0.02, -0.19, 0.22, 0.34],
    [-0.22, 0.04, 0.18, 0.28], [0.22, 0.06, 0.17, 0.26],
  ];
  for (const [ox, oy, rad, a] of lobes) {
    const x = c + ox * s, y = c + oy * s, r = rad * s;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(255,255,255,${a})`);
    gr.addColorStop(0.55, `rgba(255,255,255,${a * 0.42})`);
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // Subtle wispy cutouts so edges look turbulent
  g.globalCompositeOperation = 'destination-out';
  const cuts = [[-0.24, -0.22, 0.16, 0.35], [0.26, -0.18, 0.15, 0.32], [0.06, 0.27, 0.16, 0.30], [-0.08, -0.04, 0.11, 0.14]];
  for (const [ox, oy, rad, a] of cuts) {
    const x = c + ox * s, y = c + oy * s, r = rad * s;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(0,0,0,${a})`);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.generateMipmaps = true;
  return tex;
}

const VERT = `attribute vec4 aCol; attribute float aSize; attribute float aKind; attribute float aSeed;
uniform float uScale; varying vec4 vCol; varying float vKind; varying float vSeed;
void main(){
  vCol = aCol; vKind = aKind; vSeed = aSeed;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = max(${PART_CFG.minSize.toFixed(1)}, aSize * uScale / max(0.01, -mv.z));
}`;

const FRAG = `uniform sampler2D uCloud; varying vec4 vCol; varying float vKind; varying float vSeed;
void main(){
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d) * 4.0;
  if (r > 1.0) discard;
  if (vKind > 1.5 && vKind < 2.5) {
    // Hot glowing spark core
    float core = pow(max(0.0, 1.0 - r), 2.4);
    vec3 rgb = mix(vCol.rgb, vec3(1.0, 0.96, 0.84), core * 0.75);
    gl_FragColor = vec4(rgb, vCol.a * core);
  } else if (vKind > 0.5 && vKind < 1.5) {
    // Crisp debris chip
    float ang = vSeed * 6.283185;
    float cs = cos(ang), sn = sin(ang);
    vec2 q = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
    float box = max(abs(q.x) * 2.2, abs(q.y) * 2.8);
    if (box > 0.95) discard;
    gl_FragColor = vec4(vCol.rgb, vCol.a * (1.0 - smoothstep(0.65, 0.95, box)));
  } else {
    // Wispy cloud-textured smoke / dust
    float ang = vSeed * 6.283185;
    float cs = cos(ang), sn = sin(ang);
    vec2 uv = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs) + 0.5;
    float cloud = texture2D(uCloud, uv).a;
    float soft = cloud * (1.0 - smoothstep(0.55, 1.0, r));
    if (soft < 0.004) discard;
    gl_FragColor = vec4(vCol.rgb, vCol.a * soft);
  }
}`;

export function createParticles(scene, camera) {
  const n = TIER.pools.particles;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4), size = new Float32Array(n);
  const aKindArr = new Float32Array(n), aSeedArr = new Float32Array(n);
  const vel = new Float32Array(n * 3), life = new Float32Array(n), age = new Float32Array(n), kind = new Uint8Array(n);
  const s0 = new Float32Array(n), s1 = new Float32Array(n), a0 = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  const aPos = new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage);
  const aCol = new THREE.BufferAttribute(col, 4).setUsage(THREE.DynamicDrawUsage);
  const aSize = new THREE.BufferAttribute(size, 1).setUsage(THREE.DynamicDrawUsage);
  const aKind = new THREE.BufferAttribute(aKindArr, 1).setUsage(THREE.DynamicDrawUsage);
  const aSeed = new THREE.BufferAttribute(aSeedArr, 1).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', aPos); geo.setAttribute('aCol', aCol); geo.setAttribute('aSize', aSize);
  geo.setAttribute('aKind', aKind); geo.setAttribute('aSeed', aSeed);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  const cloudTex = buildCloudTexture();
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG,
    uniforms: { uScale: { value: 1 }, uCloud: { value: cloudTex } },
    transparent: true, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat); points.frustumCulled = false; points.renderOrder = 2;
  scene.add(points);
  let next = 0, live = 0, lastFov = 0, dprH = 1;
  for (let i = 0; i < n; i++) col[i * 4 + 3] = 0;

  const ps = {
    /** kind: 'dust'|'chip'|'spark'|'smoke'; colour as THREE.Color; sizes in metres. */
    emit(k, px, py, pz, vx, vy, vz, lifeS, color, sizeA, sizeB = sizeA, alpha = 1) {
      const i = next; next = (next + 1) % n;
      const ki = KIND[k];
      pos[i * 3] = px; pos[i * 3 + 1] = py; pos[i * 3 + 2] = pz;
      vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz;
      col[i * 4] = color.r; col[i * 4 + 1] = color.g; col[i * 4 + 2] = color.b; col[i * 4 + 3] = alpha;
      life[i] = lifeS; age[i] = 0; kind[i] = ki; aKindArr[i] = ki; aSeedArr[i] = Math.random();
      s0[i] = sizeA; s1[i] = sizeB; a0[i] = alpha; size[i] = sizeA;
      live = n;
    },
    update(dt) {
      if (Math.abs(camera.fov - lastFov) > 1e-3) {
        lastFov = camera.fov;
        ps.pxScale = dprH / (2 * Math.tan(camera.fov * Math.PI / 360));
      }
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
        else vel[j + 1] = vel[j + 1] * drag + g * (k === 0 ? 0.25 : 1);
        pos[j] += vel[j] * dt; pos[j + 1] += vel[j + 1] * dt; pos[j + 2] += vel[j + 2] * dt;
        size[i] = s0[i] + (s1[i] - s0[i]) * t;
        col[i * 4 + 3] = a0[i] * (k === 3 ? (1 - t) * Math.min(1, t * 7) : k === 0 ? (1 - t) * Math.min(1, t * 10) : 1 - t * t);
      }
      if (!any) live = 0;
      aPos.needsUpdate = true; aCol.needsUpdate = true; aSize.needsUpdate = true;
      aKind.needsUpdate = true; aSeed.needsUpdate = true;
    },
    pxScale: 1, smokeRise: 0.25, points,
  };
  const resize = () => {
    dprH = innerHeight * Math.min(devicePixelRatio || 1, TIER.dprCap);
    lastFov = 0;
    ps.pxScale = dprH / (2 * Math.tan(camera.fov * Math.PI / 360));
  };
  addEventListener('resize', resize); resize();
  return ps;
}
