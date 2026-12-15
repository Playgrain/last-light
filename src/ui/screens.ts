import { BOSS, DASH, ENEMIES, FLARE, LIGHT, UPGRADES } from '../config.ts';
import { UPGRADE_IDS, embersForLevel, maxLight } from '../sim/upgrades.ts';
import type { World } from '../sim/world.ts';
import type { Best } from '../storage.ts';
import { icon } from './icons.ts';

export type ScreenName = 'title' | 'playing' | 'levelUp' | 'paused' | 'over' | 'dawn' | 'victory';

export interface ScreenActions {
  start: () => void;
  resume: () => void;
  quit: () => void;
  goOn: () => void;
  choose: (index: number) => void;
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
  private readonly skills: Record<'dash' | 'flare', HTMLElement>;
  private shownTime = '';
  private shownScore = -1;
  private shownLevel = -1;

  constructor(root: HTMLElement, actions: ScreenActions) {
    this.root = root;
    root.innerHTML = `
      <div data-screen="playing levelUp paused">
        <div class="hud">
          <div class="hud-time">0:00</div>
          <div class="hud-track" role="img" aria-label="Light"><div class="hud-fill"></div></div>
        </div>
        <div class="hud-level"><span></span><div class="hud-track"><div class="hud-fill"></div></div></div>
        <div class="hud-score">0</div>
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
          <p class="best" hidden></p>
          <p class="soft">WASD or arrows to move. Hold the left mouse button to shoot. Space to dash, E or right click to flare.<br />Everything you do burns your light.</p>
        </div>
        <div class="maker"><img src="./icon.svg" alt="" />A Playgrain game</div>
      </div>
      <div class="screen dim" data-screen="paused">
        <h2>Paused</h2>
        <div class="row">
          <button data-action="resume">Resume</button>
          <button class="quiet" data-action="start">Restart</button>
          <button class="quiet" data-action="quit">Quit to title</button>
        </div>
        <ul class="upgrades"></ul>
      </div>
      <div class="screen dim" data-screen="levelUp" role="dialog" aria-label="Choose an upgrade">
        <h2>Level <span data-level></span></h2>
        <div class="cards"></div>
        <p class="soft">Click a card or press 1, 2 or 3</p>
      </div>
      <div class="screen" data-screen="over">
        <h2 data-cause></h2>
        <p class="record" hidden></p>
        ${RESULTS}
        <button data-action="start">Relight the lantern</button>
        <p class="soft">Click, Space or Enter</p>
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
      </div>`;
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
      const button = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      const action = button?.dataset.action;
      if (action === 'start') actions.start();
      if (action === 'resume') actions.resume();
      if (action === 'quit') actions.quit();
      if (action === 'goOn') actions.goOn();
      if (action === 'choose') actions.choose(Number(button!.dataset.index));
    });
  }

  show(name: ScreenName): void {
    for (const el of this.root.querySelectorAll<HTMLElement>('[data-screen]')) {
      el.hidden = !el.dataset.screen!.split(' ').includes(name);
    }
    (document.activeElement as HTMLElement | null)?.blur();
    // Cards are not focused on their own: a late press of Space must not pick one.
    if (name === 'levelUp') return;
    this.root.querySelector<HTMLElement>(`.screen[data-screen="${name}"] button`)?.focus({ preventScroll: true });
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

  /** Moves keyboard focus along the cards. */
  moveCardFocus(step: number): void {
    const cards = [...this.root.querySelectorAll<HTMLElement>('.card')];
    const at = cards.indexOf(document.activeElement as HTMLElement);
    const next = at < 0 ? (step > 0 ? 0 : cards.length - 1) : (at + step + cards.length) % cards.length;
    cards[next]?.focus();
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
