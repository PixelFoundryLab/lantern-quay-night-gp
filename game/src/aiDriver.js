// Rival drivers: chase a point ahead on the racing line, brake for the corner
// coming up, and rubber-band gently so the field stays close all race.
// One job: turn a car + track + rivals into an input for stepCar.
import { RACE } from './config.js';

export function createDriver(car, skill, laneOffset) {
  return { car, skill, lane: laneOffset, targetSpeed: 0 };
}

// How fast this corner allows: look at the curvature ahead and cap speed.
function cornerSpeed(track, car, lookAhead) {
  const bend = track.curvatureAt(car.dist + lookAhead);
  // bend is radians of heading change over 60 m: 0 = straight, ~0.9 = hairpin.
  const cap = 62 - bend * 42;
  return Math.max(16, Math.min(66, cap));
}

export function driveAI(driver, track, cars, player, dt) {
  const car = driver.car;
  const spec = car.car;
  // Racing line: centreline plus this driver's lane, easing back to centre
  // where the track narrows (corners pull everyone to the same line).
  const ahead = 26 + car.speed * 0.55;
  const bendAhead = track.curvatureAt(car.dist + ahead);
  const lane = driver.lane * (1 - Math.min(1, bendAhead * 1.4));
  const target = track.pointAt(car.dist + ahead);
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * lane;
  const ty = target.y + ny * lane;

  const dx = tx - car.x;
  const dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let steer = norm(wantAngle - car.heading) / 0.6;
  steer = Math.max(-1, Math.min(1, steer));

  // Brake early for corners: the faster the bend, the earlier and harder.
  const brakeDist = 55 + car.speed * 1.1;
  const cap = cornerSpeed(track, car, brakeDist) * (0.86 + driver.skill * 0.14);
  // Rubber-band: a rival behind the player runs a touch faster, one ahead
  // a touch slower, so the pack never strings out.
  let band = 1;
  if (player && !player.finished) {
    const gap = player.progress - car.progress;
    if (gap > 60) band = 1.05;
    else if (gap < -120) band = 0.94;
  }
  const targetSpeed = Math.min(spec.topSpeed * band, cap);
  driver.targetSpeed = targetSpeed;

  let throttle = 0;
  let brake = 0;
  if (car.speed < targetSpeed) throttle = 1;
  else if (car.speed > targetSpeed + 3) brake = 0.85;
  else throttle = 0.35;

  // Avoid the car ahead: lift off instead of ramming it.
  for (const other of cars) {
    if (other === car) continue;
    const gapD = other.progress - car.progress;
    if (gapD > 0 && gapD < 26) {
      const latGap = Math.abs(other.lateral - car.lateral);
      if (latGap < 30) {
        throttle = 0;
        if (gapD < 14) brake = 0.7;
        // Swerve a touch to the freer side.
        steer += other.lateral > car.lateral ? -0.25 : 0.25;
        steer = Math.max(-1, Math.min(1, steer));
      }
    }
  }
  // Nitro on the straights when well behind.
  let nitro = false;
  if (player && player.progress - car.progress > 150 && car.nitro > 0 && bendAhead < 0.15 && car.speed > 30) {
    nitro = true;
  }
  return { throttle, brake, steer, nitro };
}

function norm(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function autopilotInput(car, track, dt) {
  // A competent driver with no rubber-band, for staged shots and demos.
  const fake = { car, skill: 0.9, lane: 0, targetSpeed: 0 };
  return driveAI(fake, track, [car], null, dt);
}
