// Car physics: one job, no drawing. An arcade bicycle model — forward speed
// along the heading, a lateral velocity the tyres scrub away (grip decides how
// fast), so hard steering at speed slides into a visible drift. Off the asphalt
// the car drags; past the wall it scrapes and bounces back.
import { STEP } from './config.js';
import { SEG } from './track.js';

export function createCar(spec, identity) {
  return {
    name: identity.name,
    color: identity.color,
    dark: identity.dark,
    car: spec,
    isPlayer: identity.isPlayer === true,
    x: 0,
    y: 0,
    heading: 0,
    vx: 0,
    vy: 0,
    speed: 0,
    nitro: 3,
    nitroTimer: 0,
    drift: 0,
    scrape: false,
    offTrack: false,
    dist: 0,
    lateral: 0,
    lap: 1,
    lapStart: 0,
    lastLapMs: 0,
    bestLapMs: 0,
    totalMs: 0,
    finished: false,
    finishMs: 0,
    hint: 0,
    prevDist: 0,
    progress: 0,
  };
}

export function placeOnGrid(car, track, slot, totalSlots) {
  // Grid slots: two columns behind the start line, staggered.
  const col = slot % 2;
  const row = Math.floor(slot / 2);
  const back = 26 + row * 34;
  const side = col === 0 ? -22 : 22;
  const p = track.pointAt(-back);
  const nx = -Math.sin(p.angle);
  const ny = Math.cos(p.angle);
  car.x = p.x + nx * side;
  car.y = p.y + ny * side;
  car.heading = p.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  car.dist = track.length - back;
  car.prevDist = car.dist;
  car.progress = 0;
  // Lap 0: the grid sits behind the line, so the first crossing is the race
  // start, not a completed lap (lap 1 begins there, lap 2 completes lap 1).
  car.lap = 0;
}

export function stepCar(car, input, track, dt, fx) {
  const spec = car.car;
  const halfW = track.width / 2;

  // Nitro: a short top-speed surge, one charge at a time.
  if (input.nitro && car.nitro > 0 && car.nitroTimer <= 0 && car.speed > 8) {
    car.nitro -= 1;
    car.nitroTimer = 2.5;
    if (fx) fx.nitro(car);
  }
  if (car.nitroTimer > 0) car.nitroTimer -= dt;
  const boosting = car.nitroTimer > 0;
  const topSpeed = spec.topSpeed * (boosting ? 1.38 : 1);

  // Split velocity into forward and lateral parts, relative to the heading.
  const fxDir = Math.cos(car.heading);
  const fyDir = Math.sin(car.heading);
  let vf = car.vx * fxDir + car.vy * fyDir;
  let vr = car.vx * -fyDir + car.vy * fxDir;

  // Engine, brakes, reverse.
  if (input.throttle > 0 && vf < topSpeed) {
    vf += spec.accel * input.throttle * dt * (1 - Math.max(0, vf) / (topSpeed * 1.15));
  }
  if (input.brake > 0) {
    if (vf > 0.5) vf -= spec.brake * input.brake * dt;
    else vf -= spec.accel * 0.5 * input.brake * dt; // reverse
    if (vf < -9) vf = -9;
  }
  // Drag and rolling resistance: light enough that the car reaches its
  // quoted top speed on a straight (accel falls off as speed rises).
  vf -= vf * 0.05 * dt;
  if (!input.throttle && vf > 0) vf -= 3 * dt;
  if (vf < 0 && !input.brake) vf += 6 * dt;
  if (Math.abs(vf) < 0.3 && !input.throttle && !input.brake) vf = 0;

  // Steering: less bite at speed, more when the car grips.
  const speedFactor = Math.min(1, Math.abs(vf) / 10);
  const turnRate = input.steer * (2.4 / (1 + Math.abs(vf) * 0.038)) * (0.85 + spec.grip * 0.12);
  car.heading += turnRate * dt * speedFactor * (vf >= 0 ? 1 : -1);

  // Lateral grip scrubs the slide away; low grip lets it live (drift).
  const gripRate = 5.2 * spec.grip;
  vr *= Math.exp(-gripRate * dt);
  // Steering at speed feeds the slide.
  vr -= input.steer * Math.abs(vf) * 0.55 * dt * (2 - spec.grip);

  car.vx = fxDir * vf + -fyDir * vr;
  car.vy = fyDir * vf + fxDir * vr;
  car.speed = Math.hypot(car.vx, car.vy);

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where are we on the track?
  const near = track.nearest(car.x, car.y, car.hint);
  car.hint = near.index;
  car.dist = near.dist;
  car.lateral = near.lateral;
  car.offTrack = Math.abs(near.lateral) > halfW - 10;
  car.scrape = false;

  // Off the asphalt: heavy drag, and the car rattles.
  if (car.offTrack) {
    car.vx *= Math.exp(-1.1 * dt);
    car.vy *= Math.exp(-1.1 * dt);
    car.speed = Math.hypot(car.vx, car.vy);
  }

  // Past the wall: clamp back, kill the slide, lose speed, spark.
  const limit = halfW + spec.width / 2 - 4;
  if (Math.abs(near.lateral) > limit) {
    const over = Math.abs(near.lateral) - limit;
    const sgn = near.lateral > 0 ? 1 : -1;
    const pa = track.pointAt(near.dist);
    const tx = Math.cos(pa.angle);
    const ty = Math.sin(pa.angle);
    const nx = -Math.sin(pa.angle);
    const ny = Math.cos(pa.angle);
    car.x -= nx * sgn * over;
    car.y -= ny * sgn * over;
    // Recompose the velocity in the TRACK frame: keep most of the speed
    // along the track (the car slides along the wall) and kill only the
    // component pushing into the wall. Composing in the heading frame instead
    // stalls a car that hits the wall sideways — it would grind at 0 km/h
    // forever, with no way out but a reset.
    const along = car.vx * tx + car.vy * ty;
    let across = car.vx * nx + car.vy * ny;
    if (across * sgn > 0) across = 0;
    car.vx = tx * along * 0.82 + nx * across;
    car.vy = ty * along * 0.82 + ny * across;
    car.speed = Math.hypot(car.vx, car.vy);
    car.scrape = true;
    if (fx) fx.scrape(car);
  }

  // Drift: sliding sideways fast enough to see.
  const sliding = Math.abs(vr) > 5 && car.speed > 18;
  car.drift = sliding ? Math.min(1, car.drift + dt * 4) : Math.max(0, car.drift - dt * 3);
  if (sliding && fx) fx.drift(car, Math.abs(vr));

  // Lap crossing: dist wraps from near the end back to the start.
  if (car.prevDist > track.length * 0.85 && car.dist < track.length * 0.15) {
    car.lap += 1;
    if (fx) fx.lap(car);
  }
  car.prevDist = car.dist;
  car.progress = (car.lap - 1) * track.length + car.dist;
  return { drifting: sliding, boosting };
}

export function resetToTrack(car, track) {
  const p = track.pointAt(car.dist);
  car.x = p.x;
  car.y = p.y;
  car.heading = p.angle;
  car.vx = 0;
  car.vy = 0;
  car.speed = 0;
  // Keep the nearest-sample hint in step, so the windowed search lands on
  // the right leg of the track straight away.
  car.hint = Math.floor(car.dist / SEG) % Math.floor(track.length / SEG);
}
