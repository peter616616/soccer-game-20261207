// Harbor City Kickoff: the game loop, screens and wiring. The world
// simulates on a fixed 60 Hz step; rendering draws whatever state the
// world is in. With ?shot=start|play|end the page stages one
// deterministic scene instead and renders a single frame, so the
// screenshots are real renders of this code.
import { CANVAS, STEP } from './config.js';
import { consumeFlag, createInput, readControls } from './input.js';
import { createSounds } from './audio.js';
import { drawScene } from './render.js';
import { stageShot } from './shots.js';
import {
  autopilotInput, createWorld, EVENT_FULL, EVENT_GOAL, EVENT_HALF,
  EVENT_KICK, EVENT_POST, EVENT_WHISTLE, PHASE_FULL, PHASE_GOAL,
  PHASE_HALF, PHASE_PLAY, resetWorld, stepWorld,
} from './world.js';

const canvas = document.getElementById('game');
canvas.width = CANVAS.width;
canvas.height = CANVAS.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const sounds = createSounds();
const input = createInput(canvas);
const world = createWorld(seed);
window.__world = world;

let uiScreen = 'title';
let paused = false;
let chargePower = 0.7;

function playEvents(events) {
  if (events & EVENT_KICK) sounds.kick();
  if (events & EVENT_POST) sounds.post();
  if (events & EVENT_GOAL) {
    sounds.cheer();
    sounds.whistle(1);
  } else if (events & EVENT_WHISTLE) {
    sounds.whistle(1);
  }
  if (events & EVENT_HALF) sounds.whistle(2);
  if (events & EVENT_FULL) sounds.whistle(3);
}

function screenFor(worldPhase) {
  if (paused) return 'paused';
  if (uiScreen === 'title') return 'title';
  if (worldPhase === PHASE_GOAL) return 'goal';
  if (worldPhase === PHASE_HALF) return 'halftime';
  if (worldPhase === PHASE_FULL) return 'fulltime';
  return 'play';
}

// ---- Screenshot mode: one staged frame, then stop. ----
if (shotName) {
  const staged = stageShot(shotName, seed);
  drawScene(ctx, staged.world, staged.screen, true);
  document.title = `Harbor City Kickoff — ${shotName} shot`;
  window.__shotReady = true;
} else {
  // ---- Interactive mode. ----
  let last = performance.now();
  let accumulator = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const elapsed = Math.min(0.1, (now - last) / 1000);
    last = now;

    if (consumeFlag(input, 'mutePressed')) {
      sounds.muted = !sounds.muted;
    }
    if (consumeFlag(input, 'pausePressed') && uiScreen !== 'title') {
      paused = !paused;
    }
    if (consumeFlag(input, 'startPressed')) {
      sounds.ensure();
      sounds.click();
      if (uiScreen === 'title') {
        resetWorld(world);
        uiScreen = 'game';
        sounds.whistle(1);
      } else if (world.phase === PHASE_FULL) {
        resetWorld(world);
        uiScreen = 'game';
        sounds.whistle(1);
      }
    }
    if (consumeFlag(input, 'restartPressed') && world.phase === PHASE_FULL) {
      resetWorld(world);
      uiScreen = 'game';
      sounds.whistle(1);
    }

    if (!paused) {
      accumulator += elapsed;
      while (accumulator >= STEP) {
        accumulator -= STEP;
        let ctrl = null;
        if (uiScreen === 'title') {
          ctrl = autopilotInput(world);
        } else if (world.phase === PHASE_PLAY) {
          const controlled = world.players.find((p) => p.id === world.controlledId) || null;
          ctrl = readControls(input, STEP, controlled, world.ball);
          chargePower = ctrl.power;
        }
        const events = stepWorld(world, STEP, ctrl);
        playEvents(events);
      }
    }
    drawScene(ctx, world, screenFor(world.phase), sounds.muted);
  }
  requestAnimationFrame(frame);
}
