// The staged scenes behind ?shot=cover|title|goal|fulltime. Each one builds a
// real match through the same code the game runs, plays it forward a breath so
// legs, spacing and the ball settle naturally, then freezes the frame. They are
// how the entry's screenshots are taken: real renders of the game's own code,
// never mock-ups, and the same seed always gives the same frame.

import { PITCH, TEAMS } from './config.js';
import { PHASE, createMatch, resetPositions, startMatch, stepMatch } from './match-state.js';

export const SHOT_NAMES = ['cover', 'title', 'goal', 'fulltime'];

const STEP = 1 / 60;
const IDLE = {
  moveX: 0, moveY: 0, sprint: false, pass: false, through: false, tackle: false,
  shootHeld: false, shootReleased: false, switchPlayer: false, aimX: 0, aimY: 0, hasAim: false,
};

function player(match, team, index) {
  return match.players.find((p) => p.team === team && p.index === index);
}

function place(match, team, index, x, y, heading, speed = 150) {
  const p = player(match, team, index);
  p.x = x;
  p.y = y;
  p.heading = heading;
  p.vx = Math.cos(heading) * speed;
  p.vy = Math.sin(heading) * speed;
  p.runPhase = index * 1.9 + team * 0.8;
  p.thinkTimer = 6; // nobody releases the ball during the staged breath
  return p;
}

function settle(match, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) stepMatch(match, STEP, IDLE);
}

// Cover: the 64th minute, 1-1, the Wolves' striker through on goal with the
// power bar charging, both teams stretched across a floodlit pitch.
function coverScene(seed) {
  const match = createMatch({ seed, difficultyIdx: 1, halfIdx: 1 });
  startMatch(match);
  match.phase = PHASE.PLAY;
  match.half = 2;
  match.attackDir = [-1, 1]; // Wolves attack the left goal after the break
  match.clock = match.halfLength * 0.42;
  match.score = [1, 1];
  match.stats[0] = { shots: 7, onTarget: 4, passes: 96, tackles: 9, possession: 118 };
  match.stats[1] = { shots: 6, onTarget: 3, passes: 88, tackles: 11, possession: 104 };
  match.crowdExcitement = 0.88;
  match.commentary = 'Sena threads it through — Arka is in behind!';
  match.banner = null;

  const striker = place(match, 0, 5, PITCH.x + 296, PITCH.centerY + 34, Math.PI + 0.18, 235);
  place(match, 0, 6, PITCH.x + 330, PITCH.centerY - 118, Math.PI - 0.24, 215);
  place(match, 0, 4, PITCH.centerX - 60, PITCH.centerY + 66, Math.PI + 0.1, 190);
  place(match, 0, 3, PITCH.centerX + 70, PITCH.centerY - 128, Math.PI - 0.15, 175);
  place(match, 0, 1, PITCH.right - 300, PITCH.centerY - 96, Math.PI, 140);
  place(match, 0, 2, PITCH.right - 268, PITCH.centerY + 112, Math.PI, 140);
  place(match, 0, 0, PITCH.right - 42, PITCH.centerY - 18, Math.PI, 30);

  const keeper = place(match, 1, 0, PITCH.x + 46, PITCH.centerY + 16, 0, 60);
  keeper.dive = 0;
  const sliding = place(match, 1, 2, PITCH.x + 318, PITCH.centerY + 92, Math.PI - 0.5, 120);
  place(match, 1, 1, PITCH.x + 196, PITCH.centerY - 96, 0.4, 185);
  place(match, 1, 3, PITCH.x + 430, PITCH.centerY - 40, Math.PI, 200);
  place(match, 1, 4, PITCH.centerX - 150, PITCH.centerY + 150, Math.PI - 0.2, 180);
  place(match, 1, 5, PITCH.centerX + 190, PITCH.centerY - 60, Math.PI, 150);
  place(match, 1, 6, PITCH.centerX + 250, PITCH.centerY + 96, Math.PI, 150);

  match.ball.owner = striker;
  match.ball.lastTouchTeam = 0;
  match.ball.lastTouchPlayer = striker;
  match.controlled = striker;
  match.autoplay = true;
  settle(match, 0.55);
  // Re-assert the moment after the breath: striker on the ball, shot charging.
  match.phase = PHASE.PLAY;
  match.ball.owner = striker;
  match.controlled = striker;
  match.autoplay = false;
  match.charge.active = true;
  match.charge.power = 0.68;
  sliding.slide = 0.3;
  match.commentary = 'Sena threads it through — Arka is in behind!';
  return match;
}

// Title: both squads lined up in formation behind the derby card.
function titleScene(seed) {
  const match = createMatch({ seed, difficultyIdx: 1, halfIdx: 1 });
  match.menu.row = 2;
  settle(match, 0.8);
  return match;
}

