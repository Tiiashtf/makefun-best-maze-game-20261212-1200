// input.js — keyboard and mouse, normalised for the game loop.
// Held movement keys become a direction vector; single presses (flare,
// chalk, pause…) are queued as actions the loop drains once per frame.
// Mouse clicks are reported in canvas pixels for waypoint walking and
// for the title / win-screen buttons.

const MOVE_KEYS = {
  ArrowUp: [0, -1], KeyW: [0, -1],
  ArrowDown: [0, 1], KeyS: [0, 1],
  ArrowLeft: [-1, 0], KeyA: [-1, 0],
  ArrowRight: [1, 0], KeyD: [1, 0],
};

const ACTION_KEYS = {
  Space: 'confirm', Enter: 'confirm',
  KeyF: 'flare', KeyC: 'chalk', KeyP: 'pause', Escape: 'pause',
  KeyR: 'restart', KeyM: 'mute', KeyH: 'help',
};

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.held = new Set();
    this.actions = [];
    this.clicks = [];
    this.mouse = { x: -1, y: -1, down: false };
    this.sprinting = false;

    window.addEventListener('keydown', (e) => {
      if (MOVE_KEYS[e.code] || e.code === 'Space') e.preventDefault();
      if (e.repeat) return;
      this.held.add(e.code);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.sprinting = true;
      const action = ACTION_KEYS[e.code];
      if (action) this.actions.push(action);
    });
    window.addEventListener('keyup', (e) => {
      this.held.delete(e.code);
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') this.sprinting = false;
    });
    window.addEventListener('blur', () => { this.held.clear(); this.sprinting = false; });

    const toCanvas = (e) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (e.clientX - rect.left) * (canvas.width / rect.width),
        y: (e.clientY - rect.top) * (canvas.height / rect.height),
      };
    };
    canvas.addEventListener('pointermove', (e) => { Object.assign(this.mouse, toCanvas(e)); });
    canvas.addEventListener('pointerdown', (e) => {
      const p = toCanvas(e);
      this.mouse.down = true;
      this.clicks.push({ ...p, button: e.button });
    });
    window.addEventListener('pointerup', () => { this.mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  direction() {
    let dx = 0, dy = 0;
    for (const code of this.held) {
      const v = MOVE_KEYS[code];
      if (v) { dx += v[0]; dy += v[1]; }
    }
    const len = Math.hypot(dx, dy);
    return len ? { x: dx / len, y: dy / len } : { x: 0, y: 0 };
  }

  drainActions() { const out = this.actions; this.actions = []; return out; }
  drainClicks() { const out = this.clicks; this.clicks = []; return out; }
}
