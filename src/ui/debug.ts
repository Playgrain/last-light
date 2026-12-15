/** Development only. main.ts imports this behind import.meta.env.DEV, so it never ships. */
import { ENEMIES } from '../config.ts';
import type { EnemyKind } from '../config.ts';
import type { Fx } from '../render/fx.ts';
import type { Quality } from '../render/quality.ts';
import { damageBoss } from '../sim/boss.ts';
import { trySpawn } from '../sim/spawner.ts';
import { embersForLevel, gainEmbers, maxLight } from '../sim/upgrades.ts';
import type { World } from '../sim/world.ts';

export class DebugPanel {
  private readonly panel = document.createElement('div');
  private readonly info = document.createElement('pre');
  private readonly world: () => World;
  private readonly fx: Fx;
  private godMode = false;
  private fps = 60;
  private refresh = 0;

  private readonly quality: Quality;

  constructor(world: () => World, fx: Fx, quality: Quality) {
    this.quality = quality;
    this.world = world;
    this.fx = fx;
    this.panel.hidden = true;
    this.panel.style.cssText =
      'position:fixed;left:8px;top:8px;z-index:9;padding:10px;width:210px;background:#000c;color:#fff3dc;' +
      'font:12px ui-monospace,monospace;display:grid;gap:6px;border-radius:8px';
    this.panel.append(this.info);

    const god = this.button('Invulnerable: off', () => {
      this.godMode = !this.godMode;
      god.textContent = `Invulnerable: ${this.godMode ? 'on' : 'off'}`;
    });
    this.number('Set light', 100, (v) => {
      world().player.light = Math.max(1, Math.min(maxLight(world()), v));
      world().player.lastLight = 0;
    });
    this.number('Jump to time (s)', 300, (v) => (world().time = Math.max(0, v)));
    this.button('Grant a level', () => {
      const w = world();
      gainEmbers(w, embersForLevel(w.level) - w.levelEmbers);
    });
    this.button('Summon the Eclipse', () => {
      if (!world().boss) world().nextBossAt = world().time;
    });
    this.number('Hurt the Eclipse', 60, (v) => damageBoss(world(), v, 0));
    for (const kind of Object.keys(ENEMIES) as EnemyKind[]) {
      this.number(`Spawn ${kind}`, 10, (v) => {
        for (let i = 0; i < v; i++) trySpawn(world(), kind);
      });
    }
    document.body.append(this.panel);
    addEventListener('keydown', (e) => {
      if (e.code === 'Backquote' || e.code === 'F2') this.panel.hidden = !this.panel.hidden;
    });
  }

  frame(seconds: number): void {
    this.world().godMode = this.godMode;
    if (seconds > 0) this.fps += (1 / seconds - this.fps) * 0.05;
    if (this.panel.hidden || ++this.refresh % 10 !== 0) return;
    const w = this.world();
    this.info.textContent = [
      `fps       ${this.fps.toFixed(0)}`,
      `quality   ${['full', 'medium', 'low'][this.quality.level]}`,
      `time      ${w.time.toFixed(1)}`,
      `light     ${w.player.light.toFixed(1)}`,
      `enemies   ${w.enemies.count}`,
      `bolts     ${w.bolts.count}`,
      `embers    ${w.embers.count}`,
      `blooms    ${w.blooms.count}`,
      `boss      ${w.boss ? `${w.boss.hp.toFixed(0)}/${w.boss.maxHp.toFixed(0)} ${w.boss.state}` : '-'}`,
      `orbs      ${w.orbs.count}`,
      `level     ${w.level} (${w.levelEmbers}/${embersForLevel(w.level)})`,
      `last light ${w.player.lastLightUses}x`,
      `particles ${this.fx.particles.count}`,
    ].join('\n');
  }

  private button(label: string, run: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = 'all:revert;font:inherit;cursor:pointer';
    b.onclick = () => {
      run();
      b.blur();
    };
    this.panel.append(b);
    return b;
  }

  private number(label: string, value: number, run: (v: number) => void): void {
    const row = document.createElement('div');
    row.style.cssText = 'display:grid;grid-template-columns:60px 1fr;gap:6px';
    const input = document.createElement('input');
    input.type = 'number';
    input.value = String(value);
    input.style.cssText = 'all:revert;font:inherit;width:60px;box-sizing:border-box';
    // Typing digits here must not steer the player.
    input.onkeydown = (e) => e.stopPropagation();
    const b = this.button(label, () => {
      if (Number.isFinite(input.valueAsNumber)) run(input.valueAsNumber);
      input.blur();
    });
    row.append(input, b);
    this.panel.append(row);
  }
}
