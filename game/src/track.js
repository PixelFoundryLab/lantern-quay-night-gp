// Track geometry: a closed Catmull-Rom spline through the control points,
// resampled into evenly spaced samples with cumulative distance, so the race
// can ask "where is distance d", "what is the curvature here" and "how far
// along is this car, and how far off the centreline".

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function normAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

// Re-sample the centreline every 2.5 m; that is the unit of every index,
// look-ahead and window search in the rest of the game.
export const SEG = 2.5;

export function buildTrack(def) {
  const pts = def.points;
  const n = pts.length;
  // Dense spline samples, then resample to even spacing (~2.5 m).
  const dense = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < 16; k += 1) dense.push(catmullRom(p0, p1, p2, p3, k / 16));
  }
  const samples = [];
  let acc = 0;
  let prev = dense[0];
  samples.push({ x: prev[0], y: prev[1], dist: 0 });
  for (let i = 1; i < dense.length; i += 1) {
    const p = dense[i];
    acc += Math.hypot(p[0] - prev[0], p[1] - prev[1]);
    if (acc >= 2.5) {
      samples.push({ x: p[0], y: p[1], dist: 0 });
      acc = 0;
    }
    prev = p;
  }
  // Cumulative distance and heading per sample.
  let total = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    a.dist = total;
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    total += seg;
  }
  const length = total;
  const width = def.width;

  // Curvature ahead: how much the heading turns over the next 60 m.
  function curvatureAt(dist) {
    const a = pointAt(dist).angle;
    const b = pointAt(dist + 60).angle;
    return Math.abs(normAngle(b - a));
  }

  function pointAt(dist) {
    let d = ((dist % length) + length) % length;
    let lo = 0;
    let hi = samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (samples[mid].dist <= d) lo = mid;
      else hi = mid - 1;
    }
    const a = samples[lo];
    const b = samples[(lo + 1) % samples.length];
    const segLen = (b.dist - a.dist + length) % length || 0.0001;
    const t = Math.min(1, Math.max(0, (d - a.dist) / segLen));
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: a.angle + normAngle(b.angle - a.angle) * t,
    };
  }

  // Nearest sample to a point. A car moves ~1 sample a step, so the search
  // stays in a window around the hint (the last known index) — this matters
  // where two legs of the loop run close together: a global nearest search
  // would snap the car onto the wrong leg and send it at a wall. Only when
  // the car is far from the track (placement, reset) does it fall back to a
  // full scan.
  function nearest(x, y, hint = 0) {
    const n = samples.length;
    const d2 = (i) => {
      const dx = samples[i].x - x;
      const dy = samples[i].y - y;
      return dx * dx + dy * dy;
    };
    let best = ((hint % n) + n) % n;
    let bestD = d2(best);
    const window = 48;
    for (let k = -window; k <= window; k += 1) {
      const i = (best + k + n) % n;
      const d = d2(i);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (bestD > 150 * 150) {
      // Far from the track: full scan, coarse stride then refine.
      bestD = Infinity;
      for (let i = 0; i < n; i += 4) {
        const d = d2(i);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      for (let k = -4; k <= 4; k += 1) {
        const i = (best + k + n) % n;
        const d = d2(i);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
    }
    const s = samples[best];
    // Signed lateral offset: positive = left of the driving direction.
    const dx = x - s.x;
    const dy = y - s.y;
    const lateral = dx * -Math.sin(s.angle) + dy * Math.cos(s.angle);
    return { dist: s.dist, lateral, index: best, gap: Math.sqrt(bestD) };
  }

  return {
    id: def.id,
    name: def.name,
    tag: def.tag,
    lengthKm: def.lengthKm,
    width,
    length,
    samples,
    pointAt,
    nearest,
    curvatureAt,
  };
}
