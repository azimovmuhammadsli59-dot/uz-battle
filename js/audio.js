/* Procedural Web Audio API Sound & Music Engine (Zero External Audio Files) */
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.musicEnabled = false;
    this.musicTimer = null;
    this.musicStep = 0;
    this.lastFootstep = 0;
  }

  configure({ soundEnabled, musicEnabled }) {
    this.soundEnabled = soundEnabled;
    const prevMusic = this.musicEnabled;
    this.musicEnabled = musicEnabled;
    if (this.musicEnabled && !prevMusic) {
      this.startMusic();
    } else if (!this.musicEnabled) {
      this.stopMusic();
    }
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  playTone(freq, duration, type = 'sine', volume = 0.12, endFreq = null) {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playNoise(duration = 0.08, volume = 0.1, filterFreq = 1200) {
    if (!this.soundEnabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const sampleCount = Math.floor(ctx.sampleRate * duration);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.4));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start();
  }

  playClick() {
    this.playTone(540, 0.05, 'triangle', 0.07, 380);
  }

  playError() {
    this.playTone(190, 0.14, 'sawtooth', 0.12, 120);
    setTimeout(() => this.playTone(150, 0.18, 'sawtooth', 0.12, 95), 110);
  }

  playSuccess() {
    this.playTone(523.25, 0.12, 'triangle', 0.12);
    setTimeout(() => this.playTone(659.25, 0.12, 'triangle', 0.12), 90);
    setTimeout(() => this.playTone(783.99, 0.22, 'triangle', 0.14), 180);
  }

  playJump() {
    this.playTone(210, 0.16, 'sine', 0.1, 440);
  }

  playFootstep(sprinting = false) {
    const now = performance.now();
    const interval = sprinting ? 260 : 390;
    if (now - this.lastFootstep < interval) return;
    this.lastFootstep = now;
    this.playNoise(0.045, 0.05, sprinting ? 650 : 480);
  }

  playShot(style = 'tactical') {
    if (style === 'toy') {
      this.playTone(640, 0.12, 'sine', 0.11, 220);
    } else if (style === 'foam') {
      this.playTone(420, 0.11, 'triangle', 0.12, 160);
      this.playNoise(0.06, 0.06, 1800);
    } else if (style === 'sniper') {
      this.playNoise(0.22, 0.18, 2200);
      this.playTone(180, 0.22, 'sawtooth', 0.12, 55);
    } else {
      this.playNoise(0.09, 0.14, 1900);
      this.playTone(230, 0.09, 'square', 0.08, 70);
    }
  }

  playHit() {
    this.playTone(980, 0.06, 'triangle', 0.11, 520);
  }

  playReload() {
    this.playTone(320, 0.07, 'square', 0.06, 480);
    setTimeout(() => this.playTone(520, 0.08, 'square', 0.07, 680), 160);
  }

  playPickup() {
    this.playTone(680, 0.09, 'sine', 0.12, 1020);
  }

  playVehiclePulse() {
    this.playTone(72, 0.12, 'sawtooth', 0.035, 68);
  }

  playVictory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.26, 'triangle', 0.14), idx * 120);
    });
  }

  playDefeat() {
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.28, 'sawtooth', 0.09), idx * 140);
    });
  }

  startMusic() {
    if (this.musicTimer || !this.musicEnabled) return;
    const scale = [130.81, 155.56, 174.61, 196.0, 233.08, 196.0, 174.61, 155.56];
    this.musicTimer = window.setInterval(() => {
      if (!this.musicEnabled || !this.soundEnabled) return;
      const note = scale[this.musicStep % scale.length];
      this.musicStep += 1;
      this.playTone(note, 0.35, 'triangle', 0.03);
    }, 460);
  }

  stopMusic() {
    if (this.musicTimer) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
