# Last Light

You carry the last lantern in an endless night. Its light is your health, your ammunition and your vision. Every shot makes your world darker.

A top-down survival shooter for the browser, by Playgrain. It has no runtime dependencies and makes no network requests after loading.

## How to play

- Survive until the Eclipse rises at 7:00, then defeat it to bring the dawn. A win takes about 8 minutes.
- Shooting, dashing and flaring all burn light. Dead enemies drop embers that give it back.
- Glowing blooms restore more light. A glint at the edge of the screen points to them.
- At 0 light you get one last chance: reach any ember before the spark dies.
- Embers also raise your level. Each level lets you pick 1 of 3 upgrades.
- After a win you can continue into an endless night.

## Controls

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Move | WASD or arrows | Left thumb | Left stick |
| Aim and shoot | Mouse, hold the left button | Right thumb | Right stick |
| Dash | Space or Shift | Dash button | A or right trigger |
| Flare | E or right mouse button | Flare button | X or left trigger |
| Choose an upgrade | Click, 1 to 3, or left/right and Enter | Tap | Left stick or D-pad, then A |
| Pause | Esc or P | Pause button | Start |
| Restart after death | Click, Space or Enter | Tap | A |

Settings: music and effects volume, screen shake, reduced flashing, high-contrast enemies and auto-fire.

## Run, test and build

Needs Node 24 or newer.

```sh
npm install
npm run dev       # play at the address it prints, reloads on every change
npm run check     # linter, tests, type check and production build
npm run balance   # how long bots of different skill survive
npm run preview   # serve the production build from dist/
```

In development, the backquote key or F2 opens the debug panel.

## Publish to GitHub Pages

Nothing is published automatically. The workflow in `.github/workflows/pages.yml` runs only when you start it.

1. Once, in the repository settings under Pages, set the source to "GitHub Actions". On GitHub's free plan this needs a public repository.
2. Under Actions, choose "Deploy to GitHub Pages", then "Run workflow". It runs all checks first and publishes only if they pass.

The build in `dist/` is plain static files with relative paths, so it also works from any folder on any web host.

## Project layout

- `src/config.ts`: every tunable number, with its unit
- `src/sim/`: the game rules, which run without a browser
- `src/render/`, `src/audio/`, `src/input/`, `src/ui/`: drawing, sound, controls and menus
- `tests/`: rule tests, and bots that play whole runs
- `docs/DESIGN.md`: the design brief and every change made to it

## License

Copyright (c) 2026 Playgrain. All rights reserved. See [LICENSE](LICENSE).
