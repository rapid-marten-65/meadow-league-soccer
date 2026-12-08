# Meadow League Soccer

A seven-a-side browser soccer game on a village green: Meadow Rovers (you, in green) against Ember Athletic (in orange), over two short halves with a scoreboard clock that races to 45:00 each half.

![Competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)
![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/rapid-marten-65/meadow-league-soccer/rank.svg)
![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/rapid-marten-65/meadow-league-soccer/reward.svg)

Entered in the make.fun bounty [Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600).

## Play

Open `game/index.html` through any static file server (for example `npx serve game`) in a desktop browser. No build step and no network requests: every script and style lives under `game/`.

- Move: WASD or arrow keys
- Sprint: Shift, while stamina lasts
- Pass: J or P - the ball is played ahead of your most open teammate
- Shoot: K or Space for the far corner, or click the spot you want to aim at

The gold ring marks your player and jumps to the Rover nearest the ball. Teammates hold a formation that leans toward play, Ember's nearest two press the carrier, and both goalkeepers parry shots back into play instead of swallowing them. Goals bring confetti, a synthesized crowd, and a kickoff for the side that conceded. At full time the result screen names the winner.

## Layout

- `game/index.html` and `game/style.css` - page, scoreboard, clock and menus
- `game/src/config.js` - pitch, match length, clubs and formation
- `game/src/input.js` - keyboard and mouse state
- `game/src/players.js` - squads, movement, stamina and team brains
- `game/src/ball.js` - ball physics, passes and shots
- `game/src/match.js` - clock, halves, goals, tackles and saves
- `game/src/render.js` - canvas drawing of pitch, players and ball
- `game/src/audio.js` - synthesized whistle, kicks and crowd
- `game/src/main.js` - wiring and the frame loop
- `main.ts` - the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json`
- `screenshots/` - four real renders of the game in a browser

## License

MIT - see `LICENSE`.
