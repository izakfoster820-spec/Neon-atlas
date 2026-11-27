/**
 * Zero-asset procedural Web Audio ambient synthesizer.
 * Generates an atmospheric harmonic space drone that subtly shifts resonance per world,
 * plus delicate tactile micro-chimes for selection and anomaly discovery.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscFifth: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private enabled = false;
  private targetFreq = 65.41;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    if (!this.enabled) {
      this.enable();
    } else {
      this.disable();
    }
    return this.enabled;
  }

  private initContext(): boolean {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.setValueAtTime(0.0001, ctx.currentTime);
      master.connect(ctx.destination);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(260, ctx.currentTime);
      filter.Q.setValueAtTime(1.4, ctx.currentTime);
      filter.connect(master);

      const droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.11, ctx.currentTime);
      droneGain.connect(filter);

      const oscPrimary = ctx.createOscillator();
      oscPrimary.type = 'sine';
      oscPrimary.frequency.setValueAtTime(this.targetFreq, ctx.currentTime);
      oscPrimary.connect(droneGain);

      const oscFifth = ctx.createOscillator();
      oscFifth.type = 'triangle';
      oscFifth.frequency.setValueAtTime(this.targetFreq * 1.498, ctx.currentTime);
      const fifthGain = ctx.createGain();
      fifthGain.gain.setValueAtTime(0.04, ctx.currentTime);
      oscFifth.connect(fifthGain);
      fifthGain.connect(filter);

      const oscSub = ctx.createOscillator();
      oscSub.type = 'sine';
      oscSub.frequency.setValueAtTime(this.targetFreq * 0.5, ctx.currentTime);
      const subGain = ctx.createGain();
      subGain.gain.setValueAtTime(0.08, ctx.currentTime);
      oscSub.connect(subGain);
      subGain.connect(filter);

      // Slow organic breathing LFO on lowpass cutoff
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.075, ctx.currentTime);
      const lfoGain = ctx.createGain();
      lfoGain.gain.setValueAtTime(90, ctx.currentTime);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      oscPrimary.start();
      oscFifth.start();
      oscSub.start();
      lfo.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.oscPrimary = oscPrimary;
      this.oscFifth = oscFifth;
      this.oscSub = oscSub;
      this.filter = filter;
      return true;
    } catch {
      return false;
    }
  }

  private enable(): void {
    if (!this.initContext() || !this.ctx || !this.masterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.65, now, 0.55);
    this.enabled = true;
    this.playSelectChime(this.targetFreq * 4);
  }

  private disable(): void {
    if (!this.ctx || !this.masterGain) {
      this.enabled = false;
      return;
    }
    const now = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.0001, now, 0.25);
    this.enabled = false;
  }

  public setWorldResonance(freqHz: number): void {
    this.targetFreq = freqHz;
    if (!this.ctx || !this.oscPrimary || !this.oscFifth || !this.oscSub) return;
    const now = this.ctx.currentTime;
    this.oscPrimary.frequency.setTargetAtTime(freqHz, now, 0.85);
    this.oscFifth.frequency.setTargetAtTime(freqHz * 1.498, now, 0.85);
    this.oscSub.frequency.setTargetAtTime(Math.max(32, freqHz * 0.5), now, 0.85);
    if (this.enabled) {
      this.playSelectChime(freqHz * 4);
    }
  }

  public playSelectChime(freqHz = 320): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(Math.min(Math.max(freqHz, 220), 660), now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.055, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  public playAnomalyChord(): void {
    if (!this.enabled || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [293.66, 440.0, 587.33, 659.25]; // D4, A4, D5, E5 ethereal open chord
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14);
      gain.gain.linearRampToValueAtTime(0.05, now + idx * 0.14 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 2.6);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 2.7);
    });
  }

  public dispose(): void {
    if (this.filter) this.filter.disconnect();
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
