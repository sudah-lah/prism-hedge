// Synthesized WebAudio sound for PRISM HEDGE: no audio files, all oscillators.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.master = null;
    this.lastStep = 0;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  tone(freq, dur, type, gain, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(gain || 0.16, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain, freq) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq || 900;
    const g = this.ctx.createGain();
    g.gain.value = gain || 0.12;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  step() {
    const now = performance.now();
    if (now - this.lastStep < 170) return;
    this.lastStep = now;
    this.noise(0.05, 0.035, 620);
  }

  seed() {
    this.tone(1320, 0.16, 'sine', 0.14);
    this.tone(1980, 0.22, 'sine', 0.1, null, 0.06);
  }

  keyPickup() {
    this.tone(880, 0.14, 'triangle', 0.16);
    this.tone(1174, 0.2, 'triangle', 0.16, null, 0.09);
    this.tone(1568, 0.3, 'triangle', 0.14, null, 0.18);
  }

  gateOpen() {
    this.noise(0.45, 0.14, 420);
    this.tone(392, 0.5, 'triangle', 0.15, 784);
    this.tone(1046, 0.4, 'sine', 0.1, null, 0.22);
  }

  locked() {
    this.tone(196, 0.16, 'square', 0.07);
    this.tone(185, 0.2, 'square', 0.07, null, 0.12);
  }

  dash() {
    this.noise(0.18, 0.1, 1800);
  }

  hurt() {
    this.tone(330, 0.35, 'sawtooth', 0.14, 110);
    this.noise(0.25, 0.12, 500);
  }

  heart() {
    this.tone(659, 0.18, 'sine', 0.15);
    this.tone(988, 0.3, 'sine', 0.15, null, 0.1);
  }

  depthClear() {
    [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.34, 'triangle', 0.15, null, i * 0.11));
  }

  win() {
    [523, 659, 784, 1046, 784, 1046, 1318, 1568].forEach((f, i) =>
      this.tone(f, 0.42, 'triangle', 0.16, null, i * 0.13));
    this.noise(0.8, 0.05, 3200);
  }

  lose() {
    [440, 392, 330, 262].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.14, null, i * 0.16));
  }

  click() {
    this.tone(740, 0.07, 'triangle', 0.1);
  }
}
