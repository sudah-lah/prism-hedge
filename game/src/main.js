// PRISM HEDGE bootstrap: canvas scaling, input wiring, the game loop.
import { VIEW_W, VIEW_H } from './config.js';
import { World } from './world.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { draw, screenToCell, TITLE_BUTTONS, END_BUTTON } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
let seedText = params.get('seed') || 'prism7';
let difficultyIndex = 1;

const sound = new SoundBank();
let world = new World(seedText, difficultyIndex);
world.sound = sound;
if (shot) applyShot(world, shot);
window.__prismHedge = world; // play-test hook: the live world, for automated checks

let hover = null;
let lastStatus = '';

function announce(text) {
  if (text !== lastStatus) {
    lastStatus = text;
    statusEl.textContent = text;
  }
}

function newWorld() {
  world = new World(seedText, difficultyIndex);
  world.sound = sound;
  window.__prismHedge = world;
}

function inside(point, box) {
  return point.x >= box.x && point.x <= box.x + box.w && point.y >= box.y && point.y <= box.y + box.h;
}

const input = new Input(canvas, {
  onDash() {
    sound.ensure();
    world.tryDash();
  },
  onKey(code) {
    sound.ensure();
    if (code === 'KeyM') {
      const muted = sound.toggleMute();
      world.say(muted ? 'Sound off' : 'Sound on');
      return;
    }
    if (world.state === 'title') {
      if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
        difficultyIndex = Number(code.slice(-1)) - 1;
        world.difficultyIndex = difficultyIndex;
        sound.click();
      } else if (code === 'KeyN') {
        seedText = 'garden' + Math.floor(Math.random() * 90000 + 10000);
        newWorld();
        sound.click();
      } else if (code === 'Enter' || code === 'Space') {
        world.difficultyIndex = difficultyIndex;
        world.startRun();
        sound.depthClear();
      }
      return;
    }
    if (code === 'KeyP' || code === 'Escape') {
      if (world.state === 'playing') world.state = 'paused';
      else if (world.state === 'paused') world.state = 'playing';
      sound.click();
      return;
    }
    if (code === 'KeyR') {
      const keepDiff = world.difficultyIndex;
      newWorld();
      world.difficultyIndex = keepDiff;
      world.startRun();
      sound.click();
    }
  },
  onClick(x, y) {
    sound.ensure();
    const point = { x, y };
    if (world.state === 'title') {
      for (let i = 0; i < TITLE_BUTTONS.diff.length; i++) {
        if (inside(point, TITLE_BUTTONS.diff[i])) {
          difficultyIndex = i;
          world.difficultyIndex = i;
          sound.click();
          return;
        }
      }
      if (inside(point, TITLE_BUTTONS.start)) {
        world.difficultyIndex = difficultyIndex;
        world.startRun();
        sound.depthClear();
      }
      return;
    }
    if (world.state === 'won' || world.state === 'lost') {
      const button = world.state === 'won'
        ? { x: END_BUTTON.x, y: END_BUTTON.y + 26, w: END_BUTTON.w, h: END_BUTTON.h }
        : END_BUTTON;
      if (inside(point, button)) {
        const keepDiff = world.difficultyIndex;
        newWorld();
        world.difficultyIndex = keepDiff;
        world.startRun();
        sound.click();
      }
      return;
    }
    if (world.state === 'playing') {
      const cell = screenToCell(world, x, y);
      if (world.orderMoveTo(cell.x, cell.y)) sound.click();
    }
  },
  onHover(x, y) {
    hover = { x, y };
  },
});

function resize() {
  const scale = Math.min(window.innerWidth / VIEW_W, window.innerHeight / VIEW_H);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(VIEW_W * scale * dpr);
  canvas.height = Math.round(VIEW_H * scale * dpr);
  canvas.dataset.scale = String(scale * dpr);
  canvas.dataset.offsetX = String((window.innerWidth - VIEW_W * scale) / 2 * dpr);
  canvas.dataset.offsetY = String((window.innerHeight - VIEW_H * scale) / 2 * dpr);
}
window.addEventListener('resize', resize);
resize();

let last = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - last) / 1000);
  last = nowMs;
  // Screenshot scenes hold their pose; a real run updates every frame.
  world.update(shot ? 0 : dt, input.axis());
  const scale = Number(canvas.dataset.scale || 1);
  const offsetX = Number(canvas.dataset.offsetX || 0);
  const offsetY = Number(canvas.dataset.offsetY || 0);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = world.depth.sky;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  draw(ctx, world, nowMs / 1000, hover);
  announce(
    'PRISM HEDGE, ' + world.depth.name + ', time ' + world.formatTime()
    + ', steps ' + world.steps + ', keys ' + world.keysHeld
    + ', star-seeds ' + world.seedsGot + ' of ' + world.seedsTotal
    + ', hearts ' + world.hearts + ', state ' + world.state,
  );
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
