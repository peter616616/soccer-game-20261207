// The match simulation: players, ball physics, goals, kickoffs, the
// clock, stamina and the AI for both teams. No drawing and no input
// here, so the same world can run a real match or a staged screenshot.
import {
  BALL_RADIUS, BASE_SPEED, DRIBBLE_SPEED, FORMATION, GOAL, GOAL_CY,
  MATCH, PITCH, PLAYER_RADIUS, SQUADS, SPRINT_MULT, TEAMS,
} from './config.js';
import { mulberry32, range } from './random.js';

export const PHASE_TITLE = 'title';
export const PHASE_PLAY = 'play';
export const PHASE_GOAL = 'goal';
export const PHASE_HALF = 'halftime';
export const PHASE_FULL = 'fulltime';

export const EVENT_NONE = 0;
export const EVENT_KICK = 1;
export const EVENT_GOAL = 2;
export const EVENT_WHISTLE = 4;
export const EVENT_POST = 8;
export const EVENT_HALF = 16;
export const EVENT_FULL = 32;

const BALL_FRICTION = 0.4; // per-second exponential damping of ball speed
const TRAP_SPEED = 300; // a ball faster than this is trapped, not dribbled
const KICK_COOLDOWN = 0.35;
const GOAL_BANNER_SECONDS = 2.6;
const HALF_BANNER_SECONDS = 3.0;

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

function length(x, y) {
  return Math.sqrt(x * x + y * y);
}

function homeSpot(team, index) {
  const spot = FORMATION[index];
  const fx = team === 0 ? spot.fx : 1 - spot.fx;
  return {
    x: PITCH.x + fx * PITCH.width,
    y: PITCH.y + spot.fy * PITCH.height,
  };
}

function makePlayer(team, index, rng) {
  const squad = SQUADS[team][index];
  const spot = homeSpot(team, index);
  return {
    id: team * 10 + index,
    team,
    role: squad.role,
    num: squad.num,
    name: squad.name,
    x: spot.x,
    y: spot.y,
    vx: 0,
    vy: 0,
    hx: spot.x,
    hy: spot.y,
    faceX: TEAMS[team].attack,
    faceY: 0,
    speed: squad.role === 'FW' ? BASE_SPEED + 12 : BASE_SPEED,
    stamina: 100,
    radius: PLAYER_RADIUS,
    kickCooldown: 0,
    think: range(rng, 0, 0.2),
    nextDecide: 0,
  };
}

export function createWorld(seed = 1) {
  const rng = mulberry32(seed);
  const world = {
    seed,
    rng,
    players: [],
    ball: { x: 0, y: 0, vx: 0, vy: 0, radius: BALL_RADIUS, owner: null, noTrapId: -1, noTrapUntil: 0 },
    score: [0, 0],
    clock: 0, // real seconds of play elapsed
    half: 1,
    phase: PHASE_TITLE,
    phaseTimer: 0,
    lastScorer: -1,
    lastScorerName: '',
    lastKickerName: '',
    crowd: 0.15,
    controlledId: -1,
    controlTimer: 0,
    events: EVENT_NONE,
    shots: [0, 0],
    passes: [0, 0],
  };
  resetWorld(world);
  return world;
}

export function resetWorld(world) {
  world.players = [];
  for (let team = 0; team < 2; team += 1) {
    for (let index = 0; index < 5; index += 1) {
      world.players.push(makePlayer(team, index, world.rng));
    }
  }
  world.score = [0, 0];
  world.shots = [0, 0];
  world.passes = [0, 0];
  world.clock = 0;
  world.half = 1;
  world.lastScorer = -1;
  world.lastScorerName = '';
  world.crowd = 0.15;
  world.controlledId = -1;
  world.controlTimer = 0;
  kickoff(world, 0);
  world.phase = PHASE_PLAY;
  world.phaseTimer = 0;
}

// Put everyone on their formation spot and the ball on the centre spot,
// with `team` kicking off.
export function kickoff(world, team) {
  for (const player of world.players) {
    const spot = homeSpot(player.team, player.id % 10);
    player.x = spot.x;
    player.y = spot.y;
    player.vx = 0;
    player.vy = 0;
    player.stamina = Math.max(player.stamina, 60);
    player.kickCooldown = 0;
    player.faceX = TEAMS[player.team].attack;
    player.faceY = 0;
  }
  // The kicking-off forward stands just behind the ball.
  const forward = world.players.find((p) => p.team === team && p.role === 'FW');
  if (forward) {
    forward.x = PITCH.x + PITCH.width / 2 - TEAMS[team].attack * 34;
    forward.y = GOAL_CY;
  }
  world.ball.x = PITCH.x + PITCH.width / 2;
  world.ball.y = GOAL_CY;
  world.ball.vx = 0;
  world.ball.vy = 0;
  world.ball.owner = null;
  world.ball.noTrapId = -1;
  world.ball.noTrapUntil = 0;
  world.phase = PHASE_PLAY;
  world.phaseTimer = 0;
  pickControlled(world);
}

