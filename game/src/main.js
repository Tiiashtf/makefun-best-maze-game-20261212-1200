// main.js — the game loop of Lantern of the Sunken Vault: states
// (title, playing, paused, won, lost), smooth tile-collision movement,
// shade patrols that hunt by pathfinding, pickups, snares, and the
// counted run (clock + steps) that the ledger panel displays.

import { World } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';
import { cellPath, cellCentre, cellAtTile } from './maze.js';
import {
  TILE, PANEL_W, PLAYER_R, WALK_SPEED, SPRINT_SPEED, SNARE_SPEED,
  SHADE_SPEED, LANTERN_R, FLARE_R, FLARE_TIME, TOUCH_COOLDOWN, SNARE_PENALTY,
} from './config.js';
import { applyShotMode } from './shots.js';

const params = new URLSearchParams(location.search);
const seedText = params.get('seed') || `vault-${Math.floor(Math.random() * 1e9)}`;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new Renderer(canvas);
    this.input = new Input(canvas);
    this.sound = new SoundBank();
    this.state = 'title';
    this.showHelp = false;
    this.now = 0;
    this.depth = 1;
    this.totalScore = 0;
    this.world = new World(1, seedText);
    this.best = loadBest();
    this.stepSoundAt = 0;
    this.lastFrame = performance.now();
    applyShotMode(this, params);
    requestAnimationFrame((t) => this.frame(t));
  }

  startRun(depth) {
    this.depth = depth;
    this.world = new World(depth, seedText);
    this.state = 'playing';
    this.world.say(`Depth ${depth}: find ${this.world.shardsNeeded} sun shards to unseal the exit`, 3.4);
  }

  frame(nowMs) {
    const dt = Math.min(0.05, (nowMs - this.lastFrame) / 1000);
    this.lastFrame = nowMs;
    this.now += dt;
    this.handleActions();
    this.handleClicks();
    if (this.state === 'playing' && !this.showHelp) this.update(dt);
    this.renderer.draw(this);
    const status = document.getElementById('status');
    if (status && this.state === 'playing') {
      const w = this.world;
      status.textContent = `Depth ${w.depth}. ${w.shardsHeld} of ${w.shardsNeeded} shards. ${w.hearts} hearts.`;
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  handleActions() {
    for (const action of this.input.drainActions()) {
      this.sound.wake();
      if (action === 'mute') { this.sound.muted = !this.sound.muted; continue; }
      if (action === 'help') { this.showHelp = !this.showHelp; continue; }
      if (this.showHelp) continue;
      if (action === 'confirm') {
        if (this.state === 'title') { this.totalScore = 0; this.startRun(1); }
        else if (this.state === 'won') this.startRun(this.depth + 1);
        else if (this.state === 'lost') this.startRun(this.depth);
      } else if (action === 'pause') {
        if (this.state === 'playing') this.state = 'paused';
        else if (this.state === 'paused') this.state = 'playing';
      } else if (action === 'restart' && (this.state === 'playing' || this.state === 'paused' || this.state === 'lost')) {
        this.startRun(this.depth);
      } else if (action === 'flare' && this.state === 'playing') {
        this.useFlare();
      } else if (action === 'chalk' && this.state === 'playing') {
        this.dropChalk(this.world.player.x, this.world.player.y);
      }
    }
  }

  handleClicks() {
    for (const click of this.input.drainClicks()) {
      this.sound.wake();
      const button = this.renderer.buttons.find((b) =>
        click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h);
      if (button) {
        this.sound.click();
        if (button.id === 'start') { this.totalScore = 0; this.startRun(1); }
        else if (button.id === 'next') this.startRun(this.depth + 1);
        else if (button.id === 'retry') this.startRun(this.depth);
        else if (button.id === 'again') { this.state = 'title'; this.world = new World(1, seedText); this.depth = 1; }
        continue;
      }
      if (this.state !== 'playing' || this.showHelp) continue;
      const viewW = this.canvas.width - PANEL_W;
      if (click.x >= viewW) continue;
      const cam = this.renderer.camera(this, viewW, this.canvas.height);
      const wx = (click.x + cam.x) / TILE;
      const wy = (click.y + cam.y) / TILE;
      if (click.button === 2) { this.dropChalk(wx, wy); continue; }
      const cell = cellAtTile(this.world.maze, Math.floor(wx), Math.floor(wy));
      if (this.world.routeTo(cell)) {
        this.world.say('Walking the charted route…', 1.4);
      } else {
        this.world.say('That floor is not charted yet — explore it first', 2.2);
        this.sound.locked();
      }
    }
  }

  useFlare() {
    const world = this.world;
    if (world.flares <= 0) { world.say('No flares left — trust the chart', 2); this.sound.locked(); return; }
    world.flares--;
    world.flareUntil = world.time + FLARE_TIME;
    world.reveal(world.player.x, world.player.y, FLARE_R);
    world.say('Flare! The vault blooms on your chart', 2);
    this.sound.flare();
  }

  dropChalk(x, y) {
    const world = this.world;
    const near = world.chalk.findIndex((m) => Math.hypot(m.x - x, m.y - y) < 0.8);
    if (near >= 0) world.chalk.splice(near, 1);
    else world.chalk.push({ x, y });
    this.sound.chalk();
  }

  // Circle-versus-solid-tiles movement, axis by axis so the player
  // slides along walls instead of sticking to them.
  moveActor(actor, dx, dy, radius) {
    const tiles = this.world.tiles;
    const hits = (x, y) => {
      const x0 = Math.floor(x - radius), x1 = Math.floor(x + radius);
      const y0 = Math.floor(y - radius), y1 = Math.floor(y + radius);
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          if (!tiles.isSolid(tx, ty)) continue;
          const cx = Math.max(tx, Math.min(x, tx + 1));
          const cy = Math.max(ty, Math.min(y, ty + 1));
          if (Math.hypot(x - cx, y - cy) < radius) return true;
        }
      }
      return false;
    };
    if (!hits(actor.x + dx, actor.y)) actor.x += dx;
    else if (actor === this.world.player && Math.abs(dx) > 0.001) this.maybeBump();
    if (!hits(actor.x, actor.y + dy)) actor.y += dy;
    else if (actor === this.world.player && Math.abs(dy) > 0.001) this.maybeBump();
  }

  maybeBump() {
    if (this.now - (this.lastBump || 0) > 0.35) { this.lastBump = this.now; this.sound.bump(); }
  }

  onSnare() {
    const world = this.world;
    const tx = Math.floor(world.player.x), ty = Math.floor(world.player.y);
    return world.snares.find((s) => s.tx === tx && s.ty === ty && !s.sprung) || null;
  }

  update(dt) {
    const world = this.world;
    world.time += dt;
    const player = world.player;
    player.grace = Math.max(0, player.grace - dt);

    // Direction: held keys win; otherwise follow the mouse-set route.
    let dir = this.input.direction();
    if (dir.x || dir.y) { world.walkPath = []; world.waypoint = null; }
    else if (world.walkPath.length) {
      const target = cellCentre(world.walkPath[0]);
      const dx = target.x - player.x, dy = target.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d < 0.12) {
        world.walkPath.shift();
        if (!world.walkPath.length) world.waypoint = null;
      } else dir = { x: dx / d, y: dy / d };
    }

    const snare = this.onSnare();
    if (snare && (dir.x || dir.y)) {
      snare.sprung = true;
      world.penalty += SNARE_PENALTY;
      world.say(`Cracked snare! +${SNARE_PENALTY}s on the clock`, 2.4);
      this.sound.snare();
    }
    const onSprungSnare = world.snares.some((s) =>
      s.sprung && s.tx === Math.floor(player.x) && s.ty === Math.floor(player.y));
    const speed = onSprungSnare ? SNARE_SPEED
      : this.input.sprinting && (dir.x || dir.y) ? SPRINT_SPEED : WALK_SPEED;
    player.moving = Boolean(dir.x || dir.y);
    if (player.moving) {
      if (dir.x) player.facing = Math.sign(dir.x);
      this.moveActor(player, dir.x * speed * dt, dir.y * speed * dt, PLAYER_R);
      if (this.now >= this.stepSoundAt) {
        this.sound.step(this.input.sprinting);
        this.stepSoundAt = this.now + (this.input.sprinting ? 0.24 : 0.34);
      }
    }

    // Counted run: a step is every new tile the lantern-bearer enters.
    const tileNow = { x: Math.floor(player.x), y: Math.floor(player.y) };
    if (tileNow.x !== world.lastTile.x || tileNow.y !== world.lastTile.y) {
      world.steps++;
      world.lastTile = tileNow;
    }
    const flaring = world.time < world.flareUntil;
    world.reveal(player.x, player.y, flaring ? FLARE_R : LANTERN_R);

    // Shard pickups.
    for (const shard of world.shards) {
      if (shard.taken) continue;
      if (Math.hypot(shard.x - player.x, shard.y - player.y) < 0.62) {
        shard.taken = true;
        world.shardsHeld++;
        this.sound.shard();
        if (world.shardsHeld >= world.shardsNeeded) {
          world.exitOpen = true;
          world.say('Every shard held — the exit seal breaks! Follow the teal tick', 3.6);
          this.sound.unlock();
        } else {
          world.say(`Sun shard ${world.shardsHeld}/${world.shardsNeeded} — ${world.shardsNeeded - world.shardsHeld} still hidden in dead ends`, 2.8);
        }
      }
    }

    this.updateShades(dt);

    // The way out.
    if (Math.hypot(world.exit.x - player.x, world.exit.y - player.y) < 0.66) {
      if (world.exitOpen) {
        this.state = 'won';
        this.totalScore += world.score();
        this.sound.win();
        saveBest(this.depth, this.totalScore);
        this.best = loadBest();
      } else if (this.now - (this.lastLockedAt || 0) > 2.4) {
        this.lastLockedAt = this.now;
        world.say(`Sealed: ${world.shardsNeeded - world.shardsHeld} sun shard(s) still missing`, 2.6);
        this.sound.locked();
      }
    }
  }

  updateShades(dt) {
    const world = this.world;
    const player = world.player;
    const playerCell = world.playerCell();
    for (const shade of world.shades) {
      shade.stun = Math.max(0, shade.stun - dt);
      const shadeCell = cellAtTile(world.maze, Math.floor(shade.x), Math.floor(shade.y));
      shade.cell = shadeCell;
      const cellDist = Math.abs(shadeCell.x - playerCell.x) + Math.abs(shadeCell.y - playerCell.y);
      // Repath on a beat: hunt when close, otherwise patrol at random.
      if (this.now >= shade.pathAt && shade.stun <= 0) {
        shade.pathAt = this.now + 0.9;
        let goal;
        if (cellDist <= 7) goal = playerCell;
        else {
          const options = world.maze.cells.filter((c) =>
            Math.abs(c.x - shadeCell.x) + Math.abs(c.y - shadeCell.y) >= 4);
          goal = options[Math.floor(Math.random() * options.length)] || shadeCell;
        }
        shade.path = cellPath(world.maze, shadeCell, goal).slice(1);
      }
      if (shade.path.length && shade.stun <= 0) {
        const target = cellCentre(shade.path[0]);
        const dx = target.x - shade.x, dy = target.y - shade.y;
        const d = Math.hypot(dx, dy);
        const chaseBoost = cellDist <= 4 ? 1.25 : 1;
        if (d < 0.1) shade.path.shift();
        else this.moveActor(shade, (dx / d) * SHADE_SPEED * chaseBoost * dt, (dy / d) * SHADE_SPEED * chaseBoost * dt, 0.3);
      }
      // A touch costs a heart and buys breathing room.
      if (player.grace <= 0 && Math.hypot(shade.x - player.x, shade.y - player.y) < 0.58) {
        world.hearts--;
        player.grace = TOUCH_COOLDOWN;
        shade.stun = 1.6;
        shade.path = [];
        this.sound.shadeHit();
        if (world.hearts <= 0) {
          this.state = 'lost';
          this.sound.lose();
        } else {
          world.say(`A shade touched you! ${world.hearts} heart(s) left`, 2.6);
        }
      }
    }
  }
}

function loadBest() {
  try {
    const raw = localStorage.getItem('sunken-vault-best');
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

function saveBest(depth, score) {
  try {
    const prev = loadBest();
    if (!prev || score > prev.score) {
      localStorage.setItem('sunken-vault-best', JSON.stringify({ depth, score }));
    }
  } catch { /* hosted copies may block storage; the game plays on */ }
}

const canvas = document.getElementById('game');
function fitCanvas() {
  canvas.width = Math.max(1024, Math.min(1600, window.innerWidth));
  canvas.height = Math.max(640, Math.min(1000, window.innerHeight));
}
fitCanvas();
window.addEventListener('resize', fitCanvas);
window.game = new Game(canvas);
