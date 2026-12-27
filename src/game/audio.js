// Procedural aquatic Web Audio API soundscape — zero external assets, iOS safe.

const KALIMBA = [392.0, 440.0, 493.88, 587.33, 659.25, 783.99, 880.0, 987.77, 1174.66];

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxGain = null;
    this.ambientGain = null;
    this.noiseBuffer = null;
    this.sfxEnabled = true;
    this.ambientEnabled = false;
    this.unlocked = false;
    this.paused = false;
  }

  setSettings({ sfx }) {
    if (typeof sfx === 'boolean') this.sfxEnabled = sfx;
    this._syncGains();
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0.85;
        this.master.connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxEnabled ? 0.9 : 0;
        this.sfxGain.connect(this.master);

        this.noiseBuffer = this._createNoiseBuffer();
      } catch {
        return;
      }
    }
    if (this.ctx.state === 'suspended' && !this.paused) {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    this._syncGains();
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (!this.ctx) return;
    if (this.paused) {
      if (this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
    } else if (this.unlocked && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  _syncGains() {
    if (!this.ctx || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.sfxGain.gain.setTargetAtTime(this.sfxEnabled ? 0.9 : 0, now, 0.03);
  }

  _createNoiseBuffer() {
    const length = Math.floor(this.ctx.sampleRate * 2.0);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  _ready() {
    return this.ctx && this.sfxEnabled && this.ctx.state === 'running';
  }

  _tone({ freq, endFreq = null, type = 'sine', duration = 0.18, gain = 0.18, attack = 0.008, delay = 0 }) {
    if (!this._ready()) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), now + duration);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gain, now + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  _splashNoise({ freq = 900, q = 1.1, duration = 0.12, gain = 0.08, delay = 0 }) {
    if (!this._ready() || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  playDrop(pitchNorm = 0.5) {
    if (!this._ready()) return;
    const base = 240 + pitchNorm * 220 + (Math.random() - 0.5) * 40;
    // Classic liquid plip sweep upward
    this._tone({ freq: base, endFreq: base * 2.15, type: 'sine', duration: 0.11, gain: 0.14 });
    this._splashNoise({ freq: 1100, q: 1.4, duration: 0.06, gain: 0.04 });
  }

  playSwipeTick() {
    if (!this._ready()) return;
    this._splashNoise({ freq: 780 + Math.random() * 480, q: 1.2, duration: 0.075, gain: 0.035 });
  }

  playSurge(power = 1) {
    if (!this._ready()) return;
    const p = Math.max(0.5, Math.min(1.2, power));
    this._tone({ freq: 150, endFreq: 52, type: 'sine', duration: 0.42, gain: 0.28 * p });
    this._splashNoise({ freq: 620, q: 0.7, duration: 0.34, gain: 0.12 * p });
    this._tone({ freq: 523.25, endFreq: 783.99, type: 'triangle', duration: 0.28, gain: 0.12, delay: 0.05 });
  }

  playCapture(combo = 0) {
    if (!this._ready()) return;
    const idx = combo % KALIMBA.length;
    const root = KALIMBA[idx];
    this._tone({ freq: root, type: 'sine', duration: 0.38, gain: 0.22 });
    this._tone({ freq: root * 1.5, type: 'triangle', duration: 0.28, gain: 0.12, delay: 0.055 });
    this._tone({ freq: root * 2, type: 'sine', duration: 0.32, gain: 0.09, delay: 0.11 });
  }

  playResonance() {
    if (!this._ready()) return;
    this._tone({ freq: 783.99, type: 'sine', duration: 0.22, gain: 0.12 });
    this._tone({ freq: 1174.66, type: 'triangle', duration: 0.26, gain: 0.09, delay: 0.04 });
  }

  playMineClash() {
    if (!this._ready()) return;
    this._tone({ freq: 120, endFreq: 34, type: 'sawtooth', duration: 0.36, gain: 0.24 });
    this._tone({ freq: 165, endFreq: 42, type: 'sine', duration: 0.42, gain: 0.32 });
    this._splashNoise({ freq: 520, q: 0.8, duration: 0.38, gain: 0.16 });
    [523.25, 659.25, 783.99].forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', duration: 0.34, gain: 0.12, delay: 0.08 + i * 0.045 });
    });
  }

  playStar() {
    if (!this._ready()) return;
    [783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
      this._tone({ freq: f, type: 'sine', duration: 0.22, gain: 0.13, delay: i * 0.04 });
    });
  }

  playDamage() {
    if (!this._ready()) return;
    this._tone({ freq: 210, endFreq: 72, type: 'triangle', duration: 0.32, gain: 0.28 });
    this._splashNoise({ freq: 380, q: 1.5, duration: 0.22, gain: 0.12 });
  }

  playWaveClear() {
    if (!this._ready()) return;
    [392.0, 493.88, 587.33, 783.99, 987.77].forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', duration: 0.42, gain: 0.15, delay: i * 0.065 });
    });
  }

  playFever() {
    if (!this._ready()) return;
    this._tone({ freq: 130, endFreq: 260, type: 'sine', duration: 0.42, gain: 0.24 });
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
      this._tone({ freq: f, type: 'sine', duration: 0.36, gain: 0.16, delay: i * 0.05 });
    });
  }

  playGameOver() {
    if (!this._ready()) return;
    [392.0, 329.63, 293.66, 220.0].forEach((f, i) => {
      this._tone({ freq: f, type: 'triangle', duration: 0.38, gain: 0.18, delay: i * 0.12 });
    });
  }
}
