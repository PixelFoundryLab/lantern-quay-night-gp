// Staged screenshot scenes behind ?shot=cover|drift|finish|duel. Each one plays
// the real rules forward from a scripted grid for a fixed number of steps —
// autopilot for the pack, a hard-steering daredevil for the drift — so the
// frame is what a real race looks like, and the same seed always gives the
// same frame. No title screen, no empty state: every shot is mid-race.
import { STEP } from './config.js';
import { stepCar } from './carPhysics.js';
import { autopilotInput, driveAI } from './aiDriver.js';
import { buildGrid, PHASE_RACING } from './race.js';
import { SCREEN_RACE } from './render.js';
import { laySkid, puffSmoke, stepEffects } from './effects.js';

function placeCarAt(car, track, dist, lateral, speed) {
  const p = track.pointAt(dist);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  car.x = p.x + nx * lateral;
  car.y = p.y + ny * lateral;
  car.heading = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.speed = speed;
  car.dist = ((dist % track.length) + track.length) % track.length;
  car.prevDist = car.dist;
  car.lateral = lateral;
  car.lap = 2;
  car.progress = (car.lap - 1) * track.length + car.dist;
}

function makeFx(fx) {
  return {
    drift(car, mag) {
      const rear = car.car.length / 2 - 4;
      for (const side of [-1, 1]) {
        const wx = car.x - Math.cos(car.heading) * rear + -Math.sin(car.heading) * side * (car.car.width / 2 - 2);
        const wy = car.y - Math.sin(car.heading) * rear + Math.cos(car.heading) * side * (car.car.width / 2 - 2);
        laySkid(fx, wx, wy, car.heading, 5);
        puffSmoke(fx, wx, wy, mag);
      }
    },
    scrape(car) {
      puffSmoke(fx, car.x, car.y, 1);
    },
    nitro() {},
    lap() {},
  };
}

function runSteps(race, fx, steps, playerInputFn) {
  const events = makeFx(fx);
  for (let i = 0; i < steps; i += 1) {
    race.elapsed += STEP;
    stepCar(race.player, playerInputFn(race.player, i), race.track, STEP, events);
    for (const d of race.drivers) {
      stepCar(d.car, driveAI(d, race.track, race.cars, race.player, STEP), race.track, STEP, events);
    }
    stepEffects(fx, STEP);
  }
}

function findHairpin(track) {
  let best = 0;
  let bestBend = 0;
  for (let d = 0; d < track.length; d += 10) {
    const bend = track.curvatureAt(d);
    if (bend > bestBend) {
      bestBend = bend;
      best = d;
    }
  }
  return best;
}

function findScurve(track) {
  for (let d = 0; d < track.length; d += 10) {
    const a = track.pointAt(d + 40).angle - track.pointAt(d).angle;
    const b = track.pointAt(d + 160).angle - track.pointAt(d + 120).angle;
    if (Math.abs(a) > 0.3 && Math.abs(b) > 0.3 && Math.sign(a) !== Math.sign(b)) return d;
  }
  return track.length * 0.55;
}

export function stageShot(name, race, fx) {
  race.trackIndex = 0; // Lantern Quay Circuit for every shot
  race.carIndex = 0; // Comet GT
  buildGrid(race);
  race.phase = PHASE_RACING;
  race.elapsed = 84.6; // mid-race on the clock
  const track = race.track;
  const player = race.player;
  const rivals = race.drivers.map((d) => d.car);

  if (name === 'drift') {
    const hairpin = findHairpin(track);
    placeCarAt(player, track, hairpin - 120, 0, 46);
    rivals.forEach((car, i) => placeCarAt(car, track, hairpin - 200 - i * 45, (i % 2 === 0 ? -24 : 24), 40 - i));
    // Daredevil: full throttle, full lock into the hairpin, so the tail steps out.
    runSteps(race, fx, 78, () => ({ throttle: 1, brake: 0, steer: 1, nitro: false }));
    return { screen: SCREEN_RACE };
  }

  if (name === 'finish') {
    player.lap = 3;
    placeCarAt(player, track, track.length - 32, 8, 56);
    player.lap = 3;
    rivals.forEach((car, i) => {
      placeCarAt(car, track, track.length - 90 - i * 42, (i % 2 === 0 ? -26 : 26), 50 - i * 2);
      car.lap = 3;
    });
    runSteps(race, fx, 34, () => ({ throttle: 1, brake: 0, steer: 0, nitro: true }));
    return { screen: SCREEN_RACE };
  }

  if (name === 'duel') {
    const s = findScurve(track);
    placeCarAt(player, track, s, -20, 42);
    placeCarAt(rivals[0], track, s + 6, 22, 42);
    rivals.slice(1).forEach((car, i) => placeCarAt(car, track, s - 120 - i * 60, (i % 2 === 0 ? -24 : 24), 38));
    runSteps(race, fx, 60, (car) => autopilotInput(car, track, STEP));
    return { screen: SCREEN_RACE };
  }

  // Cover: the pack spread along the quay straight, all six cars in frame.
  const straight = 700;
  placeCarAt(player, track, straight, -8, 52);
  rivals.forEach((car, i) => {
    placeCarAt(car, track, straight + 40 + i * 38, [-34, 28, -20, 34, -8][i], 50 - i);
  });
  runSteps(race, fx, 55, (car) => autopilotInput(car, track, STEP));
  return { screen: SCREEN_RACE };
}

export function shotNames() {
  return ['cover', 'drift', 'finish', 'duel'];
}
