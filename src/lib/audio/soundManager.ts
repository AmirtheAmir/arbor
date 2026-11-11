import { SOUNDS, type SoundDefinition, type SoundName } from "./sounds";

interface PlayOptions {
  loop?: boolean;
  volume?: number;
  cooldownMs?: number;
  retryOnInteraction?: boolean;
}

interface ManagedSound {
  audio: HTMLAudioElement;
  generation: number;
  requested: boolean;
  started: boolean;
  pending: boolean;
  retryOnInteraction: boolean;
  volume: number;
}

interface SoundManagerOptions {
  createAudio?: (src: string) => HTMLAudioElement | null;
  now?: () => number;
}

function clampVolume(value: number) {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}

export class SoundManager {
  private readonly sounds = new Map<SoundName, ManagedSound>();
  private readonly lastPlayed = new Map<SoundName, number>();
  private readonly soundVolumes = new Map<SoundName, number>();
  private readonly createAudio: (src: string) => HTMLAudioElement | null;
  private readonly now: () => number;
  private volume = 0.5;
  private muted = false;
  private connections = 0;
  private disconnectListeners: (() => void) | null = null;

  constructor(options: SoundManagerOptions = {}) {
    // Audio is created lazily so importing the manager is safe during server rendering.
    this.createAudio = options.createAudio ?? ((src) => typeof Audio === "undefined" ? null : new Audio(src));
    this.now = options.now ?? (() => performance.now());
  }

  preload() {
    for (const name of Object.keys(SOUNDS) as SoundName[]) this.getSound(name);
  }

  connect() {
    if (typeof document === "undefined" || typeof window === "undefined") return () => {};
    this.connections += 1;
    if (!this.disconnectListeners) {
      const unlock = () => this.unlock();
      const stop = () => this.stopAll();
      const capture = { capture: true };
      document.addEventListener("pointerdown", unlock, capture);
      // Touch/pen input grants user activation on release rather than pointerdown.
      document.addEventListener("pointerup", unlock, capture);
      document.addEventListener("touchend", unlock, capture);
      document.addEventListener("keydown", unlock, capture);
      window.addEventListener("pagehide", stop);
      this.disconnectListeners = () => {
        document.removeEventListener("pointerdown", unlock, capture);
        document.removeEventListener("pointerup", unlock, capture);
        document.removeEventListener("touchend", unlock, capture);
        document.removeEventListener("keydown", unlock, capture);
        window.removeEventListener("pagehide", stop);
      };
    }
    let connected = true;
    return () => {
      if (!connected) return;
      connected = false;
      this.connections -= 1;
      if (this.connections === 0) {
        this.disconnectListeners?.();
        this.disconnectListeners = null;
        this.stopAll();
      }
    };
  }

  play(name: SoundName, options: PlayOptions = {}) {
    const definition: SoundDefinition = SOUNDS[name];
    const sound = this.getSound(name);
    if (!sound) return false;
    const loop = options.loop ?? definition.loop ?? false;
    if (loop && sound.requested && sound.audio.loop) return true;
    const now = this.now();
    if (now - (this.lastPlayed.get(name) ?? -Infinity) < (options.cooldownMs ?? definition.cooldownMs ?? 0)) return false;

    // One cached player per sound: rapid hovers restart one voice instead of stacking copies.
    this.stop(name);
    sound.requested = true;
    sound.audio.loop = loop;
    sound.volume = clampVolume(options.volume ?? this.soundVolumes.get(name) ?? definition.volume);
    sound.retryOnInteraction = options.retryOnInteraction ?? definition.retryOnInteraction ?? loop;
    this.applyVolume(sound);
    this.lastPlayed.set(name, now);
    this.attemptPlayback(sound);
    return true;
  }

  stop(name: SoundName) {
    const sound = this.sounds.get(name);
    if (!sound) return;
    sound.generation += 1;
    sound.requested = false;
    sound.started = false;
    sound.pending = false;
    sound.audio.pause();
    sound.audio.loop = false;
    try {
      sound.audio.currentTime = 0;
    } catch {
      // Some browsers cannot seek until the file's metadata has loaded.
    }
  }

  stopAll() {
    for (const name of this.sounds.keys()) this.stop(name);
  }

  cancelPending(name: SoundName) {
    const sound = this.sounds.get(name);
    if (!sound) return;
    sound.retryOnInteraction = false;
    if (sound.pending || !sound.started) this.stop(name);
  }

  unlock() {
    // Retry only cues that are still active; stopped/expired sounds never play later.
    for (const sound of this.sounds.values()) {
      if (sound.requested && sound.pending) this.attemptPlayback(sound);
    }
  }

  setVolume(volume: number) {
    this.volume = clampVolume(volume);
    for (const sound of this.sounds.values()) this.applyVolume(sound);
  }

  getVolume() {
    return this.volume;
  }

  setSoundVolume(name: SoundName, volume: number) {
    const value = clampVolume(volume);
    this.soundVolumes.set(name, value);
    const sound = this.sounds.get(name);
    if (sound) {
      sound.volume = value;
      this.applyVolume(sound);
    }
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    for (const sound of this.sounds.values()) this.applyVolume(sound);
  }

  isMuted() {
    return this.muted;
  }

  private getSound(name: SoundName) {
    const existing = this.sounds.get(name);
    if (existing) return existing;
    const audio = this.createAudio(SOUNDS[name].src);
    if (!audio) return null;
    audio.preload = "auto";
    const sound: ManagedSound = {
      audio, generation: 0, requested: false, started: false, pending: false, retryOnInteraction: false,
      volume: this.soundVolumes.get(name) ?? SOUNDS[name].volume,
    };
    this.applyVolume(sound);
    this.sounds.set(name, sound);
    return sound;
  }

  private applyVolume(sound: ManagedSound) {
    sound.audio.volume = this.volume * sound.volume;
    sound.audio.muted = this.muted;
  }

  private attemptPlayback(sound: ManagedSound) {
    const generation = sound.generation;
    sound.pending = false;
    const handleFailure = (error: unknown) => {
      if (generation !== sound.generation || !sound.requested) return;
      sound.pending = error instanceof Error && error.name === "NotAllowedError" && sound.retryOnInteraction;
      if (!sound.pending) sound.requested = false;
    };
    try {
      void Promise.resolve(sound.audio.play()).then(() => {
        if (generation === sound.generation && sound.requested) sound.started = true;
      }, handleFailure);
    } catch (error) {
      handleFailure(error);
    }
  }
}

export const soundManager = new SoundManager();
