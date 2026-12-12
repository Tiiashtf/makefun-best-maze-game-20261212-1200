// render.js — drawing the vault: lantern-lit corridors, the chart that
// fills as you explore, the run ledger (clock, steps, shards, hearts),
// and the title / pause / descent-complete overlays. Everything is
// canvas shapes drawn fresh each frame; no images are loaded.

import { PALETTE as P, TILE, PANEL_W, LANTERN_R } from './config.js';

export function formatClock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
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

function text(ctx, str, x, y, { size = 16, colour = P.text, align = 'left', weight = 600, font = 'Georgia, serif' } = {}) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.buttons = [];
  }

  layout() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    return { w, h, viewW: w - PANEL_W, panelX: w - PANEL_W };
  }

  draw(game) {
    const { ctx } = this;
    const { w, h, viewW, panelX } = this.layout();
    this.buttons = [];
    ctx.fillStyle = P.ink;
    ctx.fillRect(0, 0, w, h);
    this.drawVault(game, viewW, h);
    this.drawPanel(game, panelX, h);
    if (game.state === 'title') this.drawTitle(game, viewW, h);
    if (game.state === 'paused') this.overlay(viewW, h, 'Paused', 'The lantern waits. P or Esc to keep descending.');
    if (game.state === 'won') this.drawWon(game, viewW, h);
    if (game.state === 'lost') this.drawLost(game, viewW, h);
    if (game.showHelp) this.drawHelp(viewW, h);
  }

  camera(game, viewW, h) {
    const world = game.world;
    const px = world.player.x * TILE;
    const py = world.player.y * TILE;
    const maxX = Math.max(0, world.tiles.w * TILE - viewW);
    const maxY = Math.max(0, world.tiles.h * TILE - h);
    return {
      x: Math.max(0, Math.min(maxX, px - viewW / 2)),
      y: Math.max(0, Math.min(maxY, py - h / 2)),
    };
  }

  drawVault(game, viewW, h) {
    const { ctx } = this;
    const world = game.world;
    const cam = this.camera(game, viewW, h);
    const flaring = world.time < world.flareUntil;
    const sight = flaring ? 8.5 : LANTERN_R;
    const tx0 = Math.max(0, Math.floor(cam.x / TILE));
    const ty0 = Math.max(0, Math.floor(cam.y / TILE));
    const tx1 = Math.min(world.tiles.w - 1, Math.ceil((cam.x + viewW) / TILE));
    const ty1 = Math.min(world.tiles.h - 1, Math.ceil((cam.y + h) / TILE));

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, viewW, h);
    ctx.clip();

    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const sx = tx * TILE - cam.x;
        const sy = ty * TILE - cam.y;
        const d = Math.hypot(tx + 0.5 - world.player.x, ty + 0.5 - world.player.y);
        const seen = world.explored[ty * world.tiles.w + tx];
        const lit = d <= sight;
        if (!seen && !lit) { ctx.fillStyle = '#0a1128'; ctx.fillRect(sx, sy, TILE, TILE); continue; }
        const dim = lit ? 1.12 - (d / sight) * 0.38 : 0.66;
        if (world.tiles.isSolid(tx, ty)) {
          ctx.fillStyle = shade(P.wall, dim);
          ctx.fillRect(sx, sy, TILE, TILE);
          ctx.fillStyle = shade(P.wallTop, dim);
          ctx.fillRect(sx, sy, TILE, 7);
          ctx.fillStyle = shade(P.wallDark, dim);
          ctx.fillRect(sx, sy + TILE - 6, TILE, 6);
          if ((tx * 7 + ty * 13) % 5 === 0) {
            ctx.fillStyle = shade('#2c3a75', dim);
            ctx.fillRect(sx + 8, sy + 16, TILE - 16, 4);
          }
        } else {
          ctx.fillStyle = shade((tx + ty) % 2 ? P.floor : P.floorAlt, dim);
          ctx.fillRect(sx, sy, TILE, TILE);
          ctx.strokeStyle = `rgba(10,16,40,${0.35 * dim})`;
          ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
        }
      }
    }

    const toScreen = (x, y) => ({ x: x * TILE - cam.x, y: y * TILE - cam.y });

    // Chalk breadcrumbs the player dropped to mark a route.
    for (const mark of world.chalk) {
      const s = toScreen(mark.x, mark.y);
      ctx.strokeStyle = P.chalk;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x - 7, s.y - 7); ctx.lineTo(s.x + 7, s.y + 7);
      ctx.moveTo(s.x + 7, s.y - 7); ctx.lineTo(s.x - 7, s.y + 7);
      ctx.stroke();
    }

    // Snares: cracked orange tiles, visible once charted.
    for (const snare of world.snares) {
      if (!world.explored[snare.ty * world.tiles.w + snare.tx]) continue;
      const s = toScreen(snare.tx + 0.5, snare.ty + 0.5);
      ctx.strokeStyle = snare.sprung ? '#7a5a3a' : P.snare;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(s.x - 13, s.y + 9); ctx.lineTo(s.x - 4, s.y - 2); ctx.lineTo(s.x + 3, s.y + 6); ctx.lineTo(s.x + 13, s.y - 10);
      ctx.moveTo(s.x - 4, s.y - 2); ctx.lineTo(s.x - 11, s.y - 12);
      ctx.stroke();
    }

    if (world.waypoint) {
      const s = toScreen(world.waypoint.x * 2 + 1.5, world.waypoint.y * 2 + 1.5);
      ctx.strokeStyle = P.chalk;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(s.x, s.y, 13 + Math.sin(game.now * 5) * 3, 0, Math.PI * 2); ctx.stroke();
    }

    this.drawExit(game, toScreen);
    for (const shard of world.shards) if (!shard.taken) this.drawShard(game, shard, toScreen);
    for (const shadeEntity of world.shades) this.drawShade(game, shadeEntity, toScreen, sight);
    this.drawPlayer(game, toScreen);

    // Lantern glow + vignette over the whole view.
    const ps = toScreen(world.player.x, world.player.y);
    const glow = ctx.createRadialGradient(ps.x, ps.y, 40, ps.x, ps.y, sight * TILE);
    glow.addColorStop(0, 'rgba(255,201,77,0.20)');
    glow.addColorStop(0.55, 'rgba(255,170,60,0.07)');
    glow.addColorStop(1, 'rgba(3,5,14,0.34)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, viewW, h);

    // Compass ribbon: a gold tick pointing at the nearest unclaimed
    // shard, a teal tick at the exit once every shard is held.
    const target = world.exitOpen ? world.exit
      : world.shards.filter((s) => !s.taken)
        .sort((a, b) => Math.hypot(a.x - world.player.x, a.y - world.player.y)
          - Math.hypot(b.x - world.player.x, b.y - world.player.y))[0];
    if (target && game.state === 'playing') {
      const angle = Math.atan2(target.y - world.player.y, target.x - world.player.x);
      const cx = viewW / 2, cy = 34;
      ctx.fillStyle = 'rgba(11,16,32,0.72)';
      roundRect(ctx, cx - 118, 12, 236, 44, 12); ctx.fill();
      ctx.strokeStyle = P.panelEdge; ctx.stroke();
      ctx.save();
      ctx.translate(cx - 88, cy);
      ctx.rotate(angle);
      ctx.fillStyle = world.exitOpen ? P.exit : P.gold;
      ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-9, -8); ctx.lineTo(-4, 0); ctx.lineTo(-9, 8); ctx.closePath(); ctx.fill();
      ctx.restore();
      text(ctx, world.exitOpen ? 'THE WAY OUT IS OPEN' : 'NEAREST SUN SHARD', cx + 22, cy, { size: 13, colour: P.goldSoft, align: 'center', weight: 700 });
    }

    if (world.message && world.time < world.messageUntil && game.state === 'playing') {
      ctx.fillStyle = 'rgba(11,16,32,0.82)';
      const label = world.message;
      ctx.font = '600 19px Georgia, serif';
      const tw = ctx.measureText(label).width + 44;
      roundRect(ctx, viewW / 2 - tw / 2, h - 74, tw, 46, 12); ctx.fill();
      ctx.strokeStyle = P.gold; ctx.lineWidth = 1.5; ctx.stroke();
      text(ctx, label, viewW / 2, h - 51, { size: 19, colour: P.goldSoft, align: 'center' });
    }
    ctx.restore();
  }

  drawExit(game, toScreen) {
    const { ctx } = this;
    const world = game.world;
    const seen = world.explored[(world.exitCell.y * 2 + 1) * world.tiles.w + world.exitCell.x * 2 + 1];
    if (!seen && !world.exitOpen) return;
    const s = toScreen(world.exit.x, world.exit.y);
    const pulse = 1 + Math.sin(game.now * 3.2) * 0.08;
    ctx.save();
    ctx.translate(s.x, s.y);
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 52 * pulse);
    halo.addColorStop(0, world.exitOpen ? 'rgba(62,242,200,0.55)' : 'rgba(62,242,200,0.22)');
    halo.addColorStop(1, 'rgba(62,242,200,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, 52 * pulse, 0, Math.PI * 2); ctx.fill();
    // Stone arch with a swirling teal portal inside.
    ctx.fillStyle = '#24335f';
    roundRect(ctx, -24, -30, 48, 58, 20); ctx.fill();
    ctx.strokeStyle = world.exitOpen ? P.exit : P.exitDark;
    ctx.lineWidth = 4; ctx.stroke();
    const portal = ctx.createRadialGradient(0, -2, 2, 0, -2, 20);
    portal.addColorStop(0, world.exitOpen ? '#d8fff4' : '#7fd8c4');
    portal.addColorStop(0.6, P.exit);
    portal.addColorStop(1, P.exitDark);
    ctx.fillStyle = portal;
    ctx.beginPath(); ctx.ellipse(0, 0, 15 * pulse, 21 * pulse, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 13, game.now * 1.4 % Math.PI, 0, Math.PI * 1.5);
    ctx.stroke();
    if (!world.exitOpen) {
      // The seal: a gold lock until every shard is held.
      ctx.fillStyle = P.gold;
      roundRect(ctx, -9, -2, 18, 15, 4); ctx.fill();
      ctx.strokeStyle = P.gold; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, -2, 7, Math.PI, 0); ctx.stroke();
      ctx.fillStyle = '#6b4a00';
      ctx.beginPath(); ctx.arc(0, 5, 3, 0, Math.PI * 2); ctx.fill();
    }
    text(ctx, world.exitOpen ? 'EXIT — GO!' : 'SEALED EXIT', 0, 44, { size: 14, colour: P.exit, align: 'center', weight: 800 });
    ctx.restore();
  }

  drawShard(game, shard, toScreen) {
    const world = game.world;
    const seen = world.explored[(shard.cell.y * 2 + 1) * world.tiles.w + shard.cell.x * 2 + 1];
    if (!seen) return;
    const { ctx } = this;
    const s = toScreen(shard.x, shard.y + Math.sin(game.now * 2.6 + shard.phase) * 0.09);
    ctx.save();
    ctx.translate(s.x, s.y);
    const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 34);
    halo.addColorStop(0, 'rgba(255,217,77,0.5)');
    halo.addColorStop(1, 'rgba(255,217,77,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(0, 0, 34, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(game.now * 1.8 + shard.phase) * 0.25);
    ctx.fillStyle = P.shard;
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(10, 0); ctx.lineTo(0, 17); ctx.lineTo(-10, 0); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(10, 0); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawShade(game, entity, toScreen, sight) {
    const world = game.world;
    const d = Math.hypot(entity.x - world.player.x, entity.y - world.player.y);
    if (d > sight + 0.5) return;
    const { ctx } = this;
    const s = toScreen(entity.x, entity.y + Math.sin(game.now * 3 + entity.phase) * 0.07);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = 'rgba(94,53,177,0.35)';
    ctx.beginPath(); ctx.ellipse(0, 16, 17, 6, 0, 0, Math.PI * 2); ctx.fill();
    const body = ctx.createLinearGradient(0, -22, 0, 20);
    body.addColorStop(0, '#c9a7ff');
    body.addColorStop(1, P.shadeDark);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-15, 18);
    ctx.quadraticCurveTo(-17, -16, 0, -22);
    ctx.quadraticCurveTo(17, -16, 15, 18);
    for (let i = 0; i < 4; i++) ctx.lineTo(15 - (i + 0.5) * 7.5, 11 + Math.sin(game.now * 6 + i) * 3), ctx.lineTo(15 - (i + 1) * 7.5, 18);
    ctx.closePath(); ctx.fill();
    const look = Math.sign(world.player.x - entity.x) || 1;
    ctx.fillStyle = '#1a0b33';
    ctx.beginPath(); ctx.ellipse(-6 + look * 2, -8, 3.4, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(6 + look * 2, -8, 3.4, 5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e9dcff';
    ctx.beginPath(); ctx.arc(-6 + look * 2, -10, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(6 + look * 2, -10, 1.2, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawPlayer(game, toScreen) {
    const world = game.world;
    const { ctx } = this;
    const p = world.player;
    const bob = p.moving ? Math.abs(Math.sin(game.now * 11)) * 3 : Math.sin(game.now * 2.2) * 1.2;
    const s = toScreen(p.x, p.y);
    ctx.save();
    ctx.translate(s.x, s.y);
    if (p.grace > 0 && Math.floor(game.now * 10) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(0, 17, 15, 5.5, 0, 0, Math.PI * 2); ctx.fill();
    // Cloak
    ctx.fillStyle = P.cloak;
    ctx.beginPath();
    ctx.moveTo(-13, 16 - bob * 0.4);
    ctx.quadraticCurveTo(-15, -8 - bob, 0, -13 - bob);
    ctx.quadraticCurveTo(15, -8 - bob, 13, 16 - bob * 0.4);
    ctx.quadraticCurveTo(0, 10, -13, 16 - bob * 0.4);
    ctx.fill();
    ctx.fillStyle = '#d95336';
    ctx.beginPath(); ctx.ellipse(0, 12 - bob * 0.4, 13, 5, 0, 0, Math.PI); ctx.fill();
    // Hood + face
    ctx.fillStyle = '#ffb59d';
    ctx.beginPath(); ctx.arc(0, -12 - bob, 9.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = P.cloak;
    ctx.beginPath(); ctx.arc(0, -14 - bob, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
    ctx.fillStyle = '#33231d';
    ctx.beginPath(); ctx.arc(-3.4 + p.facing * 1.6, -11 - bob, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3.4 + p.facing * 1.6, -11 - bob, 1.5, 0, Math.PI * 2); ctx.fill();
    // Lantern in the leading hand
    const lx = p.facing * 16, ly = 2 - bob + Math.sin(game.now * 4) * 1.6;
    ctx.strokeStyle = '#8a6a2f'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(p.facing * 8, -2 - bob); ctx.lineTo(lx, ly - 7); ctx.stroke();
    const flame = ctx.createRadialGradient(lx, ly, 1, lx, ly, 17);
    flame.addColorStop(0, 'rgba(255,240,190,0.95)');
    flame.addColorStop(0.4, 'rgba(255,201,77,0.75)');
    flame.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = flame;
    ctx.beginPath(); ctx.arc(lx, ly, 17, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6b4a00'; ctx.lineWidth = 2;
    roundRect(ctx, lx - 5, ly - 7, 10, 14, 3); ctx.stroke();
    ctx.restore();
  }

  drawPanel(game, panelX, h) {
    const { ctx } = this;
    const world = game.world;
    ctx.fillStyle = P.panel;
    ctx.fillRect(panelX, 0, PANEL_W, h);
    ctx.fillStyle = P.panelEdge;
    ctx.fillRect(panelX, 0, 3, h);
    const cx = panelX + PANEL_W / 2;

    text(ctx, 'LANTERN OF THE', cx, 34, { size: 15, colour: P.muted, align: 'center', weight: 700 });
    text(ctx, 'SUNKEN VAULT', cx, 62, { size: 27, colour: P.goldSoft, align: 'center', weight: 800 });
    text(ctx, `Depth ${world.depth} · ${world.spec.name}`, cx, 90, { size: 15, colour: P.muted, align: 'center' });

    this.drawMinimap(game, panelX + 22, 108, PANEL_W - 44, 252);

    // The run ledger: timed and counted, always on screen.
    const rows = [
      ['TIME', formatClock(world.clock), world.penalty ? `(+${world.penalty}s snares)` : `par ${formatClock(world.parSeconds)}`],
      ['STEPS', String(world.steps), `shortest ≈ ${world.solution.length * 2}`],
      ['CHARTED', `${Math.round(world.exploredShare * 100)}%`, 'of the vault mapped'],
      ['SCORE', String(game.totalScore + (game.state === 'won' ? 0 : world.score())), `depth bonus ${world.score()}`],
    ];
    let y = 382;
    for (const [label, value, note] of rows) {
      ctx.fillStyle = 'rgba(255,255,255,0.045)';
      roundRect(ctx, panelX + 22, y - 18, PANEL_W - 44, 38, 9); ctx.fill();
      text(ctx, label, panelX + 38, y + 1, { size: 14, colour: P.muted, weight: 800 });
      text(ctx, value, panelX + 150, y + 1, { size: 22, colour: P.text, weight: 800, font: 'ui-monospace, monospace' });
      text(ctx, note, panelX + PANEL_W - 36, y + 1, { size: 13, colour: P.muted, align: 'right' });
      y += 44;
    }

    // Shards, hearts, flares as chunky readable pips.
    y += 2;
    text(ctx, 'SUN SHARDS', panelX + 38, y, { size: 14, colour: P.muted, weight: 800 });
    for (let i = 0; i < world.shardsNeeded; i++) {
      const x = panelX + 168 + i * 34;
      ctx.save(); ctx.translate(x, y);
      ctx.fillStyle = i < world.shardsHeld ? P.shard : 'rgba(255,217,77,0.18)';
      ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(8, 0); ctx.lineTo(0, 13); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    text(ctx, world.exitOpen ? 'EXIT OPEN!' : `${world.shardsNeeded - world.shardsHeld} to unseal`, panelX + PANEL_W - 36, y,
      { size: 14, colour: world.exitOpen ? P.exit : P.goldSoft, align: 'right', weight: 800 });
    y += 34;
    text(ctx, 'HEARTS', panelX + 38, y, { size: 14, colour: P.muted, weight: 800 });
    for (let i = 0; i < 3; i++) drawHeart(ctx, panelX + 145 + i * 28, y, i < world.hearts);
    text(ctx, 'FLARES F', panelX + 228, y, { size: 13, colour: P.muted, weight: 800 });
    for (let i = 0; i < Math.max(3, world.flares); i++) {
      ctx.fillStyle = i < world.flares ? P.gold : 'rgba(255,201,77,0.16)';
      ctx.beginPath(); ctx.arc(panelX + 306 + i * 22, y, 6.5, 0, Math.PI * 2); ctx.fill();
    }

    y += 36;
    const hints = [
      'WASD / arrows — walk      Shift — sprint',
      'Click charted floor — walk there',
      'C / right-click — chalk mark    F — flare',
      'P pause · R restart · M mute · H help',
    ];
    for (const line of hints) {
      text(ctx, line, cx, y, { size: 14.5, colour: P.muted, align: 'center', weight: 500 });
      y += 22;
    }
  }

  // The chart: explored corridors ink in, the rest stays dark parchment.
  drawMinimap(game, x, y, w, h) {
    const { ctx } = this;
    const world = game.world;
    ctx.fillStyle = '#0d1430';
    roundRect(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = P.panelEdge; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, 'VAULT CHART — fills as you explore', x + w / 2, y + 17, { size: 13, colour: P.muted, align: 'center', weight: 800 });

    const mapY = y + 32;
    const mapH = h - 44;
    const scale = Math.min((w - 20) / world.tiles.w, mapH / world.tiles.h);
    const ox = x + (w - world.tiles.w * scale) / 2;
    const oy = mapY + (mapH - world.tiles.h * scale) / 2;
    for (let ty = 0; ty < world.tiles.h; ty++) {
      for (let tx = 0; tx < world.tiles.w; tx++) {
        if (!world.explored[ty * world.tiles.w + tx]) continue;
        ctx.fillStyle = world.tiles.isSolid(tx, ty) ? '#46589e' : '#2b3d7d';
        ctx.fillRect(ox + tx * scale, oy + ty * scale, Math.ceil(scale), Math.ceil(scale));
      }
    }
    const dot = (px, py, r, colour) => {
      ctx.fillStyle = colour;
      ctx.beginPath(); ctx.arc(ox + px * scale, oy + py * scale, r, 0, Math.PI * 2); ctx.fill();
    };
    for (const mark of world.chalk) dot(mark.x, mark.y, 2.4, P.chalk);
    for (const shard of world.shards) {
      if (!shard.taken && world.explored[(shard.cell.y * 2 + 1) * world.tiles.w + shard.cell.x * 2 + 1]) {
        dot(shard.x, shard.y, 4, P.shard);
      }
    }
    const exitSeen = world.explored[(world.exitCell.y * 2 + 1) * world.tiles.w + world.exitCell.x * 2 + 1];
    if (exitSeen || world.exitOpen) {
      const ex = ox + world.exit.x * scale, ey = oy + world.exit.y * scale;
      ctx.strokeStyle = P.exit; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(ex, ey, 7 + Math.sin(game.now * 4) * 1.5, 0, Math.PI * 2); ctx.stroke();
      dot(world.exit.x, world.exit.y, 3.2, P.exit);
    }
    // Player arrow on the chart.
    const px = ox + world.player.x * scale, py = oy + world.player.y * scale;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = P.cloak; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }

  button(id, x, y, w, h, label, primary = true) {
    const { ctx } = this;
    ctx.fillStyle = primary ? P.gold : 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, y, w, h, 13); ctx.fill();
    if (!primary) { ctx.strokeStyle = P.panelEdge; ctx.lineWidth = 2; ctx.stroke(); }
    text(ctx, label, x + w / 2, y + h / 2 + 1, {
      size: 20, colour: primary ? '#4a3200' : P.text, align: 'center', weight: 800,
    });
    this.buttons.push({ id, x, y, w, h });
  }

  overlay(viewW, h, title, line) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(5,8,20,0.68)';
    ctx.fillRect(0, 0, viewW, h);
    text(ctx, title, viewW / 2, h / 2 - 30, { size: 52, colour: P.goldSoft, align: 'center', weight: 800 });
    text(ctx, line, viewW / 2, h / 2 + 22, { size: 19, colour: P.text, align: 'center' });
  }

  drawTitle(game, viewW, h) {
    const { ctx } = this;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(5,8,20,0.42)');
    grad.addColorStop(0.55, 'rgba(5,8,20,0.78)');
    grad.addColorStop(1, 'rgba(5,8,20,0.92)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, viewW, h);
    const cx = viewW / 2;
    text(ctx, '✦  A MAZE OF SUNKEN STONE  ✦', cx, 86, { size: 16, colour: P.exit, align: 'center', weight: 800 });
    text(ctx, 'LANTERN OF THE', cx, 138, { size: 54, colour: P.text, align: 'center', weight: 800 });
    text(ctx, 'SUNKEN VAULT', cx, 198, { size: 72, colour: P.gold, align: 'center', weight: 800 });
    const lines = [
      'Your lantern lights only a few corridors — the vault chart',
      'fills in as you explore. Gather every sun shard hidden in the',
      'dead ends to unseal the teal exit, dodge the patrolling shades,',
      'and mind the cracked snares: every wrong turn costs time.',
    ];
    lines.forEach((line, i) => text(ctx, line, cx, 262 + i * 30, { size: 20, colour: P.text, align: 'center', weight: 500 }));
    this.button('start', cx - 150, 408, 300, 58, '▶  Begin the descent');
    text(ctx, 'WASD / arrows walk · Shift sprint · click charted floor to walk there', cx, 502, { size: 16, colour: P.muted, align: 'center' });
    text(ctx, 'F flare · C chalk mark · P pause · R restart · M mute', cx, 530, { size: 16, colour: P.muted, align: 'center' });
    if (game.best) {
      text(ctx, `Best descent: depth ${game.best.depth} · score ${game.best.score}`, cx, 576, { size: 16, colour: P.goldSoft, align: 'center' });
    }
  }

  drawWon(game, viewW, h) {
    const { ctx } = this;
    const world = game.world;
    ctx.fillStyle = 'rgba(5,8,20,0.66)';
    ctx.fillRect(0, 0, viewW, h);
    const cx = viewW / 2;
    const cardW = 520, cardH = 470;
    const x = cx - cardW / 2, y = h / 2 - cardH / 2;
    ctx.fillStyle = 'rgba(20,28,56,0.97)';
    roundRect(ctx, x, y, cardW, cardH, 20); ctx.fill();
    ctx.strokeStyle = P.exit; ctx.lineWidth = 2.5; ctx.stroke();
    text(ctx, '✦  THE WAY OUT, FOUND  ✦', cx, y + 48, { size: 17, colour: P.exit, align: 'center', weight: 800 });
    text(ctx, `Depth ${world.depth} cleared!`, cx, y + 94, { size: 40, colour: P.goldSoft, align: 'center', weight: 800 });
    for (let i = 0; i < 3; i++) {
      drawStar(ctx, cx - 52 + i * 52, y + 148, 21, i < world.stars());
    }
    const rows = [
      ['Time', `${formatClock(world.clock)}  (par ${formatClock(world.parSeconds)})`],
      ['Steps counted', `${world.steps}  (shortest ≈ ${world.solution.length * 2})`],
      ['Vault charted', `${Math.round(world.exploredShare * 100)}%`],
      ['Shards · hearts · flares', `${world.shardsHeld}/${world.shardsNeeded} · ${world.hearts} · ${world.flares}`],
      ['Depth score', String(world.score())],
      ['Total score', String(game.totalScore)],
    ];
    rows.forEach(([label, value], i) => {
      const ry = y + 196 + i * 36;
      text(ctx, label, x + 52, ry, { size: 18, colour: P.muted });
      text(ctx, value, x + cardW - 52, ry, { size: 19, colour: P.text, align: 'right', weight: 800, font: 'ui-monospace, monospace' });
    });
    this.button('next', cx - 210, y + cardH - 72, 250, 52, `Descend to depth ${world.depth + 1} ↓`);
    this.button('again', cx + 60, y + cardH - 72, 150, 52, 'Title', false);
  }

  drawLost(game, viewW, h) {
    const { ctx } = this;
    const world = game.world;
    ctx.fillStyle = 'rgba(10,5,18,0.74)';
    ctx.fillRect(0, 0, viewW, h);
    const cx = viewW / 2;
    text(ctx, 'THE LANTERN GOES OUT', cx, h / 2 - 96, { size: 46, colour: P.shade, align: 'center', weight: 800 });
    text(ctx, `The shades caught you at depth ${world.depth}, ${formatClock(world.clock)} in, ${world.steps} steps counted.`, cx, h / 2 - 44, { size: 19, colour: P.text, align: 'center' });
    text(ctx, `You charted ${Math.round(world.exploredShare * 100)}% of the vault and held ${world.shardsHeld}/${world.shardsNeeded} shards.`, cx, h / 2 - 12, { size: 19, colour: P.muted, align: 'center' });
    this.button('retry', cx - 210, h / 2 + 36, 250, 56, '↻  Try this depth again');
    this.button('again', cx + 60, h / 2 + 36, 150, 56, 'Title', false);
  }

  drawHelp(viewW, h) {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(5,8,20,0.82)';
    ctx.fillRect(0, 0, viewW, h);
    const cx = viewW / 2;
    text(ctx, 'HOW TO DESCEND', cx, 110, { size: 36, colour: P.goldSoft, align: 'center', weight: 800 });
    const lines = [
      'Walk with WASD or the arrow keys; hold Shift to sprint.',
      'Click any floor you have already charted and you will walk there.',
      'Right-click or press C to chalk an ✕ — mark dead ends you have checked.',
      'Press F to flare the lantern: a wide reveal, but flares are few.',
      'Sun shards hide in far dead ends. Collect them all to unseal the exit.',
      'The gold compass tick points at the nearest shard; teal means the exit.',
      'Shades patrol the dark — a touch costs a heart. Three touches end the run.',
      'Cracked orange snares slow you and add 3 seconds to the clock.',
      'Deeper vaults are larger, with more shards, shades and snares.',
      '',
      'Press H to close.',
    ];
    lines.forEach((line, i) => text(ctx, line, cx, 176 + i * 36, { size: 19, colour: P.text, align: 'center', weight: 500 }));
  }
}

function drawHeart(ctx, x, y, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = filled ? P.danger : 'rgba(255,93,115,0.18)';
  ctx.beginPath();
  ctx.moveTo(0, 11);
  ctx.bezierCurveTo(-16, -2, -11, -14, 0, -6);
  ctx.bezierCurveTo(11, -14, 16, -2, 0, 11);
  ctx.fill();
  ctx.restore();
}

function drawStar(ctx, x, y, r, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = filled ? P.gold : 'rgba(255,201,77,0.18)';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 ? r * 0.45 : r;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

// Multiply a #rrggbb colour by a brightness factor (lantern falloff).
export function shade(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * factor));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * factor));
  const b = Math.min(255, Math.round((n & 255) * factor));
  return `rgb(${r},${g},${b})`;
}
