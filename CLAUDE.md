# Last Light

Browser survival shooter by Playgrain. The full brief is `docs/DESIGN.md`; update it when the design changes.

## Commands

- `npm run dev`: dev server
- `npm run check`: linter, tests, type check, build. Must pass before a milestone is called done.
- `npm run balance`: survival statistics for bots of four skill levels. Run it before and after changing numbers. 60 runs are noisy: small differences mean nothing.

Balance bots are only a rough guide: without a reaction delay they play far better than people.

## Design pillars, in order

1. **Light is everything.** Health, ammo and vision are one number. Never add another bar.
2. **Spending should hurt a little.** Each shot is a small gamble.
3. **The dark is scary but fair.** Always a visible or audible warning before damage.
4. **Instant fun.** Playing within 5 s of loading, new run within 1 s of dying.

## Architecture

- `src/config.ts`: every tunable number, with its unit.
- `src/sim/`: the game rules. No browser APIs and no `Math.random` (the linter enforces both). `World.step()` advances one 1/60 s step.
- `src/render/`, `src/audio/`: read the world, never change it. `fx.ts` owns particles, shake and flashes, with its own random generator.
- `src/audio/music.ts`: the generated music. `main.ts` describes the moment with `mood()` every frame.
- `src/input/`: keyboard, mouse, touch and gamepad. Writes `world.commands`. Bots write the same object. `input.device` is what the player used last.
- `src/ui/`: HTML over the canvas. `debug.ts` is loaded only in development.
- `src/render/quality.ts`: draws less when frames run slow.
- `src/storage.ts`: best results, settings and the finished introduction in localStorage, as one object. Must never throw.
- `src/main.ts`: fixed-step loop, screen state, and passing events along.

The sim reports what happened through `world.events`. `main.ts` hands each event to effects and sound, then empties the list.
The camera lives in the sim because spawn points depend on what is visible. Shake is added only when drawing.

## Conventions

- Distances are world units (the view is always 720 high), times are seconds.
- Entities live in a `Pool`. `add()` returns a recycled object, so set every field. Loop backwards when removing.
- Entities keep `prevX`/`prevY` for interpolation. Set them too when placing something.
- Dead enemies stay in the pool until `removeDead()`, so grid indexes stay valid within a step.
- Imports include the `.ts` extension, so Node can run the sim directly (`scripts/balance.ts`).
- TypeScript stays at 6.0 until typescript-eslint supports 7.
- `player.lastLight > 0` means the Last Light state. Light is 0 in it, and `gainLight` relights.
- Use mouse events for buttons: pointer events miss a second button pressed while the first is held.
- Never read an upgradable number from `config.ts` directly. Use the functions in `sim/upgrades.ts` (`fireRate(w)`, `maxLight(w)`).
- While `world.offers` is set, `step()` does nothing until `chooseUpgrade()` is called.
- The boss is `world.boss`, not an enemy in the pool. Anything that damages enemies must also call `damageBoss()`.
- `world.lesson` is set during the one-time introduction (`sim/lesson.ts`, texts in `ui/lessonText.ts`). It stops the clock, spawning, drain and death. CSS shows and hides HUD parts through `data-lesson`. To see it again, remove `last-light` from localStorage.
- `world.won` freezes the world until `continueIntoNight()`. `main.ts` plays freeze, dawn and victory screen in that time.
- Settings are one shared object, changed in place by `Screens`. Effects and rendering read it as `fx.settings`.
- Text that depends on the input device uses `perDevice()` in `screens.ts`; CSS shows the right part through `data-device`.
- Any new flash or blink must respect `settings.reducedFlashing`.
- No runtime dependencies, image files, audio files or network requests.

## Status

All 6 milestones are done. The game is all rights reserved (`LICENSE`).
`.github/workflows/pages.yml` publishes to GitHub Pages and runs only by hand. Never start it without being asked.
