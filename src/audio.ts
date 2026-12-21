import type { GameEvent } from './game/state';

type Wave = OscillatorType;

/** Short synthesized cues; nothing is downloaded. */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  muted = false;
  private hostMuted = false;

  /** Browsers only allow audio after a user gesture. */
  unlock(): void {
    if (this.ctx) { if (!this.hostMuted) void this.ctx.resume(); return; }
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    this.ctx = new Ctor();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.32;
    this.master.connect(this.ctx.destination);
    const len = Math.floor(this.ctx.sampleRate * 0.4);
    this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    if (this.hostMuted) void this.ctx.suspend();
  }

  /** The host page's mute (CrazyGames settings, ads) suspends the audio context entirely. */
  setHostMuted(muted: boolean): void {
    this.hostMuted = muted;
    if (!this.ctx) return;
    if (muted) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.32, this.ctx.currentTime, 0.02);
  }

  play(ev: GameEvent): void {
    switch (ev.type) {
      case 'swing': this.whoosh(ev.finisher ? 0.16 : 0.09, ev.finisher ? 900 : 1600, ev.finisher ? 0.5 : 0.3); break;
      case 'shot': this.tone('square', 1400, 500, 0.06, 0.16); break;
      case 'trapset': this.tone('triangle', 520, 300, 0.1, 0.2); break;
      case 'snare': this.tone('square', 260, 160, 0.16, 0.3); break;
      case 'block': this.tone('square', 620, 420, 0.08, 0.32); break;
      case 'stun': this.tone('sine', 1200, 900, 0.18, 0.14); break;
      case 'hit':
        this.tone('square', ev.heavy ? 150 : 240, ev.heavy ? 60 : 110, 0.09, ev.heavy ? 0.5 : 0.32);
        this.whoosh(0.06, 2600, ev.heavy ? 0.45 : 0.25);
        if (ev.kill) this.tone('triangle', 520, 780, 0.12, 0.2, 0.05);
        break;
      case 'hurt': this.tone('sawtooth', 200, 70, 0.2, 0.42); break;
      case 'evade': this.tone('sine', 880, 1320, 0.1, 0.18); break;
      case 'dodge': this.whoosh(0.12, 700, 0.22); break;
      case 'slam': this.tone('sine', 90, 40, 0.28, 0.5); this.whoosh(0.2, 400, 0.35); break;
      case 'levelup':
        [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.16, 0.25, i * 0.08));
        break;
      case 'campfire': this.tone('triangle', 392, 587, 0.3, 0.22); break;
      case 'death': this.tone('sawtooth', 330, 55, 0.7, 0.35); break;
      case 'gold': this.tone('triangle', 1320, 1760, 0.07, 0.12); break;
      case 'bossnear': this.tone('sawtooth', 110, 90, 0.6, 0.3); break;
      case 'bossphase': this.tone('sawtooth', 160, 60, 0.5, 0.45); this.whoosh(0.3, 500, 0.4); break;
      case 'bossdown':
        this.tone('square', 120, 40, 0.5, 0.5);
        [392, 523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.2, 0.25, 0.3 + i * 0.1));
        break;
      case 'respawn': this.tone('sine', 330, 660, 0.35, 0.2); break;
      case 'heal': this.tone('sine', 523, 784, 0.3, 0.18); break;
      case 'trade': this.tone('triangle', ev.gold > 0 ? 1320 : 990, ev.gold > 0 ? 1760 : 1320, 0.08, 0.14); break;
      default: break;
    }
  }

  private tone(wave: Wave, from: number, to: number, dur: number, vol: number, delay = 0): void {
    if (!this.ctx || !this.master || this.muted || this.hostMuted) return;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private whoosh(dur: number, freq: number, vol: number): void {
    if (!this.ctx || !this.master || !this.noise || this.muted || this.hostMuted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t);
    filter.frequency.exponentialRampToValueAtTime(freq * 0.4, t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + dur + 0.02);
  }
}
