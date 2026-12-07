// The match itself: clock, score, possession, goals, throw-ins, corners, goal
// kicks, free kicks, halves, full time and a penalty shootout when it ends level.
// It steps the ball and the players, executes every pass, shot and tackle the
// human or the AI asks for, and keeps the commentary and crowd mood the stadium
// art reacts to. No DOM here: the whole match runs headlessly under Node.

import {
  BOX, DIFFICULTIES, GOAL, HALF_LENGTHS, KEEPER_SPEED, PITCH, PLAYER_SPEED,
  SPRINT_SPEED, TEAMS, angleTo, attackedGoalX, clamp, defendedGoalX, distance,
} from './config.js';
import { ballSpeed, createBall, glueBallToOwner, kickBall, placeBall, predictBall, stepLooseBall } from './ball-physics.js';
import { choosePassTarget, createSquad, decideAiMove, isKeeper, shiftedAnchor } from './players-ai.js';
import { makeRng } from './random.js';

export const PHASE = {
  TITLE: 'title',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  RESTART: 'restart',
  HALFTIME: 'halftime',
  FULLTIME: 'fulltime',
  SHOOTOUT: 'shootout',
};

const GOAL_LINES = [
  'It ripples the net! The away end is bouncing!',
  'Buried in the corner! No keeper on earth reaches that!',
  'The floodlights shake as the crowd erupts!',
  'Clinical! That is how you finish a move!',
];
const SAVE_LINES = [
  'What a stop! The keeper flings himself across!',
  'Denied! Fingertips on it, and the crowd gasps!',
  'The keeper reads it all the way!',
];
const PASS_LINES = [
  'Threaded through the lines!',
  'Lovely one-touch football.',
  'They are stroking it around now.',
  'A pass with a postcode on it.',
];

export function createMatch(options = {}) {
  const match = {
    rng: makeRng(options.seed ?? 7),
    phase: PHASE.TITLE,
    paused: false,
    autoplay: false,
    time: 0,
    half: 1,
    clock: 0,
    menu: { difficultyIdx: options.difficultyIdx ?? 1, halfIdx: options.halfIdx ?? 1, row: 0 },
    difficulty: DIFFICULTIES[options.difficultyIdx ?? 1],
    halfLength: HALF_LENGTHS[options.halfIdx ?? 1].seconds,
    attackDir: [1, -1], // Ember Wolves attack right in the first half
    score: [0, 0],
    stats: [freshStats(), freshStats()],
    ball: createBall(),
    players: [],
    controlled: null,
    switchLock: 0,
    pendingSwitch: null,
    charge: { active: false, power: 0 },
    phaseTimer: 0,
    kickoffTeam: 0,
    restart: null,
    banner: null,
    commentary: 'Welcome to the Floodlight Derby.',
    commentaryTimer: 0,
    crowdExcitement: 0.25,
    confetti: [],
    events: [],
    passTarget: null,
    lastScorer: null,
    shootout: null,
    pendingEnd: false,
  };
  match.players = [...createSquad(0, 1), ...createSquad(1, -1)];
  match.controlled = match.players[4];
  return match;
}

function freshStats() {
  return { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 };
}

export function applyMenu(match) {
  match.difficulty = DIFFICULTIES[match.menu.difficultyIdx];
  match.halfLength = HALF_LENGTHS[match.menu.halfIdx].seconds;
}

export function startMatch(match) {
  applyMenu(match);
  match.score = [0, 0];
  match.stats = [freshStats(), freshStats()];
  match.half = 1;
  match.clock = 0;
  match.attackDir = [1, -1];
  match.shootout = null;
  match.lastScorer = null;
  for (const player of match.players) player.stamina = 1;
  setCommentary(match, `${TEAMS[0].name} against ${TEAMS[1].name} under the lights.`);
  setupKickoff(match, 0, true);
}

export function backToTitle(match) {
  match.phase = PHASE.TITLE;
  match.banner = null;
  match.shootout = null;
  match.score = [0, 0];
  match.clock = 0;
  match.half = 1;
  match.attackDir = [1, -1];
  resetPositions(match, 0);
  placeBall(match.ball, PITCH.centerX, PITCH.centerY);
  setCommentary(match, 'Welcome to the Floodlight Derby.');
}

// The match clock as the scoreboard shows it: real seconds stretched over a
// 45-minute half, so 63:24 means the 64th minute.
export function displayClock(match) {
  const scaled = (match.half - 1) * 45 * 60 + (match.clock / match.halfLength) * 45 * 60;
  const total = Math.min(scaled, match.half * 45 * 60);
  return {
    minute: Math.floor(total / 60),
    second: Math.floor(total % 60),
    label: `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(Math.floor(total % 60)).padStart(2, '0')}`,
  };
}

function setCommentary(match, text) {
  match.commentary = text;
  match.commentaryTimer = 4.5;
}

function showBanner(match, title, sub, team, seconds = 2.6) {
  match.banner = { title, sub, team, timer: seconds, total: seconds };
}

function emit(match, event) {
  match.events.push(event);
}

export function drainEvents(match) {
  const events = match.events;
  match.events = [];
  return events;
}

// ---- positions and set pieces ---------------------------------------------

