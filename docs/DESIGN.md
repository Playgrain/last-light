# Build "Last Light", a browser game by Playgrain

You are the lead developer and game designer on this project. Build the game described below from scratch. I will playtest it and steer by describing how it feels, so keep it running and easy to change at all times.

## 1. Where to work

- You are running in a parent folder that holds one subfolder per repository. Create a new subfolder named `last-light` and do all work inside it. Do not read or change sibling folders.
- If `last-light` already exists and is not empty, stop and ask me before touching it.
- Run `git init` inside `last-light` with `main` as the default branch. Never make the parent folder a repository.
- Commit locally after each working step, with short, clear messages.
- The repo will live at `https://github.com/Playgrain/last-light`. Do not create the remote, push or deploy until I ask.

## 2. The game in brief

- **Pitch:** You carry the last lantern in an endless night. Its light is your health, your ammunition and your vision. Every shot makes your world darker.
- **Genre:** top-down arcade survival shooter with light roguelike upgrades.
- **Platform:** modern desktop and mobile browsers, single player, fully offline after loading.
- **Run length:** about 8 minutes for a win. Most early runs should end in 2 to 4 minutes.
- **Goal:** survive until the boss arrives at 7:00, then defeat it to bring the dawn.

### Design pillars

When a decision is unclear, choose what serves these, in this order:

1. **Light is everything.** Health, ammo and vision are one number. Never add a separate health bar, ammo count or mana.
2. **Spending should hurt a little.** Each shot is a small gamble: kill something and earn the light back, or miss and go darker.
3. **The dark is scary but fair.** The player must always have a visible or audible warning before being hurt.
4. **Instant fun.** From page load to playing in under 5 seconds, and from death to a new run in under 1 second.

## 3. Core loop

1. Move through the dark arena while enemies close in.
2. Spend light to shoot them.
3. Dead enemies drop glowing embers. Collect them to regain light and fill the level bar.
4. On level-up, pick 1 of 3 upgrades.
5. Enemies get more numerous and more varied until the boss arrives.

## 4. Rules and starting numbers

All numbers here are untested starting values. Put every one in a single file, `src/config.ts`, with a comment giving its unit, and tune them as you test. Distances are in world units, where the visible height of the game is always 720 units.

### Light

| Rule | Value |
|---|---|
| Maximum and starting light | 100 |
| Light radius | 90 + 2.6 x current light |
| Passive drain | 0.8 per second |
| Shot cost | 1.5 |
| Dash cost | 4 |
| Flare cost | 25 |
| Basic ember | restores 4 |

- Animate the radius smoothly toward its target, so it never jumps.
- A shot, dash or flare is refused if it would leave less than 1 light. Play a soft "empty" sound and make the lantern sputter. Spending can never kill the player.

### Last Light state

This is the signature moment of the game, so give it extra care.

- When drain or damage brings light to 0, the player does not die at once. The lantern shrinks to a spark, music drops away and a heartbeat plays.
- The player gets 1 second of invulnerability and then has to grab any ember before a 6-second timer ends. The timer includes that first second.
- While in this state the player moves 15% faster, cannot shoot, dash or flare, and dies from any hit.
- Embers stay visible through the darkness, with a faint trail pointing to the nearest one. If no ember is within 500 units, spawn one 300 to 450 units away, inside the arena and not on top of an enemy.
- Collecting an ember relights the lantern to 20 light, with a warm burst that pushes nearby enemies away.
- Each further use in the same run shortens the timer by 1 second, down to a minimum of 3.

### Player

- Moves at 230 units per second in 8 directions or any analog direction. Use quick acceleration (about 0.08 seconds to full speed) so it feels responsive and not slippery.
- Hit circle radius is 12, smaller than the drawn character.
- **Shoot:** hold to fire 4 bolts per second toward the aim point. Bolts move at 700 units per second, deal 1 damage, live for 0.9 seconds and cast a small moving light.
- **Dash:** a 150-unit burst in the movement direction over 0.15 seconds, with invulnerability during it and a 1.2-second cooldown.
- **Flare:** a burst around the player that deals 4 damage to enemies within 260 units, pushes them back and briefly lights the whole screen. It has an 8-second cooldown.
- After being hit, the player is invulnerable for 0.8 seconds.

