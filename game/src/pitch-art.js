// The stadium at dusk: floodlights, a dotted crowd that bounces when the derby
// catches fire, ad boards, club banners, and the striped pitch with every line
// marked. All canvas drawing, no images. The goals get real nets so a ball
// crossing the line visibly nestles instead of vanishing.

import { BOX, CENTER_CIRCLE_RADIUS, CORNER_ARC_RADIUS, GOAL, PITCH, TEAMS, VIEW, clamp } from './config.js';
import { makeRng } from './random.js';

const CROWD_COLORS = ['#e8dcc8', '#c96f4a', '#7a8ba8', '#a8b87a', '#d8b84a', '#8a6a9a', '#e2e2e2', '#5a7a8a'];

// The crowd is placed once, from a fixed seed, so the stands never shimmer
// between frames; only their bounce changes with the excitement.
const CROWD = (() => {
  const rng = makeRng('floodlight-derby-crowd');
  const people = [];
  for (let row = 0; row < 5; row += 1) {
    for (let x = 26; x < VIEW.width - 20; x += 15) {
      people.push({
        x: x + rng.wobble(4),
        y: 34 + row * 15 + rng.wobble(3),
        color: CROWD_COLORS[Math.floor(rng.next() * CROWD_COLORS.length)],
        phase: rng.range(0, Math.PI * 2),
        scarf: rng.chance(0.24) ? (x < VIEW.width / 2 ? TEAMS[0].shirt : TEAMS[1].shirt) : null,
      });
    }
  }
  for (let row = 0; row < 3; row += 1) {
    for (let x = 26; x < VIEW.width - 20; x += 16) {
      people.push({
        x: x + rng.wobble(4),
        y: 668 + row * 14 + rng.wobble(3),
        color: CROWD_COLORS[Math.floor(rng.next() * CROWD_COLORS.length)],
        phase: rng.range(0, Math.PI * 2),
        scarf: rng.chance(0.2) ? (x < VIEW.width / 2 ? TEAMS[0].shirt : TEAMS[1].shirt) : null,
      });
    }
  }
  return people;
})();

export function drawStadium(ctx, match, time) {
  drawDuskSky(ctx);
  drawStands(ctx, match, time);
  drawAdBoards(ctx);
  drawPitchSurface(ctx);
  drawPitchMarkings(ctx);
  drawGoal(ctx, -1);
  drawGoal(ctx, 1);
  drawFloodlightGlow(ctx, time);
}