function goalTarget(team) {
  // The goal `team` attacks.
  const x = TEAMS[team].attack > 0 ? PITCH.x + PITCH.width : PITCH.x;
  return { x, y: GOAL_CY };
}

function ownGoal(team) {
  const x = TEAMS[team].attack > 0 ? PITCH.x : PITCH.x + PITCH.width;
  return { x, y: GOAL_CY };
}

function nearestOutfield(world, team, x, y) {
  let best = null;
  let bestDist = Infinity;
  for (const player of world.players) {
    if (player.team !== team || player.role === 'GK') continue;
    const d = length(player.x - x, player.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = player;
    }
  }
  return best;
}

function pickControlled(world) {
  const pick = nearestOutfield(world, 0, world.ball.x, world.ball.y);
  world.controlledId = pick ? pick.id : -1;
}

function controlledPlayer(world) {
  return world.players.find((p) => p.id === world.controlledId) || null;
}

function staminaFactor(player) {
  return 0.72 + 0.28 * (player.stamina / 100);
}

function movePlayer(world, player, mx, my, dt, sprint) {
  const mag = length(mx, my);
  if (mag > 0.01) {
    const nx = mx / mag;
    const ny = my / mag;
    const dribbling = world.ball.owner === player;
    const speed = player.speed * staminaFactor(player)
      * (sprint ? SPRINT_MULT : 1) * (dribbling ? DRIBBLE_SPEED : 1);
    player.vx = nx * speed;
    player.vy = ny * speed;
    player.faceX = nx;
    player.faceY = ny;
    if (sprint && player.stamina > 0) player.stamina = Math.max(0, player.stamina - 14 * dt);
  } else {
    player.vx = 0;
    player.vy = 0;
    player.stamina = Math.min(100, player.stamina + 9 * dt);
  }
  player.x = clamp(player.x + player.vx * dt, PITCH.x + 12, PITCH.x + PITCH.width - 12);
  player.y = clamp(player.y + player.vy * dt, PITCH.y + 12, PITCH.y + PITCH.height - 12);
  if (player.role === 'GK') {
    const goal = ownGoal(player.team);
    const near = player.team === 0 ? goal.x + 130 : goal.x - 130;
    player.x = player.team === 0
      ? clamp(player.x, PITCH.x + 10, near)
      : clamp(player.x, near, PITCH.x + PITCH.width - 10);
  }
  player.kickCooldown = Math.max(0, player.kickCooldown - dt);
}

function doKick(world, player, dirX, dirY, power) {
  const mag = length(dirX, dirY) || 1;
  const speed = 330 + 640 * clamp(power, 0.15, 1);
  world.ball.vx = (dirX / mag) * speed;
  world.ball.vy = (dirY / mag) * speed;
  world.ball.owner = null;
  world.lastKickerName = player.name;
  // The kicker must not trap their own kick on the same step: the
  // ball starts overlapping them and would lose half its speed.
  world.ball.noTrapId = player.id;
  world.ball.noTrapUntil = world.clock + 0.3;
  player.kickCooldown = KICK_COOLDOWN;
  world.events |= EVENT_KICK;
}

function doShoot(world, player, power) {
  const goal = goalTarget(player.team);
  // Aim at the far corner from the shooter, with a little error.
  const corner = player.y < GOAL_CY ? 1 : -1;
  const aimY = GOAL_CY + corner * (GOAL.halfHeight - 22) + range(world.rng, -14, 14);
  doKick(world, player, goal.x - player.x, aimY - player.y, power);
  world.shots[player.team] += 1;
}

