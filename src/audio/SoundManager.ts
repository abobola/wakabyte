/**
 * Sound effect classifications in Wakabyte engine.
 */
export enum SoundType {
  PELLET = 'PELLET',
  ENERGIZER = 'ENERGIZER',
  GHOST_EATEN = 'GHOST_EATEN',
  DEATH = 'DEATH',
  LEVEL_CLEAR = 'LEVEL_CLEAR',
  GAME_START = 'GAME_START',
  EXTRA_LIFE = 'EXTRA_LIFE',
}

/**
 * Continuous background ambient sound modes.
 */
export enum AmbientMode {
  NONE = 'NONE',
  SIREN = 'SIREN',
  FRIGHTENED = 'FRIGHTENED',
  EYES = 'EYES',
}

/**
 * Optional tweaks to the synthesized sounds (e.g. for seasonal editions).
 * Anything left undefined keeps the classic arcade sound.
 */
export interface SoundProfile {
  /** Alternating "waka" pellet tones in Hz. */
  wakaTones?: readonly [number, number];
  /** Base pitch of the ambient siren in Hz. */
  sirenBaseHz?: number;
  /** Pitch wobble speed of the siren in Hz. */
  sirenLfoHz?: number;
  /** Pitch wobble depth of the siren in Hz. */
  sirenLfoDepthHz?: number;
  sirenWaveform?: OscillatorType;
  /** Notes of the arpeggio played when a ghost is eaten. */
  ghostEatenNotes?: readonly number[];
  /** Waveform of the waka, ghost-eaten and game-start effects (default: triangle / square / square). */
  sfxWaveform?: OscillatorType;
  /** Notes (Hz) of the opening melody played when a game starts. */
  gameStartMelody?: readonly number[];
}

export interface SoundManagerOptions {
  context?: AudioContext | null;
  profile?: SoundProfile;
  masterVolume?: number;
  sfxVolume?: number;
  ambientVolume?: number;
  muted?: boolean;
}

export interface AmbientStateQuery {
  isFrightened: boolean;
  hasEatenGhosts: boolean;
  isPaused: boolean;
  isGameOver: boolean;
}

interface AmbientTone {
  waveform: OscillatorType;
  baseHz: number;
  /** Pitch wobble speed in Hz. */
  lfoHz: number;
  /** Pitch wobble depth in Hz. */
  lfoDepthHz: number;
  gain: number;
}

export interface WakaFrequencies {
  toneA: number;
  toneB: number;
}

/**
 * Procedural Web Audio Synthesizer for Wakabyte 2D Arcade Engine.
 * Generates authentic 8-bit retro sound effects and ambient sirens with zero external audio assets.
 */
export class SoundManager {
  private context: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;

  private masterVolume: number;
  private sfxVolume: number;
  private ambientVolume: number;
  private muted: boolean;

  private readonly wakaToneA: number;
  private readonly wakaToneB: number;
  private isWakaToneA = true;
  private readonly profile: SoundProfile;

  private currentAmbientMode: AmbientMode = AmbientMode.NONE;
  private activeAmbientOsc: OscillatorNode | null = null;
  private activeAmbientLfo: OscillatorNode | null = null;
  private activeAmbientGain: GainNode | null = null;

  constructor(options: SoundManagerOptions = {}) {
    this.masterVolume = this.clampVolume(options.masterVolume ?? 1.0);
    this.sfxVolume = this.clampVolume(options.sfxVolume ?? 1.0);
    this.ambientVolume = this.clampVolume(options.ambientVolume ?? 0.5);
    this.muted = options.muted ?? false;
    this.profile = options.profile ?? {};
    this.wakaToneA = this.profile.wakaTones?.[0] ?? 330;
    this.wakaToneB = this.profile.wakaTones?.[1] ?? 490;

    if (options.context !== undefined) {
      this.context = options.context;
      if (this.context) {
        this.setupAudioGraph();
      }
    }
  }

