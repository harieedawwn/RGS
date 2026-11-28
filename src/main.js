import './styles/main.css';
import * as THREE from 'three';
import { createRenderer } from './render/renderer.js';
import { createPhysics } from './world/physics.js';
import { createInput } from './core/input.js';
import { PREFS } from './core/settings.js';
import { MAPS, DEFAULT_MAP } from './world/maps/index.js';
import { createPlayer } from './player/controller.js';
import { createCamRig, CAM_CFG } from './player/camrig.js';
import { createViewmodel, VM_CFG } from './weapon/viewmodel.js';
import { ARMS_CFG } from './weapon/arms-model.js';
import { createFire } from './weapon/fire.js';
import { createParticles } from './fx/particles.js';
import { createMuzzle } from './fx/muzzle.js';
import { createCasings, createMagDrops } from './fx/casings.js';
import { createImpacts } from './fx/impacts.js';
import { createAudio } from './audio/audio.js';
import { debugEnabled, createDebugPanel } from './ui/debug-panel.js';

const Boot = window.Boot;
const canvas = document.getElementById('view');
const startEl = document.getElementById('start');
const state = { mode: 'menu' };   // menu | playing | paused
const IDLE = { moveX: 0, moveY: 0, run: false, fire: false, reload: false, lean: 0, speedMul: 1 };
const STEP_SURFACE = { wood: 'wood' };   // anything else sounds like concrete

Boot.guard(async () => {
  const audio = createAudio();
  const gfx = createRenderer(canvas);
  Boot.watchCanvas?.(canvas);
  const phys = await createPhysics();
  const map = MAPS[DEFAULT_MAP];
  map.build({ scene: gfx.scene, phys, sun: gfx.sun });
  audio.setAcoustics(map.acoustics || 'indoor-large');
  const player = createPlayer(phys, map.spawn);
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
  const dbg = debugEnabled() ? createDebugPanel({ camera: CAM_CFG, viewmodel: VM_CFG, arms: ARMS_CFG }) : null;
  const look = { x: 0, y: 0 };
  const move = { ...IDLE };
  const gunQ = new THREE.Quaternion(), pv = new THREE.Vector3(), here = new THREE.Vector3();
  let stepN = 0;

  vm.onEvent = (ev) => {
    const g = vm.pistol.root;
    g.getWorldPosition(here);
    pv.set(player.vel.x, player.vy, player.vel.z);
    if (ev === 'fire') {
      fire.shoot(vm.pistol.sockets.muzzle, g);
      muzzle.flash();
      g.getWorldQuaternion(gunQ); casings.eject(vm.pistol.sockets.port, gunQ, pv);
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

  const play = () => { state.mode = 'playing'; startEl.classList.add('hidden'); input.requestLock(); audio.unlock(); };
  document.getElementById('play').addEventListener('click', play);
  canvas.addEventListener('click', () => { if (state.mode !== 'playing' || !input.locked) play(); });
  document.addEventListener('pointerlockchange', () => { if (!input.locked && state.mode === 'playing') { state.mode = 'paused'; startEl.classList.remove('hidden'); } });
  Boot.onPause?.(() => { if (state.mode === 'playing') { document.exitPointerLock?.(); } });

  function frame(dt) {
    const live = state.mode === 'playing';
    input.consumeLook(look);
    if (live) player.look(look.x, look.y);
    const src = live ? input : IDLE;
    move.moveX = src.moveX; move.moveY = src.moveY; move.run = src.run; move.fire = src.fire; move.reload = src.reload; move.speedMul = rig.speedMul;
    const alpha = phys.update(dt, (h) => player.step(h, move));
    rig.update(dt, alpha, live ? src.lean : 0);
    vm.update(dt, move);
    casings.pool.update(dt); mags.pool.update(dt);
    particles.update(dt);
    audio.setListener(rig.torso.position, rig.torso.rotation.y);
    gfx.renderer.render(gfx.scene, gfx.camera);
    muzzle.frameEnd();
    dbg?.tick(dt, `· lean ${rig.lean.toFixed(2)} · wall ${vm.wall.toFixed(2)} · ${vm.chamber}+${vm.mag}`);
  }
  window.__rgs = { player, phys, gfx, state, input, rig, vm, frame, audio, casings, impacts, particles, fire }; // debug handle for tests
  Boot.loop(frame);
}, 'init')();
