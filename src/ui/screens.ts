import { BOSS, DASH, ENEMIES, FLARE, LIGHT, UPGRADES } from '../config.ts';
import { UPGRADE_IDS, embersForLevel, maxLight } from '../sim/upgrades.ts';
import type { World } from '../sim/world.ts';
import { SHAKE_LEVELS } from '../storage.ts';
import type { Best, Settings } from '../storage.ts';
import { icon } from './icons.ts';

export type ScreenName = 'title' | 'playing' | 'levelUp' | 'paused' | 'settings' | 'over' | 'dawn' | 'victory';

export interface ScreenActions {
  start: () => void;
  resume: () => void;
  quit: () => void;
  /** Leaves for the Playgrain homepage. */
  home: () => void;
  goOn: () => void;
  pause: () => void;
  openSettings: () => void;
  closeSettings: () => void;
  /** A setting changed. */
  changed: (name: keyof Settings) => void;
  /** An on-screen button was touched. */
  skill: (name: 'dash' | 'flare') => void;
  choose: (index: number) => void;
  skipLesson: () => void;
}

export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const formatScore = (n: number) => n.toLocaleString('en-US');

/** The upgrades taken so far, as small labels. */
function upgradeList(w: World): string {
  const taken = UPGRADE_IDS.filter((id) => w.upgrades[id] > 0);
  return taken.map((id) => `<li>${icon(id)}${UPGRADES[id].name} ${w.upgrades[id]}</li>`).join('');
}

const RESULTS = `
  <dl class="stats">
    <div><dd data-time></dd><dt>survived</dt></div>
    <div><dd data-score></dd><dt>score</dt></div>
    <div><dd data-kills></dd><dt>kills</dt></div>
    <div><dd data-level></dd><dt>level</dt></div>
  </dl>
  <ul class="upgrades"></ul>`;

function deathText(w: World): string {
  if (w.deathCause === 'dark') return 'The dark swallowed you';
  return `Taken by ${w.deathCause === 'eclipse' ? BOSS.name : ENEMIES[w.deathCause].name}`;
}

const switchRow = (name: keyof Settings, label: string, note = '') =>
  `<button class="setting" role="switch" data-setting="${name}"><span>${label}${note && `<small>${note}</small>`}</span><b></b></button>`;

const sliderRow = (name: keyof Settings, label: string) =>
  `<label class="setting"><span>${label}</span><input type="range" min="0" max="100" step="5" data-setting="${name}" /><b></b></label>`;

/** Shows the part that fits the last used input. Styled by data-device on the root. */
const perDevice = (keys: string, touch: string, pad: string) =>
  `<span class="for-keys">${keys}</span><span class="for-touch">${touch}</span><span class="for-pad">${pad}</span>`;

/** HTML over the canvas: HUD, title, pause and game over. */
export class Screens {
  private readonly root: HTMLElement;
  private readonly time: HTMLElement;
  private readonly score: HTMLElement;
  private readonly level: HTMLElement;
  private readonly levelFill: HTMLElement;
  private readonly track: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly call: HTMLElement;
  private readonly hint: HTMLElement;
  private readonly title: HTMLElement;
  private readonly settings: Settings;
  private readonly skills: Record<'dash' | 'flare', HTMLElement>;
  private shownTime = '';
  private shownScore = -1;
  private shownLevel = -1;

