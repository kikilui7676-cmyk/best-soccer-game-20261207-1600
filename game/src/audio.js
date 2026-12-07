// Ember Cup Soccer — synthesized sound: whistle, kicks, crowd, goal horn.
// No audio files: every sound is built with the Web Audio API at run time.

let ctx = null;
let muted = false;
let crowdGain = null;
let crowdFilter = null;

export function setMuted(m) { muted = m; if (crowdGain) crowdGain.gain.value = m ? 0 : 0.05; }
export function isMuted() { return muted; }

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    // Looping crowd bed: filtered noise, gain follows excitement.
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass'; crowdFilter.frequency.value = 480; crowdFilter.Q.value = 0.6;
    crowdGain = ctx.createGain(); crowdGain.gain.value = 0.04;
    src.connect(crowdFilter); crowdFilter.connect(crowdGain); crowdGain.connect(ctx.destination);
    src.start();
  } catch { ctx = null; }
}

export function setCrowd(level) {
  // level 0..1 — excitement of the stands.
  if (!ctx || !crowdGain || muted) return;
  const t = ctx.currentTime;
  crowdGain.gain.linearRampToValueAtTime(0.03 + level * 0.10, t + 0.4);
  if (crowdFilter) crowdFilter.frequency.linearRampToValueAtTime(420 + level * 500, t + 0.4);
}

function tone(freq, dur, type, vol, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator(); const g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g); g.connect(ctx.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

function noiseBurst(dur, vol, freq, q) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(ctx.destination);
  src.start(t);
}

export const sfx = {
  click() { tone(660, 0.06, 'square', 0.08); },
  kick(power) { // thump: low sine drop + click
    tone(150 + power * 60, 0.12, 'sine', 0.25 + power * 0.3, 55);
    noiseBurst(0.05, 0.12 + power * 0.15, 900, 1);
  },
  pass() { tone(300, 0.07, 'triangle', 0.12, 180); },
  whistle(times) {
    for (let i = 0; i < times; i++) {
      setTimeout(() => { tone(2350, 0.28, 'square', 0.10); tone(2480, 0.28, 'sine', 0.06); }, i * 340);
    }
  },
  bounce() { tone(120, 0.05, 'sine', 0.10, 70); },
  post() { tone(1180, 0.25, 'triangle', 0.20, 700); noiseBurst(0.08, 0.15, 2200, 4); },
  save() { noiseBurst(0.18, 0.20, 500, 0.8); tone(220, 0.15, 'sine', 0.15, 90); },
  cheer(big) {
    // crowd roar: wide noise swell
    noiseBurst(big ? 1.6 : 0.9, big ? 0.5 : 0.28, 700, 0.5);
    noiseBurst(big ? 1.2 : 0.6, 0.25, 1400, 0.7);
    if (big) { tone(392, 0.5, 'sawtooth', 0.05, 392); tone(523, 0.5, 'sawtooth', 0.05, 523); }
  },
  goalHorn() {
    [233, 294, 392].forEach((f, i) => setTimeout(() => tone(f, 0.7, 'sawtooth', 0.09), i * 90));
    noiseBurst(1.8, 0.5, 650, 0.4);
  },
  groan() { noiseBurst(0.8, 0.18, 320, 0.8); tone(180, 0.5, 'sine', 0.08, 120); },
};
