import { DASH, ENEMIES, FLARE, LIGHT } from '../config.ts';
import type { World } from '../sim/world.ts';

export type ScreenName = 'title' | 'playing' | 'paused' | 'over';

export interface ScreenActions {
  start: () => void;
  resume: () => void;
}

export function formatTime(seconds: number): string {
  const s = Math.floor(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** HTML over the canvas: HUD, title, pause and game over. */
export class Screens {
  private readonly root: HTMLElement;
  private readonly time: HTMLElement;
  private readonly kills: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly call: HTMLElement;
  private readonly skills: Record<'dash' | 'flare', HTMLElement>;
  private shownTime = '';
  private shownKills = -1;

  constructor(root: HTMLElement, actions: ScreenActions) {
    this.root = root;
    root.innerHTML = `
      <div data-screen="playing paused">
        <div class="hud">
          <div class="hud-time">0:00</div>
          <div class="hud-track" role="img" aria-label="Light"><div class="hud-fill"></div></div>
        </div>
        <div class="hud-kills">0 kills</div>
        <div class="hud-call" hidden>Reach an ember</div>
        <div class="hud-skills">
          <div class="skill" data-skill="dash"><i></i><span><b>Space</b> Dash</span></div>
          <div class="skill" data-skill="flare"><i></i><span><b>E</b> Flare</span></div>
        </div>
      </div>
      <div class="screen title" data-screen="title">
        <h1>Last Light</h1>
        <div>
          <p><button data-action="start">Play</button></p>
          <p class="soft">WASD or arrows to move. Hold the left mouse button to shoot. Space to dash, E or right click to flare.<br />Everything you do burns your light.</p>
        </div>
        <div class="maker"><img src="./icon.svg" alt="" />A Playgrain game</div>
      </div>
      <div class="screen dim" data-screen="paused">
        <h2>Paused</h2>
        <div class="row">
          <button data-action="resume">Resume</button>
          <button class="quiet" data-action="start">Restart</button>
        </div>
      </div>
      <div class="screen" data-screen="over">
        <h2 data-cause></h2>
        <dl class="stats">
          <div><dd data-time></dd><dt>survived</dt></div>
          <div><dd data-kills></dd><dt>kills</dt></div>
        </dl>
        <button data-action="start">Relight the lantern</button>
        <p class="soft">Click, Space or Enter</p>
      </div>`;
    this.time = root.querySelector('.hud-time')!;
    this.kills = root.querySelector('.hud-kills')!;
    this.fill = root.querySelector('.hud-fill')!;
    this.call = root.querySelector('.hud-call')!;
    this.skills = {
      dash: root.querySelector('[data-skill=dash]')!,
      flare: root.querySelector('[data-skill=flare]')!,
    };
    root.addEventListener('click', (e) => {
      const action = (e.target as HTMLElement).closest<HTMLElement>('[data-action]')?.dataset.action;
      if (action === 'start') actions.start();
      if (action === 'resume') actions.resume();
    });
  }

  show(name: ScreenName): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-screen]')) {
      el.hidden = !el.dataset.screen!.split(' ').includes(name);
    }
    (document.activeElement as HTMLElement | null)?.blur();
    this.root.querySelector<HTMLElement>(`.screen[data-screen="${name}"] button`)?.focus({ preventScroll: true });
  }

  showResults(w: World): void {
    const cause = w.deathCause === 'dark' ? 'The dark swallowed you' : `Taken by ${ENEMIES[w.deathCause].name}`;
    this.root.querySelector('[data-cause]')!.textContent = cause;
    this.root.querySelector('[data-time]')!.textContent = formatTime(w.time);
    this.root.querySelector('[data-kills]')!.textContent = String(w.kills);
    this.show('over');
  }

  updateHud(w: World): void {
    const time = formatTime(w.time);
    if (time !== this.shownTime) this.time.textContent = this.shownTime = time;
    if (w.kills !== this.shownKills) {
      this.shownKills = w.kills;
      this.kills.textContent = `${w.kills} ${w.kills === 1 ? 'kill' : 'kills'}`;
    }
    const p = w.player;
    const inLastLight = p.lastLight > 0;
    // In the Last Light state the bar shows the time left instead.
    const share = inLastLight ? p.lastLight / p.lastLightTotal : p.light / LIGHT.max;
    this.fill.style.transform = `scaleX(${share})`;
    this.fill.style.background = inLastLight ? 'var(--core)' : p.light < LIGHT.low ? 'var(--danger)' : '';
    this.call.hidden = !inLastLight;
    this.time.classList.toggle('surge', w.surging);
    this.updateSkill('dash', p.dashCooldown / DASH.cooldown, !inLastLight && p.light - DASH.cost >= LIGHT.minAfterSpend);
    this.updateSkill('flare', p.flareCooldown / FLARE.cooldown, !inLastLight && p.light - FLARE.cost >= LIGHT.minAfterSpend);
  }

  private updateSkill(name: 'dash' | 'flare', waiting: number, affordable: boolean): void {
    const el = this.skills[name];
    (el.firstElementChild as HTMLElement).style.transform = `scaleX(${1 - waiting})`;
    el.classList.toggle('ready', waiting <= 0 && affordable);
  }
}
