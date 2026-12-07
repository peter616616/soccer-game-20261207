// The deterministic screenshot scenes behind ?shot=start|play|end.
// Each one plays the real rules forward from a fresh world for a fixed
// number of steps, steered by the same autopilot that drives the title
// attract mode, so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { STEP } from './config.js';
import {
  autopilotInput, createWorld, EVENT_GOAL, PHASE_FULL, PHASE_GOAL, PHASE_PLAY, stepWorld,
} from './world.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 26;
const END_LIMIT_SECONDS = 150;
const SAMPLE = STEP;

// Run the world forward with the autopilot driving the home side.
// Returns the screen the frame should show.
export function stageShot(name, seed) {
  const world = createWorld(seed);
  if (name !== 'play' && name !== 'end') {
    for (let t = 0; t < START_SECONDS; t += SAMPLE) {
      stepWorld(world, SAMPLE, autopilotInput(world));
    }
    return { screen: 'title', world };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  let sawGoalAfter = false;
  for (let t = 0; t < limit; t += SAMPLE) {
    const events = stepWorld(world, SAMPLE, autopilotInput(world));
    if (name === 'end' && (events & EVENT_GOAL) !== 0 && t > 30) {
      sawGoalAfter = true;
      break;
    }
    if (world.phase === PHASE_FULL) break;
  }
  if (name === 'end') {
    if (sawGoalAfter || world.phase === PHASE_GOAL) return { screen: 'goal', world };
    if (world.phase === PHASE_FULL) return { screen: 'fulltime', world };
    return { screen: 'play', world };
  }
  return { screen: world.phase === PHASE_PLAY ? 'play' : world.phase, world };
}