export function resetPositions(match, kickoffTeam) {
  for (const player of match.players) {
    const anchor = shiftedAnchorAt(match, player, PITCH.centerX, PITCH.centerY);
    player.x = anchor.x;
    player.y = anchor.y;
    player.vx = 0;
    player.vy = 0;
    player.heading = match.attackDir[player.team] > 0 ? 0 : Math.PI;
    player.dive = 0;
    player.slide = 0;
    player.celebrate = 0;
    player.tackleCooldown = 0;
    player.kickCooldown = 0;
  }
  // The kicking-off forwards stand over the ball at the centre spot.
  const forwards = match.players.filter((p) => p.team === kickoffTeam && p.role === 'FW');
  if (forwards[0]) { forwards[0].x = PITCH.centerX - match.attackDir[kickoffTeam] * 14; forwards[0].y = PITCH.centerY - 8; }
  if (forwards[1]) { forwards[1].x = PITCH.centerX - match.attackDir[kickoffTeam] * 34; forwards[1].y = PITCH.centerY + 30; }
  placeBall(match.ball, PITCH.centerX, PITCH.centerY);
  match.ball.lastTouchTeam = kickoffTeam;
  match.passTarget = null;
  match.pendingSwitch = null;
  match.charge.active = false;
  match.charge.power = 0;
}

// Formation anchor as if the ball were at a given spot (used before kickoff,
// when the ball has not been placed yet).
function shiftedAnchorAt(match, player, ballX, ballY) {
  const savedX = match.ball.x;
  const savedY = match.ball.y;
  match.ball.x = ballX;
  match.ball.y = ballY;
  const anchor = shiftedAnchor(match, player);
  match.ball.x = savedX;
  match.ball.y = savedY;
  return anchor;
}

function setupKickoff(match, team, opening = false) {
  match.kickoffTeam = team;
  resetPositions(match, team);
  match.phase = PHASE.KICKOFF;
  match.phaseTimer = opening ? 1.6 : 1.25;
  if (opening) showBanner(match, 'KICK OFF', `${TEAMS[0].name} v ${TEAMS[1].name}`, 0, 1.6);
  emit(match, 'whistle');
}

function executeKickoff(match) {
  const forwards = match.players.filter((p) => p.team === match.kickoffTeam && p.role === 'FW');
  const taker = forwards[0];
  const midfield = match.players.filter((p) => p.team === match.kickoffTeam && p.role === 'MF');
  const receiver = midfield[0] || forwards[1];
  if (taker && receiver) {
    match.ball.owner = taker;
    match.ball.lastTouchPlayer = taker;
    passToPlayer(match, taker, receiver, false);
  }
  match.phase = PHASE.PLAY;
  setCommentary(match, `${TEAMS[match.kickoffTeam].name} get us under way.`);
}

function setupRestart(match, kind, team, x, y, label) {
  match.phase = PHASE.RESTART;
  match.phaseTimer = 1.15;
  placeBall(match.ball, clamp(x, PITCH.x + 8, PITCH.right - 8), clamp(y, PITCH.y + 8, PITCH.bottom - 8));
  match.ball.lastTouchTeam = team;
  let taker = null;
  let best = Infinity;
  for (const player of match.players) {
    if (player.team !== team) continue;
    if (kind === 'goalkick' && !isKeeper(player)) continue;
    if (kind !== 'goalkick' && isKeeper(player)) continue;
    const d = distance(player.x, player.y, match.ball.x, match.ball.y);
    if (d < best) { best = d; taker = player; }
  }
  match.restart = { kind, team, taker, label };
  match.passTarget = null;
  setCommentary(match, label);
}

function executeRestart(match, aimAngle = null) {
  const { kind, team, taker } = match.restart;
  const attackDir = match.attackDir[team];
  match.ball.owner = taker;
  match.ball.lastTouchPlayer = taker;
  if (kind === 'corner') {
    const spotX = attackedGoalX(attackDir) - attackDir * BOX.penaltySpot;
    const spotY = PITCH.centerY + match.rng.wobble(46);
    const angle = angleTo(match.ball.x, match.ball.y, spotX, spotY);
    kickBall(match.ball, angle, 540, 330, match.rng.wobble(40));
    taker.kickCooldown = 0.4;
    setCommentary(match, 'Swung into the mixer!');
    emit(match, 'kick');
  } else if (kind === 'goalkick') {
    distributeFromKeeper(match, taker);
  } else if (kind === 'freekick' && distance(taker.x, taker.y, attackedGoalX(attackDir), PITCH.centerY) < 300) {
    shootAtGoal(match, taker, 0.72);
  } else {
    const angle = aimAngle ?? angleTo(taker.x, taker.y, taker.x + attackDir * 200, PITCH.centerY);
    executePass(match, taker, angle, kind === 'throwin');
    if (kind === 'throwin') match.ball.vz = 130;
  }
  match.restart = null;
  match.phase = PHASE.PLAY;
}

// ---- ball actions ----------------------------------------------------------

function passToPlayer(match, passer, receiver, through) {
  const attackDir = match.attackDir[passer.team];
  const lead = through ? 78 : 26;
  const targetX = receiver.x + receiver.vx * 0.35 + attackDir * lead;
  const targetY = receiver.y + receiver.vy * 0.35;
  const dist = distance(match.ball.x, match.ball.y, targetX, targetY);
  const speed = clamp(dist * 1.85, 310, 660);
  kickBall(match.ball, angleTo(match.ball.x, match.ball.y, targetX, targetY), speed, through ? 46 : 0);
  match.ball.lastTouchTeam = passer.team;
  match.ball.lastTouchPlayer = passer;
  match.ball.shotBy = null;
  match.passTarget = receiver;
  passer.kickCooldown = 0.38;
  match.stats[passer.team].passes += 1;
  emit(match, 'softKick');
  if (passer.team === 0 && match.rng.chance(0.16)) setCommentary(match, match.rng.pick(PASS_LINES));
}

export function executePass(match, passer, aimAngle, through = false) {
  const receiver = choosePassTarget(match, passer, aimAngle, through);
  if (!receiver) return;
  passToPlayer(match, passer, receiver, through);
  if (passer.team === 0 && !match.autoplay) match.pendingSwitch = receiver;
}

