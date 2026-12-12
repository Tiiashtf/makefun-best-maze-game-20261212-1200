// shots.js — deterministic screenshot scenes (?shot=start|play|vault|end
// &seed=N). Each scene drives the real game state — exploring along the
// true solution route, collecting shards, counting steps — so the
// screenshots are honest renders of play, never mock-ups.

import { cellCentre, cellPath } from './maze.js';

// Walk the lantern along a cell route, revealing the chart as real
// play would, and count the tiles crossed as steps.
function exploreAlong(game, cells, fraction = 1) {
  const world = game.world;
  const count = Math.max(1, Math.floor(cells.length * fraction));
  let steps = 0;
  let last = null;
  for (let i = 0; i < count; i++) {
    const c = cellCentre(cells[i]);
    world.reveal(c.x, c.y, 4.6);
    if (last) steps += Math.round(Math.hypot(c.x - last.x, c.y - last.y));
    last = c;
  }
  const end = cellCentre(cells[count - 1]);
  world.player.x = end.x;
  world.player.y = end.y;
  world.lastTile = { x: Math.floor(end.x), y: Math.floor(end.y) };
  world.steps += steps;
  return cells[count - 1];
}

function collectShards(game, howMany) {
  const world = game.world;
  for (const shard of world.shards.slice(0, howMany)) {
    // Detour to the shard's dead end on the chart, then claim it.
    exploreAlong(game, cellPath(world.maze, world.startCell, shard.cell));
    shard.taken = true;
    world.shardsHeld++;
    world.steps += 14;
  }
  if (world.shardsHeld >= world.shardsNeeded) world.exitOpen = true;
}

export function applyShotMode(game, params) {
  const shot = params.get('shot');
  if (!shot) return;
  game.state = 'playing';
  const world = game.world;

  if (shot === 'start') {
    // Title over a half-charted vault: the cover shot.
    collectShards(game, 1);
    exploreAlong(game, world.solution, 0.72);
    world.time = 38;
    world.say('Depth 1: find 3 sun shards to unseal the exit', 99);
    game.state = 'title';
  } else if (shot === 'play') {
    // Mid-run: chart filling, one shard held, a shade in the corridor.
    collectShards(game, 1);
    exploreAlong(game, world.solution, 0.72);
    world.time = 74;
    world.chalk.push({ x: world.player.x - 2, y: world.player.y });
    const near = world.solution[Math.min(world.solution.length - 1, Math.floor(world.solution.length * 0.84))];
    const c = cellCentre(near);
    if (world.shades[0]) { world.shades[0].x = c.x; world.shades[0].y = c.y; }
    world.say('Sun shard 1/3 — 2 still hidden in dead ends', 99);
  } else if (shot === 'vault') {
    // Every shard held, exit unsealed and in sight, chart nearly full.
    collectShards(game, world.shardsNeeded);
    exploreAlong(game, world.solution, 0.94);
    world.time = 156;
    world.flares = 2;
    world.say('Every shard held — the exit seal breaks! Follow the teal tick', 99);
  } else if (shot === 'end') {
    collectShards(game, world.shardsNeeded);
    exploreAlong(game, world.solution, 1);
    world.time = 149;
    world.flares = 2;
    game.totalScore = world.score();
    game.state = 'won';
  }
}
