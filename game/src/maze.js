// Maze generation and pathfinding for PRISM HEDGE.
// Grid: cols x rows cells, walls[y*cols+x] true = hedge. Corridor cells sit on
// odd coordinates; a recursive backtracker carves them, then a few extra walls
// are braided open so wrong turns loop back instead of always dead-ending.
import { shuffle } from './random.js';

export const DIRS = [
  { x: 1, y: 0 }, { x: -1, y: 0 }, { x: 0, y: 1 }, { x: 0, y: -1 },
];

export function key(x, y) {
  return x + ',' + y;
}

export function generateMaze(rng, cols, rows) {
  const walls = new Array(cols * rows).fill(true);
  const at = (x, y) => y * cols + x;
  const stack = [{ x: 1, y: 1 }];
  walls[at(1, 1)] = false;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = cur.x + d.x * 2;
      const ny = cur.y + d.y * 2;
      if (nx > 0 && ny > 0 && nx < cols - 1 && ny < rows - 1 && walls[at(nx, ny)]) {
        options.push({ x: nx, y: ny, wx: cur.x + d.x, wy: cur.y + d.y });
      }
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const next = options[Math.floor(rng() * options.length)];
    walls[at(next.wx, next.wy)] = false;
    walls[at(next.x, next.y)] = false;
    stack.push({ x: next.x, y: next.y });
  }
  // Braid: knock through some interior walls that join two corridors, making loops.
  const braidCandidates = [];
  for (let y = 1; y < rows - 1; y++) {
    for (let x = 1; x < cols - 1; x++) {
      if (!walls[at(x, y)]) continue;
      const horiz = !walls[at(x - 1, y)] && !walls[at(x + 1, y)] && walls[at(x, y - 1)] && walls[at(x, y + 1)];
      const vert = !walls[at(x, y - 1)] && !walls[at(x, y + 1)] && walls[at(x - 1, y)] && walls[at(x + 1, y)];
      if (horiz || vert) braidCandidates.push({ x, y });
    }
  }
  const loops = Math.floor(cols * rows * 0.028);
  for (const cell of shuffle(rng, braidCandidates).slice(0, loops)) {
    walls[at(cell.x, cell.y)] = false;
  }
  return walls;
}

export function isFloor(walls, cols, rows, x, y) {
  return x >= 0 && y >= 0 && x < cols && y < rows && !walls[y * cols + x];
}

export function floorCells(walls, cols, rows) {
  const out = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      if (!walls[y * cols + x]) out.push({ x, y });
    }
  }
  return out;
}

export function degree(walls, cols, rows, x, y) {
  let n = 0;
  for (const d of DIRS) if (isFloor(walls, cols, rows, x + d.x, y + d.y)) n++;
  return n;
}

// Breadth-first distances from start; blocked is a Set of "x,y" treated as walls.
export function bfsDistances(walls, cols, rows, start, blocked) {
  const dist = new Map();
  const queue = [start];
  dist.set(key(start.x, start.y), 0);
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d0 = dist.get(key(cur.x, cur.y));
    for (const d of DIRS) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      const k = key(nx, ny);
      if (!isFloor(walls, cols, rows, nx, ny)) continue;
      if (blocked && blocked.has(k)) continue;
      if (dist.has(k)) continue;
      dist.set(k, d0 + 1);
      queue.push({ x: nx, y: ny });
    }
  }
  return dist;
}

// A* over the corridor grid (click-to-move and sentry routes). Returns the list
// of cells from start (exclusive) to goal (inclusive), or null when unreachable.
export function astarPath(walls, cols, rows, start, goal, blocked) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const open = [{ x: start.x, y: start.y, g: 0, f: 0 }];
  const cameFrom = new Map();
  const bestG = new Map([[key(start.x, start.y), 0]]);
  const heuristic = (x, y) => Math.abs(x - goal.x) + Math.abs(y - goal.y);
  while (open.length > 0) {
    let bestAt = 0;
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bestAt].f) bestAt = i;
    const cur = open.splice(bestAt, 1)[0];
    if (cur.x === goal.x && cur.y === goal.y) {
      const path = [];
      let node = cur;
      while (!(node.x === start.x && node.y === start.y)) {
        path.unshift({ x: node.x, y: node.y });
        node = cameFrom.get(key(node.x, node.y));
      }
      return path;
    }
    for (const d of DIRS) {
      const nx = cur.x + d.x;
      const ny = cur.y + d.y;
      const k = key(nx, ny);
      if (!isFloor(walls, cols, rows, nx, ny)) continue;
      if (blocked && blocked.has(k)) continue;
      const g = cur.g + 1;
      if (bestG.has(k) && bestG.get(k) <= g) continue;
      bestG.set(k, g);
      cameFrom.set(k, { x: cur.x, y: cur.y });
      open.push({ x: nx, y: ny, g, f: g + heuristic(nx, ny) });
    }
  }
  return null;
}

// Farthest reachable floor cell from start (used to place the EXIT portal).
export function farthestCell(walls, cols, rows, start, blocked) {
  const dist = bfsDistances(walls, cols, rows, start, blocked);
  let best = start;
  let bestD = -1;
  for (const [k, d] of dist) {
    if (d > bestD) {
      bestD = d;
      const parts = k.split(',');
      best = { x: Number(parts[0]), y: Number(parts[1]) };
    }
  }
  return { cell: best, distance: bestD, dist };
}
