// Every frame of PRISM HEDGE: hedge maze, fog of war, filling minimap, HUD,
// title / pause / win / lose panels. Drawn to read at a glance, even shrunk.
import { VIEW_W, VIEW_H, MAZE_BOX, PANEL_X, PANEL_W, DEPTHS, DIFFICULTIES } from './config.js';
import { cellNoise, clamp } from './random.js';

export const TITLE_BUTTONS = {
  start: { x: 830, y: 556, w: 300, h: 62 },
  diff: [0, 1, 2].map((i) => ({ x: 830, y: 300 + i * 78, w: 300, h: 64 })),
};
export const END_BUTTON = { x: 490, y: 540, w: 300, h: 58 };

export function mazeGeometry(world) {
  const cell = Math.min(MAZE_BOX.w / world.cols, MAZE_BOX.h / world.rows);
  const w = cell * world.cols;
  const h = cell * world.rows;
  return {
    cell,
    ox: MAZE_BOX.x + (MAZE_BOX.w - w) / 2,
    oy: MAZE_BOX.y + (MAZE_BOX.h - h) / 2,
    w, h,
  };
}

export function screenToCell(world, px, py) {
  const g = mazeGeometry(world);
  return {
    x: Math.floor((px - g.ox) / g.cell),
    y: Math.floor((py - g.oy) / g.cell),
  };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align, weight) {
  ctx.font = (weight || 700) + ' ' + size + 'px "Trebuchet MS", "Segoe UI", system-ui, sans-serif';
  ctx.fillStyle = color;
  ctx.textAlign = align || 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function draw(ctx, world, now, hover) {
  const spec = world.depth;
  ctx.save();
  ctx.fillStyle = spec.sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  drawBackdrop(ctx, world, now);
  if (world.shake > 0) {
    const s = world.shake * 7;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawMaze(ctx, world, now);
  ctx.restore();
  drawHud(ctx, world, now);
  if (world.state !== 'title') drawPanel(ctx, world, now);
  if (world.state === 'title') drawTitle(ctx, world, now, hover);
  if (world.state === 'paused') drawPause(ctx, world);
  if (world.state === 'banner') drawBanner(ctx, world, now);
  if (world.state === 'won') drawWin(ctx, world, now, hover);
  if (world.state === 'lost') drawLose(ctx, world, hover);
}

function drawBackdrop(ctx, world, now) {
  // Soft drifting motes over the garden gloom.
  for (let i = 0; i < 46; i++) {
    const x = (cellNoise(i, 3, 9) * VIEW_W + now * (4 + cellNoise(i, 5, 9) * 9)) % VIEW_W;
    const y = cellNoise(i, 7, 9) * VIEW_H + Math.sin(now * 0.7 + i) * 8;
    ctx.globalAlpha = 0.1 + cellNoise(i, 11, 9) * 0.16;
    ctx.fillStyle = world.depth.accent;
    ctx.beginPath();
    ctx.arc(x, y, 1.6 + cellNoise(i, 13, 9) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMaze(ctx, world, now) {
  const spec = world.depth;
  const g = mazeGeometry(world);
  const cell = g.cell;
  // Garden bed under the maze.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  roundRect(ctx, g.ox - 12, g.oy - 8, g.w + 24, g.h + 24, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 2;
  roundRect(ctx, g.ox - 12, g.oy - 8, g.w + 24, g.h + 24, 18);
  ctx.stroke();

  for (let y = 0; y < world.rows; y++) {
    for (let x = 0; x < world.cols; x++) {
      const px = g.ox + x * cell;
      const py = g.oy + y * cell;
      const wall = world.walls[y * world.cols + x];
      if (wall) drawHedge(ctx, world, x, y, px, py, cell);
      else drawPathTile(ctx, world, x, y, px, py, cell);
    }
  }
  drawRouteDots(ctx, world, g);
  drawExitPortal(ctx, world, g, now);
  for (const gate of world.gates) drawGate(ctx, world, gate, g, now);
  for (const item of world.keyItems) if (!item.taken) drawKeyItem(ctx, item, g, now);
  for (const seed of world.seeds) if (!seed.taken) drawSeed(ctx, world, seed, g, now);
  if (world.heartItem && !world.heartItem.taken) drawHeartItem(ctx, world.heartItem, g, now);
  for (const sentry of world.sentries) drawSentry(ctx, world, sentry, g, now);
  drawFox(ctx, world, g, now);
  drawParticles(ctx, world, g);
  drawFog(ctx, world, g);
  drawExitBeacon(ctx, world, g, now);
}

function drawPathTile(ctx, world, x, y, px, py, cell) {
  const spec = world.depth;
  ctx.fillStyle = (x + y) % 2 === 0 ? spec.pathA : spec.pathB;
  ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
  // Stone speckle and the odd corridor flower.
  const n = cellNoise(x, y, world.depthIndex + 1);
  ctx.fillStyle = 'rgba(90,70,40,0.16)';
  ctx.beginPath();
  ctx.arc(px + cell * (0.25 + n * 0.5), py + cell * (0.3 + cellNoise(y, x, 4) * 0.45), cell * 0.045, 0, Math.PI * 2);
  ctx.fill();
  if (n > 0.86) {
    ctx.fillStyle = spec.flower;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(px + cell * 0.5 + Math.cos(a) * cell * 0.11, py + cell * 0.5 + Math.sin(a) * cell * 0.11, cell * 0.075, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fff3b0';
    ctx.beginPath();
    ctx.arc(px + cell * 0.5, py + cell * 0.5, cell * 0.07, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawHedge(ctx, world, x, y, px, py, cell) {
  const spec = world.depth;
  ctx.fillStyle = spec.hedgeDark;
  ctx.fillRect(px, py, cell + 0.5, cell + 0.5);
  // Rounded leafy top, offset toward the light.
  ctx.fillStyle = spec.hedge;
  roundRect(ctx, px + cell * 0.04, py + cell * 0.02, cell * 0.92, cell * 0.86, cell * 0.24);
  ctx.fill();
  ctx.fillStyle = spec.hedgeLight;
  for (let i = 0; i < 4; i++) {
    const nx = cellNoise(x * 3 + i, y, 21);
    const ny = cellNoise(x, y * 3 + i, 22);
    ctx.globalAlpha = 0.5 + nx * 0.5;
    ctx.beginPath();
    ctx.arc(px + cell * (0.18 + nx * 0.64), py + cell * (0.16 + ny * 0.55), cell * (0.07 + ny * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Occasional prism crystal growing out of the hedge.
  if (cellNoise(x, y, 31) > 0.93) {
    const cx = px + cell * 0.5;
    const cy = py + cell * 0.42;
    const s = cell * 0.3;
    ctx.fillStyle = 'rgba(127,231,255,0.92)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.42, cy);
    ctx.lineTo(cx, cy + s * 0.8);
    ctx.lineTo(cx - s * 0.42, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s * 0.42, cy);
    ctx.lineTo(cx, cy);
    ctx.closePath();
    ctx.fill();
  }
}

function drawFog(ctx, world, g) {
  if (world.revealAll || world.state === 'title' || world.state === 'won') return;
  const cell = g.cell;
  const p = world.player;
  const fog = world.difficulty.fog;
  for (let y = 0; y < world.rows; y++) {
    for (let x = 0; x < world.cols; x++) {
      const dx = x + 0.5 - p.x;
      const dy = y + 0.5 - p.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      let alpha = 0;
      if (d > fog) alpha = world.explored[y * world.cols + x] ? 0.3 : 0.64;
      else if (d > fog - 1.1) alpha = 0.22 * ((d - (fog - 1.1)) / 1.1);
      if (alpha <= 0) continue;
      ctx.fillStyle = 'rgba(6,18,14,' + alpha.toFixed(3) + ')';
      ctx.fillRect(g.ox + x * cell, g.oy + y * cell, cell + 0.5, cell + 0.5);
    }
  }
  // Warm pool of light around the fox.
  const fx = g.ox + p.x * cell;
  const fy = g.oy + p.y * cell;
  const grad = ctx.createRadialGradient(fx, fy, cell * 0.4, fx, fy, cell * fog * 0.95);
  grad.addColorStop(0, 'rgba(255,224,150,0.20)');
  grad.addColorStop(1, 'rgba(255,224,150,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(g.ox, g.oy, g.w, g.h);
}

function drawRouteDots(ctx, world, g) {
  if (!world.path || world.path.length === 0) return;
  world.path.forEach((cellPos, i) => {
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(i * 0.9);
    ctx.fillStyle = '#e85d04';
    ctx.beginPath();
    ctx.arc(g.ox + (cellPos.x + 0.5) * g.cell, g.oy + (cellPos.y + 0.5) * g.cell, g.cell * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
  });
  ctx.globalAlpha = 1;
  if (world.pathTarget) {
    const tx = g.ox + (world.pathTarget.x + 0.5) * g.cell;
    const ty = g.oy + (world.pathTarget.y + 0.5) * g.cell;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(tx, ty, g.cell * 0.34, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawExitPortal(ctx, world, g, now) {
  const cx = g.ox + (world.exit.x + 0.5) * g.cell;
  const cy = g.oy + (world.exit.y + 0.5) * g.cell;
  const cell = g.cell;
  const pulse = 1 + Math.sin(now * 3.2) * 0.08;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.5);
  glow.addColorStop(0, 'rgba(255,217,77,0.85)');
  glow.addColorStop(1, 'rgba(255,217,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 1.5, 0, Math.PI * 2);
  ctx.fill();
  // Stone arch with a swirling golden doorway.
  ctx.fillStyle = '#6b5a43';
  roundRect(ctx, cx - cell * 0.46, cy - cell * 0.52, cell * 0.92, cell * 1.04, cell * 0.3);
  ctx.fill();
  const door = ctx.createLinearGradient(cx, cy - cell * 0.45, cx, cy + cell * 0.45);
  door.addColorStop(0, '#fff3b0');
  door.addColorStop(0.55, '#ffd94d');
  door.addColorStop(1, '#ff9d2e');
  ctx.fillStyle = door;
  roundRect(ctx, cx - cell * 0.34, cy - cell * 0.42, cell * 0.68 * pulse, cell * 0.9, cell * 0.26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.2, now * 2.4, now * 2.4 + Math.PI * 1.35);
  ctx.stroke();
  text(ctx, 'EXIT', cx, cy - cell * 0.78, Math.max(13, cell * 0.42), '#ffd94d', 'center', 900);
}

function drawExitBeacon(ctx, world, g, now) {
  if (world.state === 'title') return;
  const p = world.player;
  const dx = world.exit.x + 0.5 - p.x;
  const dy = world.exit.y + 0.5 - p.y;
  const d = Math.hypot(dx, dy);
  if (d < world.difficulty.fog) return; // already in sight
  // Compass arrow at the fox pointing toward the way out.
  const fx = g.ox + p.x * g.cell;
  const fy = g.oy + p.y * g.cell;
  const angle = Math.atan2(dy, dx);
  const ax = fx + Math.cos(angle) * g.cell * 1.05;
  const ay = fy + Math.sin(angle) * g.cell * 1.05;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.75 + Math.sin(now * 4) * 0.25;
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -7);
  ctx.lineTo(-3, 0);
  ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawGate(ctx, world, gate, g, now) {
  const px = g.ox + gate.x * g.cell;
  const py = g.oy + gate.y * g.cell;
  const cell = g.cell;
  if (gate.open) {
    ctx.fillStyle = 'rgba(127,231,255,0.25)';
    ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
    return;
  }
  // Prism bars across the corridor, with a brass lock.
  ctx.fillStyle = '#20303c';
  ctx.fillRect(px, py, cell, cell);
  for (let i = 0; i < 4; i++) {
    const bx = px + cell * (0.14 + i * 0.24);
    const grad = ctx.createLinearGradient(bx, py, bx, py + cell);
    grad.addColorStop(0, '#bffcff');
    grad.addColorStop(0.5, '#4fc3e8');
    grad.addColorStop(1, '#c39bff');
    ctx.fillStyle = grad;
    roundRect(ctx, bx, py + cell * 0.05, cell * 0.13, cell * 0.9, cell * 0.06);
    ctx.fill();
  }
  ctx.globalAlpha = 0.35 + Math.sin(now * 3 + gate.id) * 0.15;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px, py + cell * 0.44, cell, cell * 0.1);
  ctx.globalAlpha = 1;
  const cx = px + cell / 2;
  const cy = py + cell / 2;
  ctx.fillStyle = '#c9932b';
  roundRect(ctx, cx - cell * 0.17, cy - cell * 0.05, cell * 0.34, cell * 0.3, 4);
  ctx.fill();
  ctx.strokeStyle = '#c9932b';
  ctx.lineWidth = Math.max(2.5, cell * 0.07);
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.05, cell * 0.13, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#4a3208';
  ctx.beginPath();
  ctx.arc(cx, cy + cell * 0.1, cell * 0.055, 0, Math.PI * 2);
  ctx.fill();
}

function drawKeyItem(ctx, item, g, now) {
  const cx = g.ox + (item.x + 0.5) * g.cell;
  const cy = g.oy + (item.y + 0.5) * g.cell + Math.sin(now * 3.4) * g.cell * 0.06;
  const cell = g.cell;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 0.85);
  glow.addColorStop(0, 'rgba(255,217,77,0.75)');
  glow.addColorStop(1, 'rgba(255,217,77,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, cell * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(-0.6 + Math.sin(now * 2.2) * 0.14);
  ctx.strokeStyle = '#e8a91c';
  ctx.lineWidth = Math.max(3, cell * 0.1);
  ctx.beginPath();
  ctx.arc(-cell * 0.2, 0, cell * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-cell * 0.05, 0);
  ctx.lineTo(cell * 0.34, 0);
  ctx.moveTo(cell * 0.22, 0);
  ctx.lineTo(cell * 0.22, cell * 0.16);
  ctx.moveTo(cell * 0.34, 0);
  ctx.lineTo(cell * 0.34, cell * 0.2);
  ctx.stroke();
  ctx.restore();
}

function drawSeed(ctx, world, seed, g, now) {
  const cx = g.ox + (seed.x + 0.5) * g.cell;
  const cy = g.oy + (seed.y + 0.5) * g.cell + Math.sin(now * 3 + seed.x) * g.cell * 0.05;
  const r = g.cell * (seed.moon ? 0.3 : 0.25);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(now * 1.6 + seed.x * 0.7);
  ctx.fillStyle = seed.moon ? '#c39bff' : '#ffd94d';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const x = Math.cos(angle) * rad;
    const y = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.22, 0, Math.PI * 2);
  ctx.fill();
}

function drawHeartItem(ctx, item, g, now) {
  const cx = g.ox + (item.x + 0.5) * g.cell;
  const cy = g.oy + (item.y + 0.5) * g.cell + Math.sin(now * 3.6) * 3;
  const s = g.cell * 0.3;
  ctx.fillStyle = '#ff5d7e';
  ctx.beginPath();
  ctx.moveTo(cx, cy + s * 0.85);
  ctx.bezierCurveTo(cx - s * 1.25, cy - s * 0.1, cx - s * 0.55, cy - s, cx, cy - s * 0.3);
  ctx.bezierCurveTo(cx + s * 0.55, cy - s, cx + s * 1.25, cy - s * 0.1, cx, cy + s * 0.85);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.arc(cx - s * 0.32, cy - s * 0.34, s * 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawSentry(ctx, world, sentry, g, now) {
  const cx = g.ox + sentry.x * g.cell;
  const cy = g.oy + sentry.y * g.cell + Math.sin(now * 2.6 + sentry.phase) * g.cell * 0.05;
  const cell = g.cell;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + cell * 0.36, cell * 0.3, cell * 0.11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Crystal golem body.
  const body = ctx.createLinearGradient(cx, cy - cell * 0.45, cx, cy + cell * 0.4);
  body.addColorStop(0, sentry.chasing ? '#ff9d8a' : '#a8d8f0');
  body.addColorStop(1, sentry.chasing ? '#c93b2e' : '#3d6e9e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.48);
  ctx.lineTo(cx + cell * 0.34, cy - cell * 0.08);
  ctx.lineTo(cx + cell * 0.22, cy + cell * 0.38);
  ctx.lineTo(cx - cell * 0.22, cy + cell * 0.38);
  ctx.lineTo(cx - cell * 0.34, cy - cell * 0.08);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath();
  ctx.moveTo(cx, cy - cell * 0.48);
  ctx.lineTo(cx + cell * 0.34, cy - cell * 0.08);
  ctx.lineTo(cx, cy - cell * 0.02);
  ctx.closePath();
  ctx.fill();
  // Eye: calm cyan, chasing red with a warning mark.
  ctx.fillStyle = sentry.chasing ? '#ff2e1f' : '#12303c';
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.1, cell * 0.11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx - cell * 0.035, cy - cell * 0.14, cell * 0.04, 0, Math.PI * 2);
  ctx.fill();
  if (sentry.chasing) {
    text(ctx, '!', cx, cy - cell * 0.72, Math.max(16, cell * 0.5), '#ff5d4d', 'center', 900);
  }
}

function drawFox(ctx, world, g, now) {
  const p = world.player;
  const cx = g.ox + p.x * g.cell;
  const cy = g.oy + p.y * g.cell;
  const cell = g.cell;
  if (world.invulnTimer > 0 && Math.floor(now * 9) % 2 === 0) ctx.globalAlpha = 0.45;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + cell * 0.34, cell * 0.34, cell * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * cell * 0.07 : Math.sin(now * 2.4) * cell * 0.02;
  ctx.save();
  ctx.translate(cx, cy - bob);
  ctx.scale(p.facing, 1);
  // Tail with a white tip, wagging as it runs.
  const wag = Math.sin(p.walkPhase * 0.9 + now * 2) * 0.22;
  ctx.save();
  ctx.translate(-cell * 0.3, cell * 0.1);
  ctx.rotate(0.5 + wag);
  ctx.fillStyle = '#e8762b';
  ctx.beginPath();
  ctx.ellipse(-cell * 0.2, 0, cell * 0.3, cell * 0.15, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff4e0';
  ctx.beginPath();
  ctx.ellipse(-cell * 0.42, -cell * 0.1, cell * 0.14, cell * 0.1, -0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Legs.
  ctx.fillStyle = '#b34d14';
  const legSwing = p.moving ? Math.sin(p.walkPhase) * cell * 0.13 : 0;
  roundRect(ctx, -cell * 0.24 + legSwing, cell * 0.16, cell * 0.13, cell * 0.24, cell * 0.06);
  ctx.fill();
  roundRect(ctx, cell * 0.1 - legSwing, cell * 0.16, cell * 0.13, cell * 0.24, cell * 0.06);
  ctx.fill();
  // Body and cream chest.
  ctx.fillStyle = '#f08a35';
  ctx.beginPath();
  ctx.ellipse(0, cell * 0.05, cell * 0.38, cell * 0.27, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff4e0';
  ctx.beginPath();
  ctx.ellipse(cell * 0.16, cell * 0.14, cell * 0.2, cell * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
  // Head, ears, muzzle, eye.
  const hx = cell * 0.34;
  const hy = -cell * 0.2;
  ctx.fillStyle = '#e8762b';
  for (const earX of [-0.08, 0.14]) {
    ctx.beginPath();
    ctx.moveTo(hx + cell * (earX - 0.1), hy - cell * 0.12);
    ctx.lineTo(hx + cell * earX, hy - cell * 0.42);
    ctx.lineTo(hx + cell * (earX + 0.13), hy - cell * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#7a2d0c';
    ctx.beginPath();
    ctx.moveTo(hx + cell * (earX - 0.04), hy - cell * 0.15);
    ctx.lineTo(hx + cell * earX, hy - cell * 0.33);
    ctx.lineTo(hx + cell * (earX + 0.07), hy - cell * 0.13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#e8762b';
  }
  ctx.fillStyle = '#f08a35';
  ctx.beginPath();
  ctx.arc(hx, hy, cell * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff4e0';
  ctx.beginPath();
  ctx.ellipse(hx + cell * 0.18, hy + cell * 0.1, cell * 0.17, cell * 0.12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#33200f';
  ctx.beginPath();
  ctx.arc(hx + cell * 0.32, hy + cell * 0.06, cell * 0.055, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(hx + cell * 0.07, hy - cell * 0.05, cell * 0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;
  // White ring so the fox is never lost in the hedge.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(cx, cy + cell * 0.34, cell * 0.42, cell * 0.16, 0, 0, Math.PI * 2);
  ctx.stroke();
}

function drawParticles(ctx, world, g) {
  for (const p of world.particles) {
    ctx.globalAlpha = clamp(1 - p.age / p.life, 0, 1);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(g.ox + p.x * g.cell, g.oy + p.y * g.cell, p.size * g.cell, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function hudChip(ctx, x, label, value, color) {
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  roundRect(ctx, x, 14, 128, 52, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, 14, 128, 52, 12);
  ctx.stroke();
  text(ctx, label, x + 64, 29, 12, 'rgba(255,255,255,0.72)', 'center', 800);
  text(ctx, value, x + 64, 51, 24, color || '#ffffff', 'center', 900);
}

function drawHud(ctx, world, now) {
  const spec = world.depth;
  text(ctx, 'PRISM HEDGE', 26, 30, 27, '#ffffff', 'left', 900);
  text(ctx, spec.name, 27, 56, 14, spec.accent, 'left', 800);
  hudChip(ctx, 300, 'TIME', world.formatTime(), '#ffffff');
  hudChip(ctx, 440, 'STEPS', String(world.steps), '#ffffff');
  hudChip(ctx, 580, 'BRASS KEYS', String(world.keysHeld), '#ffd94d');
  hudChip(ctx, 720, 'STAR-SEEDS', '★ ' + world.seedsGot + '/' + world.seedsTotal, '#ffe98a');
  hudChip(ctx, 860, 'SCORE', String(world.score()), '#bfe9ff');
  // Hearts.
  for (let i = 0; i < Math.max(3, world.hearts); i++) {
    const x = 1030 + i * 34;
    ctx.fillStyle = i < world.hearts ? '#ff5d7e' : 'rgba(255,255,255,0.18)';
    ctx.beginPath();
    ctx.moveTo(x, 44);
    ctx.bezierCurveTo(x - 15, 26, x - 6, 14, x, 24);
    ctx.bezierCurveTo(x + 6, 14, x + 15, 26, x, 44);
    ctx.fill();
  }
  text(ctx, world.difficulty.label + ' · seed ' + world.seedText, 1254, 58, 13, 'rgba(255,255,255,0.65)', 'right', 700);
  if (world.messageTimer > 0 && world.state === 'playing') {
    ctx.globalAlpha = clamp(world.messageTimer, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = 560;
    roundRect(ctx, (VIEW_W - w) / 2 - 90, 648, w, 40, 20);
    ctx.fill();
    text(ctx, world.message, (VIEW_W) / 2 - 90, 669, 18, '#ffffff', 'center', 800);
    ctx.globalAlpha = 1;
  }
}

function drawPanel(ctx, world, now) {
  const x = PANEL_X;
  const w = PANEL_W;
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  roundRect(ctx, x, 92, w, 604, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1.5;
  roundRect(ctx, x, 92, w, 604, 16);
  ctx.stroke();
  text(ctx, 'MAP — FILLS AS YOU GO', x + w / 2, 118, 16, '#ffffff', 'center', 900);
  drawMinimap(ctx, world, x + 18, 138, w - 36, 252, now);
  const pct = Math.round(world.exploredFraction() * 100);
  text(ctx, 'Explored ' + pct + '% of this depth', x + w / 2, 408, 15, 'rgba(255,255,255,0.85)', 'center', 700);
  // Legend.
  const legend = [
    ['#ffd94d', 'EXIT portal — the way out'],
    ['#e8a91c', 'brass key (in a dead end)'],
    ['#4fc3e8', 'locked prism gate'],
    ['#ffe98a', 'star-seed ★ worth 150'],
    ['#ff5d4d', 'crystal sentry — dodge it'],
  ];
  legend.forEach(([color, label], i) => {
    const y = 440 + i * 27;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x + 30, y, 7, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, label, x + 48, y, 14.5, 'rgba(255,255,255,0.88)', 'left', 600);
  });
  // Dash meter.
  text(ctx, 'DASH  (Shift / Space)', x + 22, 592, 13, 'rgba(255,255,255,0.75)', 'left', 800);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  roundRect(ctx, x + 22, 606, w - 44, 13, 6);
  ctx.fill();
  const dashFrac = world.dashTimer > 0 ? 1 : 1 - clamp(world.dashCooldown / 1.15, 0, 1);
  ctx.fillStyle = dashFrac >= 1 ? '#7fe7ff' : '#3d7e9e';
  if (dashFrac > 0.02) {
    roundRect(ctx, x + 22, 606, (w - 44) * dashFrac, 13, 6);
    ctx.fill();
  }
  text(ctx, 'WASD run · click = pathfind', x + w / 2, 646, 14, 'rgba(255,255,255,0.7)', 'center', 700);
  text(ctx, 'P pause · M mute · R restart', x + w / 2, 670, 14, 'rgba(255,255,255,0.7)', 'center', 700);
}

function drawMinimap(ctx, world, x, y, w, h, now) {
  const cell = Math.min(w / world.cols, h / world.rows);
  const ox = x + (w - cell * world.cols) / 2;
  const oy = y + (h - cell * world.rows) / 2;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, ox - 6, oy - 6, cell * world.cols + 12, cell * world.rows + 12, 10);
  ctx.fill();
  for (let cy = 0; cy < world.rows; cy++) {
    for (let cx = 0; cx < world.cols; cx++) {
      const seen = world.revealAll || world.state === 'title' || world.explored[cy * world.cols + cx];
      if (!seen) continue;
      ctx.fillStyle = world.walls[cy * world.cols + cx] ? world.depth.hedge : '#e8dcc0';
      ctx.fillRect(ox + cx * cell, oy + cy * cell, cell + 0.4, cell + 0.4);
    }
  }
  const dot = (cx, cy, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  for (const gate of world.gates) if (!gate.open) dot(gate.x, gate.y, '#4fc3e8', cell * 0.42);
  for (const item of world.keyItems) {
    if (!item.taken && world.explored[item.y * world.cols + item.x]) dot(item.x, item.y, '#e8a91c', cell * 0.4);
  }
  // EXIT is always marked: the way out is worth finding.
  const ex = ox + (world.exit.x + 0.5) * cell;
  const ey = oy + (world.exit.y + 0.5) * cell;
  ctx.fillStyle = '#ffd94d';
  ctx.save();
  ctx.translate(ex, ey);
  ctx.rotate(Math.PI / 4);
  const s = cell * (0.62 + Math.sin(now * 4) * 0.08);
  ctx.fillRect(-s / 2, -s / 2, s, s);
  ctx.restore();
  for (const sentry of world.sentries) {
    const sx = Math.floor(sentry.x);
    const sy = Math.floor(sentry.y);
    if (world.explored[sy * world.cols + sx]) dot(sx, sy, '#ff5d4d', cell * 0.36);
  }
  // Fox marker with a white ring.
  const fx = ox + world.player.x * cell;
  const fy = oy + world.player.y * cell;
  ctx.fillStyle = '#f08a35';
  ctx.beginPath();
  ctx.arc(fx, fy, Math.max(4.5, cell * 0.42), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(fx, fy, Math.max(6.5, cell * 0.58), 0, Math.PI * 2);
  ctx.stroke();
}

function panelBox(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(8,26,18,0.92)';
  roundRect(ctx, x, y, w, h, 22);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,77,0.55)';
  ctx.lineWidth = 2.5;
  roundRect(ctx, x, y, w, h, 22);
  ctx.stroke();
}

function drawTitle(ctx, world, now, hover) {
  // Left: title over the visible maze. Right: difficulty cards + start.
  ctx.fillStyle = 'rgba(4,20,12,0.46)';
  ctx.fillRect(0, 76, 800, VIEW_H - 76);
  text(ctx, 'PRISM', 70, 168, 92, '#ffffff', 'left', 900);
  text(ctx, 'HEDGE', 70, 252, 92, '#ffd94d', 'left', 900);
  text(ctx, 'A fox, three hedge depths, one glowing way out.', 74, 312, 22, '#eafff2', 'left', 700);
  const lines = [
    '🗝  Find the brass key hidden down a wrong turning',
    '◆  Open the prism gate on the true route',
    '★  Gather star-seeds from the dead ends',
    '⬥  Dodge the crystal sentries — they chase',
    '➤  Reach the golden EXIT, timed and step-counted',
  ];
  lines.forEach((line, i) => {
    text(ctx, line, 74, 362 + i * 36, 20, 'rgba(255,255,255,0.94)', 'left', 700);
  });
  text(ctx, 'WASD / arrows run · click a corridor to pathfind · Shift dashes', 74, 566, 18, '#bfe9ff', 'left', 800);
  text(ctx, 'The map fills as you explore. A wrong turn costs time and steps.', 74, 598, 18, 'rgba(255,255,255,0.8)', 'left', 600);
  text(ctx, 'Every seed grows a new garden — press N to reshuffle it.', 270, 646, 16, 'rgba(255,255,255,0.75)', 'left', 600);

  panelBox(ctx, 806, 120, 348, 520);
  text(ctx, 'CHOOSE YOUR RUN', 980, 158, 21, '#ffffff', 'center', 900);
  text(ctx, '3 depths · 21×15 → 25×17 → 29×19', 980, 184, 15, 'rgba(255,255,255,0.75)', 'center', 700);
  text(ctx, 'seed "' + world.seedText + '"', 980, 210, 14, 'rgba(255,255,255,0.6)', 'center', 600);
  DIFFICULTIES.forEach((diff, i) => {
    const b = TITLE_BUTTONS.diff[i];
    const chosen = world.difficultyIndex === i;
    const hot = hover && hover.x >= b.x && hover.x <= b.x + b.w && hover.y >= b.y && hover.y <= b.y + b.h;
    ctx.fillStyle = chosen ? 'rgba(255,217,77,0.92)' : hot ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.1)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 14);
    ctx.fill();
    ctx.strokeStyle = chosen ? '#ffffff' : 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 14);
    ctx.stroke();
    text(ctx, (i + 1) + '  ' + diff.label, b.x + 24, b.y + 24, 22, chosen ? '#33200f' : '#ffffff', 'left', 900);
    text(ctx, diff.blurb + ' · score ×' + diff.scoreMul, b.x + 24, b.y + 48, 14.5, chosen ? '#5a3d12' : 'rgba(255,255,255,0.75)', 'left', 600);
  });
  const s = TITLE_BUTTONS.start;
  const hotStart = hover && hover.x >= s.x && hover.x <= s.x + s.w && hover.y >= s.y && hover.y <= s.y + s.h;
  ctx.fillStyle = hotStart ? '#ffe98a' : '#ffd94d';
  roundRect(ctx, s.x, s.y, s.w, s.h, 16);
  ctx.fill();
  text(ctx, '▶  ENTER THE HEDGE', s.x + s.w / 2, s.y + s.h / 2 + 1, 24, '#33200f', 'center', 900);
  text(ctx, 'or press Enter', 980, 640, 14, 'rgba(255,255,255,0.65)', 'center', 600);
}

function drawPause(ctx, world) {
  ctx.fillStyle = 'rgba(4,16,10,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panelBox(ctx, 440, 250, 400, 210);
  text(ctx, 'PAUSED', 640, 312, 44, '#ffffff', 'center', 900);
  text(ctx, 'Time ' + world.formatTime() + ' · Steps ' + world.steps + ' · Score ' + world.score(), 640, 362, 18, '#bfe9ff', 'center', 700);
  text(ctx, 'P / Esc to keep running · R to restart', 640, 404, 16, 'rgba(255,255,255,0.8)', 'center', 600);
}

function drawBanner(ctx, world, now) {
  ctx.fillStyle = 'rgba(4,16,10,0.45)';
  ctx.fillRect(0, 280, 960, 150);
  text(ctx, world.bannerText, 480, 338, 46, '#ffd94d', 'center', 900);
  text(ctx, 'Time ' + world.formatTime() + ' · Steps ' + world.steps + ' · Hearts ' + world.hearts, 480, 388, 20, '#ffffff', 'center', 800);
}

function statRow(ctx, x, y, label, value) {
  text(ctx, label, x, y, 19, 'rgba(255,255,255,0.78)', 'left', 600);
  text(ctx, value, x + 380, y, 19, '#ffffff', 'right', 900);
}

function drawWin(ctx, world, now, hover) {
  ctx.fillStyle = 'rgba(4,16,10,0.58)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panelBox(ctx, 380, 92, 520, 560);
  text(ctx, 'YOU FOUND THE WAY OUT!', 640, 148, 36, '#ffd94d', 'center', 900);
  text(ctx, 'All three depths cleared · ' + world.difficulty.label + ' · seed ' + world.seedText, 640, 188, 16, 'rgba(255,255,255,0.8)', 'center', 600);
  // Grade medallion.
  const grade = world.grade();
  ctx.fillStyle = grade === 'S' ? '#ffd94d' : grade === 'A' ? '#bfe9ff' : '#e8dcc0';
  ctx.beginPath();
  ctx.arc(640, 272, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(640, 272, 52, 0, Math.PI * 2);
  ctx.stroke();
  text(ctx, grade, 640, 276, 62, '#33200f', 'center', 900);
  text(ctx, 'GRADE', 640, 342, 14, 'rgba(255,255,255,0.7)', 'center', 800);
  const x = 450;
  statRow(ctx, x, 382, 'Final time', world.formatTime());
  statRow(ctx, x, 414, 'Steps taken', String(world.steps));
  statRow(ctx, x, 446, 'Star-seeds', world.seedsGot + ' / ' + world.seedsTotal);
  statRow(ctx, x, 478, 'Prism gates opened', String(world.keysUsed));
  statRow(ctx, x, 510, 'Hearts left', String(world.hearts));
  statRow(ctx, x, 542, 'Score', String(world.score()));
  const b = END_BUTTON;
  const hot = hover && hover.x >= b.x && hover.x <= b.x + b.w && hover.y >= b.y + 26 && hover.y <= b.y + 26 + b.h;
  ctx.fillStyle = hot ? '#ffe98a' : '#ffd94d';
  roundRect(ctx, b.x, b.y + 26, b.w, b.h, 16);
  ctx.fill();
  text(ctx, '↻  RUN IT AGAIN (R)', b.x + b.w / 2, b.y + 26 + b.h / 2, 21, '#33200f', 'center', 900);
}

function drawLose(ctx, world, hover) {
  ctx.fillStyle = 'rgba(20,6,8,0.62)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panelBox(ctx, 400, 150, 480, 470);
  text(ctx, 'THE HEDGE KEEPS YOU', 640, 240, 36, '#ff8fb2', 'center', 900);
  text(ctx, 'The sentries caught the fox on ' + DEPTHS[world.depthIndex].name + '.', 640, 288, 17, 'rgba(255,255,255,0.85)', 'center', 600);
  const x = 470;
  statRow(ctx, x, 342, 'Survived', world.formatTime());
  statRow(ctx, x, 376, 'Steps taken', String(world.steps));
  statRow(ctx, x, 410, 'Star-seeds', world.seedsGot + ' / ' + world.seedsTotal);
  statRow(ctx, x, 444, 'Score', String(world.score()));
  const b = END_BUTTON;
  const hot = hover && hover.x >= b.x && hover.x <= b.x + b.w && hover.y >= b.y && hover.y <= b.y + b.h;
  ctx.fillStyle = hot ? '#ffe98a' : '#ffd94d';
  roundRect(ctx, b.x, b.y, b.w, b.h, 16);
  ctx.fill();
  text(ctx, '↻  TRY AGAIN (R)', b.x + b.w / 2, b.y + b.h / 2, 21, '#33200f', 'center', 900);
}
