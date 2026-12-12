// config.js — every tuning number and colour for Lantern of the Sunken Vault.
// One place to balance the game: maze sizes per depth, speeds, lantern
// radius, scoring, and the palette that keeps the exit findable.

export const TILE = 46;              // pixels per maze tile at zoom 1
export const PANEL_W = 372;          // right-hand map + ledger panel
export const PLAYER_R = 0.31;        // player radius, in tiles
export const WALK_SPEED = 4.6;       // tiles per second
export const SPRINT_SPEED = 7.1;     // tiles per second while Shift is held
export const SNARE_SPEED = 1.7;      // tiles per second on a cracked snare tile
export const SHADE_SPEED = 2.35;     // tiles per second for a patrolling shade
export const LANTERN_R = 4.6;        // tiles of clear sight around the player
export const FLARE_R = 8.5;          // tiles revealed by one lantern flare
export const FLARE_TIME = 2.6;       // seconds a flare stays bright
export const TOUCH_COOLDOWN = 1.4;   // seconds of grace after a shade touches you
export const SNARE_PENALTY = 3;      // seconds a snare adds to the run clock
export const START_HEARTS = 3;
export const START_FLARES = 3;

// Depth table: each descent is a bigger vault, more shards guarding the
// way out, more shades on patrol, and more snares in the corridors.
export const DEPTHS = [
  { name: 'The Drowned Steps', cellsW: 15, cellsH: 11, shards: 3, shades: 2, snares: 5, braid: 0.10 },
  { name: 'Hall of Low Bells', cellsW: 18, cellsH: 13, shards: 3, shades: 3, snares: 8, braid: 0.12 },
  { name: 'The Cartographer\'s Crypt', cellsW: 21, cellsH: 15, shards: 4, shades: 4, snares: 11, braid: 0.13 },
  { name: 'Vault of the Ninth Tide', cellsW: 24, cellsH: 17, shards: 4, shades: 5, snares: 14, braid: 0.15 },
  { name: 'The Sunken Heart', cellsW: 27, cellsH: 19, shards: 5, shades: 6, snares: 18, braid: 0.16 },
];

export function depthSpec(depth) {
  const base = DEPTHS[Math.min(depth - 1, DEPTHS.length - 1)];
  const extra = Math.max(0, depth - DEPTHS.length);
  return {
    ...base,
    name: extra ? `${base.name} +${extra}` : base.name,
    cellsW: base.cellsW + extra * 2,
    cellsH: base.cellsH + extra * 2,
    shades: base.shades + extra,
    snares: base.snares + extra * 3,
  };
}

export const PALETTE = {
  ink: '#0b1020',
  deep: '#101830',
  panel: '#141c38',
  panelEdge: '#2a3766',
  floor: '#2a3c73',
  floorAlt: '#314682',
  floorSeen: '#16224a',
  wall: '#5468b8',
  wallTop: '#8296dd',
  wallDark: '#35498c',
  gold: '#ffc94d',
  goldSoft: '#ffe29a',
  exit: '#3ef2c8',
  exitDark: '#0d7a63',
  shard: '#ffd94d',
  shade: '#b388ff',
  shadeDark: '#5e35b1',
  player: '#fff3d6',
  cloak: '#ff7a59',
  danger: '#ff5d73',
  text: '#eef1ff',
  muted: '#9aa7d4',
  chalk: '#aef3ff',
  snare: '#ff9f43',
};

export const SCORE = {
  shard: 250,
  chalkBonus: 0,
  heartKept: 400,
  flareKept: 120,
  parSecond: 12,      // points per second under par
  stepCost: 2,        // points shaved per step over the shortest route
  depthClear: 1000,
};
