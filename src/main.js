import './styles/main.css';
import * as THREE from 'three';
import { createRenderer } from './render/renderer.js';
import { LENS_CFG } from './render/bodycam-shader.js';
import { createPhysics } from './world/physics.js';
import { createDebris, DEBRIS_CFG } from './world/debris.js';
import { PROPS, spawnProp } from './world/props/index.js';
import { createInput } from './core/input.js';
import { PREFS } from './core/settings.js';
import { MAPS, DEFAULT_MAP } from './world/maps/index.js';
import { createPlayer } from './player/controller.js';
import { createCamRig, CAM_CFG } from './player/camrig.js';
import { createViewmodel, VM_CFG } from './weapon/viewmodel.js';
import { ARMS_CFG } from './weapon/arms-model.js';
import { createFire } from './weapon/fire.js';
import { createParticles } from './fx/particles.js';
import { createMuzzle, MUZZLE_CFG } from './fx/muzzle.js';
import { createCasings, createMagDrops, CASING_CFG } from './fx/casings.js';
import { createImpacts, IMPACT_CFG } from './fx/impacts.js';
import { createAudio, AUDIO_CFG } from './audio/audio.js';
import { debugEnabled, createDebugPanel } from './ui/debug-panel.js';

const Boot = window.Boot;
const canvas = document.getElementById('view');
const startEl = document.getElementById('start');
const toastEl = document.getElementById('toast');
const state = { mode: 'menu' };   // menu | playing | paused
document.body.dataset.mode = state.mode;
const IDLE = { moveX: 0, moveY: 0, run: false, fire: false, aim: false, reload: false, lean: 0, speedMul: 1 };
const STEP_SURFACE = { wood: 'wood' };   // anything else sounds like concrete