### Arena and camera

- The arena is 1920 x 1200 units, bounded by a ring of dead trees and fog that the player cannot cross.
- Scatter 12 to 18 rocks and stumps as circular obstacles. They block the player, ground enemies and bolts. Keep a clear area of 200 units around the starting point.
- The camera follows the player smoothly, leans slightly toward the aim direction and never shows space beyond the border scenery.
- Every 8 seconds an **ember bloom** grows somewhere in the arena at least 350 units from the player. It restores 12 light. At most 3 exist at once. Show a subtle edge-of-screen glint toward blooms that are off screen.
- Dropped embers fade after 10 seconds and blink for the last 3. They fly to the player from within 70 units.

## 5. Enemies

Enemies are dark silhouettes. Their glowing eyes stay visible outside the lantern light, which keeps the dark fair. Each type needs a distinct silhouette, eye color and movement so it can be recognized instantly.

| Enemy | First seen | HP | Speed | Light lost on hit | Embers | Points | Behavior |
|---|---|---|---|---|---|---|---|
| **Shade** | 0:00 | 2 | 95 | 12 | 1 | 10 | Walks straight at you. Moves 25% faster outside your light. |
| **Moth** | 1:00 | 1 | 190 | 8 | 1 | 15 | Flies over obstacles in a wavy path. Chases you only while your light is above 40, otherwise wanders. |
| **Lurker** | 2:00 | 4 | 150 | 18 | 2 | 30 | Stalks you in the dark and stops at the edge of your light. It pauses for 0.6 seconds with its eyes flaring, then lunges. |
| **Snuffer** | 3:00 | 3 | 80 | 15 | 2 | 40 | Keeps about 350 units away and spits slow dark orbs (200 units per second). Bolts can destroy the orbs. |
| **Husk** | 4:30 | 10 | 60 | 20 | 3 | 60 | Slow and heavy. Splits into 3 Shades when it dies. Those Shades drop no embers. |

- Spawn enemies just outside the visible screen and never within 300 units of the player. If a spawn point near the border is too close, choose another side.
- Ground enemies steer around obstacles and push apart from each other, so they never stack into one blob.

### Pacing

- Start at 1 spawn every 1.6 seconds and move smoothly to 1 every 0.45 seconds at 6:30.
- Use weighted random choice for types, favoring Shades early and mixing in the rest as they unlock.
- Every 60 seconds, send a 10-second surge with twice the spawn rate, announced by a low horn. Follow it with 5 calm seconds with no spawns.
- Cap living enemies at 120. Skip spawns above that.

### Boss: the Eclipse

At 7:00 normal spawning stops, the remaining enemies flee into the dark and a black sun with a burning ring rises. It has 120 HP, a health ring drawn around its body, and 3 phases:

1. **Above 66% HP:** drifts toward the player and fires rings of dark orbs with clear gaps to slip through.
2. **33% to 66% HP:** adds a telegraphed charge across the arena and summons 4 Moths every 10 seconds.
3. **Below 33% HP:** every 12 seconds it warns for 1.5 seconds, then halves the lantern radius for 3 seconds while firing a spiral of orbs.

Every attack needs a visible wind-up. Touching the boss costs 25 light. During the fight a bloom grows every 5 seconds so the player cannot be starved out, and each 10% of its HP lost makes it drop 3 embers.

When it dies, freeze for a beat, then let dawn sweep across the arena and reveal it in full color for the first time. Show the victory screen with a "Continue into the next night" option: an endless mode where spawning resumes at the maximum rate, enemy HP grows 10% per minute and the boss returns every 5 minutes.

