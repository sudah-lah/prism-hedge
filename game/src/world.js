// Run state for PRISM HEDGE: three seeded depths, keys and prism gates,
// star-seeds in the dead ends, crystal sentries, fog, timer, steps, score.
import {
  DEPTHS, DIFFICULTIES, FOX_SPEED, DASH_TIME, DASH_COOLDOWN,
  START_HEARTS, HURT_TIME_PENALTY,
} from './config.js';
import { rngFor, shuffle, clamp } from './random.js';
import {
  generateMaze, isFloor, floorCells, degree,
  bfsDistances, astarPath, farthestCell, key,
} from './maze.js';

export class World {
  constructor(seedText, difficultyIndex) {
    this.seedText = seedText;
    this.difficultyIndex = difficultyIndex;
    this.sound = null; // wired by main.js
    this.state = 'title'; // title | playing | paused | banner | won | lost
    this.bannerText = '';
    this.bannerTimer = 0;
    this.message = '';
    this.messageTimer = 0;
    this.shake = 0;
    this.particles = [];
    this.resetRun();
    this.loadDepth(0);
    this.revealAll = true; // the title shows the whole first maze behind it
  }

  get difficulty() {
    return DIFFICULTIES[this.difficultyIndex];
  }

  get depth() {
    return DEPTHS[this.depthIndex];
  }

  resetRun() {
    this.depthIndex = 0;
    this.time = 0;
    this.steps = 0;
    this.hearts = START_HEARTS;
    this.seedsGot = 0;
    this.seedsTotal = 0;
    this.keysUsed = 0;
    this.depthsCleared = 0;
    this.penaltySeconds = 0;
  }

  startRun() {
    this.resetRun();
    this.loadDepth(0);
    this.state = 'playing';
    this.say('Find the brass key, then the golden EXIT');
  }

  // Build one depth: maze, exit at the far end, gates on the true route,
  // each key hidden in a branch you can reach before its gate.
  loadDepth(index) {
    this.depthIndex = index;
    const spec = DEPTHS[index];
    this.cols = spec.cols;
    this.rows = spec.rows;
    this.start = { x: 1, y: spec.rows - 2 };
    // Regenerate until every prism gate truly seals the route (braid loops
    // must not let the fox slip past a locked gate).
    let rng = rngFor(this.seedText, 'depth' + index);
    for (let attempt = 0; attempt < 24; attempt++) {
      rng = rngFor(this.seedText, 'depth' + index + 'try' + attempt);
      this.walls = generateMaze(rng, spec.cols, spec.rows);
      const far = farthestCell(this.walls, this.cols, this.rows, this.start, null);
      this.exit = far.cell;
      this.solution = astarPath(this.walls, this.cols, this.rows, this.start, this.exit, null) || [];
      if (this.placeGatesAndKeys(rng, spec)) break;
    }
    this.placeSeeds(rng, spec);
    this.placeSentries(rng, spec);
    this.player = {
      x: this.start.x + 0.5, y: this.start.y + 0.5,
      vx: 0, vy: 0, facing: 1, moving: false, walkPhase: 0,
      cellX: this.start.x, cellY: this.start.y,
    };
    this.keysHeld = 0;
    this.path = [];
    this.pathTarget = null;
    this.dashTimer = 0;
    this.dashCooldown = 0;
    this.invulnTimer = 0;
    this.explored = new Uint8Array(this.cols * this.rows);
    this.revealAll = false;
    this.revealAround(this.player.x, this.player.y);
    this.seedsTotal += this.seeds.length;
  }

