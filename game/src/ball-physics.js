// The ball on its own: how it rolls, rises, bounces off the posts and leaves the
// pitch. Possession, goals and restarts belong to the match; this file only moves
// a loose ball and reports what it crossed, so the feel of a pass travelling and a
// shot rising lives in exactly one place.

import { BALL_RADIUS, GOAL, PITCH, clamp } from './config.js';

const ROLL_FRICTION = 340; // pixels per second squared, grass dragging on the ball
const AIR_DRAG = 0.12; // share of speed shed per second while the ball is up
const GRAVITY = 980;
const BOUNCE_KEEP = 0.55; // height kept after a bounce
const POST_BOUNCE_KEEP = 0.62;

export function createBall() {
  return {
    x: PITCH.centerX,
    y: PITCH.centerY,
    z: 0, // height above the grass; the shadow stays on the ground
    vx: 0,
    vy: 0,
    vz: 0,
    owner: null, // the player dribbling it, or null while it travels
    lastTouchTeam: 0,
    lastTouchPlayer: null,
    spin: 0, // rolling rotation, for the pentagon pattern
    curve: 0, // sideways bend while a struck ball flies
    shotBy: null, // set while a shot is in flight, for saves and stats
  };
}

export function ballSpeed(ball) {
  return Math.hypot(ball.vx, ball.vy);
}

export function placeBall(ball, x, y) {
  ball.x = x;
  ball.y = y;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.curve = 0;
  ball.shotBy = null;
}

// Strike the ball: a pass along the ground, a cross lifted, a shot that rises.
// lift is the upward speed; curve bends the flight sideways as it travels.
export function kickBall(ball, angle, speed, lift = 0, curve = 0) {
  ball.vx = Math.cos(angle) * speed;
  ball.vy = Math.sin(angle) * speed;
  ball.vz = lift;
  ball.curve = curve;
  ball.owner = null;
}

// Where the ball will be in `seconds` if nobody touches it, friction included.
// Receivers and keepers run to this point instead of chasing where it is now.
export function predictBall(ball, seconds) {
  let { x, y, vx, vy } = ball;
  const steps = Math.max(1, Math.round(seconds / 0.05));
  const dt = seconds / steps;
  for (let i = 0; i < steps; i += 1) {
    x += vx * dt;
    y += vy * dt;
    const speed = Math.hypot(vx, vy);
    if (speed > 0) {
      const slowed = Math.max(0, speed - ROLL_FRICTION * dt);
      vx *= slowed / speed;
      vy *= slowed / speed;
    }
  }
  return { x, y };
}

// Advance a loose ball one step. Returns the events the match must judge:
// crossing a goal line (goal, corner or goal kick), leaving over a touchline
// (throw-in), or clattering off a post.
export function stepLooseBall(ball, dt) {
  const events = [];
  const beforeX = ball.x;
  const beforeY = ball.y;

  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -140) {
        ball.vz = -ball.vz * BOUNCE_KEEP;
        events.push({ type: 'bounce' });
      } else {
        ball.vz = 0;
      }
    }
    const drag = Math.max(0, 1 - AIR_DRAG * dt);
    ball.vx *= drag;
    ball.vy *= drag;
    // A struck ball bends: curve pushes it sideways to its flight.
    if (ball.curve !== 0) {
      const speed = ballSpeed(ball) || 1;
      ball.vx += (-ball.vy / speed) * ball.curve * dt;
      ball.vy += (ball.vx / speed) * ball.curve * dt;
      ball.curve *= Math.max(0, 1 - 1.6 * dt);
    }
  } else {
    const speed = ballSpeed(ball);
    if (speed > 0) {
      const slowed = Math.max(0, speed - ROLL_FRICTION * dt);
      ball.vx *= slowed / speed;
      ball.vy *= slowed / speed;
    }
  }

  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.spin += (ballSpeed(ball) * dt) / BALL_RADIUS;

  // The posts: two round pegs on each goal line. A low ball striking one
  // rebounds back into play with a clang the match can announce.
  for (const lineX of [PITCH.x, PITCH.right]) {
    for (const postY of [PITCH.centerY - GOAL.mouthHalf, PITCH.centerY + GOAL.mouthHalf]) {
      const dx = ball.x - lineX;
      const dy = ball.y - postY;
      const reach = BALL_RADIUS + GOAL.postRadius;
      if (ball.z < GOAL.barHeight && dx * dx + dy * dy < reach * reach) {
        const dist = Math.hypot(dx, dy) || 1;
        const nx = dx / dist;
        const ny = dy / dist;
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dot * nx) * POST_BOUNCE_KEEP;
        ball.vy = (ball.vy - 2 * dot * ny) * POST_BOUNCE_KEEP;
        ball.x = lineX + nx * (reach + 1);
        ball.y = postY + ny * (reach + 1);
        ball.shotBy = null;
        events.push({ type: 'post' });
      }
    }
  }

  // Crossing a goal line: inside the mouth and under the bar is a goal, over
  // the bar or wide is a corner or a goal kick depending on the last touch.
  if (beforeX >= PITCH.x && ball.x < PITCH.x) {
    events.push(goalLineEvent(ball, 0));
  } else if (beforeX <= PITCH.right && ball.x > PITCH.right) {
    events.push(goalLineEvent(ball, 1));
  }

  // Over a touchline is a throw-in to the other side.
  if (beforeY >= PITCH.y && ball.y < PITCH.y) events.push({ type: 'touchline', side: -1, x: ball.x });
  else if (beforeY <= PITCH.bottom && ball.y > PITCH.bottom) events.push({ type: 'touchline', side: 1, x: ball.x });

  return events;
}

function goalLineEvent(ball, side) {
  const inMouth = Math.abs(ball.y - PITCH.centerY) < GOAL.mouthHalf - 2;
  if (inMouth && ball.z < GOAL.barHeight) return { type: 'goal', side };
  if (inMouth) return { type: 'overBar', side };
  return { type: 'behindGoal', side };
}

// Keep a dribbling ball glued just ahead of its owner's feet, bobbing a little
// with each touch so it reads as controlled rather than stuck.
export function glueBallToOwner(ball, owner, time) {
  const ahead = 17 + Math.sin(time * 9 + owner.index) * 2.5;
  ball.x = owner.x + Math.cos(owner.heading) * ahead;
  ball.y = owner.y + Math.sin(owner.heading) * ahead;
  ball.z = 0;
  ball.vx = owner.vx;
  ball.vy = owner.vy;
  ball.spin += (Math.hypot(owner.vx, owner.vy) * 0.016) / BALL_RADIUS;
}

export function clampBallToPitch(ball, margin = 6) {
  ball.x = clamp(ball.x, PITCH.x - GOAL.depth + margin, PITCH.right + GOAL.depth - margin);
  ball.y = clamp(ball.y, PITCH.y - 30, PITCH.bottom + 30);
}