function drawDuskSky(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  sky.addColorStop(0, '#141b38');
  sky.addColorStop(0.16, '#27335f');
  sky.addColorStop(0.3, '#3d4a7a');
  sky.addColorStop(1, '#10182e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawStands(ctx, match, time) {
  // Terraces behind both goals' long sides: dark steps, then the crowd.
  ctx.fillStyle = '#1d2440';
  ctx.fillRect(0, 18, VIEW.width, 92);
  ctx.fillStyle = '#232b4c';
  for (let row = 0; row < 5; row += 1) ctx.fillRect(0, 30 + row * 15, VIEW.width, 7);
  ctx.fillStyle = '#1d2440';
  ctx.fillRect(0, 656, VIEW.width, 64);
  ctx.fillStyle = '#232b4c';
  for (let row = 0; row < 3; row += 1) ctx.fillRect(0, 664 + row * 14, VIEW.width, 6);

  const bounce = 1.2 + match.crowdExcitement * 5.2;
  for (const person of CROWD) {
    const lift = Math.abs(Math.sin(time * (2.2 + match.crowdExcitement * 3.4) + person.phase)) * bounce;
    ctx.fillStyle = person.color;
    ctx.beginPath();
    ctx.arc(person.x, person.y - lift, 4.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(person.x - 4, person.y - lift + 3.4, 8, 6);
    if (person.scarf) {
      ctx.fillStyle = person.scarf;
      ctx.fillRect(person.x - 5, person.y - lift - 7.5, 10, 3);
    }
  }

  // Club banners stretched across the home and away ends.
  drawBanner(ctx, 118, 86, TEAMS[0].name.toUpperCase(), TEAMS[0].banner, TEAMS[0].shirt);
  drawBanner(ctx, VIEW.width - 118, 86, TEAMS[1].name.toUpperCase(), TEAMS[1].banner, TEAMS[1].shirtTrim);
}

function drawBanner(ctx, centerX, y, text, cloth, ink) {
  ctx.fillStyle = cloth;
  const width = 252;
  ctx.fillRect(centerX - width / 2, y, width, 22);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(centerX - width / 2, y, width, 22);
  ctx.fillStyle = ink === TEAMS[0].shirt ? '#ffd9b8' : '#d9f2f0';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, centerX, y + 11.5);
}

const AD_BOARDS = ['EMBER COLA', 'HARBOUR FERRY', 'FLOODLIGHT FC', 'TIDE & TIMBER', 'WOLF PACK ALE', 'DERBY DAY'];

function drawAdBoards(ctx) {
  const boardY = PITCH.y - 15;
  const boardW = PITCH.width / AD_BOARDS.length;
  ctx.font = '800 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  AD_BOARDS.forEach((text, i) => {
    const x = PITCH.x + i * boardW;
    ctx.fillStyle = i % 2 === 0 ? '#f4f1e6' : '#1c2a52';
    ctx.fillRect(x, boardY, boardW - 3, 15);
    ctx.fillStyle = i % 2 === 0 ? '#8a2d05' : '#ffd23e';
    ctx.fillText(text, x + boardW / 2, boardY + 8);
  });
  // Run-off apron around the pitch, a darker green than the stripes.
  ctx.fillStyle = '#1e5c33';
  ctx.fillRect(PITCH.x - 44, PITCH.y - 2, 42, PITCH.height + 4);
  ctx.fillRect(PITCH.right + 2, PITCH.y - 2, 42, PITCH.height + 4);
  ctx.fillRect(PITCH.x - 44, PITCH.bottom + 2, PITCH.width + 88, 16);
}

