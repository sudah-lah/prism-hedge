// Screenshot scenes for PRISM HEDGE (?shot=cover|run|vault|win).
// Each scene puts the real game into a representative state: the cover shows
// the whole first maze, the run is mid-exploration with the map half filled,
// the vault is depth 2 at a locked gate with a sentry closing in, and win is
// the final grade panel. Rendering is the game's own, unedited.
import { astarPath, bfsDistances, key } from './maze.js';

function walkAlong(world, fraction) {
  // Teleport the fox part-way along the true route, exploring as it "went".
  const route = [{ x: world.start.x, y: world.start.y }].concat(world.solution);
  const at = Math.min(route.length - 1, Math.floor(route.length * fraction));
  for (let i = 0; i <= at; i += 2) {
    world.revealAround(route[i].x + 0.5, route[i].y + 0.5);
  }
  const cell = route[at];
  world.player.x = cell.x + 0.5;
  world.player.y = cell.y + 0.5;
  world.player.cellX = cell.x;
  world.player.cellY = cell.y;
  world.player.moving = true;
  world.player.walkPhase = 2.4;
  world.revealAround(world.player.x, world.player.y);
  return cell;
}

function collectSomeSeeds(world, count) {
  let got = 0;
  for (const seed of world.seeds) {
    if (got >= count) break;
    seed.taken = true;
    got++;
  }
  world.seedsGot += got;
}

export function applyShot(world, name) {
  if (name === 'cover') {
    world.state = 'title';
    world.revealAll = true;
    return;
  }
  if (name === 'run') {
    world.difficultyIndex = 1;
    world.startRun();
    // Fetch the key first, like a real run: key taken, fox back on the route.
    for (const item of world.keyItems) item.taken = true;
    world.keysHeld = 1;
    collectSomeSeeds(world, 3);
    walkAlong(world, 0.42);
    world.time = 74.3;
    world.steps = 132;
    world.say('Brass key in paw — the prism gate is ahead');
    // Dotted click-to-move route toward the gate.
    const gate = world.gates[0];
    if (gate) {
      const from = { x: world.player.cellX, y: world.player.cellY };
      const path = astarPath(world.walls, world.cols, world.rows, from, { x: gate.x, y: gate.y }, new Set());
      if (path) {
        world.path = path;
        world.pathTarget = { x: gate.x, y: gate.y };
      }
    }
    return;
  }
  if (name === 'vault') {
    world.difficultyIndex = 1;
    world.startRun();
    world.depthsCleared = 1;
    world.seedsTotal = 8;
    world.seedsGot = 6;
    world.keysUsed = 1;
    world.loadDepth(1);
    world.state = 'playing';
    for (const item of world.keyItems) item.taken = true;
    world.keysHeld = 1;
    collectSomeSeeds(world, 4);
    walkAlong(world, 0.34);
    world.time = 168.6;
    world.steps = 301;
    world.hearts = 2;
    world.say('A sentry is hunting — dash past it!');
    // Put a sentry a few corridors behind the fox, mid-chase.
    const dist = bfsDistances(world.walls, world.cols, world.rows,
      { x: world.player.cellX, y: world.player.cellY }, world.blockedSet(false));
    let spot = null;
    for (const [k, d] of dist) {
      if (d === 4) {
        const parts = k.split(',');
        spot = { x: Number(parts[0]), y: Number(parts[1]) };
        break;
      }
    }
    if (spot && world.sentries.length > 0) {
      const sentry = world.sentries[0];
      sentry.x = spot.x + 0.5;
      sentry.y = spot.y + 0.5;
      sentry.chasing = true;
      world.revealAround(sentry.x, sentry.y);
    }
    const gate = world.gates[0];
    if (gate) {
      const from = { x: world.player.cellX, y: world.player.cellY };
      const path = astarPath(world.walls, world.cols, world.rows, from, { x: gate.x, y: gate.y }, new Set());
      if (path) {
        world.path = path;
        world.pathTarget = { x: gate.x, y: gate.y };
      }
    }
    return;
  }
  if (name === 'win') {
    world.difficultyIndex = 1;
    world.startRun();
    world.depthsCleared = 3;
    world.loadDepth(2);
    world.state = 'won';
    world.revealAll = true;
    world.time = 268.4;
    world.steps = 604;
    world.seedsGot = 24;
    world.seedsTotal = 33;
    world.keysUsed = 5;
    world.hearts = 2;
    for (const gate of world.gates) gate.open = true;
    for (const item of world.keyItems) item.taken = true;
    collectSomeSeeds(world, 0);
    world.player.x = world.exit.x + 0.5;
    world.player.y = world.exit.y + 0.5;
    world.burst(world.exit.x + 0.5, world.exit.y + 0.5, '#ffd94d', 40, 3);
    return;
  }
}
