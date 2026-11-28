import './styles/main.css';
import * as THREE from 'three';
import { createRenderer } from './render/renderer.js';
import { createPhysics } from './world/physics.js';
import { createInput } from './core/input.js';
import { PREFS } from './core/settings.js';
import { MAPS, DEFAULT_MAP } from './world/maps/index.js';
import { createPlayer } from './player/controller.js';

const Boot = window.Boot;
const canvas = document.getElementById('view');
const startEl = document.getElementById('start');
const state = { mode: 'menu' };   // menu | playing | paused

Boot.guard(async () => {
  const gfx = createRenderer(canvas);
  Boot.watchCanvas?.(canvas);
  const phys = await createPhysics();
  const map = MAPS[DEFAULT_MAP];
  map.build({ scene: gfx.scene, phys, sun: gfx.sun });
  const player = createPlayer(phys, map.spawn);
  const input = createInput(canvas, PREFS);
  const look = { x: 0, y: 0 };
  const STEP = 1 / 60;

  const play = () => { state.mode = 'playing'; startEl.classList.add('hidden'); input.requestLock(); };
  document.getElementById('play').addEventListener('click', play);
  canvas.addEventListener('click', () => { if (state.mode !== 'playing' || !input.locked) play(); });
  document.addEventListener('pointerlockchange', () => { if (!input.locked && state.mode === 'playing') { state.mode = 'paused'; startEl.classList.remove('hidden'); } });
  Boot.onPause?.(() => { if (state.mode === 'playing') { document.exitPointerLock?.(); } });

  window.__rgs = { player, phys, gfx, state, input }; // debug handle for tests
  Boot.loop((dt) => {
    if (state.mode === 'playing') { input.consumeLook(look); player.look(look.x, look.y); } else input.consumeLook(look);
    const run = state.mode === 'playing' ? input : { moveX: 0, moveY: 0, run: false };
    const alpha = phys.update(dt, () => player.step(STEP, run));
    player.applyCamera(gfx.camera, alpha);
    gfx.renderer.render(gfx.scene, gfx.camera);
  });
}, 'init')();