## 6. Upgrades

Collected embers also fill a level bar. Level 1 to 2 needs 6 embers, and each following level needs 4 more than the one before it. A bloom counts as 3 embers. On level-up, pause the game and show 3 different random upgrades as large cards, chosen by mouse, touch, or keys 1 to 3. Never offer an upgrade that is already at its maximum.

| Upgrade | Effect per level | Max level |
|---|---|---|
| **Bright Wick** | +15 maximum light, and restore 15 now | 4 |
| **Slow Burn** | Passive drain reduced by 20% of its base value | 3 |
| **Thrifty Flame** | Shots cost 15% less of the base cost | 3 |
| **Quick Match** | +20% fire rate | 4 |
| **Twin Flame** | +1 bolt per shot in a narrow spread, +0.5 light per shot | 2 |
| **Piercing Ray** | Bolts pass through 1 more enemy | 2 |
| **Hot Core** | +0.5 bolt damage | 4 |
| **Magnet** | +50% ember pickup range | 3 |
| **Light Feet** | +8% movement speed | 3 |
| **Firefly** | A companion orbits you and fires 1 free bolt per second at the nearest lit enemy | 3 |
| **Burning Trail** | Your dash leaves fire for 2 seconds that deals 2 damage per second | 2 |
| **Wildfire** | Killed enemies have a 12% chance to explode for 2 damage within 90 units | 3 |
| **Dark Pact** | +30% damage while your light is below 30 | 2 |

If nothing is left to offer, restore 30 light instead of showing the cards.

## 7. Controls

| Action | Keyboard and mouse | Touch | Gamepad |
|---|---|---|---|
| Move | WASD or arrows | Left virtual stick | Left stick |
| Aim and shoot | Mouse, hold left button | Right virtual stick | Right stick fires while tilted |
| Dash | Space or Shift | Dash button | A or right trigger |
| Flare | Right mouse button or E | Flare button | X or left trigger |
| Pause | Esc or P | Pause button | Start |

- Use physical key positions (`KeyboardEvent.code`), so WASD works on every keyboard layout.
- Switch the on-screen hints to match the input used last.
- Virtual sticks appear where the thumb lands. Support moving, aiming and pressing a button at the same time.
- Prevent page scrolling, zooming, text selection and the right-click menu over the game.
- Pause automatically when the tab loses focus. Clear held keys so the player never keeps running.

## 8. Look

All art is drawn with code. Use no image files except the Playgrain icon, and no copyrighted or third-party characters, art or sounds.

| Use | Color |
|---|---|
| Deep night | `#0B0820` |
| Ground and scenery in shadow | `#2A1E5C` |
| Lantern, embers, bolts | `#FFC23D` |
| Bright core, text | `#FFF3DC` |
| Enemy body | `#120C2B` |
| Danger: enemy eyes and orbs | `#FF4D6D`, with variations per enemy |

- The style is flat, simple and bold: clean shapes, soft glows, few details.
- The player is a small hooded figure carrying a visible lantern, readable at any size.
- **Lighting:** draw the scene, then cover it with a darkness layer on a separate canvas. Cut soft circular holes into that layer for each light, then add warm glows on top with additive blending. Render the darkness layer at half resolution for speed.
- The lantern flickers gently. Below 25 light it flickers harder and the colors fade slightly.
- Keep about 4% of the scene faintly visible in full darkness, so the player never faces pure black.

### Game feel

This matters as much as the rules:

- Bolts have a small recoil, muzzle flash and impact sparks.
- Enemies flash cream when hit, get knocked back a little and burst into particles when killed.
- Add a tiny hit-stop of 30 to 50 ms on heavy kills and when the player is hurt.
- Use small screen shake for hits and flares, with a strict upper limit.
- Embers curve toward the player and speed up, each with a pleasant pop.

## 9. Sound

