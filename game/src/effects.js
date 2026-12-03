// Screen effects: tyre smoke, wall sparks and skid marks. Pure data + draw;
// the world never knows about them, the renderer just asks them to paint.
export function createEffects() {
  return { smoke: [], sparks: [], skids: [] };
}

export function puffSmoke(fx, x, y, strength) {
  if (fx.smoke.length > 220) return;
  fx.smoke.push({
    x: x + (Math.random() - 0.5) * 10,
    y: y + (Math.random() - 0.5) * 10,
    r: 6 + Math.random() * 8,
    life: 1,
    decay: 0.9 + Math.random() * 0.9,
  });
}

export function burstSparks(fx, x, y) {
  for (let i = 0; i < 6; i += 1) {
    if (fx.sparks.length > 160) return;
    const a = Math.random() * Math.PI * 2;
    const s = 60 + Math.random() * 160;
    fx.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5 });
  }
}

export function laySkid(fx, x, y, heading, width) {
  if (fx.skids.length > 900) fx.skids.splice(0, 40);
  fx.skids.push({ x, y, heading, width, life: 1 });
}

export function stepEffects(fx, dt) {
  for (const p of fx.smoke) {
    p.life -= p.decay * dt;
    p.r += 26 * dt;
    p.y -= 8 * dt;
  }
  fx.smoke = fx.smoke.filter((p) => p.life > 0);
  for (const s of fx.sparks) {
    s.life -= dt * 1.8;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= 0.94;
    s.vy *= 0.94;
  }
  fx.sparks = fx.sparks.filter((s) => s.life > 0);
  for (const k of fx.skids) k.life -= dt * 0.06;
  fx.skids = fx.skids.filter((k) => k.life > 0.08);
}

export function drawEffects(ctx, fx, cam) {
  // Skid marks first (under everything), then smoke, then sparks.
  for (const k of fx.skids) {
    ctx.save();
    ctx.globalAlpha = 0.65 * k.life;
    ctx.translate(k.x, k.y);
    ctx.rotate(k.heading);
    ctx.fillStyle = '#0a0a0c';
    ctx.fillRect(-7, -k.width / 2, 14, k.width);
    ctx.restore();
  }
  for (const p of fx.smoke) {
    ctx.save();
    ctx.globalAlpha = 0.32 * Math.max(0, p.life);
    ctx.fillStyle = '#c8ccd4';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  for (const s of fx.sparks) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, s.life * 2);
    ctx.fillStyle = '#ffd23d';
    ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
    ctx.restore();
  }
}
