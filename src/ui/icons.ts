import type { UpgradeId } from '../config.ts';

/** Simple line icons, drawn on a 24 x 24 grid. */
const PATHS: Record<UpgradeId, string> = {
  brightWick: '<path d="M12 3c4 5 5 7 5 10a5 5 0 0 1-10 0c0-3 1-5 5-10z"/><path d="M12 21v-4"/>',
  slowBurn: '<path d="M7 3h10M7 21h10M8 3c0 5 8 6 8 9s-8 4-8 9M16 3c0 5-8 6-8 9s8 4 8 9"/>',
  thriftyFlame: '<circle cx="12" cy="12" r="9"/><path d="M12 7c2.5 3 3 4 3 6a3 3 0 0 1-6 0c0-2 .5-3 3-6z"/>',
  quickMatch: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
  twinFlame: '<path d="M4 15 15 4M9 20 20 9M11 4h4v4M16 9h4v4"/>',
  piercingRay: '<path d="M2 12h19M17 8l4 4-4 4"/><circle cx="10" cy="12" r="4"/>',
  hotCore: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
  magnet: '<path d="M5 4v8a7 7 0 0 0 14 0V4h-4v8a3 3 0 0 1-6 0V4zM5 8h4M15 8h4"/>',
  lightFeet: '<path d="M3 8h8M2 12h7M3 16h8M13 6l7 6-7 6"/>',
  firefly: '<ellipse cx="12" cy="14" rx="3" ry="5"/><path d="M10 10C5 9 3 5 5 4s5 2 6 5M14 10c5-1 7-5 5-6s-5 2-6 5"/>',
  burningTrail: '<path d="M3 20h18M6 17c-2-3 0-5 1-7 2 2 3 4 1 7M12 17c-3-4 0-8 1-11 3 4 4 7 1 11M18 17c-1-2 0-4 1-5 1 2 2 3 1 5"/>',
  wildfire: '<path d="m12 2 2.5 6L21 6l-3 6 4 4-6.5 1L14 22l-3-5-6 3 1-6-4-4 6-1z"/>',
  darkPact: '<path d="M19 15A8 8 0 1 1 10 4a6.5 6.5 0 0 0 9 11z"/>',
};

export const icon = (id: UpgradeId) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[id]}</svg>`;
