// Procedural anatomical arm/hand geometry, baked vertex AO, hard-surface gear, and cached canvas textures.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const D2R = Math.PI / 180;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3();
const _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const UP = new THREE.Vector3(0, 1, 0);

export const nonIdx = (g) => (g.index ? g.toNonIndexed() : g);

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let texCache = null;
function makeTex(draw, repeat, srgb, size, anisotropy) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const t = new THREE.CanvasTexture(cv);
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = anisotropy;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Cached procedural textures: suede glove grain, ripstop sleeve weave, and matte non-glowing watch dial. */
export function getArmTextures(T) {
  if (texCache) return texCache;
  if (typeof document === 'undefined') return (texCache = {});

  const gloveBump = makeTex((g, S) => {
    const rng = mulberry32(2025);
    g.fillStyle = '#7c7c7c'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 3200; i++) {
      const x = rng() * S, y = rng() * S, r = 0.7 + rng() * 1.5;
      const v = 90 + ((rng() * 85) | 0);
      g.fillStyle = `rgba(${v},${v},${v},0.46)`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(42,42,42,0.45)'; g.lineWidth = 1.2; g.setLineDash([4, 3]);
    g.beginPath(); g.moveTo(0, S * 0.5); g.lineTo(S, S * 0.5); g.stroke();
  }, T.gloveRepeat, false, T.size, T.anisotropy);

  const gloveRough = makeTex((g, S) => {
    const rng = mulberry32(2026);
    g.fillStyle = '#dcdcdc'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2000; i++) {
      const x = rng() * S, y = rng() * S, r = 0.8 + rng() * 2.0;
      const v = 195 + ((rng() * 58) | 0);
      g.fillStyle = `rgba(${v},${v},${v},0.42)`;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  }, T.gloveRepeat, false, T.size, T.anisotropy);

  const sleeveBump = makeTex((g, S) => {
    g.fillStyle = '#7a7a7a'; g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 2) {
      g.fillStyle = (y & 2) ? 'rgba(155,155,155,0.34)' : 'rgba(95,95,95,0.34)';
      g.fillRect(0, y, S, 1);
    }
    for (let x = 0; x < S; x += 2) {
      g.fillStyle = (x & 2) ? 'rgba(150,150,150,0.30)' : 'rgba(98,98,98,0.30)';
      g.fillRect(x, 0, 1, S);
    }
    g.fillStyle = 'rgba(205,205,205,0.52)';
    for (let i = 0; i < S; i += 16) { g.fillRect(i, 0, 2, S); g.fillRect(0, i, S, 2); }
  }, T.sleeveRepeat, false, T.size, T.anisotropy);

  const sleeveRough = makeTex((g, S) => {
    g.fillStyle = '#e6e6e6'; g.fillRect(0, 0, S, S);
    g.fillStyle = 'rgba(208,208,208,0.45)';
    for (let i = 0; i < S; i += 16) { g.fillRect(i, 0, 2, S); g.fillRect(0, i, S, 2); }
  }, T.sleeveRepeat, false, T.size, T.anisotropy);

  // Matte dark tactical watch dial (non-glowing; subtle low-luminance markers and brushed steel hands)
  const watchDial = makeTex((g, S) => {
    const c = S / 2;
    g.fillStyle = '#0c0e11'; g.fillRect(0, 0, S, S);
    g.strokeStyle = '#1b1f24'; g.lineWidth = 2.5;
    g.beginPath(); g.arc(c, c, c - 4, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = '#161a1f'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(c, c, c * 0.64, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const major = (i % 3) === 0;
      const r0 = c * (major ? 0.68 : 0.78), r1 = c * 0.89;
      g.strokeStyle = i === 0 ? '#a8bfb0' : major ? '#9aa49e' : '#666e72';
      g.lineWidth = major ? 3.0 : 1.7;
      g.beginPath();
      g.moveTo(c + Math.cos(ang) * r0, c + Math.sin(ang) * r0);
      g.lineTo(c + Math.cos(ang) * r1, c + Math.sin(ang) * r1);
      g.stroke();
    }
    g.strokeStyle = '#bec8c2'; g.lineWidth = 2.8; g.lineCap = 'round';
    g.beginPath(); g.moveTo(c, c); g.lineTo(c - c * 0.35, c - c * 0.22); g.stroke();
    g.lineWidth = 2.0;
    g.beginPath(); g.moveTo(c, c); g.lineTo(c + c * 0.50, c - c * 0.28); g.stroke();
    g.fillStyle = '#92a398'; g.beginPath(); g.arc(c, c, 2.8, 0, Math.PI * 2); g.fill();
  }, null, true, 128, T.anisotropy);

  texCache = { gloveBump, gloveRough, sleeveBump, sleeveRough, watchDial };
  return texCache;
}

