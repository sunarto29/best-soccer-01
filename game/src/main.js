// Floodlight Derby entry point: wires the canvas, keyboard and mouse, the
// synthesised crowd and whistle, and the match simulation into one fixed-step
// loop. Menu screens (title, half time, full time, pause) are handled here;
// everything that happens on the pitch belongs to the match.

import { VIEW } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import {
  PHASE, advanceFromHalftime, applyMenu, backToTitle, createMatch,
  drainEvents, startMatch, startShootout, stepMatch,
} from './match-state.js';
import { drawBall, drawConfetti, drawStadium } from './pitch-art.js';
import { drawPlayers, drawPowerBar } from './player-art.js';
import { drawHud } from './hud.js';
import { buildShotScene } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
canvas.width = VIEW.width;
canvas.height = VIEW.height;

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 7);
const shotName = params.get('shot');

const input = createInput(canvas);
const audio = createAudio();
let match = createMatch({ seed });
let lastAim = null;

function render(time) {
  drawStadium(ctx, match, time);
  drawPlayers(ctx, match, time);
  drawBall(ctx, match.ball);
  drawConfetti(ctx, match);
  drawPowerBar(ctx, match);
  drawHud(ctx, match, { muted: audio.muted, aim: lastAim });
}

if (shotName) {
  // Screenshot mode: stage the scene and paint one frozen frame.
  match = buildShotScene(shotName, seed);
  render(12.5);
} else {
  window.addEventListener('keydown', () => audio.unlock(), { once: true });
  canvas.addEventListener('mousedown', () => audio.unlock(), { once: true });
  requestAnimationFrame(frame);
}

let previousStamp = performance.now();
let accumulator = 0;
const carriedPresses = { pass: false, through: false, tackle: false, switchPlayer: false, shootReleased: false };
const STEP = 1 / 60;

function frame(stamp) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (stamp - previousStamp) / 1000);
  previousStamp = stamp;
  accumulator += elapsed;

  const menuKeys = input.readMenuKeys();
  handleMenus(menuKeys);
  const control = input.readControl();
  // On a fast display some frames run no step; carry presses forward so a tap
  // is never swallowed between frames.
  for (const key of ['pass', 'through', 'tackle', 'switchPlayer', 'shootReleased']) {
    control[key] = control[key] || carriedPresses[key];
    carriedPresses[key] = false;
  }
  lastAim = control.hasAim ? { x: control.aimX, y: control.aimY } : null;

  let stepped = false;
  while (accumulator >= STEP) {
    accumulator -= STEP;
    if (!match.paused) stepMatch(match, STEP, control);
    stepped = true;
    // A press is one step of intent, however many steps the frame runs.
    control.pass = false;
    control.through = false;
    control.tackle = false;
    control.switchPlayer = false;
    control.shootReleased = false;
  }
  if (!stepped) {
    for (const key of Object.keys(carriedPresses)) carriedPresses[key] = control[key];
  }

  for (const event of drainEvents(match)) audio.play(event);
  audio.setCrowdExcitement(match.crowdExcitement);
  render(stamp / 1000);
}

function handleMenus(keys) {
  if (keys.mute) {
    audio.toggleMute();
    return;
  }
  if (match.phase === PHASE.TITLE) {
    if (keys.up) { match.menu.row = (match.menu.row + 2) % 3; audio.play('click'); }
    if (keys.down) { match.menu.row = (match.menu.row + 1) % 3; audio.play('click'); }
    if (keys.left || keys.right) {
      const delta = keys.right ? 1 : -1;
      if (match.menu.row === 0) match.menu.difficultyIdx = (match.menu.difficultyIdx + delta + 3) % 3;
      if (match.menu.row === 1) match.menu.halfIdx = (match.menu.halfIdx + delta + 3) % 3;
      applyMenu(match);
      audio.play('click');
    }
    if (input.peekPressed('Enter') || (keys.confirm && match.menu.row === 2)) {
      audio.unlock();
      startMatch(match);
    }
    return;
  }

  if (match.paused) {
    if (input.peekPressed('Escape')) {
      match.paused = false;
      backToTitle(match);
    } else if (keys.pause) {
      match.paused = false;
    }
    return;
  }
  if (keys.pause && match.phase !== PHASE.HALFTIME && match.phase !== PHASE.FULLTIME) {
    match.paused = true;
    return;
  }

  if (match.phase === PHASE.HALFTIME && input.peekPressed('Enter')) {
    advanceFromHalftime(match);
  }
  if (match.phase === PHASE.FULLTIME) {
    if (input.peekPressed('Escape')) backToTitle(match);
    else if (input.peekPressed('Enter')) {
      const level = match.score[0] === match.score[1];
      const shootoutDone = match.shootout && match.shootout.winner !== null;
      if (level && !shootoutDone) startShootout(match);
      else startMatch(match);
    }
  }
}