export function shootAtGoal(match, shooter, power, aimY = null) {
  const attackDir = match.attackDir[shooter.team];
  const goalX = attackedGoalX(attackDir);
  const keeper = match.players.find((p) => p.team !== shooter.team && isKeeper(p));
  // Aim for the corner away from the keeper unless the human pointed elsewhere.
  const corner = keeper && keeper.y > PITCH.centerY ? PITCH.centerY - GOAL.mouthHalf + 13 : PITCH.centerY + GOAL.mouthHalf - 13;
  const targetY = aimY ?? corner + match.rng.wobble(10);
  let angle = angleTo(match.ball.x, match.ball.y, goalX, targetY);
  const error = shooter.team === 1 ? match.difficulty.shotError : 0.035;
  angle += match.rng.wobble(error * (0.5 + power));
  const speed = 545 + power * 575;
  const lift = power * power * 315 + match.rng.range(0, 26);
  kickBall(match.ball, angle, speed, lift, match.rng.wobble(70));
  match.ball.lastTouchTeam = shooter.team;
  match.ball.lastTouchPlayer = shooter;
  match.ball.shotBy = shooter;
  match.ball.shotCounted = false;
  match.passTarget = null;
  shooter.kickCooldown = 0.45;
  match.stats[shooter.team].shots += 1;
  match.crowdExcitement = Math.min(1, match.crowdExcitement + 0.45);
  emit(match, 'kick');
  setCommentary(match, `${shooter.name.split(' ')[0]} lets fly!`);
}

function distributeFromKeeper(match, keeper) {
  const mates = match.players.filter((p) => p.team === keeper.team && !isKeeper(p));
  const target = mates.reduce((best, mate) => {
    const score = (mate.x - keeper.x) * match.attackDir[keeper.team] + match.rng.range(0, 120);
    return !best || score > best.score ? { mate, score } : best;
  }, null).mate;
  const dist = distance(match.ball.x, match.ball.y, target.x, target.y);
  kickBall(match.ball, angleTo(match.ball.x, match.ball.y, target.x, target.y), clamp(dist * 1.25, 430, 720), 335);
  match.ball.lastTouchTeam = keeper.team;
  match.ball.lastTouchPlayer = keeper;
  match.ball.shotBy = null;
  match.passTarget = target;
  keeper.kickCooldown = 0.5;
  emit(match, 'kick');
  setCommentary(match, `${keeper.name.split(' ')[0]} launches it long.`);
}

