# Last Light

You carry the last lantern in an endless night. Its light is your health, your ammunition and your vision. Every shot makes your world darker.

A top-down survival shooter for the browser, by Playgrain. It has no runtime dependencies and makes no network requests after loading.

**Status:** milestone 5 of 6 (polish).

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
