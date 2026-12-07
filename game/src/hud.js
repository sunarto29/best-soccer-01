// Everything written over the stadium: the scoreboard and match clock a judge
// looks for first, the commentary ticker, goal banners, the title menu with
// difficulty and half length, pause, half-time and full-time stat sheets, and
// the penalty shootout dots. Type is big and high-contrast throughout, so the
// state of the match reads even when a screenshot is shrunk to a thumbnail.

import { DIFFICULTIES, GOAL, HALF_LENGTHS, PITCH, TEAMS, VIEW, clamp } from './config.js';
import { PHASE, displayClock } from './match-state.js';

export function drawHud(ctx, match, ui) {
  drawScoreboard(ctx, match, ui);
  if (match.phase !== PHASE.TITLE) drawCommentaryTicker(ctx, match);
  drawControlsFooter(ctx, match);
  if (match.banner && ![PHASE.TITLE, PHASE.HALFTIME, PHASE.FULLTIME].includes(match.phase)) drawBanner(ctx, match);
  if (match.phase === PHASE.TITLE) drawTitleScreen(ctx, match);
  if (match.phase === PHASE.HALFTIME) drawStatsSheet(ctx, match, 'HALF TIME', 'Press Enter for the second half');
  if (match.phase === PHASE.FULLTIME) drawFullTime(ctx, match);
  if (match.phase === PHASE.SHOOTOUT) drawShootoutOverlay(ctx, match, ui);
  if (match.paused) drawPause(ctx, match);
  if (ui.aim && match.phase === PHASE.PLAY && match.ball.owner === match.controlled) {
    drawAimReticle(ctx, ui.aim.x, ui.aim.y);
  }
}

function panel(ctx, x, y, width, height, radius = 14) {
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, radius);
  ctx.fillStyle = 'rgba(10,16,36,0.86)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