function drawPitchSurface(ctx) {
  // Mowing stripes along the length, lit brighter toward the middle.
  const stripes = 14;
  const stripeW = PITCH.width / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2e8b47' : '#27793d';
    ctx.fillRect(PITCH.x + i * stripeW, PITCH.y, stripeW + 1, PITCH.height);
  }
  const light = ctx.createRadialGradient(
    PITCH.centerX, PITCH.centerY, 120, PITCH.centerX, PITCH.centerY, 760,
  );
  light.addColorStop(0, 'rgba(255,246,200,0.16)');
  light.addColorStop(0.65, 'rgba(255,246,200,0.03)');
  light.addColorStop(1, 'rgba(6,20,40,0.22)');
  ctx.fillStyle = light;
  ctx.fillRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Worn patches in the goalmouths and centre.
  ctx.fillStyle = 'rgba(160,130,80,0.14)';
  for (const gx of [PITCH.x + 34, PITCH.right - 34, PITCH.centerX]) {
    ctx.beginPath();
    ctx.ellipse(gx, PITCH.centerY, 52, 40, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitchMarkings(ctx) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.centerX, PITCH.y);
  ctx.lineTo(PITCH.centerX, PITCH.bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, CENTER_CIRCLE_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(PITCH.centerX, PITCH.centerY, 4, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [-1, 1]) {
    const lineX = side < 0 ? PITCH.x : PITCH.right;
    const inward = side < 0 ? 1 : -1;
    // Penalty box and six-yard box.
    ctx.strokeRect(
      side < 0 ? lineX : lineX - BOX.width,
      PITCH.centerY - BOX.height / 2, BOX.width, BOX.height,
    );
    ctx.strokeRect(
      side < 0 ? lineX : lineX - BOX.sixYardWidth,
      PITCH.centerY - BOX.sixYardHeight / 2, BOX.sixYardWidth, BOX.sixYardHeight,
    );
    // Penalty spot and arc.
    const spotX = lineX + inward * BOX.penaltySpot;
    ctx.beginPath();
    ctx.arc(spotX, PITCH.centerY, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    const arcStart = side < 0 ? -0.93 : Math.PI - 0.93;
    ctx.arc(spotX, PITCH.centerY, 62, arcStart, arcStart + 1.86);
    ctx.stroke();
  }

  // Corner arcs and flags.
  const corners = [
    [PITCH.x, PITCH.y, 0], [PITCH.right, PITCH.y, Math.PI / 2],
    [PITCH.right, PITCH.bottom, Math.PI], [PITCH.x, PITCH.bottom, -Math.PI / 2],
  ];
  for (const [cx, cy, start] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, CORNER_ARC_RADIUS, start, start + Math.PI / 2);
    ctx.stroke();
    ctx.fillStyle = '#ffd23e';
    ctx.fillRect(cx - 1.5, cy - 17, 3, 17);
    ctx.beginPath();
    ctx.moveTo(cx + 1.5, cy - 17);
    ctx.lineTo(cx + 13, cy - 13);
    ctx.lineTo(cx + 1.5, cy - 9);
    ctx.closePath();
    ctx.fill();
  }
}

// A goal with posts, crossbar shadow and a net that bulges behind the line.
export function drawGoal(ctx, side) {
  const lineX = side < 0 ? PITCH.x : PITCH.right;
  const backX = lineX + side * GOAL.depth;
  const topY = PITCH.centerY - GOAL.mouthHalf;
  const bottomY = PITCH.centerY + GOAL.mouthHalf;
  // Net box.
  ctx.fillStyle = 'rgba(235,242,255,0.14)';
  ctx.fillRect(Math.min(lineX, backX), topY, GOAL.depth, GOAL.mouthHalf * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 5; i += 1) {
    const x = lineX + side * (GOAL.depth / 5) * i;
    ctx.beginPath();
    ctx.moveTo(x, topY);
    ctx.lineTo(x, bottomY);
    ctx.stroke();
  }
  for (let i = 1; i < 8; i += 1) {
    const y = topY + (GOAL.mouthHalf * 2 / 8) * i;
    ctx.beginPath();
    ctx.moveTo(lineX, y);
    ctx.lineTo(backX, y);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.strokeRect(Math.min(lineX, backX), topY, GOAL.depth, GOAL.mouthHalf * 2);
  // Posts with a dark outline so they read against the crowd.
  for (const postY of [topY, bottomY]) {
    ctx.beginPath();
    ctx.arc(lineX, postY, GOAL.postRadius + 1.6, 0, Math.PI * 2);
    ctx.fillStyle = '#22222c';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lineX, postY, GOAL.postRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
  }
}

function drawFloodlightGlow(ctx, time) {
  const towers = [[52, 44], [VIEW.width - 52, 44], [52, VIEW.height - 40], [VIEW.width - 52, VIEW.height - 40]];
  for (const [x, y] of towers) {
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 150);
    glow.addColorStop(0, 'rgba(255,250,214,0.5)');
    glow.addColorStop(1, 'rgba(255,250,214,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 150, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a2f45';
    ctx.fillRect(x - 17, y - 11, 34, 22);
    ctx.fillStyle = '#fff8d6';
    for (let r = 0; r < 2; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const flicker = 0.86 + Math.sin(time * 23 + c * 3 + r * 7) * 0.14;
        ctx.globalAlpha = flicker;
        ctx.beginPath();
        ctx.arc(x - 12 + c * 8, y - 5 + r * 10, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

// The ball: white with dark pentagons, growing as it rises, its shadow left on
// the grass so a lobbed shot reads as airborne at a glance.
export function drawBall(ctx, ball) {
  const lift = clamp(ball.z, 0, 130);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(ball.x + lift * 0.16, ball.y + 7, 8.5 - lift * 0.02, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  const radius = 8.6 + lift * 0.035;
  const drawY = ball.y - lift * 0.72;
  ctx.beginPath();
  ctx.arc(ball.x, drawY, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#1c1c22';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = '#1c1c22';
  for (let i = 0; i < 5; i += 1) {
    const angle = ball.spin + (i / 5) * Math.PI * 2;
    const px = ball.x + Math.cos(angle) * radius * 0.62;
    const py = drawY + Math.sin(angle) * radius * 0.62;
    ctx.beginPath();
    ctx.arc(px, py, radius * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(ball.x, drawY, radius * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

export function drawConfetti(ctx, match) {
  for (const particle of match.confetti) {
    ctx.save();
    ctx.translate(particle.x, particle.y);
    ctx.rotate(particle.rot);
    ctx.globalAlpha = clamp(particle.life, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.fillRect(-4, -2, 8, 4);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
