// Keyboard and mouse input for PRISM HEDGE, in logical 1280x720 coordinates.
import { VIEW_W, VIEW_H } from './config.js';

const MOVE_KEYS = {
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
};

export class Input {
  constructor(canvas, handlers) {
    this.canvas = canvas;
    this.handlers = handlers;
    this.held = new Set();
    this.dashHeld = false;
    window.addEventListener('keydown', (event) => {
      if (MOVE_KEYS[event.code] || event.code === 'Space') event.preventDefault();
      if (event.repeat) return;
      const dir = MOVE_KEYS[event.code];
      if (dir) this.held.add(dir);
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' || event.code === 'Space') {
        this.dashHeld = true;
        handlers.onDash();
      }
      handlers.onKey(event.code);
    });
    window.addEventListener('keyup', (event) => {
      const dir = MOVE_KEYS[event.code];
      if (dir) this.held.delete(dir);
      if (event.code === 'ShiftLeft' || event.code === 'ShiftRight' || event.code === 'Space') {
        this.dashHeld = false;
      }
    });
    canvas.addEventListener('pointerdown', (event) => {
      const point = this.toLogical(event);
      handlers.onClick(point.x, point.y);
    });
    canvas.addEventListener('pointermove', (event) => {
      const point = this.toLogical(event);
      handlers.onHover(point.x, point.y);
    });
  }

  toLogical(event) {
    const rect = this.canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
    const offsetX = (rect.width - VIEW_W * scale) / 2;
    const offsetY = (rect.height - VIEW_H * scale) / 2;
    return {
      x: (event.clientX - rect.left - offsetX) / scale,
      y: (event.clientY - rect.top - offsetY) / scale,
    };
  }

  // Current keyboard direction as a unit-ish vector (diagonals normalized).
  axis() {
    let x = 0;
    let y = 0;
    if (this.held.has('left')) x -= 1;
    if (this.held.has('right')) x += 1;
    if (this.held.has('up')) y -= 1;
    if (this.held.has('down')) y += 1;
    if (x !== 0 && y !== 0) {
      x *= Math.SQRT1_2;
      y *= Math.SQRT1_2;
    }
    return { x, y };
  }
}
