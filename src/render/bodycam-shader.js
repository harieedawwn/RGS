// Bodycam lens post-processing shader (docs/spec/graphics.md#lens).
// Single lightweight full-screen pass: barrel distortion + zoom compensation, rotational motion blur,
// edge-weighted CA, unsharp mask, dynamic gunshot exposure flash clip, AgX tone mapping + sRGB,
// bodycam sensor curve, corner vignette, lens housing mask, and animated fine sensor grain.
import * as THREE from 'three';

export const LENS_CFG = {
  enabled: 1,
  k1: 0.20,
  k2: 0.05,
  zoomPad: 0.008,
  ca: 0.0035,
  blurScale: 0.75,
  blurMax: 0.03,
  sharpen: 0.35,
  desat: 0.12,
  lift: 0.015,
  coolTint: 1.0,
  vignette: 0.45,
  borderStart: 0.96,
  borderEnd: 1.03,
  grain: 0.02,
  flashBoost: 0.46,
  flashHoldFrames: 2,
  flashDecay: 0.25,
};

/** Pure math twin of the shader's barrel distortion (unit-testable, guarantees corners stay in [0, 1]). */
export function barrelDistortUv(u, v, aspect, k1 = LENS_CFG.k1, k2 = LENS_CFG.k2, zoomPad = LENS_CFG.zoomPad) {
  const px = u * 2 - 1;
  const py = v * 2 - 1;
  const denom = aspect * aspect + 1;
  const r2 = (px * px * aspect * aspect + py * py) / denom;
  const zoom = 1 / (1 + k1 + k2 + zoomPad);
  const f = (1 + k1 * r2 + k2 * r2 * r2) * zoom;
  return { u: px * f * 0.5 + 0.5, v: py * f * 0.5 + 0.5, r2 };
}