  constructor(root: HTMLElement, settings: Settings, actions: ScreenActions) {
    this.root = root;
    this.settings = settings;
    root.innerHTML = `
      <div data-screen="playing levelUp paused">
        <div class="hud">
          <div class="hud-time">0:00</div>
          <div class="hud-track" role="img" aria-label="Light"><div class="hud-fill"></div></div>
        </div>
        <div class="hud-level"><span></span><div class="hud-track"><div class="hud-fill"></div></div></div>
        <div class="hud-score">0</div>
        <div class="hud-call" role="status" hidden></div>
        <div class="hud-hint" role="status" hidden></div>
        <button class="quiet hud-skip" data-action="skipLesson" tabindex="-1">Skip intro${perDevice(' <b>Enter</b>', '', ' <b>B</b>')}</button>
        <div class="hud-skills">
          <button class="skill" data-skill="dash" tabindex="-1"><i></i><span>${perDevice('<b>Space</b> ', '', '<b>A</b> ')}Dash</span></button>
          <button class="skill" data-skill="flare" tabindex="-1"><i></i><span>${perDevice('<b>E</b> ', '', '<b>X</b> ')}Flare</span></button>
        </div>
        <button class="hud-pause" data-action="pause" tabindex="-1" aria-label="Pause"><i></i><i></i></button>
      </div>
      <div class="screen title" data-screen="title">
        <div class="name">
          <p class="maker"><img src="./icon.svg" alt="" />Playgrain</p>
          <h1>Last Light</h1>
        </div>
        <div>
          <div class="row">
            <button data-action="start">Play</button>
            <button class="quiet" data-action="openSettings">Settings</button>
          </div>
          <p class="best" hidden></p>
        </div>
        <button class="quiet home" data-action="home">Back to Playgrain</button>
      </div>
      <div class="screen dim" data-screen="settings" role="dialog" aria-label="Settings">
        <h2>Settings</h2>
        <div class="settings">
          ${sliderRow('music', 'Music')}
          ${switchRow('reducedFlashing', 'Reduced flashing')}
          ${sliderRow('effects', 'Effects')}
          ${switchRow('highContrast', 'High-contrast enemies')}
          <button class="setting" data-setting="shake"><span>Screen shake</span><b></b></button>
          ${switchRow('autoFire', 'Auto-fire', perDevice('Shoots at enemies in your sights', 'Aims for you while the right thumb rests', 'Aims for you while the right stick rests'))}
        </div>
        <button data-action="closeSettings">Done</button>
      </div>
      <div class="screen dim" data-screen="paused">
        <h2>Paused</h2>
        <div class="row">
          <button data-action="resume">Resume</button>
          <button class="quiet" data-action="start">Restart</button>
          <button class="quiet" data-action="openSettings">Settings</button>
          <button class="quiet" data-action="quit">Quit to title</button>
        </div>
        <ul class="upgrades"></ul>
        <p class="soft">${perDevice(
          'WASD to move, mouse to aim and shoot, Space to dash, E or right click to flare',
          'Left thumb moves, right thumb aims and shoots',
          'Left stick moves, right stick shoots, A dashes, X flares',
        )}</p>
      </div>
      <div class="screen dim" data-screen="levelUp" role="dialog" aria-label="Choose an upgrade">
        <h2>Level <span data-level></span></h2>
        <div class="cards"></div>
        <p class="soft">${perDevice('Click a card or press 1, 2 or 3', 'Tap a card', 'Choose with the left stick, then press A')}</p>
      </div>
      <div class="screen dim" data-screen="over">
        <h2 data-cause></h2>
        <p class="record" hidden></p>
        ${RESULTS}
        <button data-action="start">Relight the lantern</button>
        <p class="soft">${perDevice('Click, Space or Enter', 'Tap anywhere', 'Press A')}</p>
      </div>
      <div class="screen" data-screen="victory">
        <div class="panel">
          <h2>You brought the dawn</h2>
          <p class="record" hidden></p>
          ${RESULTS}
          <div class="row">
            <button data-action="goOn">Continue into the next night</button>
            <button class="quiet" data-action="start">New run</button>
            <button class="quiet" data-action="quit">Quit to title</button>
          </div>
        </div>
      </div>
      <div class="rotate"><i></i><p>Turn your device sideways to play</p></div>`;
    this.hint = root.querySelector('.hud-hint')!;
    this.title = root.querySelector('h1')!;
    this.time = root.querySelector('.hud-time')!;
    this.score = root.querySelector('.hud-score')!;
    this.level = root.querySelector('.hud-level span')!;
    this.levelFill = root.querySelector('.hud-level .hud-fill')!;
    this.track = root.querySelector('.hud .hud-track')!;
    this.fill = root.querySelector('.hud .hud-fill')!;
    this.call = root.querySelector('.hud-call')!;
    this.skills = {
      dash: root.querySelector('[data-skill=dash]')!,
      flare: root.querySelector('[data-skill=flare]')!,
    };
    root.addEventListener('click', (e) => {
      const button = (e.target as HTMLElement).closest<HTMLElement>('button');
      if (!button) return;
      const action = button.dataset.action;
      if (action === 'choose') actions.choose(Number(button.dataset.index));
      else if (action) (actions[action as keyof ScreenActions] as () => void)();
      const setting = button.dataset.setting as keyof Settings | undefined;
      if (!setting) return;
      if (setting === 'shake') {
        settings.shake = SHAKE_LEVELS[(SHAKE_LEVELS.indexOf(settings.shake) + 1) % SHAKE_LEVELS.length]!;
      } else if (setting !== 'music' && setting !== 'effects') settings[setting] = !settings[setting];
      this.showSettings();
      actions.changed(setting);
    });
    root.addEventListener('input', (e) => {
      const slider = e.target as HTMLInputElement;
      const name = slider.dataset.setting as 'music' | 'effects';
      settings[name] = slider.valueAsNumber / 100;
      this.showSettings();
      actions.changed(name);
    });
    for (const name of ['dash', 'flare'] as const) {
      // On touch, not on release: a click comes too late for a dash.
      this.skills[name].addEventListener('pointerdown', (e) => {
        e.preventDefault();
        actions.skill(name);
      });
    }
  }