// Goal: the net bulging, confetti falling, the scorer wheeling away with arms
// to the floodlights and the scoreboard already updated.
function goalScene(seed) {
  const match = createMatch({ seed, difficultyIdx: 1, halfIdx: 1 });
  startMatch(match);
  match.phase = PHASE.GOAL;
  match.phaseTimer = 2.2;
  match.half = 2;
  match.attackDir = [-1, 1];
  match.clock = match.halfLength * 0.74;
  match.score = [2, 1];
  match.crowdExcitement = 1;
  match.commentary = 'Buried in the corner! No keeper on earth reaches that!';

  const scorer = place(match, 0, 5, PITCH.x + 150, PITCH.centerY + 88, Math.PI + 2.6, 90);
  scorer.celebrate = 2.4;
  const mateA = place(match, 0, 6, PITCH.x + 252, PITCH.centerY - 40, Math.PI + 2.9, 200);
  mateA.celebrate = 2.1;
  const mateB = place(match, 0, 4, PITCH.x + 330, PITCH.centerY + 120, Math.PI - 0.4, 205);
  mateB.celebrate = 2.1;
  place(match, 0, 3, PITCH.centerX - 40, PITCH.centerY - 110, Math.PI, 170);
  place(match, 0, 1, PITCH.right - 320, PITCH.centerY - 80, Math.PI, 120);
  place(match, 0, 2, PITCH.right - 290, PITCH.centerY + 104, Math.PI, 120);
  place(match, 0, 0, PITCH.right - 44, PITCH.centerY, Math.PI, 24);

  const keeper = place(match, 1, 0, PITCH.x + 52, PITCH.centerY - 44, 0.5, 20);
  keeper.dive = 0.42;
  keeper.diveDir = -1;
  place(match, 1, 1, PITCH.x + 210, PITCH.centerY - 128, 0.2, 60);
  place(match, 1, 2, PITCH.x + 238, PITCH.centerY + 150, -0.2, 60);
  place(match, 1, 3, PITCH.x + 420, PITCH.centerY + 30, Math.PI, 90);
  place(match, 1, 4, PITCH.centerX - 120, PITCH.centerY - 150, Math.PI, 90);
  place(match, 1, 5, PITCH.centerX + 170, PITCH.centerY + 70, Math.PI, 80);
  place(match, 1, 6, PITCH.centerX + 240, PITCH.centerY - 96, Math.PI, 80);

  match.ball.owner = null;
  match.ball.x = PITCH.x - 20;
  match.ball.y = PITCH.centerY - 34;
  match.ball.z = 12;
  match.ball.vx = -30;
  match.ball.vy = 8;
  match.ball.shotBy = scorer;
  match.lastScorer = scorer;
  match.banner = {
    title: 'GOAL!',
    sub: `${scorer.name}  ·  ${TEAMS[0].short} 2 – 1 ${TEAMS[1].short}`,
    team: 0,
    timer: 2.2,
    total: 2.9,
  };
  // Confetti already in the air, as the goal routine spawns it.
  const colors = [TEAMS[0].shirt, '#ffffff', '#ffd23e', TEAMS[0].shirtTrim];
  for (let i = 0; i < 170; i += 1) {
    match.confetti.push({
      x: match.rng.range(PITCH.x - 30, PITCH.right + 30),
      y: match.rng.range(30, 430),
      vx: match.rng.wobble(40),
      vy: match.rng.range(50, 130),
      rot: match.rng.range(0, Math.PI * 2),
      vr: match.rng.wobble(7),
      color: colors[i % colors.length],
      life: match.rng.range(1.6, 3.4),
    });
  }
  return match;
}

// Full time: 2-2 at the whistle, the stat sheet up, penalties to come. Proof
// on the tin that a match can end.
function fullTimeScene(seed) {
  const match = createMatch({ seed, difficultyIdx: 1, halfIdx: 1 });
  startMatch(match);
  match.phase = PHASE.FULLTIME;
  match.half = 2;
  match.attackDir = [-1, 1];
  match.clock = match.halfLength;
  match.score = [2, 2];
  match.stats[0] = { shots: 12, onTarget: 7, passes: 214, tackles: 18, possession: 296 };
  match.stats[1] = { shots: 10, onTarget: 6, passes: 198, tackles: 21, possession: 264 };
  match.crowdExcitement = 0.8;
  match.commentary = 'Level at the whistle. Penalties will settle the derby.';
  match.banner = null;
  resetPositions(match, 0);
  settle(match, 0.6);
  match.phase = PHASE.FULLTIME;
  match.clock = match.halfLength;
  return match;
}

export function buildShotScene(name, seed = 7) {
  switch (name) {
    case 'title': return titleScene(seed);
    case 'goal': return goalScene(seed);
    case 'fulltime': return fullTimeScene(seed);
    case 'cover':
    default: return coverScene(seed);
  }
}