- Generate all sound with the Web Audio API. Use no audio files.
- Start audio only after the first player input, as browsers require.
- **Effects:** shot, empty shot, hit, kill, ember, level-up, upgrade chosen, dash, flare, player hurt, Last Light heartbeat, relight, surge horn, boss warning, victory and defeat.
- Ember pickups in quick succession climb a pentatonic scale, then reset after 1 second.
- **Music:** a quiet generative ambient loop that gains layers with danger and grows muffled as light drops.
- Vary pitch slightly on repeated sounds, and limit how many play at once.
- Pan sounds left or right by position, so players can hear threats in the dark.

## 10. Screens

- **Title:** the game name lit by a flickering lantern that follows the pointer, "Play", "Settings", best time and best score. Show the Playgrain icon and "Playgrain" just above the game name. No separate splash screen.
- **First run:** a playable introduction of about 30 seconds, shown only once: move, shoot a Shade, collect its ember, what light means, dash, flare. Each step ends when the player has done it. The clock stands still, the lantern cannot go out, and nothing counts. It can be skipped, and flows straight into the real run. No tutorial pages.
- **In game:** keep it minimal. The lantern itself shows your light, backed by a thin light bar. Also show the timer, level bar, score, and dash and flare cooldowns near the player or in the corners.
- **Pause:** resume, restart, settings, quit to title, and the upgrades taken so far.
- **Settings:** music volume, effects volume, screen shake (off, low, full), reduced flashing, high-contrast enemies, and auto-fire.
- **Game over:** what killed you, time, score, kills, level, upgrades and "New best!" when earned. Pressing any main button restarts at once, after a 0.4-second guard against accidental presses.
- **Victory:** the dawn scene with the same summary, plus the endless option.

Score is enemy points plus 10 per second survived, plus 1,000 for the boss. Save settings and best results in `localStorage`. Wrap all access in try/catch, and keep the game fully playable if storage is missing or corrupt.

## 11. Technology

- TypeScript in strict mode, Vite, and the Canvas 2D API. Use no game engine, no UI framework and no runtime dependencies. Vitest and a linter are fine as development tools.
- Draw gameplay on canvas. Build menus, settings and upgrade cards as HTML and CSS over it, so text stays sharp and accessible.
- Run the simulation at a fixed 60 steps per second with interpolated rendering. Limit catch-up steps, so returning to the tab causes no jump.
- Keep simulation separate from rendering, audio and input. The simulation must run without a browser so it can be tested.
- Use one seeded random generator for gameplay and a separate one for visual effects.
- Reuse objects for bolts, particles, enemies and embers. Use a spatial grid for collisions.
- Fit any screen: 720 units of visible height, with width following the aspect ratio between 960 and 1600 units, and bars beyond that. Support high-density displays, capped at 2x. On portrait phones, ask the player to rotate.
- Target 60 fps on a mid-range laptop and a recent mid-range phone with 120 enemies on screen. Automatically reduce particles and glow if frames run slow.
- Set Vite's `base` to `'./'` so the build works from any subfolder, including GitHub Pages.

Suggested layout, which you may improve if you have a good reason:

```text
last-light/
  CLAUDE.md
  README.md
  index.html
  package.json
  public/icon.svg
  src/
    main.ts         startup and main loop
    config.ts       every tunable number
    sim/            world, player, enemies, boss, bolts, pickups, spawner, upgrades
    render/         scene, lighting, particles, camera
    audio/          effects and music
    input/          keyboard, mouse, touch, gamepad
    ui/             title, hud, level-up, pause, settings, results
    storage.ts
  tests/
```

### Playgrain icon