export function executeTackle(match, tackler) {
  const carrier = match.ball.owner;
  tackler.slide = 0.34;
  tackler.tackleCooldown = 0.95;
  tackler.stamina = Math.max(0, tackler.stamina - 0.05);
  const targetX = carrier ? carrier.x : match.ball.x;
  const targetY = carrier ? carrier.y : match.ball.y;
  const angle = angleTo(tackler.x, tackler.y, targetX, targetY);
  tackler.heading = angle;
  tackler.vx += Math.cos(angle) * 265;
  tackler.vy += Math.sin(angle) * 265;
  emit(match, 'tackle');
  if (!carrier || carrier.team === tackler.team) return;
  const reach = distance(tackler.x, tackler.y, carrier.x, carrier.y);
  if (reach > 46) return;
  const facing = Math.abs(((angle - carrier.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
  const fromBehind = facing < 0.7;
  const foulChance = fromBehind ? 0.3 : 0.13;
  const winChance = clamp(0.64 - reach / 150 + (tackler.stamina - 0.5) * 0.12, 0.24, 0.78);
  if (match.rng.chance(foulChance)) {
    carrier.stumble = 0.7;
    emit(match, 'whistle');
    setupRestart(match, 'freekick', carrier.team, carrier.x, carrier.y,
      `Free kick. ${tackler.name.split(' ')[0]} mistimes the challenge.`);
    return;
  }
  if (match.rng.chance(winChance)) {
    match.stats[tackler.team].tackles += 1;
    carrier.stumble = 0.45;
    if (match.rng.chance(0.6)) {
      match.ball.owner = tackler;
      match.ball.lastTouchTeam = tackler.team;
      match.ball.lastTouchPlayer = tackler;
      match.ball.shotBy = null;
      if (tackler.team === 0 && !match.autoplay) match.controlled = tackler;
      setCommentary(match, `${tackler.name.split(' ')[0]} wins it cleanly!`);
    } else {
      const knock = angleTo(carrier.x, carrier.y, tackler.x, tackler.y);
      kickBall(match.ball, knock, 190, 0);
      match.ball.lastTouchTeam = tackler.team;
      match.ball.lastTouchPlayer = tackler;
      setCommentary(match, 'Poked away! Loose ball!');
    }
  } else {
    setCommentary(match, `${carrier.name.split(' ')[0]} rides the challenge!`);
  }
}

// ---- goals, halves, full time ----------------------------------------------

function onGoal(match, side) {
  const scoringTeam = match.attackDir[0] > 0 ? (side === 1 ? 0 : 1) : (side === 1 ? 1 : 0);
  match.score[scoringTeam] += 1;
  const scorer = match.ball.shotBy && match.ball.shotBy.team === scoringTeam
    ? match.ball.shotBy
    : match.ball.lastTouchPlayer;
  if (match.ball.shotBy && !match.ball.shotCounted) {
    match.stats[scoringTeam].onTarget += 1;
    match.ball.shotCounted = true;
  }
  match.lastScorer = scorer;
  match.phase = PHASE.GOAL;
  match.phaseTimer = 2.9;
  match.crowdExcitement = 1;
  if (scorer) scorer.celebrate = 2.9;
  for (const player of match.players) {
    if (player.team === scoringTeam && !isKeeper(player) && player !== scorer) player.celebrate = 2.2;
  }
  spawnConfetti(match, scoringTeam);
  showBanner(match, 'GOAL!', scorer ? `${scorer.name}  ·  ${TEAMS[0].short} ${match.score[0]} – ${match.score[1]} ${TEAMS[1].short}` : '', scoringTeam, 2.9);
  setCommentary(match, match.rng.pick(GOAL_LINES));
  emit(match, scoringTeam === 0 ? 'cheer' : 'groan');
  emit(match, 'whistle');
  match.charge.active = false;
}

function spawnConfetti(match, team) {
  const colors = [TEAMS[team].shirt, '#ffffff', '#ffd23e', TEAMS[team].shirtTrim];
  for (let i = 0; i < 150; i += 1) {
    match.confetti.push({
      x: match.rng.range(PITCH.x, PITCH.right),
      y: match.rng.range(-30, 90),
      vx: match.rng.wobble(46),
      vy: match.rng.range(46, 128),
      rot: match.rng.range(0, Math.PI * 2),
      vr: match.rng.wobble(7),
      color: colors[i % colors.length],
      life: match.rng.range(2.2, 3.6),
    });
  }
}

function endHalf(match) {
  emit(match, 'whistle2');
  if (match.half === 1) {
    match.phase = PHASE.HALFTIME;
    showBanner(match, 'HALF TIME', `${TEAMS[0].name} ${match.score[0]} – ${match.score[1]} ${TEAMS[1].name}`, 0, 999);
    setCommentary(match, 'The teams head in for oranges and a rethink.');
  } else {
    match.phase = PHASE.FULLTIME;
    const result = match.score[0] === match.score[1]
      ? 'Level at the whistle. Penalties will settle the derby.'
      : `${TEAMS[match.score[0] > match.score[1] ? 0 : 1].name} take the derby!`;
    showBanner(match, 'FULL TIME', `${TEAMS[0].name} ${match.score[0]} – ${match.score[1]} ${TEAMS[1].name}`, 0, 999);
    setCommentary(match, result);
    emit(match, 'whistle3');
    if (match.score[0] > match.score[1]) spawnConfetti(match, 0);
  }
  match.charge.active = false;
}

export function advanceFromHalftime(match) {
  match.half = 2;
  match.clock = 0;
  match.attackDir = [-1, 1];
  match.banner = null;
  for (const player of match.players) player.stamina = Math.min(1, player.stamina + 0.35);
  setupKickoff(match, 1);
  setCommentary(match, 'Second half. The Wolves now attack the far end.');
}

// ---- penalty shootout --------------------------------------------------------

export function startShootout(match) {
  match.phase = PHASE.SHOOTOUT;
  match.banner = null;
  match.shootout = {
    round: 0,
    turn: 0,
    kicks: [[], []],
    stage: 'aim',
    timer: 0,
    aim: 0,
    keeperDiveY: PITCH.centerY,
    message: 'Penalties. Aim with the mouse or W/S, strike with K or click.',
    winner: null,
  };
  setupPenalty(match);
}

function setupPenalty(match) {
  const spotX = PITCH.right - BOX.penaltySpot;
  placeBall(match.ball, spotX, PITCH.centerY);
  const shooterTeam = match.shootout.turn;
  const shooter = match.players.filter((p) => p.team === shooterTeam && !isKeeper(p))[match.shootout.round % 6];
  const keeper = match.players.find((p) => p.team !== shooterTeam && isKeeper(p));
  for (const player of match.players) {
    if (player === shooter) { player.x = spotX - 42; player.y = PITCH.centerY + 6; player.heading = 0; }
    else if (player === keeper) { player.x = PITCH.right - 14; player.y = PITCH.centerY; player.heading = Math.PI; }
    else {
      player.x = PITCH.centerX - 30 + (player.index % 3) * 26;
      player.y = PITCH.centerY - 150 + player.index * 44 + player.team * 18;
      player.heading = 0;
    }
    player.vx = 0;
    player.vy = 0;
    player.dive = 0;
    player.celebrate = 0;
  }
  match.shootout.shooter = shooter;
  match.shootout.keeper = keeper;
  match.shootout.stage = 'aim';
  match.shootout.aim = 0;
  match.shootout.message = `${shooter.name} steps up for ${TEAMS[shooterTeam].name}.`;
}

function strikePenalty(match, aimOffset, keeperDiveOffset) {
  const shootout = match.shootout;
  const targetY = PITCH.centerY + aimOffset;
  const angle = angleTo(match.ball.x, match.ball.y, PITCH.right, targetY);
  kickBall(match.ball, angle, 800, Math.abs(aimOffset) > 44 ? 120 : 40);
  match.ball.shotBy = shootout.shooter;
  match.ball.lastTouchTeam = shootout.turn;
  shootout.keeperDiveY = PITCH.centerY + keeperDiveOffset;
  shootout.keeper.dive = 0.6;
  shootout.keeper.diveDir = Math.sign(keeperDiveOffset) || 1;
  shootout.stage = 'flight';
  shootout.timer = 0;
  emit(match, 'kick');
}

function resolvePenalty(match, scored, text) {
  const shootout = match.shootout;
  shootout.kicks[shootout.turn].push(scored);
  shootout.stage = 'result';
  shootout.timer = 1.7;
  shootout.message = text;
  match.crowdExcitement = scored ? 0.95 : 0.6;
  emit(match, scored ? 'cheer' : 'groan');
  if (scored) shootout.shooter.celebrate = 1.6;
  const goals = [0, 1].map((t) => shootout.kicks[t].filter(Boolean).length);
  const taken = [0, 1].map((t) => shootout.kicks[t].length);
  if (taken[0] >= 5 && taken[1] >= 5 && taken[0] === taken[1] && goals[0] !== goals[1]) {
    shootout.winner = goals[0] > goals[1] ? 0 : 1;
  } else if (taken[0] < 5 || taken[1] < 5) {
    const remaining = [5 - taken[0], 5 - taken[1]];
    if (goals[0] > goals[1] + remaining[1]) shootout.winner = 0;
    if (goals[1] > goals[0] + remaining[0]) shootout.winner = 1;
  }
}

function stepShootout(match, dt, control) {
  const shootout = match.shootout;
  if (shootout.stage === 'aim') {
    if (shootout.turn === 0 && !match.autoplay) {
      if (control.hasAim) shootout.aim = clamp(control.aimY - PITCH.centerY, -72, 72);
      else shootout.aim = clamp(shootout.aim + control.moveY * 150 * dt, -72, 72);
      if (control.shootReleased || control.pass) {
        const zones = [-46, -18, 0, 18, 46];
        const read = match.rng.chance(0.2 + match.difficulty.press * 0.2);
        const dive = read
          ? zones.reduce((best, z) => (Math.abs(z - shootout.aim) < Math.abs(best - shootout.aim) ? z : best), 0)
          : match.rng.pick(zones);
        strikePenalty(match, shootout.aim + match.rng.wobble(4), dive);
      }
    } else {
      shootout.timer += dt;
      if (shootout.timer > 1.1) {
        shootout.timer = 0;
        const aim = match.rng.pick([-52, -42, 42, 52]) + match.rng.wobble(7);
        let dive = 0;
        if (!match.autoplay) {
          if (control.moveY < -0.3 || (control.hasAim && control.aimY < PITCH.centerY - 24)) dive = -44;
          else if (control.moveY > 0.3 || (control.hasAim && control.aimY > PITCH.centerY + 24)) dive = 44;
        } else {
          dive = match.rng.pick([-44, 0, 44]);
        }
        strikePenalty(match, aim, dive);
      }
    }
    return;
  }
  if (shootout.stage === 'flight') {
    shootout.timer += dt;
    const keeper = shootout.keeper;
    keeper.y += clamp(shootout.keeperDiveY - keeper.y, -395 * dt, 395 * dt);
    const events = stepLooseBall(match.ball, dt);
    const nearKeeper = Math.abs(match.ball.x - keeper.x) < 22 && Math.abs(match.ball.y - keeper.y) < 30 && match.ball.z < GOAL.barHeight;
    if (nearKeeper && match.ball.vx > 0) {
      match.ball.vx = -Math.abs(match.ball.vx) * 0.35;
      match.ball.vy += (match.ball.y < keeper.y ? -1 : 1) * 240;
      resolvePenalty(match, false, `Saved by ${keeper.name.split(' ')[0]}! The keeper guessed right.`);
      return;
    }
    for (const event of events) {
      if (event.type === 'goal') { resolvePenalty(match, true, 'Buried! No chance for the keeper.'); return; }
      if (event.type === 'overBar' || event.type === 'behindGoal' || event.type === 'post') {
        resolvePenalty(match, false, event.type === 'post' ? 'Off the post! Agony.' : 'Wide of the target!');
        return;
      }
    }
    if (shootout.timer > 2.2) resolvePenalty(match, false, 'It drifts away. No goal.');
    return;
  }
  if (shootout.stage === 'result') {
    stepLooseBall(match.ball, dt);
    shootout.timer -= dt;
    if (shootout.timer <= 0) {
      if (shootout.winner !== null) {
        match.phase = PHASE.FULLTIME;
        showBanner(match, 'FULL TIME', `${TEAMS[shootout.winner].name} win the shootout`, shootout.winner, 999);
        setCommentary(match, `${TEAMS[shootout.winner].name} hold their nerve from the spot!`);
        if (shootout.winner === 0) spawnConfetti(match, 0);
        emit(match, 'whistle3');
        return;
      }
      shootout.turn = 1 - shootout.turn;
      if (shootout.turn === 0) shootout.round += 1;
      setupPenalty(match);
    }
  }
}

// ---- movement --------------------------------------------------------------

function movePlayer(match, player, targetX, targetY, speedShare, dt, sprinting = false) {
  const staminaFactor = 0.76 + 0.24 * player.stamina;
  const topSpeed = (sprinting ? SPRINT_SPEED : PLAYER_SPEED) * staminaFactor;
  const dx = targetX - player.x;
  const dy = targetY - player.y;
  const dist = Math.hypot(dx, dy);
  let wantX = 0;
  let wantY = 0;
  if (dist > 4) {
    const speed = Math.min(topSpeed * speedShare, dist / Math.max(dt, 0.001));
    wantX = (dx / dist) * speed;
    wantY = (dy / dist) * speed;
  }
  const blend = clamp(dt * 9, 0, 1);
  player.vx += (wantX - player.vx) * blend;
  player.vy += (wantY - player.vy) * blend;
  if (player.slide > 0 || player.stumble > 0) {
    player.vx *= Math.max(0, 1 - 4.5 * dt);
    player.vy *= Math.max(0, 1 - 4.5 * dt);
  }
  player.x += player.vx * dt;
  player.y += player.vy * dt;
  player.x = clamp(player.x, PITCH.x - 30, PITCH.right + 30);
  player.y = clamp(player.y, PITCH.y - 26, PITCH.bottom + 26);
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > 24) {
    const targetHeading = Math.atan2(player.vy, player.vx);
    let turn = ((targetHeading - player.heading + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    player.heading += clamp(turn, -11 * dt, 11 * dt);
    player.runPhase += speed * dt * 0.052;
  }
  if (sprinting || speedShare > 0.96) player.stamina = Math.max(0, player.stamina - dt * 0.14);
  else if (speedShare < 0.62) player.stamina = Math.min(1, player.stamina + dt * 0.045);
}

function separatePlayers(match) {
  for (let i = 0; i < match.players.length; i += 1) {
    for (let j = i + 1; j < match.players.length; j += 1) {
      const a = match.players[i];
      const b = match.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.01 && dist < 23) {
        const push = (23 - dist) / 2;
        a.x -= (dx / dist) * push;
        a.y -= (dy / dist) * push;
        b.x += (dx / dist) * push;
        b.y += (dy / dist) * push;
      }
    }
  }
}

// ---- possession --------------------------------------------------------------

function tryGainPossession(match) {
  const ball = match.ball;
  if (ball.owner || match.phase !== PHASE.PLAY) return;
  const speed = ballSpeed(ball);
  for (const player of match.players) {
    if (player.kickCooldown > 0.12 || player.slide > 0 || player.stumble > 0) continue;
    const keeperReach = player.team === 1 ? match.difficulty.keeperReach : 32;
    const reach = isKeeper(player) ? keeperReach + (player.dive > 0 ? 14 : 0) : 21;
    const dist = distance(player.x, player.y, ball.x, ball.y);
    if (dist > reach || ball.z > 30) continue;
    if (isKeeper(player)) {
      if (speed < 520 || (player.dive > 0 && speed < 780)) {
        if (ball.shotBy && ball.shotBy.team !== player.team) {
          if (!ball.shotCounted) { match.stats[ball.shotBy.team].onTarget += 1; ball.shotCounted = true; }
          setCommentary(match, match.rng.pick(SAVE_LINES));
          match.crowdExcitement = Math.min(1, match.crowdExcitement + 0.5);
          emit(match, 'cheer');
        } else {
          setCommentary(match, `${player.name.split(' ')[0]} claims it safely.`);
        }
        ball.owner = player;
        ball.shotBy = null;
        ball.lastTouchTeam = player.team;
        ball.lastTouchPlayer = player;
        player.thinkTimer = match.rng.range(0.9, 1.5);
        match.passTarget = null;
        return;
      }
      // Too hot to hold: parry it away from goal.
      const away = angleTo(defendedGoalX(match.attackDir[player.team]), PITCH.centerY, ball.x, ball.y);
      kickBall(ball, away + match.rng.wobble(0.7), 380, 130);
      ball.lastTouchTeam = player.team;
      ball.lastTouchPlayer = player;
      if (ball.shotBy && !ball.shotCounted) { match.stats[ball.shotBy.team].onTarget += 1; ball.shotCounted = true; }
      ball.shotBy = null;
      setCommentary(match, match.rng.pick(SAVE_LINES));
      match.crowdExcitement = Math.min(1, match.crowdExcitement + 0.55);
      emit(match, 'cheer');
      return;
    }
    if (speed < 445) {
      const intercepted = ball.lastTouchTeam !== player.team && speed > 240;
      ball.owner = player;
      ball.shotBy = null;
      ball.lastTouchTeam = player.team;
      ball.lastTouchPlayer = player;
      if (match.passTarget === player) match.passTarget = null;
      if (intercepted) setCommentary(match, `${player.name.split(' ')[0]} steps in and intercepts!`);
      if (player.team === 0 && !match.autoplay) match.controlled = player;
      return;
    }
    // A block: the ball ricochets off the defender.
    const deflect = angleTo(player.x, player.y, ball.x, ball.y) + match.rng.wobble(0.8);
    kickBall(ball, deflect, speed * 0.42, 90);
    ball.lastTouchTeam = player.team;
    ball.lastTouchPlayer = player;
    if (ball.shotBy) {
      setCommentary(match, 'Blocked! Bodies on the line!');
      ball.shotBy = null;
    }
    emit(match, 'bounce');
    return;
  }
}

function handleBallEvents(match, events) {
  for (const event of events) {
    if (match.phase !== PHASE.PLAY) return;
    if (event.type === 'goal') {
      onGoal(match, event.side);
      return;
    }
    if (event.type === 'post') {
      setCommentary(match, 'Off the woodwork! So close!');
      match.crowdExcitement = Math.min(1, match.crowdExcitement + 0.5);
      emit(match, 'post');
      continue;
    }
    if (event.type === 'bounce') { emit(match, 'bounce'); continue; }
    if (event.type === 'touchline') {
      const team = 1 - match.ball.lastTouchTeam;
      setupRestart(match, 'throwin', team, clamp(event.x, PITCH.x + 30, PITCH.right - 30),
        event.side < 0 ? PITCH.y + 10 : PITCH.bottom - 10,
        `Throw-in to ${TEAMS[team].name}.`);
      return;
    }
    if (event.type === 'overBar' || event.type === 'behindGoal') {
      const defendingTeam = match.attackDir[0] > 0 ? (event.side === 1 ? 1 : 0) : (event.side === 1 ? 0 : 1);
      const attackingTeam = 1 - defendingTeam;
      if (match.ball.lastTouchTeam === defendingTeam) {
        const cornerX = event.side === 1 ? PITCH.right - 12 : PITCH.x + 12;
        const cornerY = match.ball.y < PITCH.centerY ? PITCH.y + 12 : PITCH.bottom - 12;
        setupRestart(match, 'corner', attackingTeam, cornerX, cornerY,
          `Corner to ${TEAMS[attackingTeam].name}. The big men come up.`);
      } else {
        const goalX = defendedGoalX(match.attackDir[defendingTeam]);
        setupRestart(match, 'goalkick', defendingTeam,
          goalX - match.attackDir[defendingTeam] * BOX.sixYardWidth * 0.7, PITCH.centerY,
          event.type === 'overBar' ? 'Over the bar! Goal kick.' : 'Wide of the post. Goal kick.');
      }
      return;
    }
  }
}

// ---- the human's player -------------------------------------------------------

function updateControlledChoice(match, dt) {
  if (match.autoplay) return;
  match.switchLock = Math.max(0, match.switchLock - dt);
  if (match.pendingSwitch) {
    match.controlled = match.pendingSwitch;
    if (match.ball.owner === match.pendingSwitch) match.pendingSwitch = null;
    return;
  }
  if (match.ball.owner && match.ball.owner.team === 0) {
    match.controlled = match.ball.owner;
    return;
  }
  if (match.switchLock > 0) return;
  // Defending or chasing: steer the outfield Wolf nearest the ball.
  let best = null;
  let bestDist = Infinity;
  for (const player of match.players) {
    if (player.team !== 0 || isKeeper(player)) continue;
    const d = distance(player.x, player.y, match.ball.x, match.ball.y);
    if (d < bestDist) { bestDist = d; best = player; }
  }
  if (best) match.controlled = best;
}

function cycleControlled(match) {
  const wolves = match.players
    .filter((p) => p.team === 0 && !isKeeper(p))
    .sort((a, b) => distance(a.x, a.y, match.ball.x, match.ball.y) - distance(b.x, b.y, match.ball.x, match.ball.y));
  const current = wolves.indexOf(match.controlled);
  match.controlled = wolves[(current + 1) % Math.min(4, wolves.length)];
  match.switchLock = 1.6;
  match.pendingSwitch = null;
}

function stepHuman(match, control, dt) {
  const player = match.controlled;
  if (!player) return;
  const moving = Math.hypot(control.moveX, control.moveY) > 0.12;
  if (moving) {
    const reach = 400;
    movePlayer(match, player, player.x + control.moveX * reach, player.y + control.moveY * reach,
      control.sprint ? 1.18 : 0.94, dt, control.sprint);
  } else {
    movePlayer(match, player, player.x, player.y, 0, dt);
  }

  const iHaveBall = match.ball.owner === player;
  const aimAngle = moving
    ? Math.atan2(control.moveY, control.moveX)
    : control.hasAim
      ? angleTo(player.x, player.y, control.aimX, control.aimY)
      : player.heading;

  if (match.phase === PHASE.PLAY) {
    if (iHaveBall && control.pass) executePass(match, player, aimAngle, false);
    else if (iHaveBall && control.through) executePass(match, player, aimAngle, true);
    else if (!iHaveBall && control.tackle) executeTackle(match, player);
    else if (iHaveBall && control.tackle) {
      // Knock and run: poke it past your man and chase your own touch.
      kickBall(match.ball, aimAngle, 330, 0);
      match.ball.lastTouchTeam = 0;
      match.ball.lastTouchPlayer = player;
      player.kickCooldown = 0.3;
      setCommentary(match, `${player.name.split(' ')[0]} knocks it past his man!`);
    }
    if (iHaveBall && control.shootHeld) {
      match.charge.active = true;
      match.charge.power = clamp(match.charge.power + dt / 0.85, 0, 1);
    }
    if (match.charge.active && control.shootReleased) {
      const aimY = control.hasAim
        ? clamp(control.aimY, PITCH.centerY - GOAL.mouthHalf - 26, PITCH.centerY + GOAL.mouthHalf + 26)
        : null;
      shootAtGoal(match, player, 0.35 + match.charge.power * 0.65, aimY);
      match.charge.active = false;
      match.charge.power = 0;
    }
    if (!control.shootHeld && !control.shootReleased) {
      match.charge.active = false;
      match.charge.power = 0;
    }
  }
  if (control.switchPlayer) cycleControlled(match);
}

// ---- main step -----------------------------------------------------------------

const EMPTY_CONTROL = {
  moveX: 0, moveY: 0, sprint: false, pass: false, through: false, tackle: false,
  shootHeld: false, shootReleased: false, switchPlayer: false, aimX: 0, aimY: 0, hasAim: false,
};

export function stepMatch(match, dt, control = EMPTY_CONTROL) {
  match.time += dt;
  if (match.banner && match.banner.timer < 900) {
    match.banner.timer -= dt;
    if (match.banner.timer <= 0) match.banner = null;
  }
  match.commentaryTimer = Math.max(0, match.commentaryTimer - dt);
  match.crowdExcitement = Math.max(0.22, match.crowdExcitement - dt * 0.14);
  for (const particle of match.confetti) {
    particle.x += particle.vx * dt + Math.sin(match.time * 3 + particle.rot) * 22 * dt;
    particle.y += particle.vy * dt;
    particle.rot += particle.vr * dt;
    particle.life -= dt;
  }
  match.confetti = match.confetti.filter((p) => p.life > 0 && p.y < 760);
  for (const player of match.players) {
    player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
    player.kickCooldown = Math.max(0, player.kickCooldown - dt);
    player.dive = Math.max(0, player.dive - dt);
    player.slide = Math.max(0, player.slide - dt);
    player.celebrate = Math.max(0, player.celebrate - dt);
    player.stumble = Math.max(0, player.stumble - dt);
  }

  if (match.phase === PHASE.TITLE || match.phase === PHASE.HALFTIME || match.phase === PHASE.FULLTIME) {
    for (const player of match.players) {
      const anchor = shiftedAnchorAt(match, player, PITCH.centerX, PITCH.centerY);
      movePlayer(match, player, anchor.x, anchor.y, 0.35, dt);
    }
    separatePlayers(match);
    return;
  }

  if (match.phase === PHASE.SHOOTOUT) {
    stepShootout(match, dt, control);
    separatePlayers(match);
    return;
  }

  if (match.phase === PHASE.KICKOFF || match.phase === PHASE.GOAL || match.phase === PHASE.RESTART) {
    stepSetPiece(match, dt, control);
    return;
  }

  // Open play.
  match.clock += dt;
  if (match.ball.owner) match.stats[match.ball.owner.team].possession += dt;
  updateControlledChoice(match, dt);

  for (const player of match.players) {
    if (!match.autoplay && player === match.controlled) continue;
    let intent;
    if (match.passTarget === player && !match.ball.owner) {
      const meet = predictBall(match.ball, 0.4);
      intent = { x: meet.x, y: meet.y, speed: 0.98, action: null };
    } else {
      intent = decideAiMove(match, player, dt);
    }
    const sprinting = intent.speed > 0.97;
    movePlayer(match, player, intent.x, intent.y, intent.speed, dt, sprinting);
    runAiAction(match, player, intent);
    if (match.phase !== PHASE.PLAY) return; // a foul or goal changed the phase mid-step
  }

  if (!match.autoplay) stepHuman(match, control, dt);
  separatePlayers(match);

  if (match.ball.owner) {
    glueBallToOwner(match.ball, match.ball.owner, match.time);
  } else {
    const events = stepLooseBall(match.ball, dt);
    handleBallEvents(match, events);
    if (match.phase === PHASE.PLAY) tryGainPossession(match);
  }

  if (match.clock >= match.halfLength && match.phase === PHASE.PLAY) {
    const shotInFlight = match.ball.shotBy && !match.ball.owner;
    if (!shotInFlight) endHalf(match);
  }
}

function runAiAction(match, player, intent) {
  if (!intent.action) return;
  if (intent.action === 'pass' && match.ball.owner === player) {
    const goalX = attackedGoalX(match.attackDir[player.team]);
    const aim = angleTo(player.x, player.y, goalX, PITCH.centerY + (player.y - PITCH.centerY) * 0.25);
    executePass(match, player, aim, match.rng.chance(0.3));
  } else if (intent.action === 'shoot' && match.ball.owner === player) {
    shootAtGoal(match, player, match.rng.range(0.55, 0.95));
  } else if (intent.action === 'tackle') {
    executeTackle(match, player);
  } else if (intent.action === 'distribute' && match.ball.owner === player) {
    distributeFromKeeper(match, player);
  } else if (intent.action === 'dive' && player.dive <= 0) {
    player.dive = 0.5;
    player.diveDir = Math.sign(match.ball.y - player.y) || 1;
    player.vy += player.diveDir * 330;
  }
}

function stepSetPiece(match, dt, control) {
  match.phaseTimer -= dt;
  if (match.phase === PHASE.RESTART) match.clock += dt;

  for (const player of match.players) {
    if (match.phase === PHASE.GOAL && player.celebrate > 0) {
      movePlayer(match, player, player.x + match.attackDir[player.team] * 30, player.y, 0.3, dt);
      continue;
    }
    if (match.phase === PHASE.RESTART && match.restart) {
      if (player === match.restart.taker) {
        movePlayer(match, player, match.ball.x - match.attackDir[player.team] * 16, match.ball.y, 0.85, dt);
        continue;
      }
      const anchor = shiftedAnchor(match, player);
      let tx = anchor.x;
      let ty = anchor.y;
      if (player.team !== match.restart.team && distance(tx, ty, match.ball.x, match.ball.y) < 86) {
        const away = angleTo(match.ball.x, match.ball.y, tx, ty);
        tx = match.ball.x + Math.cos(away) * 96;
        ty = match.ball.y + Math.sin(away) * 96;
      }
      movePlayer(match, player, tx, ty, 0.72, dt);
      continue;
    }
    const anchor = shiftedAnchorAt(match, player, PITCH.centerX, PITCH.centerY);
    const isKickoffForward = match.phase === PHASE.KICKOFF && player.team === match.kickoffTeam && player.role === 'FW';
    if (!isKickoffForward) movePlayer(match, player, anchor.x, anchor.y, 0.6, dt);
  }
  separatePlayers(match);

  if (match.phase === PHASE.GOAL) {
    // Let the ball settle in the net while the scorer celebrates.
    match.ball.vx *= Math.max(0, 1 - 3.2 * dt);
    match.ball.vy *= Math.max(0, 1 - 3.2 * dt);
    match.ball.x += match.ball.vx * dt;
    match.ball.y += match.ball.vy * dt;
    match.ball.x = clamp(match.ball.x, PITCH.x - GOAL.depth + 8, PITCH.right + GOAL.depth - 8);
    if (match.ball.z > 0) match.ball.z = Math.max(0, match.ball.z - 260 * dt);
  }

  const humanTookIt = !match.autoplay && (
    (match.phase === PHASE.KICKOFF && match.kickoffTeam === 0 && (control.pass || control.through)) ||
    (match.phase === PHASE.RESTART && match.restart && match.restart.team === 0 && (control.pass || control.shootReleased))
  );
  if (humanTookIt || match.phaseTimer <= 0) {
    if (match.phase === PHASE.KICKOFF) executeKickoff(match);
    else if (match.phase === PHASE.RESTART) {
      const aim = control.hasAim && match.restart.team === 0
        ? angleTo(match.ball.x, match.ball.y, control.aimX, control.aimY)
        : null;
      executeRestart(match, aim);
    } else if (match.phase === PHASE.GOAL) {
      if (match.clock >= match.halfLength) endHalf(match);
      else setupKickoff(match, 1 - (match.lastScorer ? match.lastScorer.team : 0));
    }
  }
}