/**
 * Baked vertex ambient occlusion helper (zero runtime GPU cost).
 * Writes RGB vertex colors clamped to [minAo, 1.0] so materials with vertexColors:true shade crevices naturally.
 */
export function applyVertexAO(geometry, aoFn, minAo = 0.55) {
  const pos = geometry.getAttribute('position');
  if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
  const nrm = geometry.getAttribute('normal');
  const existing = geometry.getAttribute('color');
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const prev = existing ? existing.getX(i) : 1.0;
    const raw = aoFn ? aoFn(pos.getX(i), pos.getY(i), pos.getZ(i), nrm.getX(i), nrm.getY(i), nrm.getZ(i), prev) : prev;
    const v = Math.max(minAo, Math.min(1.0, raw));
    colors[i * 3] = v;
    colors[i * 3 + 1] = v;
    colors[i * 3 + 2] = v;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

/**
 * Procedural lofted elliptical tube along +Y with organic fabric fold rings & automatic fold-valley vertex AO.
 * Each station: { y, rx, rz, ox?, oz?, foldAmp?, foldFreq?, phase?, twist?, ao? }
 */
export function buildLoftedTube(stations, radialSegs = 20, opts = {}) {
  const { capStart = true, capEnd = true, uvScaleU = 1, uvScaleV = 1, foldAo = 0.24, minAo = 0.55 } = opts;
  const rows = stations.length;
  const stride = radialSegs + 1;
  const y0 = stations[0].y, ySpan = Math.max(1e-5, stations[rows - 1].y - y0);
  const pos = [], uvs = [], col = [], idx = [];

  for (let i = 0; i < rows; i++) {
    const s = stations[i];
    const v = ((s.y - y0) / ySpan) * uvScaleV;
    const ox = s.ox || 0, oz = s.oz || 0, twist = s.twist || 0;
    const fAmp = s.foldAmp || 0, fFreq = s.foldFreq || 3, phase = s.phase || 0;
    const baseAo = s.ao !== undefined ? s.ao : 1.0;
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const theta = u * Math.PI * 2;
      const ang = theta + twist;
      const foldWave = fAmp ? Math.sin(theta * fFreq + phase) : 0;
      const dr = fAmp * foldWave;
      pos.push(ox + Math.cos(ang) * Math.max(1e-4, s.rx + dr), s.y, oz + Math.sin(ang) * Math.max(1e-4, s.rz + dr));
      uvs.push(u * uvScaleU, v);
      const valley = foldWave < 0 ? -foldWave * foldAo : 0;
      const c = Math.max(minAo, Math.min(1.0, baseAo - valley));
      col.push(c, c, c);
    }
  }

  for (let i = 0; i < rows - 1; i++) {
    const r0 = i * stride, r1 = (i + 1) * stride;
    for (let j = 0; j < radialSegs; j++) {
      const a = r0 + j, b = r1 + j, c = r1 + j + 1, d = r0 + j + 1;
      idx.push(a, b, c, a, c, d);
    }
  }

  if (capStart) {
    const s = stations[0];
    const center = pos.length / 3;
    const ca = Math.max(minAo, Math.min(1.0, s.ao !== undefined ? s.ao : 0.85));
    pos.push(s.ox || 0, s.y, s.oz || 0); uvs.push(0.5, 0); col.push(ca, ca, ca);
    for (let j = 0; j < radialSegs; j++) idx.push(center, j, j + 1);
  }
  if (capEnd) {
    const s = stations[rows - 1], rN = (rows - 1) * stride;
    const center = pos.length / 3;
    const ca = Math.max(minAo, Math.min(1.0, s.ao !== undefined ? s.ao : 0.85));
    pos.push(s.ox || 0, s.y, s.oz || 0); uvs.push(0.5, 1); col.push(ca, ca, ca);
    for (let j = 0; j < radialSegs; j++) idx.push(center, rN + j + 1, rN + j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  // Weld seam normals (j=0 and j=radialSegs) for smooth shading around the ellipse
  const nrm = geo.getAttribute('normal');
  for (let i = 0; i < rows; i++) {
    const i0 = i * stride, i1 = i0 + radialSegs;
    const nx = nrm.getX(i0) + nrm.getX(i1);
    const ny = nrm.getY(i0) + nrm.getY(i1);
    const nz = nrm.getZ(i0) + nrm.getZ(i1);
    const l = Math.hypot(nx, ny, nz) || 1;
    nrm.setXYZ(i0, nx / l, ny / l, nz / l);
    nrm.setXYZ(i1, nx / l, ny / l, nz / l);
  }
  return geo;
}

/**
 * Contoured metacarpal palm mesh: wider across the knuckles, dorsally arched, tapering cleanly into an oval wrist.
 * Built along local Y, then rotated onto local Z (-Z knuckles -> +Z wrist) and placed at palmCfg.
 */
export function buildSculptedPalm(palmCfg, shapeCfg, sx) {
  const stations = shapeCfg.stations.map((st) => ({
    y: st.z,
    rx: st.thick,
    rz: st.width,
    ox: (st.arch || 0) * sx,
    oz: st.yShift || 0,
    foldAmp: st.foldAmp || 0,
    foldFreq: 2,
    phase: 0.4,
    ao: st.ao ?? 1.0,
  }));
  const geo = buildLoftedTube(stations, 16, { capStart: true, capEnd: true, uvScaleU: 1.5, uvScaleV: 1.5, foldAo: 0.14 });
  // Map tube +Y -> palm +Z (wrist), tube +Z -> palm +Y (top/index), tube +X -> palm +X (dorsal/palmar)
  geo.rotateX(Math.PI / 2);
  // Subtle dorsal arch across knuckles & concavity on palmar grip face
  const pos = geo.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const dorsal = x * sx > 0;
    const archFactor = Math.max(0, 1 - (y / 0.045) * (y / 0.045));
    const knuckleFactor = Math.max(0, 1 - (z + 0.045) / 0.095);
    const dx = (dorsal ? shapeCfg.dorsalArch : shapeCfg.palmHollow) * archFactor * knuckleFactor * sx;
    pos.setX(i, x + dx);
  }
  geo.computeVertexNormals();
  // Bake AO: darken inner palmar grip face and knuckle/wrist creases
  applyVertexAO(geo, (x, y, z, nx, _ny, _nz, prev) => {
    const palmar = Math.max(0, -nx * sx);
    const wristCrease = Math.max(0, (z - 0.025) / 0.03) * 0.16;
    const knuckleCrease = Math.max(0, (-z - 0.032) / 0.02) * 0.14;
    return prev - palmar * shapeCfg.palmarAo - wristCrease - knuckleCrease;
  });
  _e.set(palmCfg.pitch * D2R, palmCfg.yaw * D2R, palmCfg.roll * D2R, 'YXZ');
  geo.applyMatrix4(_m.compose(_a.set(...palmCfg.pos), _q.setFromEuler(_e), _b.set(1, 1, 1)));
  return geo;
}

/** 4 individual low-profile curved carbon knuckle domes seated flush along the metacarpal ridge. */
export function buildKnuckleDomes(knuckleCfg, sx) {
  const parts = [];
  const d = knuckleCfg.domes;
  // Thin curved backing bridge tucked flush under the 4 domes
  const bridge = new THREE.CapsuleGeometry(0.0028, 0.056, 4, 8);
  bridge.scale(0.62, 1, 2.3);
  bridge.translate(-0.0012 * sx, 0, 0.0005);
  parts.push(nonIdx(bridge));

  for (let i = 0; i < d.length; i++) {
    const [oy, oz, ox, rx, ry, rz] = d[i];
    const dome = new THREE.SphereGeometry(1, 12, 8);
    // Flatten inner side slightly so each dome seats flush into the dorsal glove surface
    const p = dome.getAttribute('position');
    for (let k = 0; k < p.count; k++) {
      const vx = p.getX(k);
      if (vx * sx < 0) p.setX(k, vx * 0.38);
    }
    dome.scale(rx, ry, rz);
    dome.translate(ox * sx, oy, oz);
    dome.computeVertexNormals();
    parts.push(nonIdx(dome));
  }
  const merged = mergeGeometries(parts);
  _e.set(knuckleCfg.pitch * D2R, knuckleCfg.yaw * D2R, knuckleCfg.roll * D2R, 'YXZ');
  merged.applyMatrix4(_m.compose(_a.set(...knuckleCfg.pos), _q.setFromEuler(_e), _b.set(1, 1, 1)));
  return merged;
}

/** Contoured oval tactical watch: oval strap matching forearm cross-section, anodized case + lugs, matte dial + crystal glass. */
export function buildWatch(W, rxAt, rzAt, oxAt, ozAt, mats) {
  const watch = new THREE.Group(); watch.name = 'tacticalWatch';
  const y0 = W.y - W.bandH * 0.5, y1 = W.y + W.bandH * 0.5;
  const rx0 = rxAt(y0) + W.bandThick, rz0 = rzAt(y0) + W.bandThick;
  const rx1 = rxAt(y1) + W.bandThick, rz1 = rzAt(y1) + W.bandThick;
  const oxM = oxAt(W.y), ozM = ozAt(W.y);

  const strapGeo = buildLoftedTube([
    { y: -W.bandH * 0.5, rx: rx0, rz: rz0, ox: oxM, oz: ozM, ao: 0.72 },
    { y: -W.bandH * 0.32, rx: rx0 + 0.0007, rz: rz0 + 0.0007, ox: oxM, oz: ozM, ao: 0.94 },
    { y: W.bandH * 0.32, rx: rx1 + 0.0007, rz: rz1 + 0.0007, ox: oxM, oz: ozM, ao: 0.94 },
    { y: W.bandH * 0.5, rx: rx1, rz: rz1, ox: oxM, oz: ozM, ao: 0.72 },
  ], 22, { capStart: false, capEnd: false, uvScaleU: 2, uvScaleV: 0.5 });

  watch.position.set(0, W.y, 0);
  const bandMesh = new THREE.Mesh(strapGeo, mats.strap);
  bandMesh.castShadow = bandMesh.receiveShadow = true;
  watch.add(bandMesh);

  // Place watch head tangentially on the oval forearm surface at angleDeg from dorsal -Z
  const ang = W.angleDeg * D2R;
  const rxC = rxAt(W.y) + W.bandThick, rzC = rzAt(W.y) + W.bandThick;
  const sx = Math.sin(ang), cz = -Math.cos(ang);
  const hx = oxM + rxC * sx, hz = ozM + rzC * cz;
  // Outward normal of ellipse (x/rx)^2 + (z/rz)^2 = 1
  const nx = sx / rxC, nz = cz / rzC, nl = Math.hypot(nx, nz) || 1;
  const head = new THREE.Group();
  head.position.set(hx + (nx / nl) * (W.caseH * 0.28), 0, hz + (nz / nl) * (W.caseH * 0.28));
  head.rotation.y = Math.atan2(-nx, -nz);

  // Bezel + recessed body + lugs + side crown
  const body = new THREE.CylinderGeometry(W.caseR, W.caseR * 1.07, W.caseH, 20);
  body.rotateX(Math.PI / 2);
  const bezel = new THREE.TorusGeometry(W.caseR * 0.92, 0.0017, 8, 22);
  bezel.translate(0, 0, -W.caseH * 0.48);
  const lugL = new THREE.BoxGeometry(0.0055, W.caseR * 1.95, 0.0055); lugL.translate(-W.caseR * 0.55, 0, 0.001);
  const lugR = new THREE.BoxGeometry(0.0055, W.caseR * 1.95, 0.0055); lugR.translate(W.caseR * 0.55, 0, 0.001);
  const crown = new THREE.CylinderGeometry(0.0022, 0.0022, 0.0036, 10); crown.rotateZ(Math.PI / 2); crown.translate(W.caseR + 0.0012, 0, 0);
  const caseMesh = new THREE.Mesh(mergeGeometries([nonIdx(body), nonIdx(bezel), nonIdx(lugL), nonIdx(lugR), nonIdx(crown)]), mats.watchCase);
  caseMesh.castShadow = caseMesh.receiveShadow = true;

  const dial = new THREE.Mesh(new THREE.CircleGeometry(W.dialR, 20), mats.watchDial);
  dial.name = 'watchDial';
  dial.rotation.y = Math.PI;
  dial.position.set(0, 0, -W.caseH * 0.44);

  const glass = new THREE.Mesh(new THREE.CircleGeometry(W.dialR * 1.03, 20), mats.watchGlass);
  glass.name = 'watchGlass';
  glass.rotation.y = Math.PI;
  glass.position.set(0, 0, -W.caseH * 0.54);

  head.add(caseMesh, dial, glass);
  watch.add(head);
  return watch;
}

export function capsule(a, b, r) {
  _d.subVectors(b, a); const len = _d.length();
  const g = new THREE.CapsuleGeometry(r, Math.max(1e-4, len), 3, 8);
  _q.setFromUnitVectors(UP, _d.normalize());
  g.applyMatrix4(_m.compose(_a.addVectors(a, b).multiplyScalar(0.5), _q, _b.set(1, 1, 1)));
  return g;
}

/** Anatomical finger chain with baked inter-joint and inner-grip vertex AO. */
export function fingerChain(points, r, fingerCfg, sx = 1, isThumb = false, aoCfg = { inner: 0.24, joint: 0.14 }) {
  const out = [], sc = fingerCfg.scale, ks = fingerCfg.knuckleScale;
  for (let i = 0; i < points.length - 1; i++) {
    const segR = isThumb ? r * Math.pow(0.93, i) : r * (sc[Math.min(i, sc.length - 1)] ?? 0.82);
    const seg = capsule(points[i], points[i + 1], segR);
    applyVertexAO(seg, (_x, _y, _z, nx, _ny, nz) => {
      const inward = Math.max(0, -nx * sx) * 0.65 + Math.max(0, nz) * 0.35;
      return 0.96 - inward * aoCfg.inner - (i === 0 ? 0.08 : 0);
    });
    out.push(seg);
    if (i > 0) {
      const kn = new THREE.SphereGeometry(segR * ks, 8, 6).translate(points[i].x, points[i].y, points[i].z);
      applyVertexAO(kn, (_x, _y, _z, nx, ny) => 0.95 - Math.max(0, -nx * sx) * aoCfg.inner - Math.abs(ny) * aoCfg.joint);
      out.push(kn);
    }
  }
  return out;
}