  placeGatesAndKeys(rng, spec) {
    this.gates = [];
    this.keyItems = [];
    const route = [{ x: this.start.x, y: this.start.y }].concat(this.solution);
    const usedCells = new Set([key(this.start.x, this.start.y), key(this.exit.x, this.exit.y)]);
    for (let g = 0; g < spec.gates; g++) {
      const frac = spec.gates === 1 ? 0.58 : (g === 0 ? 0.38 : 0.72);
      const wantAt = Math.floor(route.length * frac);
      // Gate cell: on the true route, near the wanted fraction, and a real
      // chokepoint — with it (and earlier gates) closed, EXIT is unreachable.
      let gateCell = null;
      let at = wantAt;
      const order = route.map((cell, i) => i)
        .filter((i) => i > 3 && i < route.length - 2)
        .sort((a, b) => Math.abs(a - wantAt) - Math.abs(b - wantAt));
      for (const i of order) {
        const cell = route[i];
        if (usedCells.has(key(cell.x, cell.y))) continue;
        const blocked = new Set(this.gates.map((gt) => key(gt.x, gt.y)));
        blocked.add(key(cell.x, cell.y));
        const dist = bfsDistances(this.walls, this.cols, this.rows, this.start, blocked);
        if (!dist.has(key(this.exit.x, this.exit.y))) {
          gateCell = cell;
          at = i;
          break;
        }
      }
      if (!gateCell) return false; // caller regenerates the maze
      const gate = { x: gateCell.x, y: gateCell.y, open: false, id: g };
      this.gates.push(gate);
      usedCells.add(key(gate.x, gate.y));
      // Key: a dead end (or far cell) reachable without crossing any closed gate.
      const blocked = new Set(this.gates.map((gt) => key(gt.x, gt.y)));
      const dist = bfsDistances(this.walls, this.cols, this.rows, this.start, blocked);
      const candidates = [];
      for (const cell of floorCells(this.walls, this.cols, this.rows)) {
        const k = key(cell.x, cell.y);
        if (usedCells.has(k) || !dist.has(k)) continue;
        const d = dist.get(k);
        if (d < 6) continue;
        const dead = degree(this.walls, this.cols, this.rows, cell.x, cell.y) === 1;
        candidates.push({ cell, score: d + (dead ? 26 : 0) + rng() * 8 });
      }
      candidates.sort((a, b) => b.score - a.score);
      const keyCell = candidates.length > 0 ? candidates[0].cell : route[Math.max(1, at - 6)];
      this.keyItems.push({ x: keyCell.x, y: keyCell.y, taken: false, gateId: g });
      usedCells.add(key(keyCell.x, keyCell.y));
    }
    this.usedCells = usedCells;
    return true;
  }

  placeSeeds(rng, spec) {
    const floors = floorCells(this.walls, this.cols, this.rows)
      .filter((c) => !this.usedCells.has(key(c.x, c.y)));
    const deadEnds = shuffle(rng, floors.filter(
      (c) => degree(this.walls, this.cols, this.rows, c.x, c.y) === 1));
    const rest = shuffle(rng, floors.filter(
      (c) => degree(this.walls, this.cols, this.rows, c.x, c.y) > 1));
    const chosen = deadEnds.concat(rest).slice(0, spec.seeds);
    this.seeds = chosen.map((c, i) => ({
      x: c.x, y: c.y, taken: false, moon: i % 5 === 4,
    }));
    // One heart berry deep in the maze, for a fox that explores.
    const heartCell = rest.length > 4 ? rest[rest.length - 1] : null;
    this.heartItem = heartCell && !chosen.some((c) => c.x === heartCell.x && c.y === heartCell.y)
      ? { x: heartCell.x, y: heartCell.y, taken: false }
      : null;
  }

  placeSentries(rng, spec) {
    const dist = bfsDistances(this.walls, this.cols, this.rows, this.start, null);
    const farCells = shuffle(rng, floorCells(this.walls, this.cols, this.rows)
      .filter((c) => (dist.get(key(c.x, c.y)) || 0) > this.cols * 0.55
        && !this.usedCells.has(key(c.x, c.y))));
    this.sentries = [];
    for (let i = 0; i < spec.sentries && i < farCells.length; i++) {
      const home = farCells[i * 3] || farCells[i];
      this.sentries.push({
        x: home.x + 0.5, y: home.y + 0.5,
        home, path: [], pathAt: 0, repath: rng() * 0.5,
        speed: (1.45 + this.depthIndex * 0.28) * this.difficulty.sentrySpeed,
        chasing: false, phase: rng() * Math.PI * 2, stun: 0,
      });
    }
  }

  blockedSet(includeOpenGates) {
    const blocked = new Set();
    for (const gate of this.gates) {
      if (!gate.open || includeOpenGates) blocked.add(key(gate.x, gate.y));
    }
    return blocked;
  }

