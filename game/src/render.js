// Drawing only: race state in, pixels out. The camera follows the player over
// a night harbour — water, lanterns, warehouses — while the HUD stays in
// screen space and off the road. All art is vector shapes, no emoji.
import { CAMERA, CARS, FONT, RACE, TRACKS, VIEW } from './config.js';
import { drawEffects } from './effects.js';
import { formatTime, PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_MENU, PHASE_RACING, playerPosition } from './race.js';
import { mulberry32 } from './random.js';

export const SCREEN_MENU = 'menu';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

const PALETTE = {
  water: '#0a2438',
  waterLine: '#16405f',
  land: '#10151d',
  asphalt: '#2e3440',
  asphaltInner: '#363e4c',
  edge: '#e8e4d8',
  curbRed: '#d43d3d',
  curbWhite: '#f2efe6',
  building: '#171d29',
  buildingEdge: '#232c3d',
  window: '#ffd98a',
  text: '#eef1f5',
  muted: '#9aa3b2',
  panel: '#161c27',
  panelEdge: '#2a3345',
  accent: '#ffd23d',
  good: '#43d17c',
  bad: '#e5484d',
};

function hashSeed(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// Scenery is built once per track from a fixed seed: warehouses that never sit
// on the asphalt, cranes by the water, lanterns lining the circuit.
function buildScenery(track) {
  const random = mulberry32(hashSeed(track.id));
  const buildings = [];
  for (let gx = 60; gx < 2600; gx += 190) {
    for (let gy = 60; gy < 1800; gy += 170) {
      const x = gx + random() * 90;
      const y = gy + random() * 80;
      const near = track.nearest(x, y, 0);
      if (near.gap < track.width / 2 + 80) continue;
      if (y > 1480) continue; // the water band stays open
      const w = 70 + random() * 80;
      const h = 55 + random() * 60;
      const windows = [];
      const cols = Math.floor(w / 26);
      const rows = Math.floor(h / 24);
      for (let c = 0; c < cols; c += 1) {
        for (let r = 0; r < rows; r += 1) {
          if (random() < 0.42) windows.push([14 + c * 26, 12 + r * 24]);
        }
      }
      buildings.push({ x, y, w, h, windows });
    }
  }
  const cranes = [
    { x: 420, y: 1560, h: 190 },
    { x: 1500, y: 1600, h: 230 },
    { x: 2150, y: 1540, h: 170 },
  ];
  const lanterns = [];
  for (let d = 0; d < track.length; d += 150) {
    const p = track.pointAt(d);
    lanterns.push({ x: p.x, y: p.y, side: 1 });
    lanterns.push({ x: p.x, y: p.y, side: -1 });
  }
  return { buildings, cranes, lanterns };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0, w: 0, h: 0 };
  const sceneryByTrack = new Map();
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
    view.w = width;
    view.h = height;
  }

  function text(value, x, y, size, color, align, weight = 600) {
    const key = `${size}:${weight}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    ctx.font = fonts.get(key);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  }

  function scenery(track) {
    if (!sceneryByTrack.has(track.id)) sceneryByTrack.set(track.id, buildScenery(track));
    return sceneryByTrack.get(track.id);
  }

  function drawTrack(ctx2, track) {
    const pts = track.samples;
    const trace = (offset, width, color) => {
      ctx2.beginPath();
      for (let i = 0; i <= pts.length; i += 1) {
        const s = pts[i % pts.length];
        const nx = -Math.sin(s.angle) * offset;
        const ny = Math.cos(s.angle) * offset;
        if (i === 0) ctx2.moveTo(s.x + nx, s.y + ny);
        else ctx2.lineTo(s.x + nx, s.y + ny);
      }
      ctx2.closePath();
      ctx2.lineWidth = width;
      ctx2.strokeStyle = color;
      ctx2.lineJoin = 'round';
      ctx2.stroke();
    };
    // Asphalt ribbon, then a slightly lighter inner ribbon.
    trace(0, track.width, PALETTE.asphalt);
    trace(0, track.width - 12, PALETTE.asphaltInner);
    // Edge lines.
    trace(track.width / 2 - 4, 3, PALETTE.edge);
    trace(-(track.width / 2 - 4), 3, PALETTE.edge);
    // Red/white curbs where the track bends hard.
    for (let i = 0; i < pts.length; i += 7) {
      const s = pts[i];
      if (track.curvatureAt(s.dist) > 0.32) {
        const block = Math.floor(s.dist / 14) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
        ctx2.beginPath();
        ctx2.moveTo(s.x - Math.sin(s.angle) * (track.width / 2 - 2), s.y + Math.cos(s.angle) * (track.width / 2 - 2));
        ctx2.lineTo(s.x - Math.sin(s.angle) * (track.width / 2 + 8), s.y + Math.cos(s.angle) * (track.width / 2 + 8));
        ctx2.lineWidth = 10;
        ctx2.strokeStyle = block;
        ctx2.stroke();
      }
    }
    // Direction chevrons every 220 m.
    for (let d = 110; d < track.length; d += 220) {
      const p = track.pointAt(d);
      ctx2.save();
      ctx2.translate(p.x, p.y);
      ctx2.rotate(p.angle);
      ctx2.fillStyle = 'rgba(238,241,245,0.5)';
      ctx2.beginPath();
      ctx2.moveTo(12, 0);
      ctx2.lineTo(-8, -10);
      ctx2.lineTo(-8, 10);
      ctx2.closePath();
      ctx2.fill();
      ctx2.restore();
    }
    // Start/finish: a checkered band across the asphalt at distance 0.
    const p0 = track.pointAt(0);
    const nx = -Math.sin(p0.angle);
    const ny = Math.cos(p0.angle);
    const half = track.width / 2 - 6;
    const cols = 8;
    const rows = 2;
    for (let c = 0; c < cols; c += 1) {
      for (let r = 0; r < rows; r += 1) {
        const u = -half + (c / cols) * 2 * half;
        const v = (r - 1) * 9;
        ctx2.save();
        ctx2.translate(p0.x + nx * u + Math.cos(p0.angle) * v, p0.y + ny * u + Math.sin(p0.angle) * v);
        ctx2.rotate(p0.angle);
        ctx2.fillStyle = (c + r) % 2 === 0 ? '#f2efe6' : '#111111';
        ctx2.fillRect(-9, -half / cols, 18, (2 * half) / cols);
        ctx2.restore();
      }
    }
  }

  function drawCar(ctx2, car, isPlayer, time) {
    const spec = car.car;
    ctx2.save();
    ctx2.translate(car.x, car.y);
    ctx2.rotate(car.heading);
    // Headlight beams.
    const beam = ctx2.createLinearGradient(spec.length / 2, 0, spec.length / 2 + 150, 0);
    beam.addColorStop(0, 'rgba(255, 240, 180, 0.30)');
    beam.addColorStop(1, 'rgba(255, 240, 180, 0)');
    ctx2.fillStyle = beam;
    ctx2.beginPath();
    ctx2.moveTo(spec.length / 2 - 4, -spec.width / 2 + 4);
    ctx2.lineTo(spec.length / 2 + 150, -26);
    ctx2.lineTo(spec.length / 2 + 150, 26);
    ctx2.lineTo(spec.length / 2 - 4, spec.width / 2 - 4);
    ctx2.closePath();
    ctx2.fill();
    // Nitro flame.
    if (car.nitroTimer > 0) {
      const fl = 26 + Math.random() * 18;
      ctx2.fillStyle = '#ff9d2e';
      ctx2.beginPath();
      ctx2.moveTo(-spec.length / 2, -7);
      ctx2.lineTo(-spec.length / 2 - fl, 0);
      ctx2.lineTo(-spec.length / 2, 7);
      ctx2.closePath();
      ctx2.fill();
      ctx2.fillStyle = '#ffe08a';
      ctx2.beginPath();
      ctx2.moveTo(-spec.length / 2, -4);
      ctx2.lineTo(-spec.length / 2 - fl * 0.55, 0);
      ctx2.lineTo(-spec.length / 2, 4);
      ctx2.closePath();
      ctx2.fill();
    }
    // Body: nose wedge + main block + spoiler, so silhouettes differ.
    ctx2.fillStyle = car.dark;
    ctx2.beginPath();
    ctx2.moveTo(spec.length / 2 + spec.nose, 0);
    ctx2.lineTo(spec.length / 2 - 4, -spec.width / 2);
    ctx2.lineTo(-spec.length / 2 + 2, -spec.width / 2);
    ctx2.lineTo(-spec.length / 2 + 2, spec.width / 2);
    ctx2.lineTo(spec.length / 2 - 4, spec.width / 2);
    ctx2.closePath();
    ctx2.fill();
    ctx2.fillStyle = car.color;
    ctx2.beginPath();
    ctx2.moveTo(spec.length / 2 + spec.nose - 3, 0);
    ctx2.lineTo(spec.length / 2 - 6, -spec.width / 2 + 3);
    ctx2.lineTo(-spec.length / 2 + 5, -spec.width / 2 + 3);
    ctx2.lineTo(-spec.length / 2 + 5, spec.width / 2 - 3);
    ctx2.lineTo(spec.length / 2 - 6, spec.width / 2 - 3);
    ctx2.closePath();
    ctx2.fill();
    // Windshield + roof number.
    ctx2.fillStyle = '#10151d';
    ctx2.fillRect(-2, -spec.width / 2 + 5, 14, spec.width - 10);
    ctx2.fillStyle = 'rgba(238,241,245,0.9)';
    ctx2.font = `700 11px ${FONT}`;
    ctx2.textAlign = 'center';
    ctx2.fillText(isPlayer ? '1' : '', 5, 4);
    // Spoiler.
    ctx2.fillStyle = car.dark;
    ctx2.fillRect(-spec.length / 2 - 2, -spec.width / 2 - 2, 5, spec.width + 4);
    // Headlights and taillights.
    ctx2.fillStyle = '#fff6c8';
    ctx2.fillRect(spec.length / 2 - 2, -spec.width / 2 + 3, 4, 4);
    ctx2.fillRect(spec.length / 2 - 2, spec.width / 2 - 7, 4, 4);
    ctx2.fillStyle = '#ff2e2e';
    ctx2.fillRect(-spec.length / 2 + 1, -spec.width / 2 + 3, 3, 4);
    ctx2.fillRect(-spec.length / 2 + 1, spec.width / 2 - 7, 3, 4);
    ctx2.restore();
    // Player marker: a small white chevron above the car.
    if (isPlayer) {
      const bob = Math.sin(time * 5) * 3;
      ctx2.save();
      ctx2.translate(car.x, car.y - 34 + bob);
      ctx2.fillStyle = '#ffffff';
      ctx2.beginPath();
      ctx2.moveTo(0, 8);
      ctx2.lineTo(-8, -4);
      ctx2.lineTo(8, -4);
      ctx2.closePath();
      ctx2.fill();
      ctx2.restore();
    }
  }

  function drawMinimap(race, x, y, w, h) {
    const track = race.track;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = '#2a3345';
    ctx.lineWidth = 1;
    ctx.stroke();
    const sx = w / 2600;
    const sy = h / 1800;
    const s = Math.min(sx, sy);
    const ox = x + (w - 2600 * s) / 2;
    const oy = y + (h - 1800 * s) / 2;
    ctx.beginPath();
    for (let i = 0; i <= track.samples.length; i += 1) {
      const p = track.samples[i % track.samples.length];
      if (i === 0) ctx.moveTo(ox + p.x * s, oy + p.y * s);
      else ctx.lineTo(ox + p.x * s, oy + p.y * s);
    }
    ctx.closePath();
    ctx.strokeStyle = '#8b93a3';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.isPlayer ? '#ffffff' : car.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * s, oy + car.y * s, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawHud(race, screen) {
    const player = race.player;
    const pos = playerPosition(race);
    const kmh = Math.round(Math.abs(player.speed) * 3.6);
    // Top-left: position + lap (lap 0 is the run to the line: show 1).
    ctx.textAlign = 'left';
    text(`P${pos}`, 28, 74, 54, pos === 1 ? PALETTE.accent : PALETTE.text, 'left', 800);
    text(`LAP ${Math.min(Math.max(player.lap, 1), RACE.laps)}/${RACE.laps}`, 28, 108, 24, PALETTE.muted, 'left');
    // Top-right: speed.
    text(`${kmh}`, VIEW.width - 28, 78, 56, PALETTE.text, 'right', 800);
    text('km/h', VIEW.width - 28, 106, 20, PALETTE.muted, 'right');
    // Nitro pips under the speed.
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < player.nitro ? PALETTE.accent : '#2a3345';
      ctx.beginPath();
      ctx.roundRect(VIEW.width - 28 - (i + 1) * 30, 118, 22, 10, 4);
      ctx.fill();
    }
    text('NITRO [SPACE]', VIEW.width - 28, 146, 15, PALETTE.muted, 'right');
    // Top-centre: race clock + best lap.
    text(formatTime(race.elapsed * 1000), VIEW.width / 2, 40, 24, PALETTE.text, 'center');
    text(`BEST ${formatTime(race.bestLapMs)}`, VIEW.width / 2, 64, 16, PALETTE.muted, 'center');
    // Bottom-left: track + car.
    text(`${race.track.name}  ·  ${race.player.car.name}`, 28, VIEW.height - 24, 18, PALETTE.muted, 'left');
    // Minimap bottom-right.
    drawMinimap(race, VIEW.width - 248, VIEW.height - 168, 220, 140);
    // Final lap banner.
    if (race.phase === PHASE_RACING && player.lap === RACE.laps && !player.finished) {
      const pulse = 0.75 + 0.25 * Math.sin(performance.now() / 180);
      ctx.save();
      ctx.globalAlpha = pulse;
      text('FINAL LAP', VIEW.width / 2, 130, 34, PALETTE.accent, 'center', 800);
      ctx.restore();
    }
    // Wrong way warning.
    if (race.phase === PHASE_RACING && !player.finished) {
      const pa = race.track.pointAt(player.dist).angle;
      let diff = Math.abs(((player.heading - pa + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > Math.PI * 0.72 && player.speed > 5) {
        text('WRONG WAY', VIEW.width / 2, VIEW.height / 2 - 120, 40, PALETTE.bad, 'center', 800);
      }
    }
    // Countdown lights.
    if (race.phase === PHASE_COUNTDOWN) {
      const cx = VIEW.width / 2;
      const cy = VIEW.height / 2 - 40;
      for (let i = 0; i < 3; i += 1) {
        const lit = race.countdownStep > i;
        ctx.beginPath();
        ctx.arc(cx - 90 + i * 90, cy, 34, 0, Math.PI * 2);
        ctx.fillStyle = lit ? '#ff2e2e' : '#3a2230';
        ctx.fill();
        ctx.strokeStyle = '#ff8a7a';
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      if (race.countdownStep >= 3) {
        text('GO!', cx, cy + 110, 64, PALETTE.good, 'center', 800);
      }
    }
    if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8,10,14,0.66)';
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
      text('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10, 56, PALETTE.text, 'center', 800);
      text('P to resume · R to reset to the track', VIEW.width / 2, VIEW.height / 2 + 34, 20, PALETTE.muted, 'center');
    }
  }

  function drawMenu(race, mouse) {
    ctx.fillStyle = '#0b0f16';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    // Water band + lantern glow at the bottom.
    ctx.fillStyle = PALETTE.water;
    ctx.fillRect(0, VIEW.height - 130, VIEW.width, 130);
    for (let x = 40; x < VIEW.width; x += 90) {
      ctx.fillStyle = 'rgba(255,217,138,0.5)';
      ctx.fillRect(x, VIEW.height - 118, 3, 26);
    }
    text('LANTERN QUAY', VIEW.width / 2, 108, 62, PALETTE.text, 'center', 800);
    text('NIGHT GRAND PRIX', VIEW.width / 2, 158, 62, PALETTE.accent, 'center', 800);
    text('Three laps. Six cars. One harbour after dark.', VIEW.width / 2, 196, 20, PALETTE.muted, 'center');
    // Car cards.
    const cardW = 250;
    const gap = 30;
    const totalW = CARS.length * cardW + (CARS.length - 1) * gap;
    const x0 = (VIEW.width - totalW) / 2;
    text('PICK YOUR CAR', VIEW.width / 2, 248, 18, PALETTE.muted, 'center', 700);
    race._carRects = [];
    for (let i = 0; i < CARS.length; i += 1) {
      const car = CARS[i];
      const x = x0 + i * (cardW + gap);
      const y = 262;
      const sel = race.carIndex === i;
      ctx.fillStyle = sel ? '#1d2839' : PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, 118, 12);
      ctx.fill();
      ctx.strokeStyle = sel ? PALETTE.accent : PALETTE.panelEdge;
      ctx.lineWidth = sel ? 3 : 1;
      ctx.stroke();
      // Car silhouette, drawn sideways.
      ctx.save();
      ctx.translate(x + cardW / 2, y + 46);
      ctx.fillStyle = car.dark;
      ctx.beginPath();
      ctx.moveTo(64, 0);
      ctx.lineTo(52, -16);
      ctx.lineTo(-52, -16);
      ctx.lineTo(-58, 0);
      ctx.lineTo(-52, 16);
      ctx.lineTo(52, 16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.moveTo(58, 0);
      ctx.lineTo(48, -12);
      ctx.lineTo(-48, -12);
      ctx.lineTo(-54, 0);
      ctx.lineTo(-48, 12);
      ctx.lineTo(48, 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      text(car.name, x + cardW / 2, y + 88, 22, PALETTE.text, 'center', 700);
      text(car.tag, x + cardW / 2, y + 108, 14, PALETTE.muted, 'center');
      race._carRects.push({ x, y, w: cardW, h: 118, index: i });
    }
    // Track cards.
    text('PICK YOUR TRACK', VIEW.width / 2, 420, 18, PALETTE.muted, 'center', 700);
    race._trackRects = [];
    for (let i = 0; i < TRACKS.length; i += 1) {
      const t = TRACKS[i];
      const x = x0 + i * (cardW + gap);
      const y = 434;
      const sel = race.trackIndex === i;
      ctx.fillStyle = sel ? '#1d2839' : PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, 84, 12);
      ctx.fill();
      ctx.strokeStyle = sel ? PALETTE.accent : PALETTE.panelEdge;
      ctx.lineWidth = sel ? 3 : 1;
      ctx.stroke();
      text(t.name, x + cardW / 2, y + 34, 20, PALETTE.text, 'center', 700);
      text(t.tag, x + cardW / 2, y + 58, 13, PALETTE.muted, 'center');
      race._trackRects.push({ x, y, w: cardW, h: 84, index: i });
    }
    // Start button.
    const bw = 320;
    const bx = (VIEW.width - bw) / 2;
    const by = 548;
    const hover = mouse && mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + 58;
    ctx.fillStyle = hover ? '#ffe08a' : PALETTE.accent;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, 58, 12);
    ctx.fill();
    text('START RACE', VIEW.width / 2, by + 38, 26, '#111111', 'center', 800);
    race._startRect = { x: bx, y: by, w: bw, h: 58 };
    text('Arrows / WASD to drive · Space for nitro · P pause · R reset', VIEW.width / 2, 648, 16, PALETTE.muted, 'center');
  }

  function drawResults(race) {
    ctx.fillStyle = 'rgba(8,10,14,0.72)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    const results = race.results || [];
    const panelW = 640;
    const panelH = 120 + results.length * 44;
    const px = (VIEW.width - panelW) / 2;
    const py = (VIEW.height - panelH) / 2;
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(px, py, panelW, panelH, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    const me = results.find((r) => r.isPlayer);
    text(me && me.pos === 1 ? 'YOU WIN THE NIGHT GP' : `YOU FINISHED P${me ? me.pos : '?'}`, VIEW.width / 2, py + 58, 36, me && me.pos === 1 ? PALETTE.accent : PALETTE.text, 'center', 800);
    for (let i = 0; i < results.length; i += 1) {
      const r = results[i];
      const y = py + 108 + i * 44;
      ctx.fillStyle = r.color;
      ctx.beginPath();
      ctx.arc(px + 44, y - 6, 8, 0, Math.PI * 2);
      ctx.fill();
      text(`P${r.pos}`, px + 70, y, 20, PALETTE.text, 'left', 700);
      text(r.name, px + 130, y, 20, r.isPlayer ? PALETTE.accent : PALETTE.text, 'left', r.isPlayer ? 700 : 400);
      text(r.finished ? formatTime(r.timeMs) : 'DNF', px + panelW - 150, y, 20, PALETTE.muted, 'left');
      text(r.bestLapMs ? `best ${formatTime(r.bestLapMs)}` : '', px + panelW - 30, y, 16, PALETTE.muted, 'right');
    }
    text('Click or press Space to race again', VIEW.width / 2, py + panelH - 18, 18, PALETTE.muted, 'center');
  }

  function drawWorld(race, time) {
    const track = race.track;
    const player = race.player;
    const camX = player.x + Math.cos(player.heading) * CAMERA.lookahead;
    const camY = player.y + Math.sin(player.heading) * CAMERA.lookahead;
    const zoom = CAMERA.zoom;
    ctx.setTransform(view.scale * zoom, 0, 0, view.scale * zoom, view.x + view.scale * (VIEW.width / 2 - camX * zoom), view.y + view.scale * (VIEW.height / 2 - camY * zoom));
    // Night ground, then the water band at the south edge.
    ctx.fillStyle = PALETTE.land;
    ctx.fillRect(camX - 1400, camY - 900, 2800, 1800);
    ctx.fillStyle = PALETTE.water;
    ctx.beginPath();
    ctx.moveTo(camX - 1400, 1520);
    ctx.lineTo(camX + 1400, 1520);
    ctx.lineTo(camX + 1400, camY + 900);
    ctx.lineTo(camX - 1400, camY + 900);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.waterLine;
    ctx.lineWidth = 2;
    for (let wy = 1560; wy < 1800; wy += 46) {
      ctx.beginPath();
      for (let wx = 0; wx <= 2600; wx += 130) {
        const yy = wy + Math.sin(wx / 210 + wy) * 5;
        if (wx === 0) ctx.moveTo(wx, yy);
        else ctx.lineTo(wx, yy);
      }
      ctx.stroke();
    }
    // Warehouses, cranes, lanterns.
    const sc = scenery(track);
    for (const b of sc.buildings) {
      ctx.fillStyle = PALETTE.building;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = PALETTE.buildingEdge;
      ctx.lineWidth = 2;
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.fillStyle = PALETTE.window;
      for (const w of b.windows) ctx.fillRect(b.x + w[0], b.y + w[1], 9, 7);
    }
    for (const c of sc.cranes) {
      ctx.strokeStyle = '#2c3648';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x, c.y - c.h);
      ctx.lineTo(c.x + 110, c.y - c.h + 26);
      ctx.moveTo(c.x, c.y - c.h);
      ctx.lineTo(c.x - 60, c.y - c.h + 18);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.accent;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x + 110, c.y - c.h + 26);
      ctx.lineTo(c.x + 110, c.y - c.h + 52);
      ctx.stroke();
    }
    // Lantern glow dots beside the track.
    for (let d = 0; d < track.length; d += 150) {
      const p = track.pointAt(d);
      for (const side of [1, -1]) {
        const lx = p.x + -Math.sin(p.angle) * side * (track.width / 2 + 16);
        const ly = p.y + Math.cos(p.angle) * side * (track.width / 2 + 16);
        const g = ctx.createRadialGradient(lx, ly, 2, lx, ly, 26);
        g.addColorStop(0, 'rgba(255,217,138,0.55)');
        g.addColorStop(1, 'rgba(255,217,138,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, ly, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd98a';
        ctx.beginPath();
        ctx.arc(lx, ly, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawTrack(ctx, track);
    drawEffects(ctx, race.fx, null);
    // Cars, slowest first so the leaders paint on top.
    const order = [...race.cars].sort((a, b) => a.progress - b.progress);
    for (const car of order) drawCar(ctx, car, car.isPlayer, time);
  }

  function draw(race, screen, ui, time) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b0f16';
    ctx.fillRect(0, 0, view.w, view.h);
    if (screen === SCREEN_MENU) {
      ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
      drawMenu(race, ui.mouse);
      return;
    }
    drawWorld(race, time);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawHud(race, screen);
    if (screen === SCREEN_RESULTS) drawResults(race);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
