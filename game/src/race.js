// The race itself: menu choice, countdown lights, laps, positions, timing and
// the results table. It owns the cars and their drivers; the loop just feeds it
// the player's input and asks it what happened, as events.
import { CARS, RACE, RIVALS, TRACKS } from './config.js';
import { buildTrack } from './track.js';
import { createCar, placeOnGrid, resetToTrack, stepCar } from './carPhysics.js';
import { createDriver, driveAI } from './aiDriver.js';
import { mulberry32 } from './random.js';

export const PHASE_MENU = 'menu';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

export function createRace(seed) {
  const random = mulberry32(seed);
  return {
    random,
    phase: PHASE_MENU,
    trackIndex: 0,
    carIndex: 1,
    track: null,
    cars: [],
    drivers: [],
    player: null,
    elapsed: 0,
    countdown: 0,
    countdownStep: -1,
    finishWait: 0,
    results: null,
    bestLapMs: 0,
  };
}

export function trackDef(race) {
  return TRACKS[race.trackIndex];
}

export function carDef(race) {
  return CARS[race.carIndex];
}

export function buildGrid(race) {
  const track = buildTrack(trackDef(race));
  race.track = track;
  const spec = carDef(race);
  const player = createCar(spec, { name: 'You', color: spec.color, dark: spec.dark, isPlayer: true });
  const cars = [player];
  const drivers = [];
  for (let i = 0; i < RIVALS.length; i += 1) {
    const r = RIVALS[i];
    const rspec = CARS[r.car];
    const rival = createCar(rspec, { name: r.name, color: r.color, dark: r.dark });
    cars.push(rival);
    drivers.push(createDriver(rival, r.skill, [-26, 18, -14, 26, -6][i]));
  }
  // The player starts at the back of the grid (slot 5) so the race is a fight
  // forward; the rivals take slots 0-4 ahead.
  placeOnGrid(player, track, 5, RACE.cars);
  cars.forEach((car, i) => {
    if (i > 0) placeOnGrid(car, track, i - 1, RACE.cars);
  });
  race.cars = cars;
  race.drivers = drivers;
  race.player = player;
  race.elapsed = 0;
  race.countdown = 0;
  race.countdownStep = -1;
  race.finishWait = 0;
  race.results = null;
  race.bestLapMs = 0;
  return race;
}

export function startCountdown(race) {
  race.phase = PHASE_COUNTDOWN;
  race.countdown = 0;
  race.countdownStep = -1;
}

function lapEvents(race, events) {
  for (const car of race.cars) {
    if (car._lapSeen === undefined) car._lapSeen = 0;
    if (car.lap !== car._lapSeen) {
      const lapMs = (race.elapsed - car.lapStart) * 1000;
      car.lapStart = race.elapsed;
      car._lapSeen = car.lap;
      // The first crossing (lap 0 -> 1) is the race start, not a timed lap:
      // only crossings that complete a real lap are timed.
      if (lapMs > 0 && car.lap >= 2) {
        car.lastLapMs = lapMs;
        if (!car.bestLapMs || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        if (car.isPlayer && (!race.bestLapMs || lapMs < race.bestLapMs)) race.bestLapMs = lapMs;
        if (car.isPlayer && car.lap === RACE.laps) events.push('final-lap');
        if (car.isPlayer) car.nitro = Math.min(3, car.nitro + RACE.nitroPerLap);
      }
      if (car.lap > RACE.laps && !car.finished) {
        car.finished = true;
        car.finishMs = race.elapsed * 1000;
        events.push(car.isPlayer ? 'player-finish' : 'rival-finish');
      }
    }
  }
}

export function stepRace(race, input, dt, fx) {
  const events = [];
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown += dt;
    const step = Math.floor(race.countdown / 0.7);
    if (step !== race.countdownStep) {
      race.countdownStep = step;
      events.push(step < 3 ? `count-${3 - step}` : 'go');
      if (step >= 3) {
        race.phase = PHASE_RACING;
        race.elapsed = 0;
        for (const car of race.cars) {
          car.lapStart = 0;
          car._lapSeen = 0;
        }
      }
    }
    return events;
  }
  if (race.phase !== PHASE_RACING) return events;
  race.elapsed += dt;

  // Player.
  const playerInput = input;
  stepCar(race.player, playerInput, race.track, dt, fx);
  if (input.reset) {
    resetToTrack(race.player, race.track);
    input.reset = false;
  }
  // Rivals.
  for (const driver of race.drivers) {
    const ai = driveAI(driver, race.track, race.cars, race.player, dt);
    stepCar(driver.car, ai, race.track, dt, fx);
  }
  lapEvents(race, events);

  // The race ends when the player finishes and the field is in, or 20 s later.
  if (race.player.finished) {
    race.finishWait += dt;
    const allIn = race.cars.every((c) => c.finished);
    if (allIn || race.finishWait > 20) {
      race.phase = PHASE_FINISHED;
      race.results = standings(race);
      events.push('results');
    }
  }
  return events;
}

export function standings(race) {
  const order = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishMs - b.finishMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  return order.map((car, i) => ({
    pos: i + 1,
    name: car.name,
    color: car.color,
    finished: car.finished,
    timeMs: car.finished ? car.finishMs : 0,
    bestLapMs: car.bestLapMs,
    isPlayer: car.isPlayer,
  }));
}

export function playerPosition(race) {
  const order = [...race.cars].sort((a, b) => b.progress - a.progress);
  return order.indexOf(race.player) + 1;
}

export function formatTime(ms) {
  if (!ms || ms <= 0) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}
