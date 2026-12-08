# Meadow League Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/rapid-marten-65/meadow-league-soccer/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/rapid-marten-65/meadow-league-soccer/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An original seven-a-side football game for the desktop browser, built for
make.fun's best-soccer-game bounty. The **Crimson Comets** (you) take on the
**Azure Rovers** (the computer) on a striped pitch in a speckled stadium bowl:
pass it around, press and tackle, charge your shots, beat the keeper, and win
the Meadow Cup before the clock runs out.

## Play it

Serve the `game/` folder with any static file server — from this repository,
`node serve.ts` does it — and open `game/index.html` in desktop Chrome. The
game loads nothing from the network; every file it needs lives under `game/`.

Pick a match length on the title screen (1, 2 or 4 minutes), then:

| Action | Keys |
| --- | --- |
| Move | Arrow keys or WASD, or hold the mouse on the pitch |
| Pass (with the ball) | J or Z — aimed by your run or the mouse |
| Standing tackle (without it) | J or Z |
| Shoot — hold to charge, release to fire | K or X |
| Slide tackle (without the ball) | K or X |
| Sprint | Shift (watch the stamina bar) |
| Switch player | Q, E, L or C |
| Pause | P |
| Sound on/off | M |
| Start / play again | Enter or click |

Shots can be lifted over a block and under the bar; a fierce one may be
parried by the keeper, a soft one caught and launched back upfield. Corners,
throw-ins and goal kicks restart play, goals bring confetti and a roar from
the crowd, and the final whistle ends the match with the result and the shot
count.

## The entry

- `main.ts` — the hand-in program (Node 22, standard library only): copies
  `game/` and `screenshots/` to the output directory and writes
  `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
- `game/` — the game itself: `index.html` and ES modules under `src/`, one
  job each — `config.js` (tuning and teams), `random.js` (seeded RNG),
  `audio.js` (synthesised WebAudio sound), `input.js` (keyboard and mouse),
  `ball.js`, `player.js`, `ai.js` (the brains), `match.js` (the rules and
  the clock), `render.js` (the drawing) and `main.js` (the loop).
- `screenshots/` — four real renders of the game, staged with the game's own
  `?shot=start|play|goal|end&seed=N` scenes (see `shots.json`), never edited.
- `LICENSE` — MIT.

Run the hand-in locally with:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

<sub>Entered on [make.fun](https://make.fun/?ref=ps29jqnm&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
