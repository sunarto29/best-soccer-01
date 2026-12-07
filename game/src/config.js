// Floodlight Derby: every shared number in one place. The pitch, the two invented
// clubs, their kits and squads, the 7-a-side formation, difficulty levels and the
// small maths helpers the rest of the game leans on. Nothing here touches the DOM,
// so the match can be simulated headlessly in Node for testing.

export const VIEW = { width: 1280, height: 720 };

// The playing surface inside the stadium bowl. Goals sit on its left and right
// edges; the stands, ad boards and floodlights are drawn around it.
export const PITCH = { x: 104, y: 124, width: 1072, height: 512 };
PITCH.right = PITCH.x + PITCH.width;
PITCH.bottom = PITCH.y + PITCH.height;
PITCH.centerX = PITCH.x + PITCH.width / 2;
PITCH.centerY = PITCH.y + PITCH.height / 2;

export const GOAL = {
  mouthHalf: 60, // half the distance between the posts, in pixels
  depth: 36, // how far the net reaches behind the line
  barHeight: 56, // a ball higher than this at the line sails over the bar
  postRadius: 5,
};

export const BOX = { width: 158, height: 308, sixYardWidth: 64, sixYardHeight: 176, penaltySpot: 112 };
export const CENTER_CIRCLE_RADIUS = 84;
export const CORNER_ARC_RADIUS = 15;

export const BALL_RADIUS = 8;
export const PLAYER_RADIUS = 13;

// Two invented clubs. Ember Wolves (you) wear ember orange with a black sash;
// Harbour City wear harbour teal with white sleeves. Goalkeepers get their own
// loud kits so they read at a glance.
export const TEAMS = [
  {
    id: 'wolves',
    name: 'Ember Wolves',
    short: 'EMB',
    motto: 'Run with the pack',
    shirt: '#f2620f',
    shirtTrim: '#1c1c22',
    shorts: '#1c1c22',
    socks: '#f2620f',
    keeperShirt: '#ffd23e',
    keeperShorts: '#26262e',
    banner: '#7a2d05',
    players: [
      { name: 'Raka Pramudya', number: 1 },
      { name: 'Bimo Hartono', number: 4 },
      { name: 'Galih Saputra', number: 5 },
      { name: 'Sena Wijaya', number: 8 },
      { name: 'Damar Prasetyo', number: 10 },
      { name: 'Arka Nugraha', number: 9 },
      { name: 'Fajar Ramadhan', number: 11 },
    ],
  },
  {
    id: 'harbour',
    name: 'Harbour City',
    short: 'HAR',
    motto: 'Tide and timber',
    shirt: '#0e7c86',
    shirtTrim: '#f4f1e6',
    shorts: '#f4f1e6',
    socks: '#0e7c86',
    keeperShirt: '#c63d7b',
    keeperShorts: '#26262e',
    banner: '#083f45',
    players: [
      { name: 'Tomas Lindqvist', number: 1 },
      { name: 'Marco Vidal', number: 3 },
      { name: 'Jonas Beck', number: 6 },
      { name: 'Iker Salas', number: 7 },
      { name: 'Ruben Costa', number: 14 },
      { name: 'Felix Wagner', number: 19 },
      { name: 'Anders Holm', number: 21 },
    ],
  },
];

// 1-2-2-2: keeper, two defenders, two midfielders, two forwards. x is the share
// of the pitch length from the team's own goal, y the share of its width.
export const FORMATION = [
  { role: 'GK', x: 0.035, y: 0.5 },
  { role: 'DF', x: 0.21, y: 0.27 },
  { role: 'DF', x: 0.21, y: 0.73 },
  { role: 'MF', x: 0.42, y: 0.36 },
  { role: 'MF', x: 0.42, y: 0.64 },
  { role: 'FW', x: 0.63, y: 0.34 },
  { role: 'FW', x: 0.63, y: 0.66 },
];

// Difficulty bends the opposition: how fast they run, how hard they press, how
// straight they shoot and how far their keeper reaches.
export const DIFFICULTIES = [
  { id: 'amateur', name: 'Amateur', aiSpeed: 0.86, press: 0.55, shotError: 0.16, keeperReach: 26, reaction: 0.45 },
  { id: 'pro', name: 'Pro', aiSpeed: 0.97, press: 0.8, shotError: 0.09, keeperReach: 32, reaction: 0.28 },
  { id: 'legend', name: 'Legend', aiSpeed: 1.06, press: 1.0, shotError: 0.045, keeperReach: 39, reaction: 0.16 },
];

// Real seconds in one half; the match clock stretches them over 45 minutes.
export const HALF_LENGTHS = [
  { seconds: 60, label: '1 min halves' },
  { seconds: 90, label: '90 sec halves' },
  { seconds: 120, label: '2 min halves' },
];

export const PLAYER_SPEED = 212;
export const SPRINT_SPEED = 302;
export const KEEPER_SPEED = 238;

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function distance(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function angleTo(ax, ay, bx, by) {
  return Math.atan2(by - ay, bx - ax);
}

// Smallest signed turn from one heading to another, in radians.
export function angleDifference(from, to) {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

// A formation point on the pitch. attackDir is +1 when the team attacks the
// right-hand goal, -1 for the left, so the same shape mirrors each half.
export function formationPoint(slot, attackDir) {
  const shareX = attackDir > 0 ? slot.x : 1 - slot.x;
  return {
    x: PITCH.x + shareX * PITCH.width,
    y: PITCH.y + slot.y * PITCH.height,
  };
}

// The goal a team defends and the goal it attacks, as x coordinates.
export function defendedGoalX(attackDir) {
  return attackDir > 0 ? PITCH.x : PITCH.right;
}

export function attackedGoalX(attackDir) {
  return attackDir > 0 ? PITCH.right : PITCH.x;
}