  show(name: ScreenName): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-screen]')) {
      el.hidden = !el.dataset.screen!.split(' ').includes(name);
    }
    if (name !== 'playing') this.hint.hidden = true;
    (document.activeElement as HTMLElement | null)?.blur();
    // Cards are not focused on their own: a late press of Space must not pick one.
    if (name === 'levelUp') return;
    this.root.querySelector<HTMLElement>(`.screen[data-screen="${name}"] :is(button, input)`)?.focus({ preventScroll: true });
  }

  showBest(best: Best): void {
    const el = this.root.querySelector<HTMLElement>('.best')!;
    el.hidden = best.score === 0;
    el.textContent = `Best time ${formatTime(best.time)}   Best score ${formatScore(best.score)}`;
  }

  showPause(w: World): void {
    this.root.querySelector('[data-screen=paused] .upgrades')!.innerHTML = upgradeList(w);
    this.show('paused');
  }

  showOffers(w: World): void {
    this.root.querySelector('[data-screen=levelUp] [data-level]')!.textContent = String(w.level);
    this.root.querySelector('.cards')!.innerHTML = w
      .offers!.map((id, i) => {
        const { name, text, max } = UPGRADES[id];
        const level = w.upgrades[id] + 1;
        const pips = Array.from({ length: max }, (_, n) => `<i class="${n < level ? 'on' : ''}"></i>`).join('');
        return `<button class="card" data-action="choose" data-index="${i}">
          <kbd>${i + 1}</kbd>${icon(id)}<strong>${name}</strong><span>${text}</span>
          <span class="pips" role="img" aria-label="Level ${level} of ${max}">${pips}</span>
        </button>`;
      })
      .join('');
    this.show('levelUp');
  }

  /** Moves focus to the nearest control in a direction, for arrow keys and gamepads. */
  moveFocus(x: number, y: number): void {
    const controls = [...this.root.querySelectorAll<HTMLElement>('.screen:not([hidden]) :is(button, input)')];
    const active = document.activeElement as HTMLElement | null;
    if (!active || !controls.includes(active)) {
      (x < 0 || y < 0 ? controls.at(-1) : controls[0])?.focus();
      return;
    }
    if (active instanceof HTMLInputElement && x !== 0) {
      if (x > 0) active.stepUp();
      else active.stepDown();
      active.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    const middle = (el: HTMLElement) => {
      // A slider is measured by its whole row, so it lines up with the buttons.
      const b = (el.closest('.setting') ?? el).getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    };
    const from = middle(active);
    let best = Infinity;
    let next: HTMLElement | null = null;
    for (const el of controls) {
      const to = middle(el);
      const along = (to.x - from.x) * x + (to.y - from.y) * y;
      const beside = Math.abs((to.x - from.x) * y) + Math.abs((to.y - from.y) * x);
      // Moving sideways stays in the row.
      if (along < 4 || (x !== 0 && beside > along)) continue;
      if (along + beside * 2 >= best) continue;
      best = along + beside * 2;
      next = el;
    }
    next?.focus();
  }

  /** Presses the focused control, for gamepads. */
  confirm(): void {
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && active.closest('.screen:not([hidden])')) active.click();
  }

  showSettings(): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-setting]')) {
      const name = el.dataset.setting as keyof Settings;
      const value = this.settings[name];
      const label = el.closest('.setting')!.querySelector('b')!;
      if (typeof value === 'number') {
        (el as HTMLInputElement).value = String(Math.round(value * 100));
        label.textContent = value === 0 ? 'Off' : `${Math.round(value * 100)}%`;
      } else if (typeof value === 'boolean') {
        el.setAttribute('aria-checked', String(value));
        label.textContent = value ? 'On' : 'Off';
      } else label.textContent = value[0]!.toUpperCase() + value.slice(1);
    }
  }

  showHint(text: string): void {
    if (this.hint.textContent !== text) this.hint.textContent = text;
    // One message at a time: calls such as "Reach an ember" matter more.
    this.hint.hidden = text === '' || !this.call.hidden;
  }

  /** Lights the game name from a point given in CSS pixels. */
  lightTitle(x: number, y: number, radius: number): void {
    const box = this.title.getBoundingClientRect();
    this.title.style.setProperty('--x', `${x - box.left}px`);
    this.title.style.setProperty('--y', `${y - box.top}px`);
    this.title.style.setProperty('--r', `${radius}px`);
  }

  showResults(w: World, records: { newTime: boolean; newScore: boolean }): void {
    const name = w.won ? 'victory' : 'over';
    const over = this.root.querySelector(`[data-screen=${name}]`)!;
    if (!w.won) over.querySelector('[data-cause]')!.textContent = deathText(w);
    over.querySelector('[data-time]')!.textContent = formatTime(w.time);
    over.querySelector('[data-score]')!.textContent = formatScore(w.score);
    over.querySelector('[data-kills]')!.textContent = String(w.kills);
    over.querySelector('[data-level]')!.textContent = String(w.level);
    over.querySelector('.upgrades')!.innerHTML = upgradeList(w);
    const record = over.querySelector<HTMLElement>('.record')!;
    record.hidden = !records.newTime && !records.newScore;
    record.textContent =
      records.newTime && records.newScore ? 'New best time and score!' : records.newTime ? 'New best time!' : 'New best score!';
    this.show(name);
  }

  updateHud(w: World): void {
    // The style sheet hides what the introduction does not cover yet, and points at what it explains.
    const lesson = w.lesson?.step ?? '';
    if (this.root.dataset.lesson !== lesson) this.root.dataset.lesson = lesson;
    const time = formatTime(w.time);
    this.updateCall(w);
    if (time !== this.shownTime) this.time.textContent = this.shownTime = time;
    if (w.score !== this.shownScore) {
      this.shownScore = w.score;
      this.score.textContent = formatScore(w.score);
    }
    if (w.level !== this.shownLevel) {
      this.shownLevel = w.level;
      this.level.textContent = `Level ${w.level}`;
    }
    this.levelFill.style.transform = `scaleX(${Math.min(1, w.levelEmbers / embersForLevel(w.level))})`;
    // Bright Wick makes the whole bar longer.
    this.track.style.width = `${(maxLight(w) / LIGHT.max) * 100}%`;
    const p = w.player;
    const inLastLight = p.lastLight > 0;
    // In the Last Light state the bar shows the time left instead.
    const share = inLastLight ? p.lastLight / p.lastLightTotal : p.light / maxLight(w);
    this.fill.style.transform = `scaleX(${share})`;
    this.fill.style.background = inLastLight ? 'var(--core)' : p.light < LIGHT.low ? 'var(--danger)' : '';
    this.time.classList.toggle('surge', w.surging);
    this.updateSkill('dash', p.dashCooldown / DASH.cooldown, !inLastLight && p.light - DASH.cost >= LIGHT.minAfterSpend);
    this.updateSkill('flare', p.flareCooldown / FLARE.cooldown, !inLastLight && p.light - FLARE.cost >= LIGHT.minAfterSpend);
  }

  private updateCall(w: World): void {
    const text = w.player.lastLight > 0 ? 'Reach an ember' : w.boss?.state === 'rise' ? 'The Eclipse rises' : '';
    if (this.call.textContent !== text) this.call.textContent = text;
    this.call.hidden = text === '';
  }

  private updateSkill(name: 'dash' | 'flare', waiting: number, affordable: boolean): void {
    const el = this.skills[name];
    (el.firstElementChild as HTMLElement).style.transform = `scaleX(${1 - waiting})`;
    el.classList.toggle('ready', waiting <= 0 && affordable);
  }
}
