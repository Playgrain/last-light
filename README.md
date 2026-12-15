# Last Light

You carry the last lantern in an endless night. Its light is your health, your ammunition and your vision. Every shot makes your world darker.

A top-down survival shooter for the browser, by Playgrain. It has no runtime dependencies and makes no network requests after loading.

**Status:** milestone 4 of 6 (boss and ending). Keyboard and mouse only for now.

## Controls

| Action | Input |
|---|---|
| Move | WASD or arrows |
| Aim and shoot | Mouse, hold the left button |
| Dash | Space or Shift |
| Flare | E or right mouse button |
| Choose an upgrade | Click, 1 to 3, or left/right and Enter |
| Pause | Esc or P |
| Restart after death | Click, Space or Enter |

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
