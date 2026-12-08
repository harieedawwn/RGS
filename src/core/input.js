// Keyboard + mouse + pointer lock + click-drag fallback + right-click tactical focus aim.
export const INPUT_CFG = { lookClamp: 0.5, dragScale: 1.35, dragThreshold: 6 };

export function createInput(canvas, prefs) {
  const s = {
    moveX: 0, moveY: 0, run: false, fire: false, aim: false, reload: false, reset: false, zoneReq: 0,
    lean: 0, lookX: 0, lookY: 0, locked: false, dragLook: false, playing: false,
    onUnlock: null, onPauseKey: null,
  };
  const keys = new Set();
  let wasLocked = false;
  let dragBtn = -1;
  let dragMoved = false;
  let startX = 0, startY = 0, lastX = 0, lastY = 0;
  let fireHeld = false;
  let firePulse = 0;

  const sync = () => {
    s.moveX = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    s.moveY = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    s.run = keys.has('ShiftLeft') || keys.has('ShiftRight');
    s.lean = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
    s.reload = keys.has('KeyR');
  };
  const addLook = (dx, dy, scale = 1) => {
    const k = prefs.sensitivity * scale, c = INPUT_CFG.lookClamp;
    s.lookX += Math.max(-c, Math.min(c, dx * k));
    s.lookY += Math.max(-c, Math.min(c, dy * k)) * (prefs.invertY ? -1 : 1);
  };

  addEventListener('keydown', (e) => {
    if (e.code === 'Tab') e.preventDefault();
    if (e.code === 'Escape' && s.playing && !s.locked) {
      keys.clear(); s.fire = false; s.aim = false; dragBtn = -1; fireHeld = false; firePulse = 0; sync();
      s.onPauseKey?.();
      return;
    }
    if (!e.repeat && s.playing) {
      if (e.code === 'KeyT') s.reset = true;
      else if (e.code === 'Digit1') s.zoneReq = 1;
      else if (e.code === 'Digit2') s.zoneReq = 2;
      else if (e.code === 'Digit3') s.zoneReq = 3;
    }
    keys.add(e.code); sync();
  });
  addEventListener('keyup', (e) => { keys.delete(e.code); sync(); });
  addEventListener('blur', () => { keys.clear(); s.fire = false; s.aim = false; s.reset = false; s.zoneReq = 0; dragBtn = -1; fireHeld = false; firePulse = 0; sync(); });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  document.addEventListener('pointerlockchange', () => {
    const nowLocked = document.pointerLockElement === canvas;
    const exited = wasLocked && !nowLocked;
    wasLocked = nowLocked;
    s.locked = nowLocked;
    if (nowLocked) {
      s.dragLook = false;
      dragBtn = -1;
    } else if (exited) {
      keys.clear(); s.fire = false; s.aim = false; dragBtn = -1; fireHeld = false; firePulse = 0; sync();
      s.onUnlock?.();
    }
  });
  document.addEventListener('pointerlockerror', () => {
    s.locked = false;
    s.dragLook = true;
  });

  addEventListener('mousemove', (e) => {
    if (s.locked) {
      addLook(e.movementX, e.movementY, 1);
      return;
    }
    if (!s.playing || dragBtn < 0) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;
    if (!dragMoved && Math.hypot(e.clientX - startX, e.clientY - startY) >= INPUT_CFG.dragThreshold) {
      dragMoved = true;
    }
    addLook(dx, dy, INPUT_CFG.dragScale);
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) {
      e.preventDefault();
      if (s.locked || s.playing) {
        s.aim = true;
        if (!s.locked) {
          dragBtn = 2; dragMoved = true; startX = lastX = e.clientX; startY = lastY = e.clientY;
        }
      }
      return;
    }
    if (e.button !== 0) return;
    if (s.locked) {
      fireHeld = true;
      s.fire = true;
      firePulse = 2;
    } else if (s.playing) {
      dragBtn = 0; dragMoved = false; startX = lastX = e.clientX; startY = lastY = e.clientY;
    }
  });

  addEventListener('mouseup', (e) => {
    if (e.button === 2) {
      s.aim = false;
      if (dragBtn === 2) dragBtn = -1;
      return;
    }
    if (e.button === 0) {
      if (s.locked) {
        fireHeld = false;
        if (firePulse === 0) s.fire = false;
      } else if (dragBtn === 0) {
        if (!dragMoved && s.playing) {
          s.fire = true;
          firePulse = 2;
        }
        dragBtn = -1;
      }
    }
  });

  s.setPlaying = (on) => {
    s.playing = !!on;
    if (!s.playing) {
      keys.clear(); s.fire = false; s.aim = false; s.reset = false; s.zoneReq = 0; dragBtn = -1; fireHeld = false; firePulse = 0; sync();
    }
  };
  s.requestLock = () => {
    if (!canvas.requestPointerLock) { s.dragLook = true; return; }
    try {
      const res = canvas.requestPointerLock();
      if (res && typeof res.catch === 'function') {
        res.catch(() => { s.dragLook = true; });
      }
    } catch {
      s.dragLook = true;
    }
  };
  s.consumeLook = (out) => {
    out.x = s.lookX; out.y = s.lookY; s.lookX = 0; s.lookY = 0;
    if (firePulse > 0 && --firePulse === 0 && !fireHeld) s.fire = false;
    return out;
  };
  s.consumeReset = () => {
    const r = s.reset;
    s.reset = false;
    return r;
  };
  s.consumeZone = () => {
    const z = s.zoneReq;
    s.zoneReq = 0;
    return z;
  };
  return s;
}
