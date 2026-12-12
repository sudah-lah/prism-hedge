// PRISM HEDGE tuning: canvas layout, the three depths, difficulties, palettes.
export const VIEW_W = 1280;
export const VIEW_H = 720;
// The maze lives left of the map panel; the HUD bar runs across the top.
export const MAZE_BOX = { x: 24, y: 92, w: 928, h: 604 };
export const PANEL_X = 972;
export const PANEL_W = 284;

export const DEPTHS = [
  {
    name: 'DEPTH 1 · SUNLIT HEDGE',
    cols: 21, rows: 15, gates: 1, seeds: 8, sentries: 1, par: 75,
    sky: '#123d28', pathA: '#e8dcc0', pathB: '#dccdaa',
    hedge: '#1e7a45', hedgeDark: '#14532f', hedgeLight: '#35a35e',
    accent: '#ffd94d', flower: '#ff8fb2',
  },
  {
    name: 'DEPTH 2 · PRISM VAULT',
    cols: 25, rows: 17, gates: 2, seeds: 11, sentries: 2, par: 105,
    sky: '#14283f', pathA: '#d9e2ee', pathB: '#c3d2e4',
    hedge: '#1b6e6a', hedgeDark: '#10494a', hedgeLight: '#2b9a92',
    accent: '#7fe7ff', flower: '#c39bff',
  },
  {
    name: 'DEPTH 3 · THORNHEART DEEP',
    cols: 29, rows: 19, gates: 2, seeds: 14, sentries: 3, par: 140,
    sky: '#2a1430', pathA: '#ead9c8', pathB: '#dbc0ac',
    hedge: '#5b2a6e', hedgeDark: '#3c1a4a', hedgeLight: '#7d4196',
    accent: '#ffb14d', flower: '#ff7a6b',
  },
];

export const DIFFICULTIES = [
  { id: 'sprout', label: 'SPROUT', blurb: 'wide sight, slow sentries', fog: 4.4, sentrySpeed: 0.72, scoreMul: 1 },
  { id: 'explorer', label: 'EXPLORER', blurb: 'the intended run', fog: 3.7, sentrySpeed: 1.0, scoreMul: 1.5 },
  { id: 'thorn', label: 'THORN', blurb: 'dark, fast, double score', fog: 3.0, sentrySpeed: 1.28, scoreMul: 2 },
];

export const FOX_SPEED = 4.35;      // cells per second
export const DASH_TIME = 0.22;
export const DASH_COOLDOWN = 1.15;
export const START_HEARTS = 3;
export const HURT_TIME_PENALTY = 5; // seconds added when a sentry catches you
