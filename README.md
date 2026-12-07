# soccer-game-20261207

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/peter616616/soccer-game-20261207/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/peter616616/soccer-game-20261207/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Harbor City Kickoff — an original 5-a-side street-soccer game in plain
JavaScript and Canvas: Harbor Gulls vs Ember Foxes, two 45-minute halves,
a scoreboard and a clock, and a match that ends with a result.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no
network requests — `game/` is static files only.

To hand the game in the way the bounty grades it:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## How to play

You control the ringed Gull — the game auto-switches to the Gull nearest
the ball. Score more than the Foxes before the final whistle.

- **Move:** WASD or arrow keys. Click the pitch to run there.
- **Shoot:** hold SPACE to charge, release to strike. A quick tap is a
  soft shot; a full charge is a driven one. Click near the ball to shoot
  toward the click.
- **Pass:** X. Passes lead the receiver.
- **Sprint:** SHIFT. Sprinting drains stamina (the bar above your
  player); tired players run slower.
- **Pause:** P. **Mute:** M. **Restart after full time:** R.
  **Kick off:** ENTER.

## Design choices

- **Two teams, one brain each:** every outfield player runs the same
  decision loop — chase the ball when closest, hold formation shifted
  toward play otherwise, dribble upfield, pass when closed down, shoot
  in range. Keepers track the ball, rush loose balls and parry hard
  shots back into play instead of catching them.
- **Shots are decisions, not spam:** shooting and passing are re-decided
  at most every 0.7 s, so a pressured carrier dribbles or lays the ball
  off instead of passing it away the instant anyone gets close.
  Tackles are a gamble (about 60% a second of pressure), so attacks
  can actually build.
- **The ball is honest:** friction, post bounces, a net that catches
  the ball, and a kicker who cannot trap their own kick. A driven ball
  is cushioned by the first body it hits, not caught.
- **The crowd reacts:** the stands bounce when a goal goes in, and the
  scoreboard, clock and half update live. Sound is synthesized WebAudio
  (whistle, kick thump, crowd cheer) — no audio files.
- **Deterministic screenshots:** `?shot=start|play|end&seed=1` stages
  the real simulation forward from a seeded world, so each screenshot
  is a real render of the game, reproducible from the same seed.

## Known limits

- 5-a-side on one pitch; no throw-ins, corners or offside — a ball that
  leaves the pitch bounces back in, arcade style.
- The match is two 60-second halves (shown as 45-minute halves on the
  clock), so a full game takes about two minutes.
- The AI is deliberately beatable: it chases hard but tackles are a
  gamble, and the keeper holds the line against driven shots.
- Sound needs a user gesture first (browser autoplay rules); the game
  plays silently before that.

## Verification evidence

- `node --check` passes on every file under `game/src/`.
- Headless simulation of the real rules: `?shot=start` stages the title
  over a live 5-second attract match; `?shot=play` reaches 26 seconds
  of play at 1–0; `?shot=end` plays the match out to a full-time
  result (seed 1: Gulls 1–0 Foxes). Shot staging is deterministic —
  the same seed stages the same frame.
- Play-tested in desktop Chrome via the local server: title → kickoff
  → move, pass, shoot, goal banner → half time → full-time screen →
  restart with R. Scoreboard and clock update through the match.
- `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` exits 0 and
  writes `out/dossier.json` inside the bounty caps.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
