// Tuning, cars and tracks for Lantern Quay Night GP.
// One job only: data. Physics lives in carPhysics.js, track math in track.js.
export const WORLD = { width: 2600, height: 1800 };
// The circuits are drawn at 0.6 scale around the world centre, so a lap runs
// ~80 s instead of ~130 s: a 3-lap race stays a race, not an endurance test.
const CX = 1300;
const CY = 900;
const SCALE = 0.6;
function scalePts(pts) {
  return pts.map(([x, y]) => [CX + (x - CX) * SCALE, CY + (y - CY) * SCALE]);
}
export const VIEW = { width: 1280, height: 720 };
export const RACE = { laps: 3, cars: 6, nitroPerLap: 1, nitroBoostSeconds: 2.5 };
export const STEP = 1 / 60;

// Cars: three silhouettes that play differently. topSpeed in m/s (x3.6 = km/h).
export const CARS = [
  {
    id: 'comet',
    name: 'Comet GT',
    tag: 'Top speed · loose tail',
    color: '#e5484d',
    dark: '#8f1d22',
    light: '#ff8a7a',
    topSpeed: 66,
    accel: 22,
    brake: 42,
    grip: 1.0,
    length: 46,
    width: 22,
    nose: 14,
  },
  {
    id: 'runner',
    name: 'Harbor Runner',
    tag: 'Balanced · all-rounder',
    color: '#2fb3a6',
    dark: '#14685f',
    light: '#7fe3d4',
    topSpeed: 60,
    accel: 26,
    brake: 44,
    grip: 1.15,
    length: 42,
    width: 22,
    nose: 10,
  },
  {
    id: 'drifter',
    name: 'Tide Drifter',
    tag: 'Grip · corner rocket',
    color: '#f5b83d',
    dark: '#9a6a0a',
    light: '#ffe08a',
    topSpeed: 55,
    accel: 30,
    brake: 48,
    grip: 1.35,
    length: 40,
    width: 24,
    nose: 8,
  },
];

// Rival drivers: name, car colour, skill (0..1) and a silhouette id.
export const RIVALS = [
  { name: 'Mara Voss', color: '#9b6bff', dark: '#4c2a99', skill: 0.92, car: 0 },
  { name: 'Kenji Sato', color: '#ff7a1a', dark: '#8a3c00', skill: 0.88, car: 1 },
  { name: 'Lena Fischer', color: '#43d17c', dark: '#14663a', skill: 0.84, car: 2 },
  { name: 'Omar Haddad', color: '#e8e8e8', dark: '#7a7a7a', skill: 0.8, car: 1 },
  { name: 'Ivy Chen', color: '#ff5fa2', dark: '#8f1f52', skill: 0.76, car: 0 },
];

// Tracks: control points of the centreline (closed loop), plus the story of each one.
// The renderer draws the harbour around them; track.js smooths them into a spline.
export const TRACKS = [
  {
    id: 'quay',
    name: 'Lantern Quay Circuit',
    tag: 'Tight street loop · hairpin + S-curves',
    lengthKm: '3.9 km',
    width: 96,
    points: scalePts([
      [200, 1400], [700, 1400], [1200, 1380], [1700, 1420], [2100, 1350],
      [2350, 1150], [2400, 800], [2250, 500], [2000, 350], [1700, 300],
      [1400, 380], [1200, 550], [1000, 700], [800, 650], [600, 500],
      [450, 300], [300, 250], [150, 400], [120, 800], [150, 1150],
    ]),
  },
  {
    id: 'breakwater',
    name: 'Breakwater Ring',
    tag: 'Fast sweepers · long sea straight',
    lengthKm: '4.3 km',
    width: 104,
    points: scalePts([
      [300, 900], [800, 500], [1500, 350], [2100, 450], [2400, 800],
      [2350, 1200], [1900, 1500], [1200, 1550], [600, 1400], [300, 1200],
    ]),
  },
  {
    id: 'oldtown',
    name: 'Old Town Climb',
    tag: 'Narrow chicanes · cobbled climb',
    lengthKm: '3.4 km',
    width: 84,
    points: scalePts([
      [300, 1300], [600, 1250], [900, 1400], [1200, 1350], [1500, 1500],
      [1800, 1350], [2100, 1400], [2300, 1100], [2200, 800], [2350, 500],
      [2000, 350], [1700, 500], [1400, 350], [1100, 500], [800, 350],
      [500, 500], [350, 800], [250, 1000],
    ]),
  },
];

// Countdown and camera.
export const COUNTDOWN = { lightMs: 700, goMs: 900 };
export const CAMERA = { lookahead: 90, zoom: 0.72 };
export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'lantern-quay-gp.best';
