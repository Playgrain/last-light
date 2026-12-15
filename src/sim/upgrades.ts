import { EMBER, LEVEL, LIGHT, PLAYER, SHOT, UPGRADES } from '../config.ts';
import type { UpgradeId } from '../config.ts';
import { gainLight } from './player.ts';
import type { World } from './world.ts';

export type UpgradeLevels = Record<UpgradeId, number>;

export const UPGRADE_IDS = Object.keys(UPGRADES) as UpgradeId[];

export const noUpgrades = (): UpgradeLevels =>
  Object.fromEntries(UPGRADE_IDS.map((id) => [id, 0])) as UpgradeLevels;

/** The summed effect of an upgrade: its level times its amount. */
const bonus = (w: World, id: UpgradeId) => w.upgrades[id] * UPGRADES[id].amount;

// Every number an upgrade can change is read through one of these.
export const maxLight = (w: World) => LIGHT.max + bonus(w, 'brightWick');
export const drainRate = (w: World) => LIGHT.drain * (1 - bonus(w, 'slowBurn'));
export const shotCost = (w: World) =>
  SHOT.cost * (1 - bonus(w, 'thriftyFlame') - w.upgrades.quickMatch * SHOT.quickMatchSaving) +
  w.upgrades.twinFlame * SHOT.extraBoltCost;
export const fireRate = (w: World) => SHOT.rate * (1 + bonus(w, 'quickMatch'));
export const boltCount = (w: World) => 1 + bonus(w, 'twinFlame');
export const pierceCount = (w: World) => bonus(w, 'piercingRay');
export const magnetRadius = (w: World) => EMBER.magnetRadius * (1 + bonus(w, 'magnet'));
export const moveSpeed = (w: World) => PLAYER.speed * (1 + bonus(w, 'lightFeet'));
export const fireflyCount = (w: World) => bonus(w, 'firefly');
export const trailDamage = (w: World) => bonus(w, 'burningTrail');
export const explodeChance = (w: World) => bonus(w, 'wildfire');
export const boltDamage = (w: World) =>
  (SHOT.damage + bonus(w, 'hotCore')) * (w.player.light < LEVEL.darkPactBelow ? 1 + bonus(w, 'darkPact') : 1);

/** Embers needed to go from this level to the next. */
export const embersForLevel = (level: number) => LEVEL.first + LEVEL.growth * (level - 1);

export function gainEmbers(w: World, count: number): void {
  w.levelEmbers += count;
  checkLevelUp(w);
}

/** Starts a level-up if enough embers are in. The world stands still until one is chosen. */
function checkLevelUp(w: World): void {
  if (w.offers || w.levelEmbers < embersForLevel(w.level)) return;
  w.levelEmbers -= embersForLevel(w.level);
  w.level++;
  const offers = pickOffers(w);
  if (offers.length > 0) w.offers = offers;
  else gainLight(w, LEVEL.emptyOfferLight);
  w.events.push({ type: 'levelUp', x: w.player.x, y: w.player.y });
  if (!w.offers) checkLevelUp(w);
}

/** Up to 3 different upgrades that are not at their maximum. */
export function pickOffers(w: World): UpgradeId[] {
  const open = UPGRADE_IDS.filter((id) => w.upgrades[id] < UPGRADES[id].max);
  const offers: UpgradeId[] = [];
  while (offers.length < LEVEL.choices && open.length > 0) {
    offers.push(...open.splice(w.rng.int(0, open.length - 1), 1));
  }
  return offers;
}

export function chooseUpgrade(w: World, index: number): UpgradeId | null {
  const id = w.offers?.[index];
  if (!id) return null;
  w.offers = null;
  w.upgrades[id]++;
  if (id === 'brightWick') gainLight(w, UPGRADES.brightWick.amount);
  w.player.invulnerable = Math.max(w.player.invulnerable, LEVEL.grace);
  checkLevelUp(w);
  return id;
}