  isSolidCell(x, y) {
    if (!isFloor(this.walls, this.cols, this.rows, x, y)) return true;
    for (const gate of this.gates) {
      if (!gate.open && gate.x === x && gate.y === y) return true;
    }
    return false;
  }

  revealAround(px, py) {
    const radius = this.difficulty.fog;
    const r = Math.ceil(radius);
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    for (let y = cy - r; y <= cy + r; y++) {
      for (let x = cx - r; x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= this.cols || y >= this.rows) continue;
        const dx = x + 0.5 - px;
        const dy = y + 0.5 - py;
        if (dx * dx + dy * dy <= radius * radius) this.explored[y * this.cols + x] = 1;
      }
    }
  }

  exploredFraction() {
    if (this.revealAll) return 1;
    let seen = 0;
    let total = 0;
    for (let i = 0; i < this.walls.length; i++) {
      if (!this.walls[i]) {
        total++;
        if (this.explored[i]) seen++;
      }
    }
    return total === 0 ? 0 : seen / total;
  }

  say(text) {
    this.message = text;
    this.messageTimer = 3.4;
  }

  burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = (0.4 + Math.random() * 0.6) * (speed || 2.2);
      this.particles.push({
        x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.8,
        life: 0.55 + Math.random() * 0.5, age: 0, color,
        size: 0.05 + Math.random() * 0.07,
      });
    }
  }

  // Click-to-move: A* to the clicked corridor, dotted route drawn by render.
  orderMoveTo(cellX, cellY) {
    if (this.state !== 'playing') return false;
    if (!isFloor(this.walls, this.cols, this.rows, cellX, cellY)) return false;
    const from = { x: Math.floor(this.player.x), y: Math.floor(this.player.y) };
    const blocked = this.keysHeld > 0 ? new Set() : this.blockedSet(false);
    const path = astarPath(this.walls, this.cols, this.rows, from, { x: cellX, y: cellY }, blocked);
    if (!path || path.length === 0) {
      if (cellX !== from.x || cellY !== from.y) this.say('No route there — a prism gate blocks it');
      return false;
    }
    this.path = path;
    this.pathTarget = { x: cellX, y: cellY };
    return true;
  }

  tryDash() {
    if (this.state !== 'playing') return;
    if (this.dashCooldown > 0 || this.dashTimer > 0) return;
    this.dashTimer = DASH_TIME;
    this.dashCooldown = DASH_COOLDOWN;
    if (this.sound) this.sound.dash();
    this.burst(this.player.x, this.player.y, '#bfe9ff', 8, 1.4);
  }

  update(dt, axis) {
    this.updateParticles(dt);
    if (this.messageTimer > 0) this.messageTimer -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.4);
    if (this.state === 'banner') {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.state = 'playing';
      return;
    }
    if (this.state !== 'playing') return;
    this.time += dt;
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.dashTimer > 0) this.dashTimer -= dt;
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    this.movePlayer(dt, axis);
    this.checkPickups();
    this.checkGates();
    this.updateSentries(dt);
    this.revealAround(this.player.x, this.player.y);
    this.checkExit();
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 2.6 * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
  }

  movePlayer(dt, axis) {
    const p = this.player;
    let mx = axis.x;
    let my = axis.y;
    if (mx !== 0 || my !== 0) {
      this.path = [];
      this.pathTarget = null;
    } else if (this.path.length > 0) {
      const next = this.path[0];
      const tx = next.x + 0.5;
      const ty = next.y + 0.5;
      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.09) {
        this.path.shift();
      } else if (Math.abs(dx) > Math.abs(dy)) {
        // Axis-priority steering: centre in the corridor, then run along it,
        // so the fox never wedges on a hedge corner while pathfinding.
        mx = Math.sign(dx);
        my = clamp(dy * 5, -0.85, 0.85);
      } else {
        my = Math.sign(dy);
        mx = clamp(dx * 5, -0.85, 0.85);
      }
    }
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }
    const speed = FOX_SPEED * (this.dashTimer > 0 ? 1.95 : 1);
    p.moving = mx !== 0 || my !== 0;
    if (p.moving) {
      if (mx !== 0) p.facing = mx > 0 ? 1 : -1;
      p.walkPhase += dt * (this.dashTimer > 0 ? 17 : 11);
      this.slide(p, mx * speed * dt, 0);
      this.slide(p, 0, my * speed * dt);
      if (this.sound && Math.random() < 0.3) this.sound.step();
    }
    const cellX = Math.floor(p.x);
    const cellY = Math.floor(p.y);
    if (cellX !== p.cellX || cellY !== p.cellY) {
      p.cellX = cellX;
      p.cellY = cellY;
      this.steps++;
    }
  }

  // Circle-vs-hedge slide: try the move, cancel the axis if it clips a wall.
  slide(p, dx, dy) {
    const r = 0.31;
    const nx = p.x + dx;
    const ny = p.y + dy;
    const corners = [
      [nx - r, ny - r], [nx + r, ny - r], [nx - r, ny + r], [nx + r, ny + r],
    ];
    for (const [cx, cy] of corners) {
      if (this.isSolidCell(Math.floor(cx), Math.floor(cy))) return;
    }
    p.x = clamp(nx, r, this.cols - r);
    p.y = clamp(ny, r, this.rows - r);
  }

  checkPickups() {
    const p = this.player;
    for (const item of this.keyItems) {
      if (item.taken) continue;
      if (Math.hypot(p.x - (item.x + 0.5), p.y - (item.y + 0.5)) < 0.55) {
        item.taken = true;
        this.keysHeld++;
        if (this.sound) this.sound.keyPickup();
        this.burst(item.x + 0.5, item.y + 0.5, '#ffd94d', 18, 2.4);
        this.say('Brass key! Take it to the prism gate');
      }
    }
    for (const seed of this.seeds) {
      if (seed.taken) continue;
      if (Math.hypot(p.x - (seed.x + 0.5), p.y - (seed.y + 0.5)) < 0.5) {
        seed.taken = true;
        this.seedsGot++;
        if (this.sound) this.sound.seed();
        this.burst(seed.x + 0.5, seed.y + 0.5, seed.moon ? '#c39bff' : '#ffe98a', 12, 1.9);
      }
    }
    if (this.heartItem && !this.heartItem.taken) {
      const h = this.heartItem;
      if (Math.hypot(p.x - (h.x + 0.5), p.y - (h.y + 0.5)) < 0.5) {
        h.taken = true;
        this.hearts = Math.min(START_HEARTS + 1, this.hearts + 1);
        if (this.sound) this.sound.heart();
        this.burst(h.x + 0.5, h.y + 0.5, '#ff8fb2', 16, 2);
        this.say('Heart berry! +1 heart');
      }
    }
  }

  checkGates() {
    const p = this.player;
    for (const gate of this.gates) {
      if (gate.open) continue;
      const d = Math.hypot(p.x - (gate.x + 0.5), p.y - (gate.y + 0.5));
      if (d < 1.05) {
        if (this.keysHeld > 0) {
          gate.open = true;
          this.keysHeld--;
          this.keysUsed++;
          if (this.sound) this.sound.gateOpen();
          this.burst(gate.x + 0.5, gate.y + 0.5, '#7fe7ff', 30, 3);
          this.shake = Math.max(this.shake, 0.35);
          this.say('Prism gate open — the way out is closer');
          if (this.pathTarget) this.orderMoveTo(this.pathTarget.x, this.pathTarget.y);
        } else if (!gate.warnedAt || this.time - gate.warnedAt > 4) {
          gate.warnedAt = this.time;
          if (this.sound) this.sound.locked();
          this.say('Locked prism gate — a brass key hides in a dead end');
        }
      }
    }
  }

  updateSentries(dt) {
    const p = this.player;
    const playerCell = { x: Math.floor(p.x), y: Math.floor(p.y) };
    for (const s of this.sentries) {
      if (s.stun > 0) {
        s.stun -= dt;
        s.chasing = false;
        continue;
      }
      s.repath -= dt;
      const sCell = { x: Math.floor(s.x), y: Math.floor(s.y) };
      const near = Math.abs(sCell.x - playerCell.x) + Math.abs(sCell.y - playerCell.y) <= 6;
      if (s.repath <= 0) {
        s.repath = 0.55;
        s.chasing = near && this.invulnTimer <= 0;
        let goal = null;
        if (s.chasing) {
          goal = playerCell;
        } else if (s.path.length === 0) {
          // Patrol: wander to a random corridor a few cells away.
          const dist = bfsDistances(this.walls, this.cols, this.rows, sCell, this.blockedSet(false));
          const options = [];
          for (const [k, d] of dist) {
            if (d >= 5 && d <= 11) {
              const parts = k.split(',');
              options.push({ x: Number(parts[0]), y: Number(parts[1]) });
            }
          }
          if (options.length > 0) goal = options[Math.floor(Math.random() * options.length)];
        }
        if (goal) {
          const path = astarPath(this.walls, this.cols, this.rows, sCell, goal, this.blockedSet(false));
          if (path) s.path = path;
        }
      }
      if (s.path.length > 0) {
        const next = s.path[0];
        const tx = next.x + 0.5;
        const ty = next.y + 0.5;
        const dx = tx - s.x;
        const dy = ty - s.y;
        const d = Math.hypot(dx, dy);
        const step = s.speed * (s.chasing ? 1.22 : 1) * dt;
        if (d <= step) {
          s.x = tx;
          s.y = ty;
          s.path.shift();
        } else {
          s.x += (dx / d) * step;
          s.y += (dy / d) * step;
        }
      }
      if (this.invulnTimer <= 0 && Math.hypot(s.x - p.x, s.y - p.y) < 0.52) {
        this.catchFox(s);
      }
    }
  }

  catchFox(sentry) {
    this.hearts--;
    this.penaltySeconds += HURT_TIME_PENALTY;
    this.time += HURT_TIME_PENALTY;
    this.shake = 1;
    if (this.sound) this.sound.hurt();
    this.burst(this.player.x, this.player.y, '#ff7a6b', 26, 3);
    if (this.hearts <= 0) {
      this.state = 'lost';
      if (this.sound) this.sound.lose();
      return;
    }
    this.say('Caught! Back to the depth entrance, +' + HURT_TIME_PENALTY + 's');
    this.player.x = this.start.x + 0.5;
    this.player.y = this.start.y + 0.5;
    this.player.cellX = this.start.x;
    this.player.cellY = this.start.y;
    this.path = [];
    this.pathTarget = null;
    this.invulnTimer = 2.2;
    // The sentry that caught you shatters back to its post, stunned, so a
    // head-on corridor meeting never becomes a respawn trap.
    sentry.path = [];
    sentry.x = sentry.home.x + 0.5;
    sentry.y = sentry.home.y + 0.5;
    sentry.stun = 2.5;
    sentry.chasing = false;
    this.revealAround(this.player.x, this.player.y);
  }

  checkExit() {
    const p = this.player;
    if (Math.floor(p.x) !== this.exit.x || Math.floor(p.y) !== this.exit.y) return;
    if (Math.hypot(p.x - (this.exit.x + 0.5), p.y - (this.exit.y + 0.5)) > 0.45) return;
    this.depthsCleared++;
    this.burst(this.exit.x + 0.5, this.exit.y + 0.5, '#ffd94d', 42, 3.4);
    if (this.depthIndex >= DEPTHS.length - 1) {
      this.state = 'won';
      if (this.sound) this.sound.win();
      return;
    }
    if (this.sound) this.sound.depthClear();
    const next = this.depthIndex + 1;
    this.loadDepth(next);
    this.state = 'banner';
    this.bannerText = DEPTHS[next].name;
    this.bannerTimer = 1.9;
    this.say('Deeper… a new key hides in the dark');
  }

  score() {
    if (this.state === 'title') return 0;
    const parTotal = DEPTHS.slice(0, this.depthsCleared + 1)
      .reduce((sum, d) => sum + d.par, 0);
    let value = this.seedsGot * 150
      + this.keysUsed * 120
      + this.depthsCleared * 600
      + Math.max(0, parTotal - this.time) * 4
      - this.steps * 0.6;
    if (this.state === 'won') value += this.hearts * 250;
    return Math.max(0, Math.round(value * this.difficulty.scoreMul));
  }

  grade() {
    const s = this.score();
    if (s >= 9000) return 'S';
    if (s >= 6800) return 'A';
    if (s >= 4600) return 'B';
    return 'C';
  }

  formatTime() {
    const total = Math.floor(this.time);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }
}
