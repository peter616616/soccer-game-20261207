// All canvas drawing: the stands and crowd, the marked pitch, the
// goals, players, ball, scoreboard and every screen overlay. It only
// reads the world, so a screenshot render and a live frame draw the
// same thing from the same state.
import { CANVAS, GOAL, GOAL_CY, PITCH, TEAMS } from './config.js';
import { clockText, matchResult } from './world.js';
import { mulberry32 } from './random.js';

const KEEPER_SHIRTS = ['#f5c518', '#7b5cff'];
const SKIN_TONES = ['#e8b98d', '#c98d5f', '#8d5a3b', '#f0c8a0', '#6e4423'];

// Fixed crowd: the same dots every frame, seeded once, so renders are
// deterministic. Each dot knows its seat and a bounce phase.
const CROWD = (() => {
  const rng = mulberry32(20261207);
  const dots = [];
  const zones = [
    { x0: 8, x1: 62, y0: 100, y1: 764 },
    { x0: 1218, x1: 1272, y0: 100, y1: 764 },
    { x0: 76, x1: 1204, y0: 60, y1: 90 },
    { x0: 76, x1: 1204, y0: 776, y1: 796 },
  ];
  const palette = ['#e8e4d8', '#d8d2c2', '#c9b8a3', '#9fb3c8', '#c88d7a', '#8fae94', '#b9a7c9'];
  for (const zone of zones) {
    const count = Math.floor(((zone.x1 - zone.x0) * (zone.y1 - zone.y0)) / 95);
    for (let i = 0; i < count; i += 1) {
      dots.push({
        x: zone.x0 + rng() * (zone.x1 - zone.x0),
        y: zone.y0 + rng() * (zone.y1 - zone.y0),
        color: palette[Math.floor(rng() * palette.length)],
        phase: rng() * Math.PI * 2,
        size: 2 + rng() * 1.6,
      });
    }
  }
  return dots;
})();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStands(ctx, world) {
  ctx.fillStyle = '#1d2b45';
  ctx.fillRect(0, 56, CANVAS.width, CANVAS.height - 56);
  // Advertising boards around the pitch.
  ctx.fillStyle = '#f2ede2';
  ctx.fillRect(PITCH.x - 6, PITCH.y - 6, PITCH.width + 12, 4);
  ctx.fillRect(PITCH.x - 6, PITCH.y + PITCH.height + 2, PITCH.width + 12, 4);
  const bounce = world.crowd;
  for (const dot of CROWD) {
    const lift = Math.max(0, Math.sin(world.clock * 7 + dot.phase)) * bounce * 5;
    ctx.fillStyle = dot.color;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y - lift, dot.size, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPitch(ctx) {
  // Mow stripes.
  const stripes = 10;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e4f' : '#2a8f47';
    ctx.fillRect(PITCH.x + (i * PITCH.width) / stripes, PITCH.y, PITCH.width / stripes + 1, PITCH.height);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  ctx.strokeRect(PITCH.x, PITCH.y, PITCH.width, PITCH.height);
  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(PITCH.x + PITCH.width / 2, PITCH.y);
  ctx.lineTo(PITCH.x + PITCH.width / 2, PITCH.y + PITCH.height);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, GOAL_CY, 78, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(PITCH.x + PITCH.width / 2, GOAL_CY, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes and arcs, both ends.
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 0 ? 1 : -1;
    ctx.strokeRect(
      side === 0 ? PITCH.x : PITCH.x + PITCH.width - 150,
      GOAL_CY - 150, 150, 300,
    );
    ctx.strokeRect(
      side === 0 ? PITCH.x : PITCH.x + PITCH.width - 62,
      GOAL_CY - 96, 62, 192,
    );
    ctx.beginPath();
    ctx.arc(gx + dir * 108, GOAL_CY, 62, side === 0 ? -Math.PI / 3 : Math.PI * 2 / 3, side === 0 ? Math.PI / 3 : Math.PI * 4 / 3);
    ctx.stroke();
    // Penalty spot.
    ctx.beginPath();
    ctx.arc(gx + dir * 108, GOAL_CY, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Corner arcs.
  for (const cx of [PITCH.x, PITCH.x + PITCH.width]) {
    for (const cy of [PITCH.y, PITCH.y + PITCH.height]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 14, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const gx = side === 0 ? PITCH.x : PITCH.x + PITCH.width;
    const dir = side === 0 ? -1 : 1;
    const x0 = side === 0 ? gx - GOAL.depth : gx;
    // Net.
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(x0, GOAL_CY - GOAL.halfHeight, GOAL.depth, GOAL.halfHeight * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i += 1) {
      const y = GOAL_CY - GOAL.halfHeight + (i * GOAL.halfHeight * 2) / 5;
      ctx.beginPath();
      ctx.moveTo(x0, y);
      ctx.lineTo(x0 + GOAL.depth, y);
      ctx.stroke();
    }
    // Frame and posts.
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(gx, GOAL_CY - GOAL.halfHeight);
    ctx.lineTo(gx + dir * GOAL.depth, GOAL_CY - GOAL.halfHeight);
    ctx.lineTo(gx + dir * GOAL.depth, GOAL_CY + GOAL.halfHeight);
    ctx.lineTo(gx, GOAL_CY + GOAL.halfHeight);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const py of [GOAL_CY - GOAL.halfHeight, GOAL_CY + GOAL.halfHeight]) {
      ctx.beginPath();
      ctx.arc(gx, py, GOAL.postRadius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBall(ctx, world) {
  const ball = world.ball;
  const speed = Math.hypot(ball.vx, ball.vy);
  // Motion trail so the ball reads at speed.
  if (speed > 240) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ball.x - (ball.vx / speed) * 26, ball.y - (ball.vy / speed) * 26);
    ctx.lineTo(ball.x, ball.y);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 3, ball.y + 5, ball.radius, ball.radius * 0.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1c2733';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1c2733';
  ctx.beginPath();
  ctx.arc(ball.x, ball.y, 3.2, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2 + ball.x * 0.01;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * 6.4, ball.y + Math.sin(a) * 6.4, 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlayer(ctx, world, player) {
  const team = TEAMS[player.team];
  const isControlled = player.id === world.controlledId;
  const isKeeper = player.role === 'GK';
  const shirt = isKeeper ? KEEPER_SHIRTS[player.team] : team.shirt;
  const dark = isKeeper ? shirt : team.shirtDark;

  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(player.x + 2, player.y + 12, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isControlled) {
    ctx.strokeStyle = '#ffd83d';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(player.x, player.y, player.radius + 6, 0, Math.PI * 2);
    ctx.stroke();
    // Stamina bar above the controlled player.
    const w = 36;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(player.x - w / 2, player.y - 34, w, 5);
    ctx.fillStyle = player.stamina > 30 ? '#37d67a' : '#ff5a4e';
    ctx.fillRect(player.x - w / 2, player.y - 34, w * (player.stamina / 100), 5);
    // Marker triangle.
    ctx.fillStyle = '#ffd83d';
    ctx.beginPath();
    ctx.moveTo(player.x, player.y - 40);
    ctx.lineTo(player.x - 6, player.y - 48);
    ctx.lineTo(player.x + 6, player.y - 48);
    ctx.closePath();
    ctx.fill();
  }

  // Body: shirt circle with a darker ring, shorts wedge, head.
  ctx.fillStyle = shirt;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = team.shorts;
  ctx.beginPath();
  ctx.arc(player.x, player.y + 7, 8, 0, Math.PI);
  ctx.fill();
  const skin = SKIN_TONES[player.id % SKIN_TONES.length];
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(player.x + player.faceX * 3, player.y - 4 + player.faceY * 3, 6.5, 0, Math.PI * 2);
  ctx.fill();
  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(player.x + player.faceX * 8, player.y + player.faceY * 8);
  ctx.lineTo(player.x + player.faceX * 16, player.y + player.faceY * 16);
  ctx.stroke();
  // Shirt number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(player.num), player.x, player.y + 1);
}

function drawScoreboard(ctx, world, muted) {
  ctx.fillStyle = '#101c2e';
  ctx.fillRect(0, 0, CANVAS.width, 56);
  ctx.fillStyle = '#ffd83d';
  ctx.fillRect(0, 56, CANVAS.width, 3);
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillStyle = TEAMS[0].shirt;
  ctx.fillText(TEAMS[0].name.toUpperCase(), 24, 24);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  const scoreText = `${world.score[0]}  –  ${world.score[1]}`;
  ctx.font = 'bold 28px sans-serif';
  ctx.fillText(scoreText, CANVAS.width / 2 - 60, 26);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#ffd83d';
  ctx.fillText(clockText(world), CANVAS.width / 2 + 90, 26);
  ctx.font = '13px sans-serif';
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText(world.half === 1 ? '1ST HALF' : '2ND HALF', CANVAS.width / 2 + 90, 46);
  ctx.textAlign = 'right';
  ctx.fillStyle = TEAMS[1].shirt;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(TEAMS[1].name.toUpperCase(), CANVAS.width - 24, 24);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = '#7d8ea6';
  ctx.textAlign = 'left';
  ctx.fillText('WASD / arrows move · SPACE shoot · X pass · SHIFT sprint', 24, 46);
  ctx.textAlign = 'right';
  ctx.fillText(muted ? 'MUTED (M)' : 'SOUND ON (M) · PAUSE (P)', CANVAS.width - 24, 46);
}

function banner(ctx, title, sub, color) {
  ctx.fillStyle = 'rgba(10,18,30,0.72)';
  ctx.fillRect(0, 300, CANVAS.width, 190);
  ctx.fillStyle = color;
  ctx.fillRect(0, 300, CANVAS.width, 5);
  ctx.fillRect(0, 485, CANVAS.width, 5);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText(title, CANVAS.width / 2, 372);
  if (sub) {
    ctx.font = '22px sans-serif';
    ctx.fillStyle = '#d7e0ec';
    ctx.fillText(sub, CANVAS.width / 2, 448);
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8,16,28,0.78)';
  ctx.fillRect(0, 56, CANVAS.width, CANVAS.height - 56);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd83d';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('5-A-SIDE STREET SOCCER', CANVAS.width / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 76px sans-serif';
  ctx.fillText('HARBOR CITY', CANVAS.width / 2, 268);
  ctx.fillText('KICKOFF', CANVAS.width / 2, 348);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = '20px sans-serif';
  ctx.fillText('Harbor Gulls vs Ember Foxes — two 45-minute halves, first to the final whistle.', CANVAS.width / 2, 412);
  ctx.fillStyle = '#d7e0ec';
  ctx.font = '18px sans-serif';
  ctx.fillText('Move: WASD or arrow keys · Shoot: hold SPACE, release to strike · Pass: X', CANVAS.width / 2, 470);
  ctx.fillText('Sprint: SHIFT (drains stamina) · Mouse: click to run there, click near the ball to shoot', CANVAS.width / 2, 500);
  ctx.fillText('Pause: P · Mute: M · You control the ringed Gull — the game auto-switches to the Gull nearest the ball.', CANVAS.width / 2, 530);
  ctx.fillStyle = '#ffd83d';
  ctx.font = 'bold 28px sans-serif';
  const blink = Math.floor(world.clock * 2) % 2 === 0;
  if (blink) ctx.fillText('PRESS ENTER TO KICK OFF', CANVAS.width / 2, 606);
  ctx.fillStyle = '#7d8ea6';
  ctx.font = '15px sans-serif';
  ctx.fillText('An original game — no real clubs, no licensed players. The crowd is already buzzing behind you.', CANVAS.width / 2, 668);
}

function drawFullTime(ctx, world) {
  ctx.fillStyle = 'rgba(8,16,28,0.82)';
  ctx.fillRect(0, 56, CANVAS.width, CANVAS.height - 56);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd83d';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('FULL TIME', CANVAS.width / 2, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText(`${TEAMS[0].short}  ${world.score[0]} – ${world.score[1]}  ${TEAMS[1].short}`, CANVAS.width / 2, 300);
  ctx.font = 'bold 30px sans-serif';
  ctx.fillStyle = '#d7e0ec';
  ctx.fillText(matchResult(world), CANVAS.width / 2, 372);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText(
    `Shots — Gulls ${world.shots[0]} · Foxes ${world.shots[1]}      Passes — Gulls ${world.passes[0]} · Foxes ${world.passes[1]}`,
    CANVAS.width / 2, 436,
  );
  ctx.fillStyle = '#ffd83d';
  ctx.font = 'bold 26px sans-serif';
  const blink = Math.floor(world.clock * 2) % 2 === 0;
  if (blink) ctx.fillText('PRESS R TO PLAY AGAIN', CANVAS.width / 2, 540);
}

// Draw one frame. `screen` is the overlay to show: title, play,
// goal, halftime, fulltime or paused.
export function drawScene(ctx, world, screen, muted) {
  ctx.clearRect(0, 0, CANVAS.width, CANVAS.height);
  ctx.fillStyle = '#101c2e';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  drawStands(ctx, world);
  drawPitch(ctx);
  drawGoals(ctx);
  const ballOwnerFirst = world.ball.owner;
  for (const player of world.players) {
    if (ballOwnerFirst && player.id === ballOwnerFirst.id) continue;
    drawPlayer(ctx, world, player);
  }
  if (ballOwnerFirst) drawPlayer(ctx, world, ballOwnerFirst);
  drawBall(ctx, world);
  drawScoreboard(ctx, world, muted);
  if (screen === 'title') drawTitle(ctx, world);
  else if (screen === 'goal') {
    const team = TEAMS[world.lastScorer];
    banner(ctx, 'GOAL!', `${team.name} score — ${world.lastScorerName} finds the net. ${world.score[0]} – ${world.score[1]}`, '#37d67a');
  } else if (screen === 'halftime') {
    banner(ctx, 'HALF TIME', `Gulls ${world.score[0]} – ${world.score[1]} Foxes · second half coming up`, '#ffd83d');
  } else if (screen === 'fulltime') {
    drawFullTime(ctx, world);
  } else if (screen === 'paused') {
    banner(ctx, 'PAUSED', 'Press P to get back to the match', '#9fb3c8');
  }
}