  private setupAudioGraph(): void {
    if (!this.context) return;
    try {
      this.masterGain = this.context.createGain();
      this.sfxGain = this.context.createGain();
      this.ambientGain = this.context.createGain();

      this.sfxGain.connect(this.masterGain);
      this.ambientGain.connect(this.masterGain);
      this.masterGain.connect(this.context.destination);

      this.updateGainNodes();
    } catch {
      // Fallback for mocked contexts missing connections
    }
  }

  /**
   * Lazily initializes AudioContext and audio graph if in browser and not yet created.
   */
  public ensureContext(): AudioContext | null {
    if (!this.context && typeof window !== 'undefined') {
      const AudioCtxClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxClass) {
        this.context = new AudioCtxClass();
        this.setupAudioGraph();
      }
    }
    return this.context;
  }

  /**
   * Unlocks and resumes audio context on user gesture (click/keydown).
   * Resumes from any non-running state except 'closed', e.g. 'suspended' or the 'interrupted'
   * state Safari/iOS reports after a call or screen lock.
   */
  public async resume(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') {
      await ctx.resume();
    }
    if (this.currentAmbientMode !== AmbientMode.NONE && !this.activeAmbientOsc) {
      const pendingMode = this.currentAmbientMode;
      this.currentAmbientMode = AmbientMode.NONE;
      this.updateAmbient(pendingMode);
    }
  }

  public isInitialized(): boolean {
    return this.context !== null;
  }

  public getMasterVolume(): number {
    return this.masterVolume;
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = this.clampVolume(volume);
    this.updateGainNodes();
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public setSfxVolume(volume: number): void {
    this.sfxVolume = this.clampVolume(volume);
    this.updateGainNodes();
  }

  public getAmbientVolume(): number {
    return this.ambientVolume;
  }

  public setAmbientVolume(volume: number): void {
    this.ambientVolume = this.clampVolume(volume);
    this.updateGainNodes();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  /**
   * True only when the player can actually hear sound: the audio context is running and not muted.
   * A context that is missing or still suspended by the browser autoplay policy is silent,
   * just like muted audio.
   */
  public isAudible(): boolean {
    return this.context !== null && this.context.state === 'running' && !this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.updateGainNodes();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public getWakaFrequencies(): WakaFrequencies {
    return { toneA: this.wakaToneA, toneB: this.wakaToneB };
  }

  public resetWaka(): void {
    this.isWakaToneA = true;
  }

  public getAmbientMode(): AmbientMode {
    return this.currentAmbientMode;
  }

  /**
   * Synthesizes alternating rhythmic chomp ("waka-waka") for pellet consumption.
   */
  public playPellet(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const duration = 0.08;
    const frequency = this.isWakaToneA ? this.wakaToneA : this.wakaToneB;
    this.isWakaToneA = !this.isWakaToneA;

    const osc = ctx.createOscillator();
    osc.type = this.profile.sfxWaveform ?? 'triangle';
    osc.frequency.setValueAtTime(frequency, now);
    osc.frequency.linearRampToValueAtTime(frequency * 0.8, now + duration);

    this.playSfxTone(osc, now, duration, 1.0);
  }

  /**
   * Synthesizes energizer collection chime.
   */
  public playEnergizer(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const duration = 0.18;

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + duration * 0.7);
    osc.frequency.exponentialRampToValueAtTime(660, now + duration);

    this.playSfxTone(osc, now, duration, 1.0);
  }

  /**
   * Synthesizes rapid ascending arpeggio when a frightened ghost is eaten.
   */
  public playGhostEaten(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const notes = this.profile.ghostEatenNotes ?? [440, 587, 659, 880];
    const noteDuration = 0.05;

    notes.forEach((freq, index) => {
      const startTime = now + index * noteDuration;
      const osc = ctx.createOscillator();

      osc.type = this.profile.sfxWaveform ?? 'square';
      osc.frequency.setValueAtTime(freq, startTime);

      this.playSfxTone(osc, startTime, noteDuration, 0.8);
    });
  }

  /**
   * Synthesizes authentic descending stepped chirps when Pacman dies.
   */
  public playDeath(): void {
    this.stopAmbient();

    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const steps = [784, 740, 698, 659, 622, 587, 523, 494, 440, 392, 349, 261, 130];
    const stepDuration = 0.07;

    steps.forEach((freq, index) => {
      const startTime = now + index * stepDuration;
      const osc = ctx.createOscillator();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      osc.frequency.linearRampToValueAtTime(freq * 0.85, startTime + stepDuration);

      this.playSfxTone(osc, startTime, stepDuration, 0.9);
    });
  }

  /**
   * Synthesizes game start opening melody.
   */
  public playGameStart(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const melody = this.profile.gameStartMelody ?? [523, 1046, 784, 659, 1046, 784, 659];
    const noteDuration = 0.12;

    melody.forEach((freq, index) => {
      const startTime = now + index * noteDuration;
      const osc = ctx.createOscillator();

      osc.type = this.profile.sfxWaveform ?? 'square';
      osc.frequency.setValueAtTime(freq, startTime);

      this.playSfxTone(osc, startTime, noteDuration, 0.7);
    });
  }

  /**
   * Synthesizes level clear fanfare.
   */
  public playLevelClear(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const fanfare = [523, 659, 784, 1046];
    const noteDuration = 0.15;

    fanfare.forEach((freq, index) => {
      const startTime = now + index * noteDuration;
      const osc = ctx.createOscillator();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);

      this.playSfxTone(osc, startTime, noteDuration, 0.8);
    });
  }

  /**
   * Synthesizes extra life award sound.
   */
  public playExtraLife(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain || ctx.state === 'suspended') return;

    const now = ctx.currentTime;
    const notes = [880, 1320];
    const noteDuration = 0.1;

    notes.forEach((freq, index) => {
      const startTime = now + index * noteDuration;
      const osc = ctx.createOscillator();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, startTime);

      this.playSfxTone(osc, startTime, noteDuration, 0.9);
    });
  }

  /**
   * Updates continuous ambient siren/hum based on current gameplay state.
   */
  public updateAmbient(mode: AmbientMode): void {
    if (this.currentAmbientMode === mode && this.activeAmbientOsc !== null) return;
    if (this.currentAmbientMode === mode && (!this.context || this.context.state === 'suspended'))
      return;

    this.stopAmbient();
    this.currentAmbientMode = mode;

    if (
      mode === AmbientMode.NONE ||
      !this.context ||
      !this.ambientGain ||
      this.context.state === 'suspended'
    ) {
      return;
    }

    const ctx = this.context;
    const now = ctx.currentTime;
    const tone = this.resolveAmbientTone(mode);

    const osc = ctx.createOscillator();
    const toneGain = ctx.createGain();

    osc.type = tone.waveform;
    osc.frequency.setValueAtTime(tone.baseHz, now);
    this.activeAmbientLfo = this.createPitchLfo(osc, tone.lfoHz, tone.lfoDepthHz);
    toneGain.gain.setValueAtTime(tone.gain, now);

    osc.connect(toneGain);
    toneGain.connect(this.ambientGain);

    osc.start(now);
    this.activeAmbientOsc = osc;
    this.activeAmbientGain = toneGain;
  }

  /**
   * Stops active ambient sound nodes.
   */
  public stopAmbient(): void {
    if (this.activeAmbientOsc) {
      try {
        this.activeAmbientOsc.stop();
        this.activeAmbientOsc.disconnect();
      } catch {}
      this.activeAmbientOsc = null;
    }

    if (this.activeAmbientLfo) {
      try {
        this.activeAmbientLfo.stop();
        this.activeAmbientLfo.disconnect();
      } catch {}
      this.activeAmbientLfo = null;
    }

    if (this.activeAmbientGain) {
      try {
        this.activeAmbientGain.disconnect();
      } catch {}
      this.activeAmbientGain = null;
    }

    this.currentAmbientMode = AmbientMode.NONE;
  }

  /**
   * Stops all ambient and resets sound synthesis.
   */
  public stopAll(): void {
    this.stopAmbient();
  }

  /**
   * Sound design of each continuous ambient mode (the siren honors the sound profile).
   */
  private resolveAmbientTone(mode: AmbientMode): AmbientTone {
    switch (mode) {
      case AmbientMode.FRIGHTENED:
        return { waveform: 'square', baseHz: 160, lfoHz: 6, lfoDepthHz: 40, gain: 0.35 };
      case AmbientMode.EYES:
        return { waveform: 'sawtooth', baseHz: 800, lfoHz: 10, lfoDepthHz: 150, gain: 0.45 };
      default:
        return {
          waveform: this.profile.sirenWaveform ?? 'sawtooth',
          baseHz: this.profile.sirenBaseHz ?? 440,
          lfoHz: this.profile.sirenLfoHz ?? 3,
          lfoDepthHz: this.profile.sirenLfoDepthHz ?? 80,
          gain: 0.4,
        };
    }
  }

  /**
   * Starts a low frequency oscillator that wobbles the pitch of `osc`.
   * Returns null when the audio backend can't connect it to an AudioParam.
   */
  private createPitchLfo(
    osc: OscillatorNode,
    lfoHz: number,
    depthHz: number,
  ): OscillatorNode | null {
    const ctx = this.context;
    if (!ctx) return null;
    const now = ctx.currentTime;
    try {
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.frequency.setValueAtTime(lfoHz, now);
      lfoGain.gain.setValueAtTime(depthHz, now);

      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      lfo.start(now);
      return lfo;
    } catch {
      // Fallback if AudioParam connection unsupported
      return null;
    }
  }

  /**
   * Determines appropriate ambient mode from game state.
   */
  public static resolveAmbientMode(state: AmbientStateQuery): AmbientMode {
    if (state.isPaused || state.isGameOver) {
      return AmbientMode.NONE;
    }

    if (state.hasEatenGhosts) {
      return AmbientMode.EYES;
    }

    if (state.isFrightened) {
      return AmbientMode.FRIGHTENED;
    }

    return AmbientMode.SIREN;
  }

  private playSfxTone(
    osc: OscillatorNode,
    startTime: number,
    duration: number,
    peakGain = 1.0,
    targetGain?: GainNode,
  ): GainNode | null {
    const ctx = this.context;
    const destGain = targetGain ?? this.sfxGain;
    if (!ctx || !destGain) {
      return null;
    }
    const noteGain = ctx.createGain();

    noteGain.gain.setValueAtTime(peakGain, startTime);
    noteGain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);

    osc.connect(noteGain);
    noteGain.connect(destGain);

    osc.start(startTime);
    osc.stop(startTime + duration);

    return noteGain;
  }

  private clampVolume(v: number): number {
    return Math.max(0, Math.min(1, v));
  }

  private updateGainNodes(): void {
    if (!this.masterGain || !this.sfxGain || !this.ambientGain || !this.context) return;

    const now = this.context.currentTime;
    const effectiveMaster = this.muted ? 0 : this.masterVolume;

    try {
      this.masterGain.gain.setValueAtTime(effectiveMaster, now);
      this.sfxGain.gain.setValueAtTime(this.sfxVolume, now);
      this.ambientGain.gain.setValueAtTime(this.ambientVolume, now);
    } catch {
      this.masterGain.gain.value = effectiveMaster;
      this.sfxGain.gain.value = this.sfxVolume;
      this.ambientGain.gain.value = this.ambientVolume;
    }
  }
}
