// maze.js — carving the vault and answering questions about it.
// A maze is a grid of cells with walls; tiles() expands it to the
// (2w+1) x (2h+1) tile map the player actually walks on, and the BFS
// helpers give distances, the shortest route, and dead ends where the
// sun shards like to hide.

export const DIRS = [
  { dx: 0, dy: -1, wall: 'n', opposite: 's' },
  { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
  { dx: 0, dy: 1, wall: 's', opposite: 'n' },
  { dx: -1, dy: 0, wall: 'w', opposite: 'e' },
];

export function generateMaze(cellsW, cellsH, rng, braid = 0.12) {
  const cells = [];
  for (let y = 0; y < cellsH; y++) {
    for (let x = 0; x < cellsW; x++) {
      cells.push({ x, y, walls: { n: true, e: true, s: true, w: true }, visited: false });
    }
  }
  const at = (x, y) => (x < 0 || y < 0 || x >= cellsW || y >= cellsH) ? null : cells[y * cellsW + x];

  // Iterative recursive-backtracker: one long winding route, many dead ends.
  const stack = [at(0, 0)];
  stack[0].visited = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS
      .map((d) => ({ d, next: at(cur.x + d.dx, cur.y + d.dy) }))
      .filter((o) => o.next && !o.next.visited);
    if (!options.length) { stack.pop(); continue; }
    const { d, next } = rng.pick(options);
    cur.walls[d.wall] = false;
    next.walls[d.opposite] = false;
    next.visited = true;
    stack.push(next);
  }

  // Braiding knocks out a few extra walls so loops exist: a wrong turn
  // can be escaped without backtracking the whole corridor, and a shade
  // can be dodged around a pillar instead of trapping you in a dead end.
  for (const cell of cells) {
    if (!rng.chance(braid)) continue;
    const closed = DIRS.filter((d) => cell.walls[d.wall] && at(cell.x + d.dx, cell.y + d.dy));
    if (!closed.length) continue;
    const d = rng.pick(closed);
    cell.walls[d.wall] = false;
    at(cell.x + d.dx, cell.y + d.dy).walls[d.opposite] = false;
  }

  return { cellsW, cellsH, cells, at };
}

// Expand cells to walkable tiles: odd/odd tiles are cell floors, the
// tiles between them are passages or walls, even/even are pillars.
export function mazeTiles(maze) {
  const w = maze.cellsW * 2 + 1;
  const h = maze.cellsH * 2 + 1;
  const solid = new Uint8Array(w * h).fill(1);
  for (const cell of maze.cells) {
    const tx = cell.x * 2 + 1;
    const ty = cell.y * 2 + 1;
    solid[ty * w + tx] = 0;
    if (!cell.walls.e) solid[ty * w + tx + 1] = 0;
    if (!cell.walls.s) solid[(ty + 1) * w + tx] = 0;
  }
  return { w, h, solid, isSolid: (x, y) => x < 0 || y < 0 || x >= w || y >= h || solid[y * w + x] === 1 };
}

export function cellNeighbours(maze, cell) {
  const out = [];
  for (const d of DIRS) {
    if (cell.walls[d.wall]) continue;
    const next = maze.at(cell.x + d.dx, cell.y + d.dy);
    if (next) out.push(next);
  }
  return out;
}

// Breadth-first distances over cells from a start cell.
export function cellDistances(maze, start) {
  const dist = new Map([[start, 0]]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    for (const next of cellNeighbours(maze, cur)) {
      if (!dist.has(next)) { dist.set(next, dist.get(cur) + 1); queue.push(next); }
    }
  }
  return dist;
}

// Shortest cell route from a to b (inclusive), or [] when unreachable.
export function cellPath(maze, a, b) {
  if (a === b) return [a];
  const came = new Map([[a, null]]);
  const queue = [a];
  while (queue.length) {
    const cur = queue.shift();
    for (const next of cellNeighbours(maze, cur)) {
      if (came.has(next)) continue;
      came.set(next, cur);
      if (next === b) {
        const path = [b];
        let step = cur;
        while (step) { path.unshift(step); step = came.get(step); }
        return path;
      }
      queue.push(next);
    }
  }
  return [];
}

export function deadEnds(maze) {
  return maze.cells.filter((c) => cellNeighbours(maze, c).length === 1);
}

export function cellCentre(cell) {
  return { x: cell.x * 2 + 1.5, y: cell.y * 2 + 1.5 };
}

export function cellAtTile(maze, tx, ty) {
  const cx = Math.floor((tx - 1) / 2);
  const cy = Math.floor((ty - 1) / 2);
  return maze.at(Math.max(0, Math.min(maze.cellsW - 1, cx)), Math.max(0, Math.min(maze.cellsH - 1, cy)));
}