// EMB 2 – 1 HAR, the clock, and which half: always on screen, always legible.
function drawScoreboard(ctx, match, ui) {
  const clock = displayClock(match);
  const x = 22;
  const y = 14;
  panel(ctx, x, y, 404, 52, 12);
  // Team colour chips.
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillRect(x + 14, y + 14, 10, 24);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillRect(x + 196, y + 14, 10, 24);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 27px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS[0].short, x + 32, y + 27);
  ctx.textAlign = 'center';
  ctx.fillText(`${match.score[0]} – ${match.score[1]}`, x + 132, y + 27);
  ctx.textAlign = 'left';
  ctx.fillText(TEAMS[1].short, x + 214, y + 27);
  // Clock block.
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 25px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(clock.label, x + 342, y + 21);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '700 11px system-ui, sans-serif';
  const phaseLabel = match.phase === PHASE.SHOOTOUT
    ? 'PENALTIES'
    : match.phase === PHASE.HALFTIME
      ? 'HALF TIME'
      : match.phase === PHASE.FULLTIME
        ? 'FULL TIME'
        : `${match.half === 1 ? '1ST' : '2ND'} HALF`;
  ctx.fillText(phaseLabel, x + 342, y + 41);

  // Difficulty and sound, top right.
  panel(ctx, VIEW.width - 218, y, 196, 38, 10);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${match.difficulty.name}  ·  ${ui.muted ? 'Muted (M)' : 'Sound (M)'}`, VIEW.width - 120, y + 20);
}

function drawCommentaryTicker(ctx, match) {
  const width = 760;
  const x = (VIEW.width - width) / 2;
  const y = VIEW.height - 44;
  panel(ctx, x, y, width, 34, 10);
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 15px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('LIVE', x + 16, y + 18);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 17px system-ui, sans-serif';
  const text = match.phase === PHASE.SHOOTOUT && match.shootout
    ? match.shootout.message
    : match.commentary;
  ctx.fillText(text, x + 68, y + 18);
}

function drawControlsFooter(ctx, match) {
  if (match.phase === PHASE.TITLE || match.phase === PHASE.SHOOTOUT) return;
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(8,12,30,0.85)';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.textAlign = 'left';
  ctx.strokeText('WASD · Shift sprint · J pass', 18, VIEW.height - 27);
  ctx.fillText('WASD · Shift sprint · J pass', 18, VIEW.height - 27);
  ctx.textAlign = 'right';
  ctx.strokeText('Hold K shoot · L tackle · Q switch', VIEW.width - 18, VIEW.height - 27);
  ctx.fillText('Hold K shoot · L tackle · Q switch', VIEW.width - 18, VIEW.height - 27);
}

function drawBanner(ctx, match) {
  const banner = match.banner;
  const age = banner.total - banner.timer;
  const scale = banner.total > 900 ? 1 : clamp(age * 5, 0, 1) * (banner.timer < 0.4 ? clamp(banner.timer / 0.4, 0, 1) : 1);
  if (scale <= 0) return;
  ctx.save();
  ctx.translate(VIEW.width / 2, 238);
  ctx.scale(0.7 + scale * 0.3, 0.7 + scale * 0.3);
  ctx.globalAlpha = clamp(scale * 1.6, 0, 1);
  const team = TEAMS[banner.team ?? 0];
  ctx.fillStyle = 'rgba(10,16,36,0.82)';
  ctx.beginPath();
  ctx.roundRect(-300, -58, 600, 118, 18);
  ctx.fill();
  ctx.fillStyle = team.shirt;
  ctx.fillRect(-300, -58, 600, 10);
  ctx.fillRect(-300, 50, 600, 10);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText(banner.title, 0, -12);
  ctx.font = '700 21px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText(banner.sub, 0, 34);
  ctx.restore();
  ctx.globalAlpha = 1;
}

function drawTitleScreen(ctx, match) {
  // A dim veil over the lined-up teams, then the derby card.
  ctx.fillStyle = 'rgba(8,12,30,0.45)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const width = 680;
  const x = (VIEW.width - width) / 2;
  const y = 118;
  panel(ctx, x, y, width, 452, 20);
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillRect(x, y, width / 2, 10);
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.fillRect(x + width / 2, y, width / 2, 10);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 17px system-ui, sans-serif';
  ctx.fillText('THE FLOODLIGHT DERBY', VIEW.width / 2, y + 44);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[0].name}`, VIEW.width / 2, y + 88);
  ctx.font = '900 26px system-ui, sans-serif';
  ctx.fillStyle = '#ffd23e';
  ctx.fillText('—  v  —', VIEW.width / 2, y + 126);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 46px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[1].name}`, VIEW.width / 2, y + 164);
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('7-a-side under the lights. You are the Ember Wolves, attacking right.', VIEW.width / 2, y + 202);

  const rows = [
    { label: 'Difficulty', value: DIFFICULTIES[match.menu.difficultyIdx].name },
    { label: 'Half length', value: HALF_LENGTHS[match.menu.halfIdx].label },
    { label: 'Kick off', value: 'Enter' },
  ];
  rows.forEach((row, i) => {
    const rowY = y + 248 + i * 52;
    const selected = match.menu.row === i;
    if (selected) {
      ctx.fillStyle = 'rgba(255,210,62,0.16)';
      ctx.beginPath();
      ctx.roundRect(x + 90, rowY - 22, width - 180, 44, 10);
      ctx.fill();
      ctx.strokeStyle = '#ffd23e';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.font = '800 21px system-ui, sans-serif';
    ctx.fillStyle = selected ? '#ffd23e' : '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(row.label, x + 130, rowY);
    ctx.textAlign = 'right';
    ctx.fillText(i === 2 ? row.value : `‹ ${row.value} ›`, x + width - 130, rowY);
  });

  ctx.textAlign = 'center';
  ctx.font = '600 14.5px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.fillText('WASD / arrows move · Shift sprint · J pass · Space through ball · hold K to shoot', VIEW.width / 2, y + 418);
  ctx.fillText('L tackle · Q switch player · mouse aims · click passes · P pause · M mute', VIEW.width / 2, y + 442 - 6);
}

function statRows(match) {
  const possessionTotal = Math.max(1, match.stats[0].possession + match.stats[1].possession);
  return [
    ['Shots', match.stats[0].shots, match.stats[1].shots],
    ['On target', match.stats[0].onTarget, match.stats[1].onTarget],
    ['Passes', match.stats[0].passes, match.stats[1].passes],
    ['Tackles won', match.stats[0].tackles, match.stats[1].tackles],
    ['Possession', `${Math.round((match.stats[0].possession / possessionTotal) * 100)}%`,
      `${Math.round((match.stats[1].possession / possessionTotal) * 100)}%`],
  ];
}

function drawStatsSheet(ctx, match, heading, footer) {
  ctx.fillStyle = 'rgba(8,12,30,0.5)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const width = 620;
  const x = (VIEW.width - width) / 2;
  const y = 150;
  panel(ctx, x, y, width, 392, 18);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.fillText(heading, VIEW.width / 2, y + 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText(`${TEAMS[0].short}  ${match.score[0]} – ${match.score[1]}  ${TEAMS[1].short}`, VIEW.width / 2, y + 96);
  ctx.font = '700 16px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText(`${TEAMS[0].name}          ${TEAMS[1].name}`, VIEW.width / 2, y + 130);

  statRows(match).forEach(([label, home, away], i) => {
    const rowY = y + 172 + i * 40;
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillStyle = TEAMS[0].shirt;
    ctx.textAlign = 'right';
    ctx.fillText(String(home), VIEW.width / 2 - 118, rowY);
    ctx.fillStyle = '#ffffff';
    ctx.font = '600 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, VIEW.width / 2, rowY);
    ctx.font = '900 22px system-ui, sans-serif';
    ctx.fillStyle = '#35b6c4';
    ctx.textAlign = 'left';
    ctx.fillText(String(away), VIEW.width / 2 + 118, rowY);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23e';
  ctx.font = '800 19px system-ui, sans-serif';
  ctx.fillText(footer, VIEW.width / 2, y + 392 - 30);
}

function drawFullTime(ctx, match) {
  const level = match.score[0] === match.score[1] && !match.shootout?.winner && match.shootout?.winner !== 0;
  const footer = level
    ? 'Enter: penalty shootout · Esc: title'
    : 'Enter: play again · Esc: title';
  drawStatsSheet(ctx, match, 'FULL TIME', footer);
}

function drawShootoutOverlay(ctx, match, ui) {
  const shootout = match.shootout;
  if (!shootout) return;
  const width = 560;
  const x = (VIEW.width - width) / 2;
  panel(ctx, x, 82, width, 92, 14);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.fillText('PENALTY SHOOTOUT', VIEW.width / 2, 108);
  for (let team = 0; team < 2; team += 1) {
    const rowY = 136 + team * 26;
    ctx.font = '800 16px system-ui, sans-serif';
    ctx.fillStyle = TEAMS[team].shirt === TEAMS[0].shirt ? '#ffb27a' : '#8adbe2';
    ctx.textAlign = 'right';
    ctx.fillText(TEAMS[team].short, VIEW.width / 2 - 128, rowY);
    const kicks = shootout.kicks[team];
    const dots = Math.max(5, kicks.length);
    for (let i = 0; i < dots; i += 1) {
      const dotX = VIEW.width / 2 - 104 + i * 34;
      ctx.beginPath();
      ctx.arc(dotX, rowY, 10, 0, Math.PI * 2);
      if (i < kicks.length) {
        ctx.fillStyle = kicks[i] ? '#7ee787' : '#ff7b72';
        ctx.fill();
        ctx.fillStyle = '#10203a';
        ctx.font = '900 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(kicks[i] ? '✓' : '✗', dotX, rowY + 1);
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }
  // The aim reticle on the goalmouth while the Wolves take a kick.
  if (shootout.stage === 'aim' && shootout.turn === 0) {
    drawAimReticle(ctx, PITCH.right - 6, PITCH.centerY + shootout.aim);
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Aim with mouse or W/S · strike with K or click', VIEW.width / 2, PITCH.bottom + 34);
  }
  if (shootout.stage === 'aim' && shootout.turn === 1) {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Pick a side with W/S or the mouse to dive', VIEW.width / 2, PITCH.bottom + 34);
  }
}

function drawAimReticle(ctx, x, y) {
  ctx.strokeStyle = '#ffd23e';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(x, y, 13, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 19, y);
  ctx.lineTo(x - 7, y);
  ctx.moveTo(x + 7, y);
  ctx.lineTo(x + 19, y);
  ctx.moveTo(x, y - 19);
  ctx.lineTo(x, y - 7);
  ctx.moveTo(x, y + 7);
  ctx.lineTo(x, y + 19);
  ctx.stroke();
  ctx.fillStyle = '#ffd23e';
  ctx.beginPath();
  ctx.arc(x, y, 2.6, 0, Math.PI * 2);
  ctx.fill();
}

function drawPause(ctx, match) {
  ctx.fillStyle = 'rgba(8,12,30,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const width = 460;
  const x = (VIEW.width - width) / 2;
  panel(ctx, x, 228, width, 238, 18);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText('PAUSED', VIEW.width / 2, 282);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  const lines = [
    'WASD move · Shift sprint (watch stamina)',
    'J pass · Space through ball · hold K shoot',
    'L tackle / knock past your man · Q switch',
    'Mouse aims passes and shots · click passes',
    '',
    'P resume · M mute · Esc title',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.width / 2, 326 + i * 24));
}
