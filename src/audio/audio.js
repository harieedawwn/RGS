// Web Audio graph (feel.md#audio): category buses → room (dry + convolver) → bodycam mic chain → master.
import { buildIR } from './reverb.js';
import { SOUNDS } from './synth.js';
import { PREFS } from '../core/settings.js';

export const AUDIO_CFG = {
  buses: { shot: 1, mech: 0.9, fx: 0.8, steps: 0.55 },
  wet: { indoor: 0.55, outdoor: 0.35, mech: 0.25, fx: 0.4, steps: 0.2 },
  mic: { hp: 90, peakF: 3200, peakG: 3, comp: { threshold: -20, ratio: 6, attack: 0.002, release: 0.12, knee: 6 }, drive: 2.2 },
  dist: { ref: 3, roll: 1 },   // gain = ref / (ref + roll·(d − ref)) beyond ref
  noiseLen: 1.5,
};

export function createAudio() {
  const A = { ctx: null, ready: false, listener: { x: 0, y: 0, z: 0, rx: 1, rz: 0 }, acoustics: 'indoor-large', outdoor: false };
  let master, room, convolver, wetIn;

  function build() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return false;
    const ctx = A.ctx = new Ctx({ latencyHint: 'interactive' });
    const M = AUDIO_CFG.mic;
    // mic chain
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = M.hp;
    const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = M.peakF; pk.gain.value = M.peakG; pk.Q.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    for (const k of ['threshold', 'ratio', 'attack', 'release', 'knee']) comp[k].value = M.comp[k];
    const clip = ctx.createWaveShaper(); clip.curve = tanhCurve(M.drive); clip.oversample = '2x';
    master = ctx.createGain(); master.gain.value = PREFS.volume ?? 0.8;
    room = ctx.createGain();
    hp.connect(pk).connect(comp).connect(clip).connect(master).connect(ctx.destination);
    room.connect(hp);
    convolver = ctx.createConvolver(); convolver.buffer = buildIR(ctx, A.acoustics);
    wetIn = ctx.createGain(); wetIn.connect(convolver).connect(room);
    A.bus = {};
    for (const [k, g] of Object.entries(AUDIO_CFG.buses)) { const b = ctx.createGain(); b.gain.value = g; b.connect(room); A.bus[k] = b; }
    A.wetIn = wetIn;
    // shared white noise buffer (random offsets per voice)
    const n = Math.floor(AUDIO_CFG.noiseLen * ctx.sampleRate), nb = ctx.createBuffer(1, n, ctx.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    A.noise = nb;
    A.ready = true;
    return true;
  }

  A.unlock = () => {
    try {
      if (!A.ctx && !build()) return;
      if (A.ctx.state !== 'running') A.ctx.resume().catch(() => {});
    } catch (e) { console.warn('audio unlock failed', e); }
  };
  const gesture = () => A.unlock();
  for (const ev of ['pointerdown', 'keydown', 'touchend']) addEventListener(ev, gesture, { capture: true, passive: true });
  window.Boot?.onPause?.(() => { if (A.ctx?.state === 'running') A.ctx.suspend().catch(() => {}); });
  window.Boot?.onResume?.(() => { if (A.ctx && A.ctx.state !== 'running') A.ctx.resume().catch(() => {}); });

  A.setAcoustics = (key, outdoor = key.startsWith('outdoor')) => {
    A.acoustics = key; A.outdoor = outdoor;
    if (A.ctx) convolver.buffer = buildIR(A.ctx, key);
  };
  A.setVolume = (v) => { PREFS.volume = v; if (master) master.gain.value = v; };
  A.setListener = (p, yaw) => { const L = A.listener; L.x = p.x; L.y = p.y; L.z = p.z; L.rx = Math.cos(yaw); L.rz = -Math.sin(yaw); };

  /** Output node for a voice: bus + wet send + distance gain + pan. Returns the node voices connect into. */
  A.out = (bus, pos, wetAmt) => {
    const ctx = A.ctx, g = ctx.createGain();
    let gain = 1, pan = 0;
    if (pos) {
      const L = A.listener, dx = pos.x - L.x, dy = pos.y - L.y, dz = pos.z - L.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), D = AUDIO_CFG.dist;
      if (d > D.ref) gain = D.ref / (D.ref + D.roll * (d - D.ref));
      if (d > 0.05) pan = Math.max(-1, Math.min(1, (dx * L.rx + dz * L.rz) / d)) * 0.7;
    }
    g.gain.value = gain;
    let node = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); node = p; }
    node.connect(A.bus[bus]);
    const w = wetAmt ?? AUDIO_CFG.wet[bus] ?? 0.3;
    if (w > 0) { const s = ctx.createGain(); s.gain.value = w; node.connect(s).connect(wetIn); }
    return g;
  };
  A.shotWet = () => (A.outdoor ? AUDIO_CFG.wet.outdoor : AUDIO_CFG.wet.indoor);

  /** play('shot' | 'dry' | 'clink' | 'magOut' | 'magIn' | 'slideRelease' | 'impact' | 'step', opts) */
  A.play = (name, opts = {}) => {
    if (!A.ready || A.ctx.state !== 'running') return;
    const fn = SOUNDS[name];
    if (fn) fn(A, A.ctx.currentTime + (opts.delay || 0), opts);
  };
  return A;
}

function tanhCurve(drive) {
  const n = 2048, c = new Float32Array(n), k = Math.tanh(drive);
  for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = Math.tanh(x * drive) / k; }
  return c;
}
