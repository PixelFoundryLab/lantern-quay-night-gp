// Boot and the one loop: input every frame, the race in fixed 1/60 s steps,
// the renderer paints what is there. Screens: menu, race, paused, results.
//
// ?seed=N fixes the rival order. ?shot=cover|drift|finish|duel (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { mulberry32 } from './random.js';
import { createRace, buildGrid, startCountdown, stepRace, PHASE_MENU, PHASE_COUNTDOWN, PHASE_RACING, PHASE_FINISHED, formatTime } from './race.js';
import { createInput, bindInput, driveInput, takeClick } from './input.js';
import { createRenderer, SCREEN_MENU, SCREEN_RACE, SCREEN_PAUSED, SCREEN_RESULTS } from './render.js';
import { createEffects, stepEffects, puffSmoke, burstSparks, laySkid } from './effects.js';
import { createAudio, audioUnlock, audioEngine, audioBeep, audioFinish } from './audio.js';
import { stageShot } from './shots.js';
import { autopilotInput } from './aiDriver.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(seed);
const fx = createEffects();
race.fx = fx; // the renderer paints smoke, sparks and skid marks from here
const audio = createAudio();
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}

// The live game's effect hooks: drift smoke + skid marks at the rear wheels,
// sparks where the car scrapes the wall.
function liveFx() {
  return {
    drift(car) {
      const rear = car.car.length / 2 - 4;
      for (const side of [-1, 1]) {
        const wx = car.x - Math.cos(car.heading) * rear + -Math.sin(car.heading) * side * (car.car.width / 2 - 2);
        const wy = car.y - Math.sin(car.heading) * rear + Math.cos(car.heading) * side * (car.car.width / 2 - 2);
        laySkid(fx, wx, wy, car.heading, 5);
        puffSmoke(fx, wx, wy, 1);
      }
    },
    scrape(car) {
      const sgn = car.lateral > 0 ? 1 : -1;
      const sx = car.x + -Math.sin(car.heading) * sgn * (car.car.width / 2);
      const sy = car.y + Math.cos(car.heading) * sgn * (car.car.width / 2);
      burstSparks(fx, sx, sy);
    },
    nitro() {},
    lap() {},
  };
}

function runShot(name) {
  const scene = stageShot(name, race, fx);
  void scene;
  let painted = 0;
  function paint() {
    renderer.draw(race, SCREEN_RACE, { mouse: { x: 0, y: 0 } }, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  bindInput(input, canvas);
  const events = liveFx();
  let screen = SCREEN_MENU;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let wasPaused = false;
  // Debug handle for automated playtests: lap, position and speed at a glance.
  // `ai` is the game's own autopilot for a car, so a playtest can drive with
  // real keyboard events instead of a crude steering law.
  window.__race = race;
  window.__race.ai = (car) => autopilotInput(car, race.track, STEP);

  function announce(message) {
    status.textContent = message;
  }

  function handleMenuClick() {
    const click = takeClick(input);
    if (!click && !input.nitro) return;
    input.nitro = false;
    if (click) {
      for (const r of race._carRects || []) {
        if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
          race.carIndex = r.index;
          return;
        }
      }
      for (const r of race._trackRects || []) {
        if (click.x >= r.x && click.x <= r.x + r.w && click.y >= r.y && click.y <= r.y + r.h) {
          race.trackIndex = r.index;
          return;
        }
      }
      if (race._startRect) {
        const s = race._startRect;
        if (click.x >= s.x && click.x <= s.x + s.w && click.y >= s.y && click.y <= s.y + s.h) {
          startRace();
          return;
        }
      }
      return;
    }
    // Space on the menu starts with the current picks.
    startRace();
  }

  function startRace() {
    audioUnlock(audio);
    buildGrid(race);
    startCountdown(race);
    screen = SCREEN_RACE;
    announce('Race starting. Three laps.');
  }

  function handleEvents(list) {
    for (const e of list) {
      if (e.startsWith('count-')) audioBeep(audio, 440, 120);
      else if (e === 'go') audioBeep(audio, 880, 260);
      else if (e === 'final-lap') announce('Final lap.');
      else if (e === 'player-finish') {
        audioFinish(audio);
        if (race.bestLapMs && (!best || race.bestLapMs < best)) {
          best = race.bestLapMs;
          saveBest(best);
        }
        announce(`Finished. Best lap ${formatTime(race.bestLapMs)}.`);
      } else if (e === 'results') {
        screen = SCREEN_RESULTS;
        announce('Race over.');
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    if (screen === SCREEN_MENU) {
      handleMenuClick();
    } else if (screen === SCREEN_RESULTS) {
      const click = takeClick(input);
      if (click || input.nitro) {
        input.nitro = false;
        screen = SCREEN_MENU;
        race.phase = PHASE_MENU;
        announce('Lantern Quay Night Grand Prix. Pick a car and a track.');
      }
    } else {
      // Pause toggling.
      if (input.pause !== wasPaused) {
        wasPaused = input.pause;
        if (input.pause && screen === SCREEN_RACE) screen = SCREEN_PAUSED;
        else if (!input.pause && screen === SCREEN_PAUSED) screen = SCREEN_RACE;
      }
      if (screen === SCREEN_RACE) {
        while (accumulator >= STEP) {
          const list = stepRace(race, driveInput(input), STEP, events);
          stepEffects(fx, STEP);
          handleEvents(list);
          accumulator -= STEP;
          if (race.phase === PHASE_FINISHED) break;
        }
        audioEngine(audio, Math.abs(race.player.speed) * 3.6, race.player.drift > 0.4, true);
      } else {
        accumulator = 0;
        audioEngine(audio, 0, false, false);
      }
    }

    renderer.draw(race, screen, { mouse: input.mouse }, now / 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      input.pause = true;
      wasPaused = true;
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Lantern Quay Night Grand Prix. Pick a car and a track.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
