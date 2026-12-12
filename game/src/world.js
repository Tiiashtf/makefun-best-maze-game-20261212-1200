// world.js — one descent: the carved vault, where the shards, snares,
// shades and the sealed exit sit, what the lantern has revealed, and
// how the run is counted (clock, steps, hearts, score).

import { depthSpec, START_FLARES, START_HEARTS, SCORE } from './config.js';
import { generateMaze, mazeTiles, cellDistances, cellPath, deadEnds, cellCentre, cellAtTile } from './maze.js';
import { Rng } from './random.js';

export class World {
  constructor(depth, seedText) {
    this.depth = depth;
    this.spec = depthSpec(depth);
    this.seedText = seedText;
    const rng = new Rng(`${seedText}:${depth}`);
    this.rng = rng;
    this.maze = generateMaze(this.spec.cellsW, this.spec.cellsH, rng, this.spec.braid);
    this.tiles = mazeTiles(this.maze);

    this.startCell = this.maze.at(0, this.spec.cellsH - 1);
    const dist = cellDistances(this.maze, this.startCell);
    this.distFromStart = dist;

    // The way out is the cell the maze makes hardest to reach.
    let farthest = this.startCell;
    for (const [cell, d] of dist) if (d > dist.get(farthest)) farthest = cell;
    this.exitCell = farthest;
    this.exit = cellCentre(farthest);
    this.solution = cellPath(this.maze, this.startCell, this.exitCell);
    this.parSeconds = Math.max(35, Math.round(this.solution.length * 2.1));

    // Sun shards hide in far dead ends — worth the wrong turns.
    const ends = rng.shuffle(deadEnds(this.maze)
      .filter((c) => c !== this.startCell && c !== this.exitCell && dist.get(c) > 6)
      .sort((a, b) => dist.get(b) - dist.get(a)));
    const shardCells = [];
    for (const cell of ends) {
      if (shardCells.length >= this.spec.shards) break;
      if (shardCells.some((c) => Math.abs(c.x - cell.x) + Math.abs(c.y - cell.y) < 5)) continue;
      shardCells.push(cell);
    }
    while (shardCells.length < this.spec.shards) {
      const cell = rng.pick(this.maze.cells.filter((c) => dist.get(c) > 8 && c !== this.exitCell));
      if (!shardCells.includes(cell)) shardCells.push(cell);
    }
    this.shards = shardCells.map((cell, i) => ({ cell, ...cellCentre(cell), taken: false, phase: i * 1.7 }));
    this.shardsNeeded = this.spec.shards;
    this.shardsHeld = 0;

    // Cracked snare tiles sit in ordinary corridors, never on the start,
    // the exit, or a shard: stepping on one slows you and adds seconds.
    const snareCells = rng.shuffle(this.maze.cells.filter((c) =>
      dist.get(c) > 4 && c !== this.exitCell && !shardCells.includes(c)));
    this.snares = snareCells.slice(0, this.spec.snares)
      .map((cell) => ({ cell, tx: cell.x * 2 + 1, ty: cell.y * 2 + 1, sprung: false }));

    // Shades patrol from the far half of the vault.
    const shadeCells = rng.shuffle(this.maze.cells.filter((c) => dist.get(c) > this.solution.length * 0.45));
    this.shades = shadeCells.slice(0, this.spec.shades).map((cell, i) => ({
      cell, ...cellCentre(cell), path: [], pathAt: 0, phase: i * 2.3, stun: 0,
    }));

    const start = cellCentre(this.startCell);
    this.player = { x: start.x, y: start.y, vx: 0, vy: 0, facing: 1, moving: false, grace: 0 };
    this.explored = new Uint8Array(this.tiles.w * this.tiles.h);
    this.chalk = [];               // breadcrumb marks the player drops
    this.waypoint = null;          // mouse-set destination cell
    this.walkPath = [];            // cells queued by a mouse click
    this.time = 0;
    this.steps = 0;
    this.lastTile = { x: Math.floor(start.x), y: Math.floor(start.y) };
    this.hearts = START_HEARTS;
    this.flares = START_FLARES;
    this.flareUntil = -1;
    this.penalty = 0;
    this.message = '';
    this.messageUntil = 0;
    this.exitOpen = false;
    this.reveal(start.x, start.y, 4.6);
  }

  get clock() { return this.time + this.penalty; }
  get exploredShare() {
    let seen = 0, open = 0;
    for (let i = 0; i < this.tiles.solid.length; i++) {
      if (!this.tiles.solid[i]) { open++; if (this.explored[i]) seen++; }
    }
    return open ? seen / open : 0;
  }

  say(text, seconds = 2.6) {
    this.message = text;
    this.messageUntil = this.time + seconds;
  }

  // The map fills as you go: tiles inside the lantern's reach are inked
  // onto the chart for good; walls beside seen floor are inked too.
  reveal(px, py, radius) {
    const { w, h } = this.tiles;
    const x0 = Math.max(0, Math.floor(px - radius - 1));
    const x1 = Math.min(w - 1, Math.ceil(px + radius + 1));
    const y0 = Math.max(0, Math.floor(py - radius - 1));
    const y1 = Math.min(h - 1, Math.ceil(py + radius + 1));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const d = Math.hypot(tx + 0.5 - px, ty + 0.5 - py);
        if (d <= radius) this.explored[ty * w + tx] = 1;
      }
    }
  }

  playerCell() {
    return cellAtTile(this.maze, Math.floor(this.player.x), Math.floor(this.player.y));
  }

  // Mouse walking only trusts the chart: a click on explored floor
  // pathfinds through explored cells, never through the unknown.
  routeTo(cell) {
    const from = this.playerCell();
    const path = cellPath(this.maze, from, cell);
    if (!path.length) return false;
    const known = path.every((c) => this.explored[(c.y * 2 + 1) * this.tiles.w + c.x * 2 + 1]);
    if (!known) return false;
    this.walkPath = path.slice(1);
    this.waypoint = cell;
    return true;
  }

  score() {
    const underPar = Math.max(0, this.parSeconds - this.clock);
    const extraSteps = Math.max(0, this.steps - this.solution.length * 2);
    return Math.max(0, Math.round(
      SCORE.depthClear
      + this.shardsHeld * SCORE.shard
      + this.hearts * SCORE.heartKept
      + this.flares * SCORE.flareKept
      + underPar * SCORE.parSecond
      - extraSteps * SCORE.stepCost,
    ));
  }

  stars() {
    if (this.clock <= this.parSeconds && this.hearts === START_HEARTS) return 3;
    if (this.clock <= this.parSeconds * 1.6) return 2;
    return 1;
  }
}
