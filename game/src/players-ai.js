// The footballers and their brains. This file creates both squads and decides,
// for every player the human is not steering, where to run and when to pass,
// shoot, press or dive. The match executes those decisions; shaping a move
// (teammates making runs, opponents pressing and marking, keepers reading the
// shot) is the depth the game is judged on, so it lives here in the open.

import {
  BOX, FORMATION, GOAL, KEEPER_SPEED, PITCH, PLAYER_SPEED, TEAMS,
  angleTo, attackedGoalX, clamp, defendedGoalX, distance, formationPoint,
} from './config.js';
import { predictBall } from './ball-physics.js';

const SKIN_TONES = ['#f2c79b', '#e0a878', '#c07f52', '#8d5a3b', '#6e452a'];
const HAIR_STYLES = ['crop', 'mop', 'shaved', 'bun', 'mohawk'];

export function createSquad(teamIndex, attackDir) {
  const team = TEAMS[teamIndex];
  return FORMATION.map((slot, index) => {
    const home = formationPoint(slot, attackDir);
    return {
      team: teamIndex,
      index,
      role: slot.role,
      name: team.players[index].name,
      number: team.players[index].number,
      x: home.x,
      y: home.y,
      vx: 0,
      vy: 0,
      heading: attackDir > 0 ? 0 : Math.PI,
      homeX: home.x,
      homeY: home.y,
      stamina: 1,
      runPhase: index * 1.7,
      skin: SKIN_TONES[(index * 2 + teamIndex) % SKIN_TONES.length],
      hair: HAIR_STYLES[(index + teamIndex * 2) % HAIR_STYLES.length],
      hairColor: ['#241a12', '#0f0f12', '#4a2f18', '#7a5a34', '#2e2e38'][(index * 3 + teamIndex) % 5],
      thinkTimer: 0.04 * index + 0.03 * teamIndex,
      intent: { x: home.x, y: home.y, speed: 0, action: null },
      tackleCooldown: 0,
      kickCooldown: 0,
      dive: 0, // seconds left in a keeper's dive
      diveDir: 0,
      slide: 0, // seconds left in a sliding tackle
      celebrate: 0,
      stumble: 0,
    };
  });
}

export function isKeeper(player) {
  return player.role === 'GK';
}

// Where a player's formation slot sits right now: the whole shape slides toward
// the ball and squeezes up the pitch when their team has it, so attacks have
// support and defences stay compact instead of standing on painted spots.
export function shiftedAnchor(match, player) {
  const attackDir = match.attackDir[player.team];
  const slot = FORMATION[player.index];
  const base = formationPoint(slot, attackDir);
  const ballShareX = (match.ball.x - PITCH.x) / PITCH.width;
  const teamHasBall = match.ball.owner && match.ball.owner.team === player.team;
  const push = teamHasBall ? 0.1 * attackDir : -0.05 * attackDir;
  const slideX = (ballShareX - 0.5) * 0.34 * PITCH.width;
  const slideY = (match.ball.y - PITCH.centerY) * 0.22;
  return {
    x: clamp(base.x + slideX + push * PITCH.width, PITCH.x + 24, PITCH.right - 24),
    y: clamp(base.y + slideY, PITCH.y + 26, PITCH.bottom - 26),
  };
}

function nearestOpponent(match, player) {
  let best = null;
  let bestDist = Infinity;
  for (const other of match.players) {
    if (other.team === player.team) continue;
    const d = distance(player.x, player.y, other.x, other.y);
    if (d < bestDist) {
      bestDist = d;
      best = other;
    }
  }
  return { player: best, dist: bestDist };
}

function teammatesOf(match, player) {
  return match.players.filter((p) => p.team === player.team && p !== player);
}

// Rank of this player among their team by distance to the ball: 0 is closest.
// Pressing jobs go to rank 0, containing to rank 1, marking to the rest.
export function closenessRank(match, player) {
  const mine = distance(player.x, player.y, match.ball.x, match.ball.y);
  let rank = 0;
  for (const other of match.players) {
    if (other.team !== player.team || other === player || isKeeper(other)) continue;
    if (distance(other.x, other.y, match.ball.x, match.ball.y) < mine) rank += 1;
  }
  return rank;
}