Save this exact SVG as `public/icon.svg`. Use it as the favicon and on the title screen.

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" role="img" aria-label="Playgrain">
  <rect width="1000" height="1000" fill="#2A1E5C"/>
  <g stroke-width="30" stroke-linejoin="round">
    <path fill="#FFF3DC" stroke="#FFF3DC" d="M500 435C395 350 385 225 500 85C615 225 605 350 500 435Z"/>
    <path fill="#FFC23D" stroke="#FFC23D" transform="rotate(90 500 500)" d="M500 435C395 350 385 225 500 85C615 225 605 350 500 435Z"/>
    <path fill="#FFF3DC" stroke="#FFF3DC" transform="rotate(180 500 500)" d="M500 435C395 350 385 225 500 85C615 225 605 350 500 435Z"/>
    <path fill="#FFF3DC" stroke="#FFF3DC" transform="rotate(270 500 500)" d="M500 435C395 350 385 225 500 85C615 225 605 350 500 435Z"/>
  </g>
</svg>
```

## 12. Accessibility

- Never rely on color alone. Enemies also differ by shape, and dangers also have motion or sound.
- Reduced flashing removes full-screen flashes and strong flicker. Turn it on by default when the system asks for reduced motion. Even with it off, never flash the full screen more than 3 times per second.
- All menus work by keyboard, with visible focus and readable text sizes.

## 13. Build in milestones

Finish each milestone completely, then stop. Tell me how to run it, what to try and what you would like feedback on. Wait for my reply before starting the next one.

1. **Core feel:** project setup, arena, movement, shooting, lighting, Shades, embers, the light economy, death and instant restart. Use simple shapes and a few basic sounds. It must already be fun.
2. **Full light system:** Last Light state, dash, flare, blooms, Moths and Lurkers, spawn pacing and surges, and hit effects.
3. **Progression:** level-ups, all upgrades, Snuffers and Husks, score, and saved best results.
4. **Boss and ending:** the Eclipse, dawn, the victory screen and endless mode.
5. **Polish:** full sound and music, title and settings screens, hints, touch, gamepad, accessibility and performance.
6. **Release:** README, final balance pass, production build check, and a GitHub Actions workflow for GitHub Pages that runs only when I trigger it manually.

## 14. Quality checks

Before calling any milestone done:

- The type check, linter, tests and production build all pass.
- Test the important rules: light costs and refusals, entering and leaving the Last Light state, damage and invulnerability, level thresholds, upgrade limits, spawn distances, and loading corrupt saved data.
- Run an automated bot through 8 simulated minutes with several seeds. Check for crashes, invalid numbers, entities outside the arena and runaway object counts.
- If you have browser tools, play it yourself, look at screenshots and check the console for errors. If you don't, tell me exactly what you could not verify.
- Never say something works if you did not check it.

Add a development-only debug panel, toggled with the backquote key or F2, with: frame rate, entity counts, invulnerability, set light, spawn any enemy, jump to a time, and grant a level. Keep it out of the production build.

## 15. How to work with me

- Make sensible decisions about small details yourself and mention them briefly. Ask only when a choice would be hard to reverse or would change the design pillars.
- When I describe a feeling, such as "the shooting feels weak", translate it into specific changes, make them and tell me what you changed.
- If a rule here turns out not to be fun, say so and suggest a better one. Don't follow it silently, and don't change it silently either.
- Do not add online multiplayer, accounts, ads, analytics, purchases or network requests.
- Prefer simple, readable code over clever abstractions.
- Write a `CLAUDE.md` with the commands, the architecture, the design pillars and the conventions, and keep it current. Save this full brief as `docs/DESIGN.md`, and update it when we change the design.
- Write a `README.md` with the pitch, controls, and how to run, test and build. Ask me which license I want before adding one.

Start now with milestone 1. First give me a plan of no more than 10 lines, then build it without waiting for approval.

---

## Changes to the brief

| Milestone | Change | Why |
|---|---|---|
| 1 | Basic ember restored 6 light, not 4. Back to 4 in milestone 2 | Bots starved at 4 until blooms, dash and Last Light existed. With them, 4 works as written. |
| 1 | First enemy after 0.4 s | Not specified. Gets to the action quickly. |
| 1 | Enemies near the player are pushed back when they hit | Not specified. Gives the player a way out of a crowd. |
| 2 | Blooms also relight the lantern in Last Light, to the same 20 light | "Any ember" was read to include ember blooms. |
| 2 | Embers do not fade during Last Light | The ember that can save you must not vanish on the way. |
| 2 | Lurkers start a lunge only on screen, and never from closer than 150 unless stuck | Keeps the lunge fair when the light is small. |
| 2 | Lurkers rest 0.9 s after a lunge | Not specified. Gives the player a moment to strike back. |
| 2 | Dash and flare presses count up to 0.15 s early | Not specified. Feels more responsive. |
| 3 | 0.6 s of invulnerability after choosing an upgrade, and cards ignore input for the first 0.35 s | Not specified. Prevents unfair hits and accidental picks. |
| 3 | Flares and the relight burst destroy orbs, and dashes pass through them | Not specified. Makes the flare a real answer to Snuffers. |
| 3 | Twin Flame adds 0.5 light to the cost per shot, not per bolt. Thrifty Flame does not reduce that part | Follows "15% less of the base cost". |
| 3 | Fireflies rest during Last Light | The player cannot shoot in that state. |
| 3 | Runs abandoned from the pause menu count for the best results | Not specified. Nobody should lose a record by restarting. |
| 3 | Husks resist knockback | Not specified. Makes them feel heavy. |
| 4 | The Eclipse has 120 HP plus 15 for each player level above 1 | With 120 HP, bots with many upgrades won in about 20 s and hardly saw phase 3. Now a fight lasts about 75 to 90 s. |
| 4 | The boss does one attack at a time, and rests 1.1 s after a charge | Not specified. Keeps every wind-up readable and gives a moment to strike. |
| 4 | A charge only starts on screen, and its direction is final 0.45 s before it starts | Not specified. The marked lane can be trusted. |
| 4 | Boss orbs cost 12 light and can be shot, flared or dashed through, like Snuffer orbs | Not specified. |
| 4 | A red glow at the screen edge shows where the boss is when out of view | Fairness pillar. |
| 4 | Continuing gives at least 50 light and 2 calm seconds | Not specified. A win at 1 light should not end at once. |
| 4 | Wildfire explosions do not hurt the boss | Not specified. Keeps the fight about aiming. |
| 5 | Auto-fire shoots only when an enemy or the boss is in the sights, within 420 units and not behind a rock | Firing all the time would burn the light away. |
| 5 | With touch or a gamepad, auto-fire also aims while the aim stick rests | Not specified. Makes one-thumb play possible. |
| 5 | High-contrast enemies have a bright outline that also shows in the dark | Not specified. Makes the dark less dark, which is the point of the setting. |
| 5 | With reduced flashing, a flare lights only the area around the player | The full-screen brightening is what the setting must remove. |
| 5 | Quality returns to full if drawing less does not raise the frame rate | Not specified. Some devices limit the frame rate to save power. |
| 5 | Short hints replace the controls text on the title screen. Controls are listed on the pause screen | Follows "teach by playing". |
| 6 | Spawning starts at 1 enemy every 2 s, not 1.6 | With the original numbers more than half of the rookie bot's runs ended before 2:00. The brief wants 2 to 4 minutes. With the three changes here, its typical run went from about 1:50 to about 3:10. |
| 6 | Shots cost 1.35 light, not 1.5 | Same reason. A miss still hurts, but a few of them no longer end the run. |
| 6 | Relighting gives 30 light, not 20 | Same reason. With 20, two hits put you back in Last Light. |
| 6 | Quick Match also makes shots 5% cheaper per level | It was a trap: firing faster burned light faster, and bots that always took it won less than half as often. |
| After 6 | The first run starts with a playable introduction instead of hints during the fight. It also teaches the flare | Requested. The hints competed with real enemies, and the flare was never explained. |
| After 6 | The title screen has a button back to the Playgrain homepage | Requested. The homepage can be a Home Screen app, which has no browser back button. |
