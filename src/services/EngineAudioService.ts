import type { AudioSettings } from '../types/settings';

/**
 * Lightweight Web Audio API procedural engine hum synthesizer.
 * Starts lazily on user interaction (respecting browser autoplay policies)
 * and responds live to AudioSettings volume sliders and vehicle speed.
 */
export class EngineAudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscHarmonic: OscillatorNode | null = null;
  private settings: AudioSettings = {
    masterVolume: 70,
    engineVolume: 65,
    ambientVolume: 50,
    muted: false,
  };
  private paused = true;

  public unlock(): void {
    if (this.ctx || typeof window === 'undefined') {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext;
    if (!AudioCtx) {
      return;
    }

    try {
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      const engine = ctx.createGain();
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 240;

      const osc1 = ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.value = 54;

      const osc2 = ctx.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.value = 108;

      engine.gain.value = 0;
      master.gain.value = 0;

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(engine);
      engine.connect(master);
      master.connect(ctx.destination);

      osc1.start();
      osc2.start();

      this.ctx = ctx;
      this.masterGain = master;
      this.engineGain = engine;
      this.oscPrimary = osc1;
      this.oscHarmonic = osc2;
      this.applyVolumes();
    } catch {
      // Ignore if AudioContext cannot be created in headless/restricted environments
    }
  }

  public setSettings(settings: AudioSettings): void {
    this.settings = settings;
    this.applyVolumes();
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    this.applyVolumes();
  }

  public update(speedMps: number, isDriving: boolean): void {
    if (!this.ctx || !this.oscPrimary || !this.oscHarmonic || !this.engineGain) {
      return;
    }
    const absSpeed = Math.abs(speedMps);
    const now = this.ctx.currentTime;
    const baseFreq = isDriving ? 52 + Math.min(absSpeed * 3.8, 125) : 46;
    this.oscPrimary.frequency.setTargetAtTime(baseFreq, now, 0.08);
    this.oscHarmonic.frequency.setTargetAtTime(baseFreq * 1.98, now, 0.08);

    const activeScale = this.paused || this.settings.muted ? 0 : isDriving ? 1 : 0.15;
    const engineLevel = (this.settings.engineVolume / 100) * 0.075 * activeScale;
    this.engineGain.gain.setTargetAtTime(engineLevel, now, 0.08);
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.masterGain) {
      return;
    }
    const level = this.paused || this.settings.muted ? 0 : this.settings.masterVolume / 100;
    this.masterGain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.06);
  }

  public dispose(): void {
    try {
      this.oscPrimary?.stop();
      this.oscHarmonic?.stop();
      void this.ctx?.close();
    } catch {
      // ignore cleanup errors
    }
    this.ctx = null;
    this.masterGain = null;
    this.engineGain = null;
    this.oscPrimary = null;
    this.oscHarmonic = null;
  }
}