// Decide one AI player's next move. Returns an intent the match carries out:
// run to (x, y) at `speed` share of full pace, and optionally act on the ball.
export function decideAiMove(match, player, dt) {
  const ball = match.ball;
  const attackDir = match.attackDir[player.team];
  const goalX = attackedGoalX(attackDir);
  const ownGoalX = defendedGoalX(attackDir);
  const difficulty = match.difficulty;
  const isOpposition = player.team === 1;
  const pace = isOpposition ? difficulty.aiSpeed : 0.97;
  const intent = { x: player.x, y: player.y, speed: 0, action: null };

  if (isKeeper(player)) return decideKeeperMove(match, player, intent, pace);

  const iHaveBall = ball.owner === player;
  const teamHasBall = ball.owner && ball.owner.team === player.team;
  const looseBall = !ball.owner;

  if (iHaveBall) {
    // Carry it toward goal, veering away from the nearest challenger, and
    // release it before the press arrives: shoot in range, pass when crowded.
    const threat = nearestOpponent(match, player);
    const distToGoal = distance(player.x, player.y, goalX, PITCH.centerY);
    const laneY = clamp(PITCH.centerY + (player.y - PITCH.centerY) * 0.45, PITCH.y + 70, PITCH.bottom - 70);
    intent.x = goalX;
    intent.y = laneY;
    intent.speed = 1.0 * pace;
    if (threat.dist < 120) {
      const away = angleTo(threat.player.x, threat.player.y, player.x, player.y);
      intent.x = player.x + Math.cos(away) * 130 + attackDir * 120;
      intent.y = clamp(player.y + Math.sin(away) * 130, PITCH.y + 40, PITCH.bottom - 40);
      intent.speed = 1.04 * pace;
    }
    player.thinkTimer -= dt;
    if (player.thinkTimer <= 0) {
      player.thinkTimer = isOpposition ? difficulty.reaction : 0.22;
      const inRange = distToGoal < 395 && Math.abs(player.y - PITCH.centerY) < 230;
      if (inRange && (threat.dist > 54 || distToGoal < 240)) {
        intent.action = 'shoot';
      } else if (!inRange && threat.dist < 58 && match.rng.chance(0.78)) {
        intent.action = 'pass';
      } else if (distToGoal > 520 && threat.dist < 96 && match.rng.chance(0.45)) {
        intent.action = 'pass';
      }
    }
    return intent;
  }

  if (teamHasBall) {
    // Support the carrier: forwards spin in behind, midfielders offer an angle,
    // defenders hold the shape. Runs ahead of the ball are what make a move.
    const anchor = shiftedAnchor(match, player);
    const carrier = ball.owner;
    if (player.role === 'FW') {
      intent.x = clamp(carrier.x + attackDir * match.rng.range(150, 230), PITCH.x + 40, PITCH.right - 40);
      intent.y = clamp(player.homeY + (carrier.y - PITCH.centerY) * -0.35, PITCH.y + 56, PITCH.bottom - 56);
      intent.speed = 0.88 * pace;
    } else if (player.role === 'MF') {
      intent.x = clamp(anchor.x + attackDir * 46, PITCH.x + 30, PITCH.right - 30);
      intent.y = anchor.y;
      intent.speed = 0.78 * pace;
    } else {
      intent.x = anchor.x;
      intent.y = anchor.y;
      intent.speed = 0.66 * pace;
    }
    // Stay onside-ish: never camp beyond the last defender for long.
    const lastDefenderX = lastDefenderLine(match, player.team);
    if ((intent.x - lastDefenderX) * attackDir > 26) intent.x = lastDefenderX + attackDir * 26;
    return intent;
  }

  if (looseBall) {
    // The closest two chase the loose ball where it will be, the rest recover
    // into shape so a lost duel does not open the whole pitch.
    const rank = closenessRank(match, player);
    const ballComingToUs = ball.lastTouchTeam === player.team;
    if (rank === 0 || (rank === 1 && ballComingToUs)) {
      const meet = predictBall(ball, 0.45);
      intent.x = clamp(meet.x, PITCH.x + 10, PITCH.right - 10);
      intent.y = clamp(meet.y, PITCH.y + 10, PITCH.bottom - 10);
      intent.speed = 1 * pace;
    } else {
      const anchor = shiftedAnchor(match, player);
      intent.x = anchor.x;
      intent.y = anchor.y;
      intent.speed = 0.72 * pace;
    }
    return intent;
  }

  // The other team has it: nearest presses the carrier, second contains the
  // lane to goal, the rest mark goal-side of their nearest opponent.
  const carrier = ball.owner;
  const rank = closenessRank(match, player);
  const pressShare = isOpposition ? difficulty.press : 0.76;
  if (rank === 0) {
    const lead = predictBall(ball, 0.22);
    intent.x = lead.x;
    intent.y = lead.y;
    intent.speed = (0.78 + 0.17 * pressShare) * pace;
    if (distance(player.x, player.y, carrier.x, carrier.y) < 32 && player.tackleCooldown <= 0) {
      intent.action = 'tackle';
    }
  } else if (rank === 1) {
    intent.x = carrier.x + (ownGoalX - carrier.x) * 0.24;
    intent.y = carrier.y + (PITCH.centerY - carrier.y) * 0.3;
    intent.speed = 0.84 * pace;
    if (distance(player.x, player.y, carrier.x, carrier.y) < 29 && player.tackleCooldown <= 0) {
      intent.action = 'tackle';
    }
  } else {
    const anchor = shiftedAnchor(match, player);
    const mark = nearestOpponent(match, player).player;
    if (mark && !isKeeper(mark) && distance(anchor.x, anchor.y, mark.x, mark.y) < 190) {
      intent.x = mark.x + (ownGoalX - mark.x) * 0.16;
      intent.y = mark.y + (PITCH.centerY - mark.y) * 0.12;
    } else {
      intent.x = anchor.x;
      intent.y = anchor.y;
    }
    intent.speed = 0.76 * pace;
  }
  return intent;
}

