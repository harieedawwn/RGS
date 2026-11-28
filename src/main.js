import './styles/main.css';
import { createRenderer } from './render/renderer.js';
import { createPhysics } from './world/physics.js';
import { createInput } from './core/input.js';
import { PREFS } from './core/settings.js';
import { MAPS, DEFAULT_MAP } from './world/maps/index.js';
import { createPlayer } from './player/controller.js';
import { createCamRig, CAM_CFG } from './player/camrig.js';
import { createViewmodel, VM_CFG } from './weapon/viewmodel.js';
import { ARMS_CFG } from './weapon/arms-model.js';
import { debugEnabled, createDebugPanel } from './ui/debug-panel.js';

const Boot = window.Boot;
const canvas = document.getElementById('view');
const startEl = document.getElementById('start');
const state = { mode: 'menu' };   // menu | playing | paused
const IDLE = { moveX: 0, moveY: 0, run: false, fire: false, lean: 0, speedMul: 1 };

Boot.guard(async () => {
  const gfx = createRenderer(canvas);
  Boot.watchCanvas?.(canvas);
  const phys = await createPhysics();
  const map = MAPS[DEFAULT_MAP];
  map.build({ scene: gfx.scene, phys, sun: gfx.sun });
  const player = createPlayer(phys, map.spawn);
  const rig = createCamRig(phys, player, gfx.camera);
  const vm = createViewmodel(phys, player, rig);
  const input = createInput(canvas, PREFS);
  const dbg = debugEnabled() ? createDebugPanel({ camera: CAM_CFG, viewmodel: VM_CFG, arms: ARMS_CFG }) : null;
  const look = { x: 0, y: 0 };
  const move = { ...IDLE };

  const play = () => { state.mode = 'playing'; startEl.classList.add('hidden'); input.requestLock(); };
  document.getElementById('play').addEventListener('click', play);
  canvas.addEventListener('click', () => { if (state.mode !== 'playing' || !input.locked) play(); });
  document.addEventListener('pointerlockchange', () => { if (!input.locked && state.mode === 'playing') { state.mode = 'paused'; startEl.classList.remove('hidden'); } });
  Boot.onPause?.(() => { if (state.mode === 'playing') { document.exitPointerLock?.(); } });

  function frame(dt) {
    const live = state.mode === 'playing';
    input.consumeLook(look);
    if (live) player.look(look.x, look.y);
    const src = live ? input : IDLE;
    move.moveX = src.moveX; move.moveY = src.moveY; move.run = src.run; move.fire = src.fire; move.speedMul = rig.speedMul;
    const alpha = phys.update(dt, (h) => player.step(h, move));
    rig.update(dt, alpha, live ? src.lean : 0);
    vm.update(dt, move);
    gfx.renderer.render(gfx.scene, gfx.camera);
    dbg?.tick(dt, `· lean ${rig.lean.toFixed(2)} · wall ${vm.wall.toFixed(2)}`);
  }
  window.__rgs = { player, phys, gfx, state, input, rig, vm, frame }; // debug handle for tests
  Boot.loop(frame);
}, 'init')();
