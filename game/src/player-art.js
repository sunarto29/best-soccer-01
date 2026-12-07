// The footballers as drawn figures: kit, sash or sleeves, skin and hair, legs
// pumping with the run cycle, arms swinging, a keeper stretched in a dive, a
// tackler sliding, a scorer with arms to the floodlights. Kits are bold blocks
// of colour so the two teams read instantly even shrunk to a thumbnail.

import { TEAMS, clamp } from './config.js';
import { isKeeper } from './players-ai.js';

export function drawPlayers(ctx, match, time) {
  const sorted = [...match.players].sort((a, b) => a.y - b.y);
  for (const player of sorted) drawPlayer(ctx, match, player, time);
}

function drawPlayer(ctx, match, player, time) {
  const team = TEAMS[player.team];
  const keeper = isKeeper(player);
  const shirt = keeper ? team.keeperShirt : team.shirt;
  const shorts = keeper ? team.keeperShorts : team.shorts;
  const speed = Math.hypot(player.vx, player.vy);
  const facing = Math.cos(player.heading) >= 0 ? 1 : -1;
  const bob = speed > 30 ? Math.abs(Math.sin(player.runPhase)) * 2.6 : Math.sin(time * 2 + player.index) * 0.7;

  // Ground shadow first, so figures sit on the pitch.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(player.x + 3, player.y + 15, 13, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // The player you steer gets a ring, a marker and his name.
  if (!match.autoplay && player === match.controlled && ['play', 'kickoff', 'restart'].includes(match.phase)) {
    drawControlledMarker(ctx, player, time);
  }
  if (match.ball.owner === player) {
    ctx.strokeStyle = 'rgba(255,210,62,0.85)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(player.x, player.y + 14, 17, 6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(player.x, player.y - bob);
  ctx.scale(facing, 1);
  if (player.slide > 0) ctx.rotate(-0.62);
  else if (player.dive > 0) ctx.rotate(player.diveDir * facing * 1.15);
  else if (player.stumble > 0) ctx.rotate(Math.sin(time * 26) * 0.14);
  else ctx.rotate(clamp(player.vy * 0.00045, -0.1, 0.1));

  const stride = speed > 24 ? Math.sin(player.runPhase) : 0;
  const celebrating = player.celebrate > 0;
  drawLegs(ctx, player, team, shorts, stride, keeper);
  drawTorso(ctx, player, team, shirt, keeper, celebrating, stride, time);
  drawHead(ctx, player);
  ctx.restore();
}

function drawLegs(ctx, player, team, shorts, stride, keeper) {
  const sliding = player.slide > 0;
  const diving = player.dive > 0;
  // Shorts block.
  ctx.fillStyle = shorts;
  roundRect(ctx, -8, 2, 16, 9, 3);
  ctx.fill();
  // Legs: skin, socks in team colour, dark boots. One swings forward, the
  // other back, scaled by how fast the run cycle is turning.
  const legs = sliding
    ? [{ hip: 2, footX: 19, footY: 13 }, { hip: -3, footX: 9, footY: 15 }]
    : diving
      ? [{ hip: 3, footX: 7, footY: 16 }, { hip: -3, footX: -9, footY: 15 }]
      : [
          { hip: 3.4, footX: 3.4 + stride * 9, footY: 16 - Math.max(0, stride) * 3 },
          { hip: -3.4, footX: -3.4 - stride * 9, footY: 16 - Math.max(0, -stride) * 3 },
        ];
  for (const leg of legs) {
    ctx.strokeStyle = player.skin;
    ctx.lineWidth = 5.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(leg.hip, 8);
    ctx.lineTo(leg.footX, leg.footY - 4);
    ctx.stroke();
    ctx.strokeStyle = keeper ? '#26262e' : team.socks;
    ctx.lineWidth = 5.6;
    ctx.beginPath();
    ctx.moveTo(leg.footX + (leg.hip - leg.footX) * 0.34, leg.footY - 4 + (8 - (leg.footY - 4)) * 0.34);
    ctx.lineTo(leg.footX, leg.footY - 2);
    ctx.stroke();
    ctx.fillStyle = '#16161c';
    ctx.beginPath();
    ctx.ellipse(leg.footX + 2.6, leg.footY, 5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTorso(ctx, player, team, shirt, keeper, celebrating, stride, time) {
  // Shirt.
  ctx.fillStyle = shirt;
  roundRect(ctx, -9.5, -15, 19, 19, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.28)';
  ctx.lineWidth = 1.4;
  roundRect(ctx, -9.5, -15, 19, 19, 5);
  ctx.stroke();
  if (!keeper && player.team === 0) {
    // Ember Wolves: a black sash across the chest.
    ctx.save();
    roundRect(ctx, -9.5, -15, 19, 19, 5);
    ctx.clip();
    ctx.fillStyle = team.shirtTrim;
    ctx.beginPath();
    ctx.moveTo(-10, -3);
    ctx.lineTo(10, -15);
    ctx.lineTo(10, -7);
    ctx.lineTo(-10, 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  if (!keeper && player.team === 1) {
    // Harbour City: a white chest band.
    ctx.fillStyle = team.shirtTrim;
    ctx.fillRect(-9.5, -8, 19, 5.5);
  }
  // Shirt number, big enough to spot the scorer.
  ctx.fillStyle = keeper ? '#26262e' : player.team === 0 ? '#ffffff' : '#083f45';
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.number), 0, -4.5);

  // Arms: swinging against the stride, raised in celebration, stretched in a
  // keeper's dive with bright gloves.
  const armSwing = celebrating ? 0 : stride * 7;
  const arms = celebrating
    ? [{ sx: 8, hx: 15, hy: -27 }, { sx: -8, hx: -15, hy: -27 }]
    : player.dive > 0
      ? [{ sx: 8, hx: 20, hy: -19 }, { sx: -8, hx: 13, hy: -8 }]
      : [
          { sx: 8.5, hx: 11 - armSwing * 0.6, hy: 1 },
          { sx: -8.5, hx: -11 + armSwing * 0.6, hy: 1 },
        ];
  for (const arm of arms) {
    ctx.strokeStyle = shirt;
    ctx.lineWidth = 5.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(arm.sx, -12);
    ctx.lineTo(arm.sx + (arm.hx - arm.sx) * 0.45, -12 + (arm.hy + 12) * 0.45);
    ctx.stroke();
    ctx.strokeStyle = player.skin;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(arm.sx + (arm.hx - arm.sx) * 0.45, -12 + (arm.hy + 12) * 0.45);
    ctx.lineTo(arm.hx, arm.hy);
    ctx.stroke();
    ctx.fillStyle = keeper ? '#f4f1e6' : player.skin;
    ctx.beginPath();
    ctx.arc(arm.hx, arm.hy, keeper ? 4.4 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (celebrating) {
    const hop = Math.abs(Math.sin(time * 7 + player.index)) * 3;
    ctx.fillStyle = 'rgba(255,210,62,0.9)';
    ctx.font = '700 11px system-ui, sans-serif';
    ctx.fillText('★', 0, -34 - hop);
  }
}

function drawHead(ctx, player) {
  ctx.fillStyle = player.skin;
  ctx.beginPath();
  ctx.arc(0, -21, 7.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.fillStyle = player.hairColor;
  switch (player.hair) {
    case 'mop':
      ctx.beginPath();
      ctx.arc(0, -23.5, 7.6, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-7.6, -24, 3.4, 7);
      ctx.fillRect(4.2, -24, 3.4, 7);
      break;
    case 'bun':
      ctx.beginPath();
      ctx.arc(0, -23.8, 7.4, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-6.4, -27, 3.6, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'mohawk':
      ctx.fillRect(-2.2, -33, 4.4, 9);
      break;
    case 'shaved':
      ctx.beginPath();
      ctx.arc(0, -22.4, 7.2, Math.PI * 1.08, Math.PI * 1.92);
      ctx.fill();
      break;
    default: // crop
      ctx.beginPath();
      ctx.arc(0, -23.2, 7.5, Math.PI * 1.02, Math.PI * 1.98);
      ctx.fill();
      break;
  }
  // A determined eye, facing the way he runs.
  ctx.fillStyle = '#1c1c22';
  ctx.beginPath();
  ctx.arc(3.4, -20.6, 1.25, 0, Math.PI * 2);
  ctx.fill();
}

function drawControlledMarker(ctx, player, time) {
  const pulse = 1 + Math.sin(time * 6) * 0.07;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 14, 19 * pulse, 7 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.moveTo(player.x - 7, player.y - 44);
  ctx.lineTo(player.x + 7, player.y - 44);
  ctx.lineTo(player.x, player.y - 34);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Name and stamina above the marker.
  const surname = player.name.split(' ').slice(-1)[0].toUpperCase();
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(10,16,32,0.75)';
  ctx.strokeText(surname, player.x, player.y - 47);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(surname, player.x, player.y - 47);
  ctx.fillStyle = 'rgba(10,16,32,0.65)';
  ctx.fillRect(player.x - 17, player.y - 45.5, 34, 4);
  ctx.fillStyle = player.stamina > 0.35 ? '#7ee787' : '#ff7b72';
  ctx.fillRect(player.x - 17, player.y - 45.5, 34 * clamp(player.stamina, 0, 1), 4);
}

// The shot power bar, floating over the striker while K is held.
export function drawPowerBar(ctx, match) {
  if (!match.charge.active || !match.controlled) return;
  const player = match.controlled;
  const width = 64;
  const x = player.x - width / 2;
  const y = player.y - 82;
  ctx.fillStyle = 'rgba(10,16,32,0.72)';
  roundRect(ctx, x - 3, y - 3, width + 6, 15, 6);
  ctx.fill();
  const power = match.charge.power;
  const gradient = ctx.createLinearGradient(x, 0, x + width, 0);
  gradient.addColorStop(0, '#7ee787');
  gradient.addColorStop(0.62, '#ffd23e');
  gradient.addColorStop(1, '#ff4d2e');
  ctx.fillStyle = gradient;
  roundRect(ctx, x, y, width * power, 9, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('POWER', player.x, y - 6);
}

function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
