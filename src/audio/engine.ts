/**
 * All sound is synthesised with the Web Audio API: a music box playing
 * public-domain carols, a soft pad, and small bell / paper / wax effects.
 * No audio files, nothing to license, nothing to download.
 */
import { CAROLS, type Note } from './carols';

export type Sfx = 'hover' | 'click' | 'open' | 'select' | 'paper' | 'seal' | 'hang' | 'delivered' | 'gift' | 'wish' | 'whoosh' | 'close';

const PENTATONIC = [72, 74, 76, 79, 81, 84, 86, 88];
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private reverb!: ConvolverNode;
  private noise!: AudioBuffer;
  private sfxOn = true;
  private musicOn = false;
  private musicTimer: number | null = null;
  private nextNoteTime = 0;
  private carol = 0;
  private noteIndex = 0;
  private padNodes: { osc: OscillatorNode[]; gain: GainNode } | null = null;
  private lastHover = 0;

  /** Must be called from a user gesture (browsers block audio until then). */
  unlock() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.8;
      this.master.connect(this.ctx.destination);
      this.reverb = this.ctx.createConvolver();
      this.reverb.buffer = this.impulse(2.8);
      const wet = this.ctx.createGain();
      wet.gain.value = 0.42;
      this.reverb.connect(wet).connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.55;
      this.sfxBus.connect(this.master);
      this.sfxBus.connect(this.reverb);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0;
      this.musicBus.connect(this.master);
      this.musicBus.connect(this.reverb);
      this.noise = this.makeNoise();
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setSfx(on: boolean) {
    this.sfxOn = on;
  }

  setMusic(on: boolean) {
    this.musicOn = on;
    if (on) {
      this.unlock();
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.musicBus.gain.cancelScheduledValues(now);
      this.musicBus.gain.setTargetAtTime(0.5, now, 0.8);
      this.startPad();
      if (this.musicTimer === null) {
        this.nextNoteTime = now + 0.4;
        this.musicTimer = window.setInterval(() => this.schedule(), 120);
      }
    } else if (this.ctx) {
      const now = this.ctx.currentTime;
      this.musicBus.gain.setTargetAtTime(0, now, 0.5);
      window.setTimeout(() => {
        if (this.musicOn) return;
        if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
        this.musicTimer = null;
        this.stopPad();
      }, 2500);
    }
  }

  play(name: Sfx) {
    if (!this.sfxOn) return;
    this.unlock();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    switch (name) {
      case 'hover': {
        if (t - this.lastHover < 0.09) return;
        this.lastHover = t;
        this.bell(mtof(PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)] + 12), t, 0.05, 0.9);
        break;
      }
      case 'click':
        this.tick(t, 0.12);
        break;
      case 'select':
        this.tick(t, 0.1);
        this.bell(mtof(84), t + 0.02, 0.07, 1.1);
        break;
      case 'open':
        this.thump(t, 0.25);
        [72, 76, 79, 84, 88].forEach((m, i) => this.bell(mtof(m), t + 0.12 + i * 0.07, 0.06, 1.4));
        break;
      case 'close':
        this.thump(t, 0.15);
        break;
      case 'paper':
        this.rustle(t, 0.45, 0.16);
        break;
      case 'seal':
        this.crack(t);
        break;
      case 'hang':
        this.jingle(t);
        break;
      case 'delivered':
        [72, 76, 79, 84, 88, 91].forEach((m, i) => this.bell(mtof(m), t + i * 0.09, 0.08, 2.2));
        this.shimmer(t + 0.45, 1.4);
        break;
      case 'gift':
        this.thump(t, 0.2);
        [79, 84, 88].forEach((m, i) => this.bell(mtof(m), t + 0.05 + i * 0.06, 0.07, 1.2));
        break;
      case 'wish':
        this.shimmer(t, 2);
        [84, 88, 91, 96].forEach((m, i) => this.bell(mtof(m), t + i * 0.13, 0.05, 2.5));
        break;
      case 'whoosh':
        this.rustle(t, 1.1, 0.05, 2400);
        break;
    }
  }

  // ─── Voices ────────────────────────────────────────────────────────────────

  private bell(freq: number, t: number, gain: number, decay: number, bus: AudioNode = this.sfxBus) {
    const ctx = this.ctx!;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, t);
    out.gain.linearRampToValueAtTime(gain, t + 0.004);
    out.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    out.connect(bus);
    // Music-box tine: fundamental, octave and a slightly inharmonic partial.
    [
      [1, 1],
      [2, 0.32],
      [3.01, 0.1],
      [4.2, 0.06],
    ].forEach(([ratio, level]) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * ratio;
      g.gain.value = level;
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + decay + 0.05);
    });
  }

  private jingle(t: number) {
    for (let i = 0; i < 7; i++) {
      const start = t + i * 0.035 + Math.random() * 0.02;
      const f = 2400 + Math.random() * 900;
      [1, 2.76, 5.4].forEach((r, k) => {
        const ctx = this.ctx!;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.frequency.value = f * r;
        g.gain.setValueAtTime(0, start);
        g.gain.linearRampToValueAtTime(0.025 / (k + 1), start + 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
        osc.connect(g).connect(this.sfxBus);
        osc.start(start);
        osc.stop(start + 0.4);
      });
    }
  }

  private tick(t: number, gain: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2200;
    bp.Q.value = 3;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    src.connect(bp).connect(g).connect(this.sfxBus);
    src.start(t, Math.random(), 0.06);
  }

  private thump(t: number, gain: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(150, t);
    osc.frequency.exponentialRampToValueAtTime(55, t + 0.25);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
    osc.connect(g).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.32);
  }

  private rustle(t: number, duration: number, gain: number, center = 3200) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(center * 0.6, t);
    bp.frequency.linearRampToValueAtTime(center * 1.4, t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + duration * 0.3);
    g.gain.linearRampToValueAtTime(0, t + duration);
    src.connect(bp).connect(g).connect(this.sfxBus);
    src.start(t, Math.random(), duration);
  }

  private crack(t: number) {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    src.connect(hp).connect(g).connect(this.sfxBus);
    src.start(t, Math.random(), 0.1);
    this.thump(t + 0.01, 0.18);
  }

  private shimmer(t: number, duration: number) {
    for (let i = 0; i < 14; i++) {
      const m = PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)] + 12;
      this.bell(mtof(m), t + (i / 14) * duration + Math.random() * 0.05, 0.018, 1.2);
    }
  }

  // ─── Music ─────────────────────────────────────────────────────────────────

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.musicOn) return;
    const beat = 0.24; // seconds per eighth note: unhurried
    while (this.nextNoteTime < ctx.currentTime + 0.6) {
      const carol = CAROLS[this.carol];
      const note: Note | undefined = carol.notes[this.noteIndex];
      if (!note) {
        // Pause between carols, then move on.
        this.carol = (this.carol + 1) % CAROLS.length;
        this.noteIndex = 0;
        this.nextNoteTime += beat * 8;
        continue;
      }
      const [midi, length] = note;
      if (midi > 0) {
        this.bell(mtof(midi + 12), this.nextNoteTime, 0.07, Math.min(2.6, 0.9 + length * beat), this.musicBus);
        if (length >= 6) this.bell(mtof(midi), this.nextNoteTime, 0.025, 2.4, this.musicBus);
      }
      this.nextNoteTime += length * beat;
      this.noteIndex++;
    }
  }

  private startPad() {
    const ctx = this.ctx;
    if (!ctx || this.padNodes) return;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(0.028, ctx.currentTime, 2.5);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 700;
    lp.connect(gain).connect(this.musicBus);
    const osc = [48, 55, 60, 64].map((m, i) => {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = mtof(m);
      o.detune.value = (i % 2 ? 1 : -1) * 6;
      o.connect(lp);
      o.start();
      return o;
    });
    // Slow breathing.
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.value = 0.07;
    lfoGain.gain.value = 0.012;
    lfo.connect(lfoGain).connect(gain.gain);
    lfo.start();
    osc.push(lfo);
    this.padNodes = { osc, gain };
  }

  private stopPad() {
    if (!this.padNodes || !this.ctx) return;
    const { osc, gain } = this.padNodes;
    gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.4);
    window.setTimeout(() => osc.forEach((o) => o.stop()), 2000);
    this.padNodes = null;
  }

  // ─── Buffers ───────────────────────────────────────────────────────────────

  private makeNoise(): AudioBuffer {
    const ctx = this.ctx!;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2);
    }
    return buffer;
  }
}

export const audio = new AudioEngine();
