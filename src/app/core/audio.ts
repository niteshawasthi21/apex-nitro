/** Fully synthesised Web Audio: no sound files to download or license. */
export interface Volumes {
  master: number;
  sfx: number;
  engine: number;
}

export class GameAudio {
  private ctx?: AudioContext;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private engineBus!: GainNode;
  private noise!: AudioBuffer;
  private engineGain!: GainNode;
  private engineFilter!: BiquadFilterNode;
  private oscA!: OscillatorNode;
  private oscB!: OscillatorNode;
  private screechGain!: GainNode;
  private windGain!: GainNode;
  private volumes: Volumes = { master: 0.7, sfx: 0.8, engine: 0.6 };

  /** Browsers only allow audio after a user gesture. Safe to call repeatedly. */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    const ctx = (this.ctx = new AudioContext());
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.engineBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.engineBus.connect(this.master);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.connect(this.engineGain).connect(this.engineBus);
    this.oscA = ctx.createOscillator();
    this.oscA.type = 'sawtooth';
    this.oscB = ctx.createOscillator();
    this.oscB.type = 'square';
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    this.oscA.connect(this.engineFilter);
    this.oscB.connect(subGain).connect(this.engineFilter);
    this.oscA.start();
    this.oscB.start();

    this.screechGain = this.loop(2100, 6);
    this.windGain = this.loop(500, 0.6);
    this.setVolumes(this.volumes);
  }

  private loop(freq: number, q: number): GainNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start();
    return gain;
  }

  setVolumes(v: Volumes): void {
    this.volumes = { ...v };
    if (!this.ctx) return;
    this.master.gain.value = v.master;
    this.sfxBus.gain.value = v.sfx;
    this.engineBus.gain.value = v.engine;
  }

  /** speed01: 0..1 of top speed (can exceed 1 while boosting). */
  drive(speed01: number, drifting: boolean, airborne: boolean): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    // six virtual gears: pitch climbs within a gear and drops on the shift
    const g = Math.min(5.999, speed01 * 5.4);
    const rpm = speed01 < 0.02 ? 0.1 : 0.35 + (g % 1) * 0.5 + Math.floor(g) * 0.045 + (airborne ? 0.15 : 0);
    const f = 40 + rpm * 130;
    this.oscA.frequency.setTargetAtTime(f, t, 0.05);
    this.oscB.frequency.setTargetAtTime(f / 2, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(280 + rpm * 1700, t, 0.08);
    this.engineGain.gain.setTargetAtTime(0.09 + rpm * 0.09, t, 0.1);
    this.screechGain.gain.setTargetAtTime(drifting ? 0.22 : 0, t, 0.06);
    this.windGain.gain.setTargetAtTime(Math.min(0.35, speed01 * speed01 * 0.25), t, 0.2);
  }

  silence(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const g of [this.engineGain, this.screechGain, this.windGain]) g.gain.setTargetAtTime(0, t, 0.05);
  }

  private tone(type: OscillatorType, from: number, to: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(from, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain).connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + dur);
  }

  private burst(freqFrom: number, freqTo: number, dur: number, vol: number): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freqFrom, t);
    filter.frequency.exponentialRampToValueAtTime(freqTo, t + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(gain).connect(this.sfxBus);
    src.start(t);
    src.stop(t + dur);
  }

  beep(go = false): void {
    this.tone('square', go ? 880 : 440, go ? 880 : 440, go ? 0.5 : 0.18, 0.2);
  }
  nitro(): void {
    this.burst(600, 6000, 0.7, 0.45);
    this.tone('sawtooth', 120, 420, 0.5, 0.12);
  }
  shockwave(): void {
    this.tone('sine', 160, 30, 0.9, 0.8);
    this.burst(8000, 120, 0.9, 0.6);
  }
  crash(intensity = 1): void {
    this.burst(2600, 90, 0.45, 0.6 * intensity);
    this.tone('triangle', 90, 35, 0.3, 0.4 * intensity);
  }
  pickup(): void {
    this.tone('sine', 700, 1400, 0.16, 0.22);
  }
  land(): void {
    this.tone('sine', 110, 40, 0.22, 0.5);
  }
}
