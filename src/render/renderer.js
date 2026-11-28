import * as THREE from 'three';
import { TIER } from '../core/settings.js';

export const RENDER_CFG = {
  sun: { color: 0xfff4e6, intensity: 2.6, pos: [8, 14, 6], area: 22 },
  hemi: { sky: 0xdfe8f2, ground: 0xb9b3a8, intensity: 0.9 },
  sky: 0xdfe5ea, exposure: 1.0, fov: 78, near: 0.02, far: 120,
};

export function createRenderer(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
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
  sun.shadow.mapSize.set(TIER.shadowMap, TIER.shadowMap);
  const a = c.sun.area, sc = sun.shadow.camera;
  sc.left = -a; sc.right = a; sc.top = a; sc.bottom = -a; sc.near = 1; sc.far = 60;
  sun.shadow.radius = TIER.shadowRadius; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, TIER.dprCap));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize); resize();
  return { renderer, scene, camera, sun };
}
