// Keyboard, gamepad and touch all turn into the same driving command.
const keys = new Set();
const touch = { left: false, right: false, gas: false, brake: false, drift: false, item: false };
let onPause = null;
let lastPadPause = false;
export let lastDevice = 'keyboard';

const KEYMAP = {
  left: ['ArrowLeft', 'KeyA'], right: ['ArrowRight', 'KeyD'], gas: ['ArrowUp', 'KeyW'], brake: ['ArrowDown', 'KeyS'],
  drift: ['Space', 'ShiftLeft', 'ShiftRight'], item: ['KeyE', 'KeyX', 'ControlLeft', 'ControlRight', 'Enter'],
};
const anyKey = list => list.some(k => keys.has(k));

export function initInput({ pause }) {
  onPause = pause;
  addEventListener('keydown', e => {
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (['Escape', 'KeyP'].includes(e.code)) { if (!e.repeat) onPause?.(); return; }
    if (Object.values(KEYMAP).some(l => l.includes(e.code))) {
      if (document.body.classList.contains('racing')) e.preventDefault();
      keys.add(e.code);
      lastDevice = 'keyboard';
    }
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  // on-screen buttons
  document.querySelectorAll('[data-touch]').forEach(el => {
    const name = el.dataset.touch;
    const down = e => { e.preventDefault(); touch[name] = true; el.classList.add('down'); lastDevice = 'touch'; try { el.setPointerCapture(e.pointerId); } catch {} };
    const up = e => { e.preventDefault(); touch[name] = false; el.classList.remove('down'); };
    el.addEventListener('pointerdown', down);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
    el.addEventListener('lostpointercapture', up);
    el.addEventListener('contextmenu', e => e.preventDefault());
  });
  addEventListener('touchstart', () => { lastDevice = 'touch'; }, { passive: true });
}

function readPad() {
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const p of pads) {
    if (!p || !p.connected) continue;
    const b = i => (p.buttons[i] ? p.buttons[i].value || (p.buttons[i].pressed ? 1 : 0) : 0);
    let ax = p.axes[0] || 0;
    if (Math.abs(ax) < 0.15) ax = 0;
    const dl = b(14), dr = b(15);
    const out = {
      steer: Math.max(-1, Math.min(1, ax + dr - dl)),
      throttle: Math.max(b(0), b(7)),
      brake: Math.max(b(1) > 0.5 ? 1 : 0, b(6), b(13) || 0),
      drift: b(5) > 0.5 || b(2) > 0.5,
      item: b(4) > 0.5 || b(3) > 0.5,
      pause: b(9) > 0.5,
      any: false,
    };
    out.any = out.steer !== 0 || out.throttle > 0 || out.brake > 0 || out.drift || out.item;
    return out;
  }
  return null;
}

export function readCommand(autoGas) {
  const pad = readPad();
  if (pad) {
    if (pad.any) lastDevice = 'gamepad';
    if (pad.pause && !lastPadPause) onPause?.();
    lastPadPause = pad.pause;
  }
  let steer = 0;
  if (anyKey(KEYMAP.left) || touch.left) steer -= 1;
  if (anyKey(KEYMAP.right) || touch.right) steer += 1;
  let throttle = anyKey(KEYMAP.gas) || touch.gas ? 1 : 0;
  let brake = anyKey(KEYMAP.brake) || touch.brake ? 1 : 0;
  let drift = anyKey(KEYMAP.drift) || touch.drift;
  let item = anyKey(KEYMAP.item) || touch.item;
  if (pad) {
    if (Math.abs(pad.steer) > Math.abs(steer)) steer = pad.steer;
    throttle = Math.max(throttle, pad.throttle);
    brake = Math.max(brake, pad.brake);
    drift = drift || pad.drift;
    item = item || pad.item;
  }
  if (autoGas && lastDevice === 'touch' && !brake) throttle = 1;
  return { steer, throttle, brake, drift, item };
}

export function clearInput() { keys.clear(); for (const k in touch) touch[k] = false; document.querySelectorAll('[data-touch].down').forEach(e => e.classList.remove('down')); }
export const isTouchDevice = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
