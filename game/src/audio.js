// Synthesised sound: no audio files, everything is WebAudio oscillators.
// Engine hum follows speed, skids hiss, the countdown beeps, the finish plays.
export function createAudio() {
  const state = { ctx: null, engine: null, engineGain: null, skid: null, skidGain: null, muted: false };
  return state;
}

function ensure(state) {
  if (state.ctx) return state.ctx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    state.ctx = new AC();
    state.engineGain = state.ctx.createGain();
    state.engineGain.gain.value = 0;
    state.engine = state.ctx.createOscillator();
    state.engine.type = 'sawtooth';
    state.engine.frequency.value = 60;
    const filter = state.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    state.engine.connect(filter);
    filter.connect(state.engineGain);
    state.engineGain.connect(state.ctx.destination);
    state.engine.start();
    // Skid: looped noise through a bandpass.
    const len = state.ctx.sampleRate * 1;
    const buf = state.ctx.createBuffer(1, len, state.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    state.skid = state.ctx.createBufferSource();
    state.skid.buffer = buf;
    state.skid.loop = true;
    const bp = state.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1100;
    bp.Q.value = 0.8;
    state.skidGain = state.ctx.createGain();
    state.skidGain.gain.value = 0;
    state.skid.connect(bp);
    bp.connect(state.skidGain);
    state.skidGain.connect(state.ctx.destination);
    state.skid.start();
  } catch {
    return null;
  }
  return state.ctx;
}

export function audioUnlock(state) {
  const ctx = ensure(state);
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

export function audioEngine(state, speedKmh, drifting, running) {
  if (!state.ctx || state.muted) return;
  const t = state.ctx.currentTime;
  const target = running ? 0.028 + Math.min(0.05, speedKmh / 240 * 0.05) : 0;
  state.engineGain.gain.setTargetAtTime(target, t, 0.08);
  state.engine.frequency.setTargetAtTime(55 + speedKmh * 0.9, t, 0.06);
  state.skidGain.gain.setTargetAtTime(drifting ? 0.05 : 0, t, 0.05);
}

export function audioBeep(state, freq, ms, when = 0) {
  const ctx = ensure(state);
  if (!ctx || state.muted) return;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  g.gain.setValueAtTime(0.09, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + ms / 1000);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + ms / 1000 + 0.02);
}

export function audioFinish(state) {
  audioBeep(state, 523, 140, 0);
  audioBeep(state, 659, 140, 0.14);
  audioBeep(state, 784, 140, 0.28);
  audioBeep(state, 1047, 320, 0.42);
}
