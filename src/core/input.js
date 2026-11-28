// Keyboard + mouse + pointer lock. Exposes a device-agnostic state (touch adds the same fields in P5).
export const INPUT_CFG = { lookClamp: 0.5 };
export function createInput(canvas, prefs) {
  const s = { moveX: 0, moveY: 0, run: false, fire: false, reload: false, lean: 0, lookX: 0, lookY: 0, locked: false };
  const keys = new Set();
  const sync = () => {
    s.moveX = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    s.moveY = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    s.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    s.lean = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    s.reload = keys.has('KeyR');
  };
  addEventListener('keydown', (e) => { if (e.code === 'Tab') e.preventDefault(); keys.add(e.code); sync(); });
  addEventListener('keyup', (e) => { keys.delete(e.code); sync(); });
  addEventListener('blur', () => { keys.clear(); s.fire = false; sync(); });
  document.addEventListener('pointerlockchange', () => { s.locked = document.pointerLockElement === canvas; if (!s.locked) { keys.clear(); sync(); } });
  addEventListener('mousemove', (e) => {
    if (!s.locked) return;
    const k = prefs.sensitivity, c = INPUT_CFG.lookClamp;
    s.lookX += Math.max(-c, Math.min(c, e.movementX * k));
    s.lookY += Math.max(-c, Math.min(c, e.movementY * k)) * (prefs.invertY ? -1 : 1);
  });
  canvas.addEventListener('mousedown', (e) => { if (e.button === 0 && s.locked) s.fire = true; });
  addEventListener('mouseup', (e) => { if (e.button === 0) s.fire = false; });
  s.requestLock = () => canvas.requestPointerLock?.();
  s.consumeLook = (out) => { out.x = s.lookX; out.y = s.lookY; s.lookX = 0; s.lookY = 0; return out; };
  return s;
}