function doPass(world, player) {
  let best = null;
  let bestScore = -Infinity;
  for (const mate of world.players) {
    if (mate.team !== player.team || mate.id === player.id) continue;
    const dx = mate.x - player.x;
    const dy = mate.y - player.y;
    const dist = length(dx, dy);
    if (dist < 30 || dist > 520) continue;
    const align = (dx * player.faceX + dy * player.faceY) / (dist || 1);
    const score = align * 2 - dist / 400 + (mate.role === 'FW' ? 0.3 : 0);
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  if (!best) return;
  const lead = 0.25;
  const tx = best.x + best.vx * lead;
  const ty = best.y + best.vy * lead;
  doKick(world, player, tx - player.x, ty - player.y, 0.32);
  world.passes[player.team] += 1;
}

// The simple autopilot used by the screenshot scenes and the title
// attract mode: chase the ball, dribble up the pitch, shoot in range.
export function autopilotInput(world) {
  const player = controlledPlayer(world);
  if (!player) return { mx: 0, my: 0, kick: false, pass: false, sprint: false };
  const ball = world.ball;
  const hasBall = ball.owner === player;
  const goal = goalTarget(0);
  const distGoal = length(goal.x - player.x, goal.y - player.y);
  let nearestOpp = null;
  let nearestOppDist = Infinity;
  for (const opp of world.players) {
    if (opp.team !== 0) {
      const d = length(opp.x - player.x, opp.y - player.y);
      if (d < nearestOppDist) {
        nearestOppDist = d;
        nearestOpp = opp;
      }
    }
  }
  if (hasBall) {
    // Shoot with space from distance, or from close range even when
    // marked — a defender glued to the carrier must not veto every
    // shot, or nobody ever shoots.
    if (distGoal < 320 && (nearestOppDist > 55 || distGoal < 200) && world.clock >= player.nextDecide) {
      player.nextDecide = world.clock + 0.7;
      return { mx: 0, my: 0, kick: true, pass: false, sprint: false, power: 0.95 };
    }
    if (nearestOppDist <= 55 && distGoal < 320 && distGoal >= 200 && world.clock >= player.nextDecide && world.rng() < 0.5) {
      // In range but closed down: lay it off to a teammate.
      player.nextDecide = world.clock + 0.7;
      return { mx: 0, my: 0, kick: false, pass: true, sprint: false };
    }
    if (nearestOppDist <= 55) {
      // Shake the marker: veer away from them while going forward.
      return {
        mx: goal.x - player.x,
        my: (goal.y - player.y) * 0.5 + (player.y - nearestOpp.y) * 1.6,
        kick: false, pass: false, sprint: true,
      };
    }
    return {
      mx: goal.x - player.x, my: (goal.y - player.y) * 0.6,
      kick: false, pass: false, sprint: distGoal > 420,
    };
  }
  const ix = ball.x + ball.vx * 0.25;
  const iy = ball.y + ball.vy * 0.25;
  const near = length(ball.x - player.x, ball.y - player.y) < 34;
  return {
    mx: ix - player.x, my: iy - player.y,
    kick: near && distGoal < 420, pass: false,
    sprint: length(ix - player.x, iy - player.y) > 240, power: 0.8,
  };
}

function aiMove(world, player, dt) {
  const ball = world.ball;
  const goal = goalTarget(player.team);
  const own = ownGoal(player.team);
  const hasBall = ball.owner === player;
  const ballSpeed = length(ball.vx, ball.vy);

  if (player.role === 'GK') {
    const ballComingFast = ballSpeed > 500
      && ((player.team === 0 && ball.vx < 0) || (player.team === 1 && ball.vx > 0));
    const rushing = !ballComingFast && ballSpeed > 40 && ballSpeed < 400
      && length(ball.x - own.x, ball.y - own.y) < 110
      && ((player.team === 0 && ball.vx < -60) || (player.team === 1 && ball.vx > 60));
    if (rushing || (!ballComingFast && length(ball.x - own.x, ball.y - own.y) < 90)) {
      movePlayer(world, player, ball.x - player.x, ball.y - player.y, dt, false);
    } else if (ballComingFast) {
      // A hard shot beats a keeper who is still reading it: hold the
      // line and shade toward the middle of the mouth instead of
      // tracking the ball perfectly through the air.
      const targetX = own.x + TEAMS[player.team].attack * 26;
      movePlayer(world, player, targetX - player.x, (GOAL_CY - player.y) * 0.5, dt, false);
    } else {
      const targetY = clamp(ball.y, GOAL_CY - GOAL.halfHeight + 10, GOAL_CY + GOAL.halfHeight - 10);
      const targetX = own.x + TEAMS[player.team].attack * 26;
      movePlayer(world, player, targetX - player.x, (targetY - player.y) * 1.6, dt, false);
    }
    if (hasBall && player.kickCooldown <= 0) doPass(world, player);
    return;
  }

  if (hasBall) {
    const distGoal = length(goal.x - player.x, goal.y - player.y);
    const pressured = world.players.some((p) => p.team !== player.team
      && length(p.x - player.x, p.y - player.y) < 70);
    // Shooting and passing are decisions, re-made at most every 0.7 s,
    // not every step: otherwise a pressured carrier passes the ball
    // away the instant anyone gets close and never shoots.
    if (world.clock >= player.nextDecide) {
      if (distGoal < 330 && player.kickCooldown <= 0) {
        player.nextDecide = world.clock + 0.7;
        if (pressured && distGoal > 200) {
          // No room for the shot: keep the move alive with a pass.
          doPass(world, player);
        } else {
          doShoot(world, player, 0.65 + world.rng() * 0.3);
        }
        return;
      }
      if (pressured && world.rng() < 0.35) {
        player.nextDecide = world.clock + 0.7;
        doPass(world, player);
        return;
      }
      player.nextDecide = world.clock + 0.35;
    }
    // Dribble upfield, veering away from the nearest opponent.
    let mx = goal.x - player.x;
    let my = (goal.y - player.y) * 0.55;
    let nearest = null;
    let nearestDist = Infinity;
    for (const opp of world.players) {
      if (opp.team === player.team) continue;
      const d = length(opp.x - player.x, opp.y - player.y);
      if (d < nearestDist) {
        nearestDist = d;
        nearest = opp;
      }
    }
    if (nearest && nearestDist < 110) {
      my += (player.y - nearest.y) * 1.4;
      mx *= 0.7;
    }
    movePlayer(world, player, mx, my, dt, distGoal > 420 && nearestDist > 130);
    return;
  }

  // Chase the ball when this player is their team's closest outfielder.
  const chaser = nearestOutfield(world, player.team, ball.x, ball.y);
  const loose = ball.owner === null || ball.owner.team !== player.team;
  if (chaser === player && loose) {
    const ix = ball.x + ball.vx * 0.3;
    const iy = ball.y + ball.vy * 0.3;
    const dist = length(ix - player.x, iy - player.y);
    // Sprint to close down from distance; jockey when close, so the
    // carrier can actually shake a marker instead of being glued to.
    movePlayer(world, player, ix - player.x, iy - player.y, dt, dist > 220);
    if (ball.owner && ball.owner.team !== player.team
      && length(ball.x - player.x, ball.y - player.y) < 30
      && player.kickCooldown <= 0 && world.rng() < 0.6 * dt) {
      // A tackle is a gamble, not a certainty: a pressured carrier
      // usually keeps the ball, so attacks can build.
      doKick(world, player, goal.x - player.x, (goal.y - player.y) * 0.5, 0.3);
    }
    return;
  }

  // Otherwise hold shape, shifted a little toward the ball.
  const shiftX = (ball.x - (PITCH.x + PITCH.width / 2)) * 0.22;
  const shiftY = (ball.y - GOAL_CY) * 0.22;
  const tx = player.hx + shiftX;
  const ty = player.hy + shiftY;
  const dx = tx - player.x;
  const dy = ty - player.y;
  if (length(dx, dy) > 14) movePlayer(world, player, dx, dy, dt, false);
  else movePlayer(world, player, 0, 0, dt, false);
}

function updateBall(world, dt) {
  const ball = world.ball;
  if (ball.owner) {
    const owner = ball.owner;
    ball.x = owner.x + owner.faceX * (PLAYER_RADIUS + BALL_RADIUS + 1);
    ball.y = owner.y + owner.faceY * (PLAYER_RADIUS + BALL_RADIUS + 1);
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const damp = Math.exp(-BALL_FRICTION * dt);
  ball.vx *= damp;
  ball.vy *= damp;
  if (length(ball.vx, ball.vy) < 6) {
    ball.vx = 0;
    ball.vy = 0;
  }

  const left = PITCH.x;
  const right = PITCH.x + PITCH.width;
  const top = PITCH.y;
  const bottom = PITCH.y + PITCH.height;
  const inMouth = Math.abs(ball.y - GOAL_CY) < GOAL.halfHeight - 2;

  // A goal is the ball's centre crossing the goal line inside the mouth.
  // This check runs before the wall bounce below, or the net would
  // catch every shot and no goal could ever count.
  if (ball.x < left && inMouth) {
    onGoal(world, 1);
    return;
  }
  if (ball.x > right && inMouth) {
    onGoal(world, 0);
    return;
  }

  // Goal posts: small circles the ball bounces off.
  for (const px of [left, right]) {
    for (const py of [GOAL_CY - GOAL.halfHeight, GOAL_CY + GOAL.halfHeight]) {
      const dx = ball.x - px;
      const dy = ball.y - py;
      const d = length(dx, dy);
      const min = BALL_RADIUS + GOAL.postRadius;
      if (d > 0.01 && d < min) {
        const nx = dx / d;
        const ny = dy / d;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx -= 2 * dot * nx;
          ball.vy -= 2 * dot * ny;
          world.events |= EVENT_POST;
        }
        ball.x = px + nx * min;
        ball.y = py + ny * min;
      }
    }
  }

  // Walls: bounce everywhere except the goal mouths, where the ball
  // runs into the net and stops.
  if (ball.x - ball.radius < left) {
    if (inMouth) {
      ball.x = left - GOAL.depth + ball.radius;
      ball.vx = Math.abs(ball.vx) * 0.25;
    } else {
      ball.x = left + ball.radius;
      ball.vx = Math.abs(ball.vx) * 0.62;
      if (Math.abs(ball.vx) > 120) world.events |= EVENT_POST;
    }
  }
  if (ball.x + ball.radius > right) {
    if (inMouth) {
      ball.x = right + GOAL.depth - ball.radius;
      ball.vx = -Math.abs(ball.vx) * 0.25;
    } else {
      ball.x = right - ball.radius;
      ball.vx = -Math.abs(ball.vx) * 0.62;
      if (Math.abs(ball.vx) > 120) world.events |= EVENT_POST;
    }
  }
  if (ball.y - ball.radius < top) {
    ball.y = top + ball.radius;
    ball.vy = Math.abs(ball.vy) * 0.62;
  }
  if (ball.y + ball.radius > bottom) {
    ball.y = bottom - ball.radius;
    ball.vy = -Math.abs(ball.vy) * 0.62;
  }
}

function onGoal(world, scoringTeam) {
  world.score[scoringTeam] += 1;
  world.lastScorer = scoringTeam;
  world.lastScorerName = world.lastKickerName || TEAMS[scoringTeam].name;
  world.phase = PHASE_GOAL;
  world.phaseTimer = GOAL_BANNER_SECONDS;
  world.crowd = 1;
  world.events |= EVENT_GOAL | EVENT_WHISTLE;
  world.ball.owner = null;
  // Freeze the ball in the net.
  world.ball.vx *= 0.1;
  world.ball.vy *= 0.1;
}

function contactBall(world) {
  const ball = world.ball;
  if (ball.owner) return;
  const speed = length(ball.vx, ball.vy);
  for (const player of world.players) {
    if (player.id === ball.noTrapId && world.clock < ball.noTrapUntil) continue;
    const d = length(player.x - ball.x, player.y - ball.y);
    if (d < player.radius + ball.radius + 1) {
      if (player.role === 'GK' && speed > 420) {
        // A save, not a catch: parry the shot back into play.
        const away = TEAMS[player.team].attack;
        ball.vx = away * Math.abs(ball.vx) * 0.55;
        ball.vy = ball.vy * 0.4 + range(world.rng, -160, 160);
        const nx = (ball.x - player.x) / (d || 1);
        const ny = (ball.y - player.y) / (d || 1);
        ball.x = player.x + nx * (player.radius + ball.radius + 2);
        ball.y = player.y + ny * (player.radius + ball.radius + 2);
        world.events |= EVENT_POST;
        return;
      }
      if (player.role !== 'GK' && speed > 650) {
        // A driven shot deflects off a body instead of dying on it:
        // it stays live, can still find the net off a deflection, and
        // a blocked shot gives the keeper's defence a rebound to deal
        // with. Passes (slower) are cushioned below, never deflected.
        const nx = (ball.x - player.x) / (d || 1);
        const ny = (ball.y - player.y) / (d || 1);
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx = (ball.vx - 2 * dot * nx) * 0.6;
          ball.vy = (ball.vy - 2 * dot * ny) * 0.6;
        }
        ball.x = player.x + nx * (player.radius + ball.radius + 1);
        ball.y = player.y + ny * (player.radius + ball.radius + 1);
        world.events |= EVENT_POST;
        return;
      }
      if (speed > TRAP_SPEED) {
        ball.vx *= 0.42;
        ball.vy *= 0.42;
        // Push the ball out so it does not stick inside the player.
        const nx = (ball.x - player.x) / (d || 1);
        const ny = (ball.y - player.y) / (d || 1);
        ball.x = player.x + nx * (player.radius + ball.radius + 1);
        ball.y = player.y + ny * (player.radius + ball.radius + 1);
      } else {
        ball.owner = player;
      }
      return;
    }
  }
}

