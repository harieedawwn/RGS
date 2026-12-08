import * as THREE from 'three';
import { TIER } from '../core/settings.js';
import { createPost } from './post.js';

export const RENDER_CFG = {
  sun: { color: 0xfff4e6, intensity: 2.6, pos: [8, 14, 6], area: 22 },
  hemi: { sky: 0xdfe8f2, ground: 0xb9b3a8, intensity: 0.9 },
  sky: 0xdfe5ea, exposure: 1.0, fov: 78, near: 0.02, far: 120,
};

function detectSoftwareGl() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export function createRenderer(canvas) {
  const isSoftwareGl = detectSoftwareGl();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isSoftwareGl, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.toneMappingExposure = RENDER_CFG.exposure;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(RENDER_CFG.sky);
  scene.fog = new THREE.Fog(RENDER_CFG.sky, TIER.fog[0], TIER.fog[1]);
  const camera = new THREE.PerspectiveCamera(RENDER_CFG.fov, 1, RENDER_CFG.near, RENDER_CFG.far);
  camera.rotation.order = 'YXZ';
  scene.add(camera);
  const c = RENDER_CFG;
  scene.add(new THREE.HemisphereLight(c.hemi.sky, c.hemi.ground, c.hemi.intensity));
  const sun = new THREE.DirectionalLight(c.sun.color, c.sun.intensity);
  sun.position.set(...c.sun.pos);
  sun.castShadow = true;
  const smSize = isSoftwareGl ? Math.min(1024, TIER.shadowMap) : TIER.shadowMap;
  sun.shadow.mapSize.set(smSize, smSize);
  const a = c.sun.area, sc = sun.shadow.camera;
  sc.left = -a; sc.right = a; sc.top = a; sc.bottom = -a; sc.near = 1; sc.far = 60;
  sun.shadow.radius = TIER.shadowRadius; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const sunOffset = new THREE.Vector3(...c.sun.pos);
  const shadowTexel = (a * 2) / smSize;
  let lastSunX = NaN, lastSunZ = NaN;
  function followSun(px, pz) {
    const sx = Math.round(px / shadowTexel) * shadowTexel;
    const sz = Math.round(pz / shadowTexel) * shadowTexel;
    if (sx === lastSunX && sz === lastSunZ) return;
    lastSunX = sx; lastSunZ = sz;
    sun.target.position.set(sx, 0, sz);
    sun.position.set(sx + sunOffset.x, sunOffset.y, sz + sunOffset.z);
    sun.target.updateMatrixWorld();
  }
  const post = createPost(renderer, scene, camera, { isSoftwareGl });
  function resize() {
    const w = innerWidth, h = innerHeight;
    const dpr = isSoftwareGl ? 1 : Math.min(devicePixelRatio || 1, TIER.dprCap);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    post.setSize(w, h, dpr);
  }
  addEventListener('resize', resize); resize();
  return { renderer, scene, camera, sun, post, isSoftwareGl, followSun };
}