// The x of the deepest outfield defender the attacking team must stay behind.
function lastDefenderLine(match, attackingTeam) {
  const attackDir = match.attackDir[attackingTeam];
  let line = attackedGoalX(attackDir);
  for (const other of match.players) {
    if (other.team === attackingTeam || isKeeper(other)) continue;
    if ((other.x - line) * attackDir < 0) line = other.x;
  }
  return line;
}

// Goalkeeper brain: guard the arc between ball and goal, rush a loose ball that
// rolls into the box, and dive when a shot is struck toward either corner.
function decideKeeperMove(match, player, intent, pace) {
  const ball = match.ball;
  const attackDir = match.attackDir[player.team];
  const ownGoalX = defendedGoalX(attackDir);
  const outFromGoal = -attackDir; // toward the pitch

  if (ball.owner === player) {
    intent.x = ownGoalX + outFromGoal * 52;
    intent.y = PITCH.centerY;
    intent.speed = 0.4;
    player.thinkTimer -= 1 / 60;
    if (player.thinkTimer <= 0) intent.action = 'distribute';
    return intent;
  }

  const ballDistToGoal = Math.abs(ball.x - ownGoalX);
  const looseInBox = !ball.owner && ballDistToGoal < BOX.width + 26 && Math.abs(ball.y - PITCH.centerY) < BOX.height / 2;
  const shotIncoming = ball.shotBy && ball.shotBy.team !== player.team;

  if (shotIncoming) {
    // Read the flight: meet the ball where it crosses the keeper's line.
    const meet = predictBall(ball, 0.32);
    intent.x = ownGoalX + outFromGoal * 30;
    intent.y = clamp(meet.y, PITCH.centerY - GOAL.mouthHalf - 26, PITCH.centerY + GOAL.mouthHalf + 26);
    intent.speed = 1.08 * pace;
    if (Math.abs(ball.x - player.x) < 150) intent.action = 'dive';
    return intent;
  }

  if (looseInBox && ballSpeedSlow(ball)) {
    intent.x = clamp(ball.x, PITCH.x + 16, PITCH.right - 16);
    intent.y = ball.y;
    intent.speed = 1.05 * pace;
    return intent;
  }

  // Set position: on the line from ball to goal centre, further out the
  // closer the ball is, so the angles shrink.
  const depth = clamp(150 - ballDistToGoal * 0.14, 26, 74);
  const share = depth / Math.max(60, ballDistToGoal);
  intent.x = ownGoalX + (ball.x - ownGoalX) * share;
  intent.y = PITCH.centerY + (ball.y - PITCH.centerY) * clamp(share * 1.5, 0.08, 0.62);
  intent.y = clamp(intent.y, PITCH.centerY - GOAL.mouthHalf - 34, PITCH.centerY + GOAL.mouthHalf + 34);
  intent.speed = 0.92 * pace;
  return intent;
}

function ballSpeedSlow(ball) {
  return Math.hypot(ball.vx, ball.vy) < 330;
}

// Pick the teammate a pass should find: the one best aligned with the aim
// direction, open, and able to run onto it. Through balls aim into space.
export function choosePassTarget(match, passer, aimAngle, through) {
  const attackDir = match.attackDir[passer.team];
  let best = null;
  let bestScore = -Infinity;
  for (const mate of teammatesOf(match, passer)) {
    if (isKeeper(mate)) continue;
    const angle = angleTo(passer.x, passer.y, mate.x, mate.y);
    let turn = Math.abs(((angle - aimAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    const dist = distance(passer.x, passer.y, mate.x, mate.y);
    const openness = nearestOpponent(match, mate).dist;
    const forward = (mate.x - passer.x) * attackDir;
    let score = -turn * 260 - Math.abs(dist - 210) * 0.32 + Math.min(openness, 130) * 0.55 + forward * 0.22;
    if (through) score += forward * 0.5;
    if (dist < 52) score -= 90;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}