// Advance the world one fixed step. `ctrl` is the human input for the
// controlled player, or null for all-AI. Returns the event bitmask.
export function stepWorld(world, dt, ctrl) {
  world.events = EVENT_NONE;
  if (world.phase === PHASE_FULL) return world.events;
  if (world.phase === PHASE_GOAL || world.phase === PHASE_HALF) {
    world.phaseTimer -= dt;
    world.crowd = Math.max(0.15, world.crowd - 0.25 * dt);
    if (world.phaseTimer <= 0) {
      if (world.phase === PHASE_GOAL) {
        if (world.clock >= MATCH.halfSeconds * MATCH.halves) {
          world.phase = PHASE_FULL;
          world.events |= EVENT_FULL | EVENT_WHISTLE;
        } else if (world.clock >= MATCH.halfSeconds && world.half === 1) {
          world.phase = PHASE_HALF;
          world.phaseTimer = HALF_BANNER_SECONDS;
          world.half = 2;
          world.events |= EVENT_HALF | EVENT_WHISTLE;
        } else {
          kickoff(world, 1 - world.lastScorer);
          world.events |= EVENT_WHISTLE;
        }
      } else {
        kickoff(world, 1);
        world.events |= EVENT_WHISTLE;
      }
    }
    return world.events;
  }
  if (world.phase !== PHASE_PLAY) return world.events;

  world.clock += dt;
  world.crowd = Math.max(0.15, world.crowd - 0.12 * dt);
  world.controlTimer -= dt;
  if (world.controlTimer <= 0) {
    pickControlled(world);
    world.controlTimer = 0.4;
  }

  const controlled = controlledPlayer(world);
  for (const player of world.players) {
    if (player.id === world.controlledId && ctrl) {
      movePlayer(world, player, ctrl.mx, ctrl.my, dt, !!ctrl.sprint);
      if (ctrl.kick && world.ball.owner === player && player.kickCooldown <= 0) {
        const goal = goalTarget(0);
        const distGoal = length(goal.x - player.x, goal.y - player.y);
        const corner = player.y < GOAL_CY ? 1 : -1;
        const aimY = distGoal < 340
          ? GOAL_CY + corner * (GOAL.halfHeight - 24)
          : GOAL_CY + (ctrl.aimY || 0) * 120;
        doKick(world, player, goal.x - player.x, aimY - player.y, ctrl.power ?? 0.7);
        world.shots[0] += 1;
      } else if (ctrl.pass && world.ball.owner === player && player.kickCooldown <= 0) {
        doPass(world, player);
      }
    } else {
      aiMove(world, player, dt);
    }
  }

  // Keep players from standing on top of each other.
  for (let i = 0; i < world.players.length; i += 1) {
    for (let j = i + 1; j < world.players.length; j += 1) {
      const a = world.players[i];
      const b = world.players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = length(dx, dy);
      const min = a.radius + b.radius - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
      }
    }
  }

  contactBall(world);
  updateBall(world, dt);

  if (world.phase === PHASE_PLAY) {
    if (world.clock >= MATCH.halfSeconds * MATCH.halves) {
      world.phase = PHASE_FULL;
      world.events |= EVENT_FULL | EVENT_WHISTLE;
    } else if (world.clock >= MATCH.halfSeconds && world.half === 1) {
      world.phase = PHASE_HALF;
      world.phaseTimer = HALF_BANNER_SECONDS;
      world.half = 2;
      world.events |= EVENT_HALF | EVENT_WHISTLE;
    }
  }
  return world.events;
}

// Match clock as the scoreboard shows it: minutes and seconds of a
// 90-minute match, two 45-minute halves.
export function clockText(world) {
  const totalMinutes = world.clock * 0.75;
  const minutes = Math.floor(totalMinutes);
  const seconds = Math.floor((totalMinutes - minutes) * 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function matchResult(world) {
  if (world.score[0] > world.score[1]) return 'Harbor Gulls win it!';
  if (world.score[1] > world.score[0]) return 'Ember Foxes win it!';
  return 'All square — a draw.';
}