Boot.guard(async () => {
  const audio = createAudio();
  const gfx = createRenderer(canvas);
  Boot.watchCanvas?.(canvas);
  const phys = await createPhysics();
  const debris = createDebris(phys, gfx.scene);
  const map = MAPS[DEFAULT_MAP];
  const mapStats = map.build({ scene: gfx.scene, phys, sun: gfx.sun });
  let currentZone = map.zones?.[0] || null;
  let currentAcoustics = currentZone?.acoustics || map.acoustics || 'indoor-large';
  audio.setAcoustics(currentAcoustics);
  const player = createPlayer(phys, map.spawn);
  gfx.followSun?.(player.pos.x, player.pos.z);
  const rig = createCamRig(phys, player, gfx.camera);
  const vm = createViewmodel(phys, player, rig);
  const input = createInput(canvas, PREFS);
  const particles = createParticles(gfx.scene, gfx.camera);
  const muzzle = createMuzzle(gfx.scene, vm.pistol.sockets.muzzle, particles);
  const impacts = createImpacts(gfx.scene, particles);
  const casings = createCasings(phys, gfx.scene, { onClink: (pos, speed, n) => audio.play('clink', { pos, speed, second: n > 1 }) });
  const mags = createMagDrops(phys, gfx.scene, vm.pistol.parts.magazine, { onHit: (pos) => audio.play('magDrop', { pos }) });
  const fire = createFire(phys, { impacts, audio });
  phys.afterStep = () => { casings.pool.step(); mags.pool.step(); };
  const dbg = debugEnabled() ? createDebugPanel({
    camera: CAM_CFG, viewmodel: VM_CFG, arms: ARMS_CFG, lens: LENS_CFG,
    muzzle: MUZZLE_CFG, casings: CASING_CFG, impacts: IMPACT_CFG, debris: DEBRIS_CFG, audio: AUDIO_CFG,
  }) : null;
  const look = { x: 0, y: 0 };
  const move = { ...IDLE };
  const pv = new THREE.Vector3(), here = new THREE.Vector3();
  const onPortOpen = (port, q) => muzzle.portPuff(port, q);
  let stepN = 0, toastTimer = 0;
  const showToast = (msg) => {
    if (!toastEl || !msg) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1600);
  };
  const syncAcoustics = (z) => {
    if (z?.acoustics && z.acoustics !== currentAcoustics) {
      currentAcoustics = z.acoustics;
      audio.setAcoustics(currentAcoustics);
    }
  };
  const applyZone = (z, announce = false) => {
    if (!z || z === currentZone) return;
    currentZone = z;
    syncAcoustics(z);
    if (announce) showToast(z.name);
  };
  const teleportZone = (num) => {
    const z = map.zones?.[num - 1];
    if (!z) return false;
    player.teleport(z.spawn);
    rig.snapToPlayer();
    gfx.followSun?.(player.pos.x, player.pos.z);
    currentZone = z;
    syncAcoustics(z);
    showToast(z.name);
    return true;
  };
  const resetProps = () => {
    phys.resetAll();
    impacts.clear();
  };

  vm.onEvent = (ev) => {
    const g = vm.pistol.root;
    g.getWorldPosition(here);
    pv.set(player.vel.x, player.vy, player.vel.z);
    if (ev === 'fire') {
      fire.shoot(vm.pistol.sockets.muzzle, g);
      muzzle.flash();
      gfx.post.triggerFlash();
      casings.queueEject();
      audio.play('shot');
    } else if (ev === 'magDrop') mags.drop(g, pv);
    else audio.play(ev, { pos: here });   // dry, magOut, magIn, slideRelease
  };
  const prevStep = rig.onStep;
  rig.onStep = (down, roll, running) => {
    prevStep?.(down, roll, running);
    const p = player.pos, s = phys.surfaceBelow(p.x, p.y + 0.1, p.z);
    audio.play('step', { pos: p, surface: STEP_SURFACE[s] || 'concrete', run: running, rattle: (++stepN & 1) === 0 });
  };

  const setMode = (mode) => {
    state.mode = mode;
    document.body.dataset.mode = mode;
    const playing = mode === 'playing';
    startEl.classList.toggle('hidden', playing);
    input.setPlaying(playing);
  };
  const play = () => {
    setMode('playing');
    input.requestLock();
    audio.unlock();
  };
  const pause = () => {
    if (state.mode === 'playing') setMode('paused');
  };

  document.getElementById('play').addEventListener('click', play);
  canvas.addEventListener('click', () => { if (state.mode !== 'playing') play(); });
  input.onUnlock = pause;
  input.onPauseKey = pause;
  Boot.onPause?.(() => { if (state.mode === 'playing' && input.locked) { document.exitPointerLock?.(); } });
  if (new URLSearchParams(location.search).get('autostart') === '1') setMode('playing');

  function frame(dt) {
    const live = state.mode === 'playing';
    input.consumeLook(look);
    if (live) player.look(look.x, look.y);
    const src = live ? input : IDLE;
    move.moveX = src.moveX; move.moveY = src.moveY; move.run = src.run; move.fire = src.fire; move.aim = src.aim; move.reload = src.reload; move.speedMul = rig.speedMul;
    const zReq = input.consumeZone();
    if (zReq && live) teleportZone(zReq);
    if (input.consumeReset() && live) {
      resetProps();
      audio.play('slideRelease', { pos: rig.torso.position });
      showToast('Đã đặt lại vật thể');
    }
    const alpha = phys.update(dt, (h) => player.step(h, move));
    if (map.zoneAt) applyZone(map.zoneAt(player.pos.x, player.pos.z), live);
    gfx.followSun?.(player.pos.x, player.pos.z);
    rig.update(dt, alpha, live ? src.lean : 0, vm.aim);
    vm.update(dt, move);
    pv.set(player.vel.x, player.vy, player.vel.z);
    casings.tickEject(dt, vm.pistol.sockets.port, vm.pistol.root, pv, onPortOpen);
    casings.pool.update(dt); mags.pool.update(dt); debris.update(dt);
    muzzle.update(dt);
    particles.update(dt);
    audio.setListener(rig.torso.position, rig.torso.rotation.y);
    gfx.post.render(dt);
    dbg?.tick(dt, `· lean ${rig.lean.toFixed(2)} · aim ${vm.aim.toFixed(2)} · heat ${vm.heat.toFixed(2)} · ${vm.chamber}+${vm.mag}`);
  }
  window.__rgs = {
    player, phys, debris, PROPS, spawnProp, resetProps, map, mapStats, zones: map.zones,
    teleportZone, getZone: () => currentZone, showToast,
    gfx, post: gfx.post, state, input, rig, vm, frame, audio, muzzle, casings, impacts, particles, fire,
  }; // debug handle for tests
  if (gfx.isSoftwareGl) {
    const guarded = Boot.guard(frame, 'frame');
    const gl = gfx.renderer.getContext();
    let prev = performance.now();
    const afterDraw = (cb) => {
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) { setTimeout(cb, 80); return; }
      const poll = () => {
        if (gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) setTimeout(poll, 5);
        else { gl.deleteSync(sync); setTimeout(cb, 80); }
      };
      setTimeout(poll, 5);
    };
    const tick = () => {
      const now = performance.now();
      const dt = Math.min((now - prev) / 1000, 0.1);
      prev = now;
      if (!Boot.paused) guarded(dt, now);
      afterDraw(tick);
    };
    tick();
  } else {
    Boot.loop(frame);
  }
}, 'init')();