export const BodycamShader = {
  name: 'BodycamShader',
  uniforms: {
    tDiffuse: { value: null },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    uAspect: { value: 16 / 9 },
    uK1: { value: LENS_CFG.k1 },
    uK2: { value: LENS_CFG.k2 },
    uZoom: { value: 1 / (1 + LENS_CFG.k1 + LENS_CFG.k2 + LENS_CFG.zoomPad) },
    uCa: { value: LENS_CFG.ca },
    uAngVel: { value: new THREE.Vector2(0, 0) },
    uSharpen: { value: LENS_CFG.sharpen },
    uDesat: { value: LENS_CFG.desat },
    uLift: { value: LENS_CFG.lift },
    uCoolTint: { value: LENS_CFG.coolTint },
    uVignette: { value: LENS_CFG.vignette },
    uBorder: { value: new THREE.Vector2(LENS_CFG.borderStart, LENS_CFG.borderEnd) },
    uGrain: { value: LENS_CFG.grain },
    uTime: { value: 0 },
    uExposureBoost: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uTexel;
    uniform float uAspect;
    uniform float uK1;
    uniform float uK2;
    uniform float uZoom;
    uniform float uCa;
    uniform vec2 uAngVel;
    uniform float uSharpen;
    uniform float uDesat;
    uniform float uLift;
    uniform float uCoolTint;
    uniform float uVignette;
    uniform vec2 uBorder;
    uniform float uGrain;
    uniform float uTime;
    uniform float uExposureBoost;

    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    vec3 sampleScene(vec2 uv) {
      return texture2D(tDiffuse, clamp(uv, vec2(0.001), vec2(0.999))).rgb;
    }

    void main() {
      // 1. Barrel distortion with zoom compensation (zero black corner gaps)
      vec2 p = vUv * 2.0 - 1.0;
      float r2 = (p.x * p.x * uAspect * uAspect + p.y * p.y) / (uAspect * uAspect + 1.0);
      float distort = (1.0 + uK1 * r2 + uK2 * r2 * r2) * uZoom;
      vec2 uv = p * distort * 0.5 + 0.5;

      // 2. Rotational motion blur (6 samples along uAngVel, skipped when stationary)
      float blurSq = dot(uAngVel, uAngVel);
      float blurMag = sqrt(blurSq);
      vec3 col;
      if (blurSq > 1e-8) {
        col = vec3(0.0);
        for (int i = 0; i < 6; i++) {
          float fi = (float(i) / 5.0) - 0.5;
          col += sampleScene(uv + uAngVel * fi);
        }
        col /= 6.0;
      } else {
        col = sampleScene(uv);
      }

      // 3. Subtle 4-tap luma-only unsharp mask sharpen (zero chroma fringing, attenuated during flicks)
      if (uSharpen > 1e-4 && blurMag < 0.012) {
        vec3 nSum =
          sampleScene(uv + vec2(uTexel.x, 0.0)) +
          sampleScene(uv - vec2(uTexel.x, 0.0)) +
          sampleScene(uv + vec2(0.0, uTexel.y)) +
          sampleScene(uv - vec2(0.0, uTexel.y));
        float shAmt = uSharpen / (1.0 + blurMag * 120.0);
        float lumDiff = clamp(dot(col - nSum * 0.25, vec3(0.2126, 0.7152, 0.0722)), -0.18, 0.18);
        col = max(vec3(0.0), col + vec3(lumDiff * shAmt));
      }

      // 4. Edge-weighted chromatic aberration (max uCa scaled by r^2, clean center & blur-safe)
      float caWeight = smoothstep(0.06, 1.0, r2) * r2;
      if (uCa > 1e-6 && caWeight > 1e-4 && blurMag < 0.008) {
        vec2 caDir = p * inversesqrt(max(dot(p, p), 1e-5));
        vec2 caOff = caDir * (uCa * caWeight);
        float rCh = texture2D(tDiffuse, clamp(uv + caOff, vec2(0.001), vec2(0.999))).r;
        float bCh = texture2D(tDiffuse, clamp(uv - caOff, vec2(0.001), vec2(0.999))).b;
        float caMix = 1.0 - smoothstep(0.001, 0.008, blurMag);
        col.r = mix(col.r, rCh, caMix);
        col.b = mix(col.b, bCh, caMix);
      }

      // 5. Dynamic auto-exposure flash clip in linear HDR space before tone mapping
      if (uExposureBoost > 1e-4) {
        col *= (1.0 + uExposureBoost);
        col += max(col - vec3(0.85), vec3(0.0)) * (uExposureBoost * 0.45);
      }

      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>

      // 6. Bodycam CMOS sensor curve (desaturation, lifted blacks, cool shadow tint, highlight roll-off)
      vec3 rgb = gl_FragColor.rgb;
      float lum = dot(rgb, vec3(0.2126, 0.7152, 0.0722));
      rgb = mix(rgb, vec3(lum), uDesat);
      float shadowW = 1.0 - smoothstep(0.0, 0.45, lum);
      rgb = rgb * (1.0 - uLift) + uLift;
      rgb += shadowW * vec3(-0.004, 0.002, 0.011) * uCoolTint;
      // Soft highlight shoulder so flash spikes clip like a real sensor
      rgb = rgb / (1.0 + max(rgb - vec3(0.92), vec3(0.0)) * 0.35);

      // 7. Corner vignette + subtle outer lens housing edge mask
      float vig = 1.0 - uVignette * smoothstep(0.22, 1.05, r2);
      float r = sqrt(r2);
      float housing = 1.0 - smoothstep(uBorder.x, uBorder.y, r) * 0.45;
      rgb *= vig * housing;

      // 8. Animated fine sensor grain
      if (uGrain > 1e-5) {
        float g = hash12(gl_FragCoord.xy + fract(uTime * 60.0) * 197.31) - 0.5;
        rgb += g * uGrain * (0.75 + 0.5 * shadowW);
      }

      gl_FragColor = vec4(clamp(rgb, 0.0, 1.0), 1.0);
    }
  `,
};
