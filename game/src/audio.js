// audio.js — every sound is synthesised with WebAudio at play time:
// soft footsteps, a shard chime, the shade's cold hiss, the exit seal
// breaking. No audio files, so the game stays fully offline.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
  }

  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  tone(freq, dur, { type = 'sine', gain = 0.16, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const env = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    env.gain.setValueAtTime(0, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(env).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur, { gain = 0.08, freq = 900, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    const env = this.ctx.createGain();
    env.gain.value = gain;
    src.connect(filter).connect(env).connect(this.master);
    src.start(t0);
  }

  step(sprinting) { this.noise(0.07, { gain: sprinting ? 0.05 : 0.032, freq: sprinting ? 620 : 480 }); }
  bump() { this.tone(92, 0.09, { type: 'triangle', gain: 0.10, slide: -30 }); }
  shard() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.28, { gain: 0.12, delay: i * 0.07 })); }
  heart() { this.tone(523, 0.2, { gain: 0.12 }); this.tone(784, 0.3, { gain: 0.12, delay: 0.1 }); }
  flare() { this.noise(0.45, { gain: 0.14, freq: 2400 }); this.tone(1320, 0.4, { gain: 0.06, slide: 500 }); }
  chalk() { this.noise(0.12, { gain: 0.07, freq: 3200 }); }
  snare() { this.tone(196, 0.25, { type: 'sawtooth', gain: 0.08, slide: -90 }); this.noise(0.18, { gain: 0.08, freq: 700 }); }
  shadeHit() { this.tone(740, 0.4, { type: 'sawtooth', gain: 0.10, slide: -520 }); this.noise(0.35, { gain: 0.12, freq: 1500 }); }
  locked() { this.tone(220, 0.16, { type: 'square', gain: 0.06 }); this.tone(185, 0.22, { type: 'square', gain: 0.06, delay: 0.13 }); }
  unlock() { [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', gain: 0.13, delay: i * 0.09 })); }
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, 0.5, { gain: 0.13, delay: i * 0.11 })); }
  lose() { [392, 330, 262, 196].forEach((f, i) => this.tone(f, 0.45, { type: 'triangle', gain: 0.12, delay: i * 0.16 })); }
  click() { this.tone(660, 0.06, { type: 'triangle', gain: 0.07 }); }
}
