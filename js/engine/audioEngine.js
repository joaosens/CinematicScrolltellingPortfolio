// @ts-check
/**
 * AudioEngine — Motor de áudio interativo via Web Audio API.
 * Equivalente modular ES para o ambiente Vanilla JS sem bundler:
 * - Grafo de buses isolados: musicBus / sfxAmbientBus / sfxSyncBus -> masterLowPass -> masterGain -> destination
 * - EQ cirúrgica por faixa (smooth-wind highpass 90 Hz; burning lowpass 4500 Hz)
 * - Rampa centralizada (cancelScheduledValues + setValueAtTime + linearRampToValueAtTime) evitando cortes secos
 * - Sincronia one-shot de deep-breath.mp3 com o ciclo de respiração do Shot-5 (Rive) + ducking (~30%)
 * - Submersão progressiva no Ink VFX (20000 -> 160 Hz, gain 1.0 -> 0.06) e retorno na Etapa 2
 */

import { DEFAULT_ENV } from '../config/envConfig.js?v=20261213-16';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const clamp01 = (value) => clamp(value, 0, 1);
const envNum = (env, key, fallback) => {
  const n = Number(env?.[key]);
  return Number.isFinite(n) ? n : fallback;
};

export const AUDIO_VOLUMES = Object.freeze({
  nordicAtmosphere: 0.35,
  nordicStage2: 0.22,
  melancholic: 0.38,
  mountainWind: 0.072,
  smoothWind: 0.088,
  burning: 0.24,
  dryGrassRustling: 0.16,
  deepBreath: 0.10,
  flipPage: 0.68,
  voiceEnemies: 1.25,
  s2FoleyMaster: 1.15,
  s2DaggerDrag: 0.075,
  s2HoverTick: 0.085,
  s2StationImpact: 0.14,
});

export const AUDIO_FADES = Object.freeze({
  ambientIn: 0.4,
  ambientOut: 0.35,
  burningIn: 0.4,
  burningOut: 0.6,
  breathIn: 0.06,
  breathOut: 0.4,
  flipIn: 0.01,
  flipOut: 0.15,
  voiceIn: 0.02,
  voiceAbortOut: 0.3,
  voiceDuckIn: 0.3,
  voiceDuckOut: 0.5,
  musicCrossfade: 1.2,
  duckRamp: 0.4,
  mute: 0.3,
  visibilityOut: 0.3,
  visibilityIn: 0.4,
  filterRamp: 0.05,
});

export const AUDIO_EQ = Object.freeze({
  smoothWindHighpassHz: 90,
  burningLowpassHz: 4500,
  masterLowpassOpenHz: 20000,
  masterLowpassQ: 0.707,
  transitionDiveMinHz: 350,
  inkDiveMinHz: 160,
});

export const SHOT5_DUCK_GAIN = 0.7;
export const VOICE_DUCK_GAIN = 0.62;
export const MIN_AMBIENT_PLAYBACK_RATE = 1.0;
export const MAX_AMBIENT_PLAYBACK_RATE = 1.35;

/**
 * @typedef {Object} TrackSpec
 * @property {'music' | 'ambient' | 'sync'} bus
 * @property {boolean} loop
 * @property {'highpass' | 'lowpass' | null} eqType
 * @property {number | null} eqHz
 * @property {number} defaultFadeIn
 * @property {number} defaultFadeOut
 */

/** @type {Record<string, TrackSpec>} */
const TRACK_SPECS = {
  'nordic-atmosphere': {
    bus: 'music',
    loop: true,
    eqType: null,
    eqHz: null,
    defaultFadeIn: AUDIO_FADES.musicCrossfade,
    defaultFadeOut: AUDIO_FADES.musicCrossfade,
  },
  melancholic: {
    bus: 'music',
    loop: true,
    eqType: null,
    eqHz: null,
    defaultFadeIn: AUDIO_FADES.musicCrossfade,
    defaultFadeOut: AUDIO_FADES.musicCrossfade,
  },
  'mountain-wind': {
    bus: 'ambient',
    loop: true,
    eqType: null,
    eqHz: null,
    defaultFadeIn: AUDIO_FADES.ambientIn,
    defaultFadeOut: AUDIO_FADES.ambientOut,
  },
  'smooth-wind': {
    bus: 'ambient',
    loop: true,
    eqType: 'highpass',
    eqHz: AUDIO_EQ.smoothWindHighpassHz,
    defaultFadeIn: AUDIO_FADES.ambientIn,
    defaultFadeOut: AUDIO_FADES.ambientOut,
  },
  burning: {
    bus: 'ambient',
    loop: true,
    eqType: 'lowpass',
    eqHz: AUDIO_EQ.burningLowpassHz,
    defaultFadeIn: AUDIO_FADES.burningIn,
    defaultFadeOut: AUDIO_FADES.burningOut,
  },
  'dry-grass-rustling': {
    bus: 'ambient',
    loop: true,
    eqType: null,
    eqHz: null,
    defaultFadeIn: AUDIO_FADES.ambientIn,
    defaultFadeOut: AUDIO_FADES.ambientOut,
  },
  'deep-breath': {
    bus: 'sync',
    loop: false,
    eqType: null,
    eqHz: null,
    defaultFadeIn: AUDIO_FADES.breathIn,
    defaultFadeOut: AUDIO_FADES.breathOut,
  },
  'flip-page': {
    bus: 'sync',
    loop: false,
    eqType: null,
    eqHz: null,
    defaultFadeIn: AUDIO_FADES.flipIn,
    defaultFadeOut: AUDIO_FADES.flipOut,
  },
  'i-have-no-enemies': {
    bus: 'sync',
    loop: false,
    eqType: null,
    eqHz: null,
    defaultFadeIn: AUDIO_FADES.voiceIn,
    defaultFadeOut: AUDIO_FADES.voiceAbortOut,
  },
};

const AMBIENT_TRACK_NAMES = ['mountain-wind', 'smooth-wind', 'burning', 'dry-grass-rustling'];

/** @type {AudioEngine | null} */
let singletonInstance = null;

export class AudioEngine {
  /**
   * @param {Record<string, any>} [env]
   */
  constructor(env = DEFAULT_ENV) {
    this.env = env;
    this.basePath = 'public/audio';
    this.stage2MusicEnabled = Number(env.AUDIO_STAGE2_MUSIC_ENABLED ?? 1) !== 0;

    this.volumes = {
      nordicAtmosphere: envNum(env, 'AUDIO_VOL_NORDIC', AUDIO_VOLUMES.nordicAtmosphere),
      nordicStage2: envNum(env, 'AUDIO_VOL_NORDIC_STAGE2', AUDIO_VOLUMES.nordicStage2),
      melancholic: envNum(env, 'AUDIO_VOL_MELANCHOLIC', AUDIO_VOLUMES.melancholic),
      mountainWind: envNum(env, 'AUDIO_VOL_MOUNTAIN_WIND', AUDIO_VOLUMES.mountainWind),
      smoothWind: envNum(env, 'AUDIO_VOL_SMOOTH_WIND', AUDIO_VOLUMES.smoothWind),
      burning: envNum(env, 'AUDIO_VOL_BURNING', AUDIO_VOLUMES.burning),
      dryGrassRustling: envNum(env, 'AUDIO_VOL_DRY_GRASS', AUDIO_VOLUMES.dryGrassRustling),
      deepBreath: envNum(env, 'AUDIO_VOL_DEEP_BREATH', AUDIO_VOLUMES.deepBreath),
      flipPage: envNum(env, 'AUDIO_VOL_FLIP_PAGE', AUDIO_VOLUMES.flipPage),
      voiceEnemies: envNum(env, 'AUDIO_VOL_VOICE_ENEMIES', AUDIO_VOLUMES.voiceEnemies),
      s2FoleyMaster: envNum(env, 'AUDIO_VOL_S2_FOLEY_MASTER', AUDIO_VOLUMES.s2FoleyMaster),
      s2DaggerDrag: envNum(env, 'AUDIO_VOL_S2_DAGGER_DRAG', AUDIO_VOLUMES.s2DaggerDrag),
      s2HoverTick: envNum(env, 'AUDIO_VOL_S2_HOVER_TICK', AUDIO_VOLUMES.s2HoverTick),
      s2StationImpact: envNum(env, 'AUDIO_VOL_S2_STATION_IMPACT', AUDIO_VOLUMES.s2StationImpact),
    };

    this.fades = {
      ambientIn: envNum(env, 'AUDIO_FADE_AMBIENT_IN_SEC', AUDIO_FADES.ambientIn),
      ambientOut: envNum(env, 'AUDIO_FADE_AMBIENT_OUT_SEC', AUDIO_FADES.ambientOut),
      burningIn: envNum(env, 'AUDIO_FADE_BURNING_IN_SEC', AUDIO_FADES.burningIn),
      burningOut: envNum(env, 'AUDIO_FADE_BURNING_OUT_SEC', AUDIO_FADES.burningOut),
      breathIn: envNum(env, 'AUDIO_FADE_BREATH_IN_SEC', AUDIO_FADES.breathIn),
      breathOut: envNum(env, 'AUDIO_FADE_BREATH_OUT_SEC', AUDIO_FADES.breathOut),
      flipIn: envNum(env, 'AUDIO_FADE_FLIP_IN_SEC', AUDIO_FADES.flipIn),
      flipOut: envNum(env, 'AUDIO_FADE_FLIP_OUT_SEC', AUDIO_FADES.flipOut),
      voiceIn: envNum(env, 'AUDIO_FADE_VOICE_IN_SEC', AUDIO_FADES.voiceIn),
      voiceAbortOut: envNum(env, 'AUDIO_FADE_VOICE_ABORT_OUT_SEC', AUDIO_FADES.voiceAbortOut),
      voiceDuckIn: envNum(env, 'AUDIO_FADE_VOICE_DUCK_IN_SEC', AUDIO_FADES.voiceDuckIn),
      voiceDuckOut: envNum(env, 'AUDIO_FADE_VOICE_DUCK_OUT_SEC', AUDIO_FADES.voiceDuckOut),
      musicCrossfade: envNum(env, 'AUDIO_FADE_MUSIC_CROSSFADE_SEC', AUDIO_FADES.musicCrossfade),
      duckRamp: envNum(env, 'AUDIO_FADE_DUCK_RAMP_SEC', AUDIO_FADES.duckRamp),
      mute: envNum(env, 'AUDIO_FADE_MUTE_SEC', AUDIO_FADES.mute),
      visibilityOut: envNum(env, 'AUDIO_FADE_VISIBILITY_OUT_SEC', AUDIO_FADES.visibilityOut),
      visibilityIn: envNum(env, 'AUDIO_FADE_VISIBILITY_IN_SEC', AUDIO_FADES.visibilityIn),
      filterRamp: AUDIO_FADES.filterRamp,
    };

    this.eq = {
      smoothWindHighpassHz: envNum(env, 'AUDIO_EQ_SMOOTH_WIND_HP_HZ', AUDIO_EQ.smoothWindHighpassHz),
      burningLowpassHz: envNum(env, 'AUDIO_EQ_BURNING_LP_HZ', AUDIO_EQ.burningLowpassHz),
      masterLowpassOpenHz: envNum(env, 'AUDIO_EQ_MASTER_LP_OPEN_HZ', AUDIO_EQ.masterLowpassOpenHz),
      masterLowpassQ: AUDIO_EQ.masterLowpassQ,
      transitionDiveMinHz: envNum(env, 'AUDIO_EQ_TRANSITION_DIVE_MIN_HZ', AUDIO_EQ.transitionDiveMinHz),
      inkDiveMinHz: envNum(env, 'AUDIO_EQ_INK_DIVE_MIN_HZ', AUDIO_EQ.inkDiveMinHz),
    };

    this.shot5DuckGain = clamp(envNum(env, 'AUDIO_SHOT5_DUCK_GAIN', SHOT5_DUCK_GAIN), 0.1, 1.0);
    this.voiceDuckGain = clamp(envNum(env, 'AUDIO_VOICE_DUCK_GAIN', VOICE_DUCK_GAIN), 0.1, 1.0);
    this.minAmbientRate = clamp(envNum(env, 'AUDIO_AMBIENT_MIN_RATE', MIN_AMBIENT_PLAYBACK_RATE), 0.5, 2.0);
    this.maxAmbientRate = clamp(
      envNum(env, 'AUDIO_AMBIENT_MAX_RATE', MAX_AMBIENT_PLAYBACK_RATE),
      this.minAmbientRate,
      2.5
    );
    this.inkMinMasterGain = clamp(envNum(env, 'AUDIO_INK_MIN_MASTER_GAIN', 0.06), 0.0, 0.5);

    /** @type {AudioContext | null} */
    this.ctx = null;
    /** @type {GainNode | null} */
    this.musicBus = null;
    /** @type {GainNode | null} */
    this.sfxAmbientBus = null;
    /** @type {GainNode | null} */
    this.sfxSyncBus = null;
    /** @type {GainNode | null} */
    this.foleyBus = null;
    /** @type {BiquadFilterNode | null} */
    this.masterLowPass = null;
    /** @type {GainNode | null} */
    this.masterGain = null;

    /** @type {Record<string, BiquadFilterNode | null>} */
    this.windLowPassFilters = {
      'mountain-wind': null,
      'smooth-wind': null,
    };
    this.windModElapsed = 0;

    // Foley procedural (Stage 2)
    /** @type {AudioBuffer | null} */
    this.foleyNoiseBuffer = null;
    /** @type {AudioBufferSourceNode | null} */
    this.daggerFoleySource = null;
    /** @type {BiquadFilterNode | null} */
    this.daggerFoleyFilter = null;
    /** @type {GainNode | null} */
    this.daggerFoleyGain = null;
    this.lastHoverTickMs = 0;
    this.lastStationImpactMs = 0;
    this.lastImpactStationId = null;
    this.foleyStats = {
      hoverTicks: 0,
      stationImpacts: 0,
    };

    this.initialized = false;
    this.disposed = false;
    this.isUnlocked = false;
    this.isMuted = false;
    this.hiddenSuspended = false;

    this.submersionGain = 1.0;
    this.lowPassHz = this.eq.masterLowpassOpenHz;
    this.duckGain = 1.0;
    this.shot5Active = false;

    this.targetAmbientRate = this.minAmbientRate;
    this.currentAmbientRate = this.minAmbientRate;
    this.lastVelocityTime = 0;

    this.region = 'act1';
    this.timelineState = {
      region: 'act1',
      transitionProgress: 0,
      burningActive: false,
      shot5Active: false,
      inkProgress: 0,
      stage2Progress: 0,
    };

    /** @type {Map<string, {
     * name: string,
     * spec: TrackSpec,
     * rawBuffer: ArrayBuffer | null,
     * buffer: AudioBuffer | null,
     * gainNode: GainNode | null,
     * eqNode: BiquadFilterNode | null,
     * source: AudioBufferSourceNode | null,
     * desiredGain: number,
     * fadeInSec: number,
     * fadeOutSec: number,
     * stopTimer: number | null,
     * }>} */
    this.tracks = new Map();

    for (const [name, spec] of Object.entries(TRACK_SPECS)) {
      this.tracks.set(name, {
        name,
        spec,
        rawBuffer: null,
        buffer: null,
        gainNode: null,
        eqNode: null,
        source: null,
        desiredGain: 0,
        fadeInSec: spec.defaultFadeIn,
        fadeOutSec: spec.defaultFadeOut,
        stopTimer: null,
      });
    }

    /** @type {AudioBufferSourceNode | null} */
    this.activeBreathSource = null;
    /** @type {number | null} */
    this.breathStopTimer = null;
    this.breathTriggerCount = 0;

    /** @type {AudioBufferSourceNode | null} */
    this.activeFlipSource = null;
    /** @type {number | null} */
    this.flipStopTimer = null;
    this.flipPlayCount = 0;

    /** @type {AudioBufferSourceNode | null} */
    this.activeVoiceSource = null;
    /** @type {number | null} */
    this.voiceStopTimer = null;
    this.voicePlayCount = 0;
    this.voiceDuckActive = false;
    this.melancholicBaseGain = 0;

    /** @type {number | null} */
    this.visibilitySuspendTimer = null;
    /** @type {number | null} */
    this.visibilityResumeTimer = null;
    this.openingSweepUntil = 0;

    /** @type {Set<(state: { unlocked: boolean, muted: boolean }) => void>} */
    this.stateListeners = new Set();

    this.boundUnlockHandler = (event) => {
      if (
        event?.target &&
        typeof event.target.closest === 'function' &&
        event.target.closest('#audio-toggle, #preloader')
      ) {
        return;
      }
      if (!this.isUnlocked && !this.disposed) {
        this.unlock();
      }
    };
    this.boundVisibilityHandler = () => this.onVisibilityChange();
  }

  /**
   * Inicia o carregamento assíncrono dos buffers sem travar o first paint
   * e registra os listeners de desbloqueio e visibilidade da aba.
   */
  init() {
    if (this.initialized || this.disposed) return;
    this.initialized = true;

    window.addEventListener('pointerdown', this.boundUnlockHandler, { passive: true });
    window.addEventListener('keydown', this.boundUnlockHandler, { passive: true });
    window.addEventListener('touchstart', this.boundUnlockHandler, { passive: true });
    document.addEventListener('visibilitychange', this.boundVisibilityHandler);
  }

  /**
   * Pré-carrega e decodifica todos os buffers MP3 via AudioContext (em estado suspended)
   * durante o Preloader, reportando progresso real de 0 -> 1.
   * @param {(progress: number) => void} [onProgress]
   * @returns {Promise<string[]>}
   */
  async preloadAndDecodeAll(onProgress = null, { trackNames = null } = {}) {
    if (this.disposed) return [];
    this.init();

    const allEntries = Array.from(this.tracks.values());
    const entries =
      Array.isArray(trackNames) && trackNames.length
        ? allEntries.filter((t) => trackNames.includes(t.name))
        : allEntries;
    const total = entries.length || 1;
    let done = 0;
    let cursor = 0;

    // Fetch raw MP3 buffers com limite de concorrência 3 (sem AudioContext pré-gesto)
    const worker = async () => {
      while (cursor < entries.length && !this.disposed) {
        const track = entries[cursor++];
        await this.fetchAndMaybeDecodeTrack(track);
        done += 1;
        onProgress?.(done / total);
      }
    };

    const poolSize = Math.min(3, total);
    await Promise.all(Array.from({ length: poolSize }, () => worker()));

    return entries.map((t) => `${this.basePath}/${t.name}.mp3`);
  }

  /**
   * Fase 2 (background pós-ENTER): baixa e decodifica as demais faixas sem bloquear FCP/LCP.
   */
  async preloadRemainingTracks() {
    if (this.disposed) return;
    const pending = Array.from(this.tracks.values()).filter(
      (t) => !t.rawBuffer && !t.buffer
    );
    if (!pending.length) return;

    let cursor = 0;
    const worker = async () => {
      while (cursor < pending.length && !this.disposed) {
        const track = pending[cursor++];
        await this.fetchAndMaybeDecodeTrack(track);
        await this.decodeTrackIfReady(track);
      }
    };
    const poolSize = Math.min(2, pending.length);
    await Promise.all(Array.from({ length: poolSize }, () => worker()));
  }

  /**
   * Entrada oficial pelo clique no Preloader ("ENTER" ou "enter muted"):
   * - ENTER: resume AudioContext, abre Ato 1 (nordic + mountain-wind) com lowpass 300 Hz -> 20000 Hz em 1.4s
   * - enter muted: inicializa engine mutada sincronizada com #audio-toggle
   * @param {{ muted?: boolean }} [options]
   * @returns {Promise<boolean>}
   */
  async enterExperience({ muted = false } = {}) {
    if (this.disposed) return false;
    this.init();
    this.ensureContextAndGraph();

    window.removeEventListener('pointerdown', this.boundUnlockHandler);
    window.removeEventListener('keydown', this.boundUnlockHandler);
    window.removeEventListener('touchstart', this.boundUnlockHandler);

    if (muted) {
      this.isMuted = true;
      this.isUnlocked = true;
      if (this.ctx && this.masterGain) {
        this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      }
      this.emitStateChange();
      return true;
    }

    if (!this.ctx) return false;
    this.isMuted = false;

    const openHz = this.eq.masterLowpassOpenHz;
    if (this.masterLowPass) {
      this.lowPassHz = 300;
      this.masterLowPass.frequency.cancelScheduledValues(this.ctx.currentTime);
      this.masterLowPass.frequency.setValueAtTime(300, this.ctx.currentTime);
    }

    try {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
    } catch (_err) {
      return false;
    }

    this.isUnlocked = true;
    await Promise.all(Array.from(this.tracks.values()).map((t) => this.decodeTrackIfReady(t)));

    // Prepara mix inicial do Ato 1 (nordic-atmosphere + mountain-wind) com fade suave
    this.updateTimelineState({ region: 'act1' });
    this.applyDesiredMix();

    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      this.rampGain(this.masterGain, this.submersionGain, this.fades.mute);
    }

    if (this.masterLowPass) {
      this.openingSweepUntil = performance.now() + 1450;
      this.lowPassHz = openHz;
      this.rampFrequency(this.masterLowPass, openHz, 1.4);
    }

    this.emitStateChange();
    return true;
  }

  /**
   * Registra ouvinte para sincronizar UI (botão Audio ON/OFF).
   * @param {(state: { unlocked: boolean, muted: boolean }) => void} fn
   * @returns {() => void}
   */
  onStateChange(fn) {
    this.stateListeners.add(fn);
    fn({ unlocked: this.isUnlocked, muted: this.isMuted });
    return () => this.stateListeners.delete(fn);
  }

  emitStateChange() {
    const payload = { unlocked: this.isUnlocked, muted: this.isMuted };
    this.stateListeners.forEach((fn) => {
      try {
        fn(payload);
      } catch (_err) {
        // Ignora erro isolado de listener UI
      }
    });
  }

  async preloadAllRawBuffers() {
    const entries = Array.from(this.tracks.values());
    await Promise.all(entries.map((track) => this.fetchAndMaybeDecodeTrack(track)));
  }

  /**
   * @param {any} track
   */
  async fetchAndMaybeDecodeTrack(track) {
    if (this.disposed || track.buffer) return;
    try {
      const url = `${this.basePath}/${encodeURIComponent(track.name)}.mp3`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ao buscar ${url}`);
      }
      const arrayBuf = await res.arrayBuffer();
      if (this.disposed) return;
      track.rawBuffer = arrayBuf;
      await this.decodeTrackIfReady(track);
    } catch (err) {
      console.warn(`[AudioEngine] Falha ao carregar faixa "${track.name}":`, err);
    }
  }

  /**
   * @param {any} track
   */
  async decodeTrackIfReady(track) {
    if (this.disposed || !this.ctx || !track.rawBuffer || track.buffer) return;
    try {
      // slice(0) garante transferência segura caso o context seja recriado
      const decoded = await this.ctx.decodeAudioData(track.rawBuffer.slice(0));
      if (this.disposed) return;
      track.buffer = decoded;
      track.rawBuffer = null;

      // Se a cena atual já pede esta faixa e o áudio está desbloqueado, inicia suave
      if (this.isUnlocked && track.spec.loop && track.desiredGain > 0 && !track.source) {
        this.startLoopTrackSource(track, track.desiredGain, track.fadeInSec);
      }
    } catch (err) {
      console.warn(`[AudioEngine] Falha ao decodificar "${track.name}":`, err);
    }
  }

  ensureContextAndGraph() {
    if (this.ctx || this.disposed) return;
    const AudioCtx = window.AudioContext || /** @type {any} */ (window).webkitAudioContext;
    if (!AudioCtx) {
      console.warn('[AudioEngine] Web Audio API indisponível neste navegador.');
      return;
    }

    const ctx = new AudioCtx();
    this.ctx = ctx;

    this.musicBus = ctx.createGain();
    this.sfxAmbientBus = ctx.createGain();
    this.sfxSyncBus = ctx.createGain();
    this.foleyBus = ctx.createGain();

    this.masterLowPass = ctx.createBiquadFilter();
    this.masterLowPass.type = 'lowpass';
    this.masterLowPass.Q.setValueAtTime(AUDIO_EQ.masterLowpassQ, ctx.currentTime);
    this.masterLowPass.frequency.setValueAtTime(this.lowPassHz, ctx.currentTime);

    this.masterGain = ctx.createGain();
    const initialMaster = this.isMuted ? 0 : this.submersionGain;
    this.masterGain.gain.setValueAtTime(initialMaster, ctx.currentTime);

    this.musicBus.gain.setValueAtTime(this.duckGain, ctx.currentTime);
    this.sfxAmbientBus.gain.setValueAtTime(this.duckGain, ctx.currentTime);
    this.sfxSyncBus.gain.setValueAtTime(1.0, ctx.currentTime);
    this.foleyBus.gain.setValueAtTime(this.volumes.s2FoleyMaster, ctx.currentTime);

    this.musicBus.connect(this.masterLowPass);
    this.sfxAmbientBus.connect(this.masterLowPass);
    this.sfxSyncBus.connect(this.masterLowPass);
    this.masterLowPass.connect(this.masterGain);
    this.foleyBus.connect(this.masterGain);
    this.masterGain.connect(ctx.destination);

    // Conecta cada faixa individual ao seu GainNode + filtro cirúrgico opcional -> bus
    for (const track of this.tracks.values()) {
      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(0, ctx.currentTime);
      track.gainNode = gainNode;

      const targetBus =
        track.spec.bus === 'music'
          ? this.musicBus
          : track.spec.bus === 'ambient'
            ? this.sfxAmbientBus
            : this.sfxSyncBus;

      // Ventos do prólogo recebem passa-baixa dinâmico contínuo para suavizar loops
      if (track.name === 'mountain-wind' || track.name === 'smooth-wind') {
        const windLp = ctx.createBiquadFilter();
        windLp.type = 'lowpass';
        windLp.frequency.setValueAtTime(1650, ctx.currentTime);
        windLp.Q.setValueAtTime(0.65, ctx.currentTime);
        this.windLowPassFilters[track.name] = windLp;

        if (track.spec.eqType && track.spec.eqHz) {
          const eq = ctx.createBiquadFilter();
          eq.type = track.spec.eqType;
          eq.frequency.setValueAtTime(
            track.name === 'smooth-wind' ? this.eq.smoothWindHighpassHz : track.spec.eqHz,
            ctx.currentTime
          );
          eq.Q.setValueAtTime(0.707, ctx.currentTime);
          track.eqNode = eq;
          gainNode.connect(eq);
          eq.connect(windLp);
        } else {
          gainNode.connect(windLp);
        }
        windLp.connect(targetBus);
      } else if (track.spec.eqType && track.spec.eqHz) {
        const eqHz =
          track.name === 'smooth-wind'
            ? this.eq.smoothWindHighpassHz
            : track.name === 'burning'
              ? this.eq.burningLowpassHz
              : track.spec.eqHz;
        const eq = ctx.createBiquadFilter();
        eq.type = track.spec.eqType;
        eq.frequency.setValueAtTime(eqHz, ctx.currentTime);
        eq.Q.setValueAtTime(0.707, ctx.currentTime);
        track.eqNode = eq;
        gainNode.connect(eq);
        eq.connect(targetBus);
      } else {
        gainNode.connect(targetBus);
      }

      if (track.rawBuffer && !track.buffer) {
        this.decodeTrackIfReady(track);
      }
    }
  }

  /**
   * Desbloqueia o AudioContext no primeiro gesto do usuário.
   * @returns {Promise<boolean>}
   */
  async unlock() {
    if (this.disposed) return false;
    this.ensureContextAndGraph();
    if (!this.ctx) return false;

    try {
      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }
    } catch (_err) {
      return false;
    }

    const wasUnlocked = this.isUnlocked;
    this.isUnlocked = true;

    window.removeEventListener('pointerdown', this.boundUnlockHandler);
    window.removeEventListener('keydown', this.boundUnlockHandler);
    window.removeEventListener('touchstart', this.boundUnlockHandler);

    // Garante decodificação de qualquer buffer já baixado
    await Promise.all(Array.from(this.tracks.values()).map((t) => this.decodeTrackIfReady(t)));

    if (!wasUnlocked && this.masterGain) {
      const targetMaster = this.isMuted ? 0 : this.submersionGain;
      this.masterGain.gain.setValueAtTime(0, this.ctx.currentTime);
      this.rampGain(this.masterGain, targetMaster, this.fades.mute);
    }

    this.applyDesiredMix();
    this.emitStateChange();
    return true;
  }

  /**
   * Alterna Audio ON/OFF com fade suave de 300ms.
   * @returns {Promise<boolean>} estado final muted (true = silenciado)
   */
  async toggleMute() {
    if (!this.isUnlocked) {
      this.isMuted = false;
      await this.unlock();
      return this.isMuted;
    }
    this.setMuted(!this.isMuted);
    return this.isMuted;
  }

  /**
   * Define mudo explícito com rampa suave de 300ms no masterGain.
   * @param {boolean} muted
   */
  setMuted(muted) {
    this.isMuted = Boolean(muted);
    if (this.ctx && this.masterGain) {
      if (!this.isMuted && this.ctx.state === 'suspended' && !document.hidden) {
        this.ctx.resume().catch(() => {});
      }
      const target = this.isMuted ? 0 : this.submersionGain;
      this.rampGain(this.masterGain, target, this.fades.mute);
      if (this.isMuted) {
        this.stopBreath();
      }
    }
    this.emitStateChange();
  }

  onVisibilityChange() {
    if (this.disposed || !this.ctx || !this.masterGain) return;

    if (document.hidden) {
      if (this.visibilityResumeTimer !== null) {
        clearTimeout(this.visibilityResumeTimer);
        this.visibilityResumeTimer = null;
      }
      this.rampGain(this.masterGain, 0, this.fades.visibilityOut);
      this.visibilitySuspendTimer = window.setTimeout(() => {
        this.visibilitySuspendTimer = null;
        if (document.hidden && this.ctx && this.ctx.state === 'running') {
          this.hiddenSuspended = true;
          this.ctx.suspend().catch(() => {});
        }
      }, this.fades.visibilityOut * 1000 + 30);
    } else {
      if (this.visibilitySuspendTimer !== null) {
        clearTimeout(this.visibilitySuspendTimer);
        this.visibilitySuspendTimer = null;
      }
      if (this.isUnlocked && !this.isMuted) {
        const resumeAndFadeIn = () => {
          if (this.disposed || !this.ctx || !this.masterGain || document.hidden || this.isMuted) return;
          this.hiddenSuspended = false;
          this.rampGain(this.masterGain, this.submersionGain, this.fades.visibilityIn);
        };
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().then(resumeAndFadeIn).catch(() => {});
        } else {
          resumeAndFadeIn();
        }
      }
    }
  }

  /**
   * Helper obrigatório de rampa de ganho (cancela agendamentos anteriores,
   * crava o valor atual real para impedir saltos no scroll rápido reverso e rampa linearmente).
   * @param {GainNode | null} gainNode
   * @param {number} targetGain
   * @param {number} durationSec
   */
  rampGain(gainNode, targetGain, durationSec) {
    if (!this.ctx || !gainNode) return;
    const now = this.ctx.currentTime;
    const param = gainNode.gain;
    const currentVal = Number.isFinite(param.value) ? param.value : 0;
    const clampedTarget = clamp(Number(targetGain) || 0, 0, 2.5);

    param.cancelScheduledValues(now);
    param.setValueAtTime(currentVal, now);
    if (durationSec <= 0.001) {
      param.setValueAtTime(clampedTarget, now);
    } else {
      param.linearRampToValueAtTime(clampedTarget, now + durationSec);
    }
  }

  /**
   * Helper centralizado para rampas de frequência (exponencial segura >= 20 Hz).
   * @param {BiquadFilterNode | null} filterNode
   * @param {number} targetHz
   * @param {number} durationSec
   */
  rampFrequency(filterNode, targetHz, durationSec) {
    if (!this.ctx || !filterNode) return;
    const now = this.ctx.currentTime;
    const param = filterNode.frequency;
    const safeCurrent = Math.max(20, Number.isFinite(param.value) ? param.value : 20000);
    const safeTarget = clamp(Number(targetHz) || 20000, 20, 22050);

    param.cancelScheduledValues(now);
    param.setValueAtTime(safeCurrent, now);
    if (durationSec <= 0.001) {
      param.setValueAtTime(safeTarget, now);
    } else {
      param.exponentialRampToValueAtTime(safeTarget, now + durationSec);
    }
  }

  /**
   * @param {any} track
   * @param {number} targetGain
   * @param {number} fadeInSec
   */
  startLoopTrackSource(track, targetGain, fadeInSec) {
    if (!this.ctx || !track.buffer || !track.gainNode || !this.isUnlocked || this.disposed) return;

    if (track.stopTimer !== null) {
      clearTimeout(track.stopTimer);
      track.stopTimer = null;
    }

    if (!track.source) {
      const src = this.ctx.createBufferSource();
      src.buffer = track.buffer;
      src.loop = true;
      const initialRate = track.spec.bus === 'ambient' ? this.currentAmbientRate : 1.0;
      src.playbackRate.setValueAtTime(initialRate, this.ctx.currentTime);
      src.connect(track.gainNode);
      track.gainNode.gain.setValueAtTime(0, this.ctx.currentTime);
      src.start(this.ctx.currentTime);
      src.onended = () => {
        if (track.source === src) {
          try {
            src.disconnect();
          } catch (_err) {}
          track.source = null;
        }
      };
      track.source = src;
    }

    this.rampGain(track.gainNode, targetGain, fadeInSec);
  }

  /**
   * @param {string} name
   * @param {number} targetGain
   * @param {number} [fadeInSec]
   * @param {number} [fadeOutSec]
   */
  setLoopTrackTarget(name, targetGain, fadeInSec, fadeOutSec) {
    const track = this.tracks.get(name);
    if (!track) return;

    const nextGain = clamp(targetGain, 0, 2.5);
    const inSec = fadeInSec ?? track.spec.defaultFadeIn;
    const outSec = fadeOutSec ?? track.spec.defaultFadeOut;

    const changed = Math.abs(track.desiredGain - nextGain) > 0.0005;
    track.desiredGain = nextGain;
    track.fadeInSec = inSec;
    track.fadeOutSec = outSec;

    if (!this.ctx || !this.isUnlocked || !track.gainNode) return;

    if (nextGain > 0) {
      if (track.stopTimer !== null) {
        clearTimeout(track.stopTimer);
        track.stopTimer = null;
      }
      if (!track.source && track.buffer) {
        this.startLoopTrackSource(track, nextGain, inSec);
      } else if (changed && track.source) {
        this.rampGain(track.gainNode, nextGain, inSec);
      }
    } else if (track.source) {
      if (changed || track.stopTimer === null) {
        this.rampGain(track.gainNode, 0, outSec);
        if (track.stopTimer !== null) {
          clearTimeout(track.stopTimer);
        }
        const capturedSrc = track.source;
        track.stopTimer = window.setTimeout(() => {
          track.stopTimer = null;
          if (track.desiredGain > 0) return;
          try {
            capturedSrc.stop();
          } catch (_err) {}
          try {
            capturedSrc.disconnect();
          } catch (_err) {}
          if (track.source === capturedSrc) {
            track.source = null;
          }
        }, outSec * 1000 + 50);
      }
    }
  }

  applyDesiredMix() {
    if (!this.ctx || !this.isUnlocked) return;
    for (const track of this.tracks.values()) {
      if (!track.spec.loop) continue;
      if (track.desiredGain > 0 && track.buffer && !track.source) {
        this.startLoopTrackSource(track, track.desiredGain, track.fadeInSec);
      }
    }
  }

  /**
   * Inicia um one-shot sincronizado no sfxSyncBus (sem alteração de playbackRate).
   * @param {string} trackName
   * @param {'activeBreathSource' | 'activeFlipSource' | 'activeVoiceSource'} activeField
   * @param {'breathStopTimer' | 'flipStopTimer' | 'voiceStopTimer'} timerField
   * @param {number} targetGain
   * @param {number} fadeInSec
   * @param {number} [offsetSec=0]
   * @param {(() => void) | null} [onNaturalEnd=null]
   * @returns {boolean}
   */
  _startSyncOneShot(
    trackName,
    activeField,
    timerField,
    targetGain,
    fadeInSec,
    offsetSec = 0,
    onNaturalEnd = null
  ) {
    if (this.disposed) return false;
    const track = this.tracks.get(trackName);
    if (!track || !track.buffer || !track.gainNode || !this.ctx || !this.isUnlocked || this.isMuted) {
      return false;
    }
    if (document.hidden || this.ctx.state !== 'running') return false;

    if (this[timerField] !== null) {
      clearTimeout(this[timerField]);
      this[timerField] = null;
    }

    const prevSrc = this[activeField];
    if (prevSrc) {
      this[activeField] = null;
      try {
        prevSrc.onended = null;
        prevSrc.stop();
      } catch (_err) {}
      try {
        prevSrc.disconnect();
      } catch (_err) {}
    }

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = track.buffer;
    src.loop = false;
    src.playbackRate.setValueAtTime(1.0, now);
    src.connect(track.gainNode);

    const safeOffset = clamp(Number(offsetSec) || 0, 0, Math.max(0, track.buffer.duration - 0.12));
    track.gainNode.gain.cancelScheduledValues(now);
    track.gainNode.gain.setValueAtTime(0, now);
    src.start(now, safeOffset);
    this.rampGain(track.gainNode, targetGain, fadeInSec);

    this[activeField] = src;
    src.onended = () => {
      try {
        src.disconnect();
      } catch (_err) {}
      if (this[activeField] === src) {
        this[activeField] = null;
        if (onNaturalEnd) onNaturalEnd();
      }
    };
    return true;
  }

  /**
   * Encerra um one-shot com fade-out obrigatório e só chama .stop() após o fade concluir.
   * @param {string} trackName
   * @param {'activeBreathSource' | 'activeFlipSource' | 'activeVoiceSource'} activeField
   * @param {'breathStopTimer' | 'flipStopTimer' | 'voiceStopTimer'} timerField
   * @param {number} fadeOutSec
   * @param {((src: AudioBufferSourceNode) => boolean) | null} [shouldAbortStop=null]
   */
  _stopSyncOneShot(trackName, activeField, timerField, fadeOutSec, shouldAbortStop = null) {
    const track = this.tracks.get(trackName);
    const activeSrc = this[activeField];
    if (!track || !track.gainNode || !this.ctx || !activeSrc) return;

    this.rampGain(track.gainNode, 0, fadeOutSec);

    if (this[timerField] !== null) {
      clearTimeout(this[timerField]);
    }

    this[timerField] = window.setTimeout(() => {
      this[timerField] = null;
      if (shouldAbortStop && shouldAbortStop(activeSrc)) {
        return;
      }
      try {
        activeSrc.onended = null;
        activeSrc.stop();
      } catch (_err) {}
      try {
        activeSrc.disconnect();
      } catch (_err) {}
      if (this[activeField] === activeSrc) {
        this[activeField] = null;
      }
    }, fadeOutSec * 1000 + 45);
  }

  /**
   * @param {number} baseGain
   */
  getEffectiveMelancholicGain(baseGain) {
    if (baseGain <= 0) return 0;
    return this.voiceDuckActive ? baseGain * this.voiceDuckGain : baseGain;
  }

  /**
   * Aplica/remove ducking suave em melancholic.mp3 (300ms entrada / 500ms retorno).
   * @param {boolean} active
   */
  setVoiceDuck(active) {
    const next = Boolean(active);
    if (next === this.voiceDuckActive) return;
    this.voiceDuckActive = next;

    if (this.melancholicBaseGain > 0) {
      const rampSec = next ? this.fades.voiceDuckIn : this.fades.voiceDuckOut;
      this.setLoopTrackTarget(
        'melancholic',
        this.getEffectiveMelancholicGain(this.melancholicBaseGain),
        rampSec,
        rampSec
      );
    }
  }

  /**
   * Dispara `deep-breath.mp3` sincronizado como one-shot apenas quando Shot-5 está ativo.
   * Nunca entra em loop nem tem playbackRate alterado.
   * @param {number} [offsetSec=0]
   */
  triggerBreath(offsetSec = 0) {
    if (!this.shot5Active) return;
    if (
      this._startSyncOneShot(
        'deep-breath',
        'activeBreathSource',
        'breathStopTimer',
        this.volumes.deepBreath,
        this.fades.breathIn,
        offsetSec
      )
    ) {
      this.breathTriggerCount += 1;
    }
  }

  /**
   * Encerra a respiração com fade-out obrigatório (400ms) e só chama .stop() após o fade concluir.
   */
  stopBreath() {
    this._stopSyncOneShot(
      'deep-breath',
      'activeBreathSource',
      'breathStopTimer',
      this.fades.breathOut,
      (src) => this.shot5Active && this.activeBreathSource === src
    );
  }

  /**
   * Dispara SFX seco de folha/página virando no início do balão (playbackRate fixo 1.0).
   */
  playFlipPage() {
    if (
      this._startSyncOneShot(
        'flip-page',
        'activeFlipSource',
        'flipStopTimer',
        this.volumes.flipPage,
        this.fades.flipIn,
        0
      )
    ) {
      this.flipPlayCount += 1;
    }
  }

  /**
   * Dispara a fala tratada `i-have-no-enemies.mp3` com ducking em `melancholic.mp3`
   * e restauração suave de 500ms ao término da voz + cauda do eco.
   */
  playShot6Voice() {
    if (
      this._startSyncOneShot(
        'i-have-no-enemies',
        'activeVoiceSource',
        'voiceStopTimer',
        this.volumes.voiceEnemies,
        this.fades.voiceIn,
        0,
        () => this.setVoiceDuck(false)
      )
    ) {
      this.voicePlayCount += 1;
      this.setVoiceDuck(true);
    }
  }

  /**
   * Encerra fala e SFX do Shot 6 no scroll reverso com fade-out de 300ms e restaura `melancholic`.
   */
  stopShot6Dialogue() {
    this.setVoiceDuck(false);
    this._stopSyncOneShot('i-have-no-enemies', 'activeVoiceSource', 'voiceStopTimer', this.fades.voiceAbortOut);
    this._stopSyncOneShot('flip-page', 'activeFlipSource', 'flipStopTimer', this.fades.flipOut);
  }

  /**
   * Garante buffer de ruído rosa/branco procedural para sintetizar Foley Web Audio sem arquivos MP3 extras.
   * @returns {AudioBuffer | null}
   */
  ensureFoleyNoiseBuffer() {
    if (!this.ctx) return null;
    if (this.foleyNoiseBuffer) return this.foleyNoiseBuffer;

    const length = Math.floor(this.ctx.sampleRate * 2.0);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.042;
      b2 = 0.95 * b2 + white * 0.068;
      data[i] = clamp((b0 + b1 + b2 + white * 0.25) * 0.55, -1, 1);
    }
    this.foleyNoiseBuffer = buffer;
    return buffer;
  }

  ensureDaggerFoleyNodes() {
    if (!this.ctx || !this.foleyBus || this.daggerFoleySource) return;
    const noiseBuf = this.ensureFoleyNoiseBuffer();
    if (!noiseBuf) return;

    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.Q.setValueAtTime(4.5, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0, now);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.foleyBus);
    src.start(now);

    this.daggerFoleySource = src;
    this.daggerFoleyFilter = filter;
    this.daggerFoleyGain = gain;
  }

  /**
   * Modula ruído metálico filtrado (bandpass 2.4–4.2 kHz, ganho máx <= 0.04) pela velocidade angular da Adaga 3D.
   * @param {number} angularSpeed
   */
  updateDaggerDragFoley(angularSpeed) {
    if (this.disposed || !this.ctx || !this.foleyBus || !this.isUnlocked) return;
    if (this.isMuted || this.ctx.state !== 'running') {
      if (this.daggerFoleyGain) {
        this.daggerFoleyGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.04);
      }
      return;
    }

    const norm = clamp01(angularSpeed / 0.22);
    if (norm > 0.02 && !this.daggerFoleySource) {
      this.ensureDaggerFoleyNodes();
    }
    if (!this.daggerFoleyGain || !this.daggerFoleyFilter) return;

    const now = this.ctx.currentTime;
    const maxGain = this.volumes.s2DaggerDrag;
    const targetGain = norm > 0.015 ? Math.min(maxGain, norm * maxGain) : 0.0;
    const targetFreq = 2400 + norm * 1800;
    this.daggerFoleyFilter.frequency.setTargetAtTime(targetFreq, now, 0.04);
    this.daggerFoleyGain.gain.setTargetAtTime(targetGain, now, 0.045);
  }

  /**
   * Tick mecânico ultra-seco de 22 ms estilo anel óptico/obturador ao passar em botões, nav e portais.
   */
  playOpticalHoverTick() {
    this.foleyStats.hoverTicks += 1;
    if (this.disposed || !this.ctx || !this.foleyBus || !this.isUnlocked || this.isMuted) return;
    if (this.ctx.state !== 'running') return;

    const nowMs = performance.now();
    if (nowMs - this.lastHoverTickMs < 45) return;
    this.lastHoverTickMs = nowMs;

    const noiseBuf = this.ensureFoleyNoiseBuffer();
    const now = this.ctx.currentTime;

    const tickVol = this.volumes.s2HoverTick;

    if (noiseBuf) {
      const src = this.ctx.createBufferSource();
      src.buffer = noiseBuf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200, now);
      bp.Q.setValueAtTime(2.8, now);
      const env = this.ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(tickVol, now + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.024);

      src.connect(bp);
      bp.connect(env);
      env.connect(this.foleyBus);
      src.start(now, Math.random() * 0.6, 0.03);
      src.onended = () => {
        try {
          src.disconnect();
          bp.disconnect();
          env.disconnect();
        } catch (_err) {}
      };
    }

    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1800, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.018);

    const oscGain = this.ctx.createGain();
    oscGain.gain.setValueAtTime(0.0001, now);
    oscGain.gain.linearRampToValueAtTime(tickVol * 0.5, now + 0.0015);
    oscGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.021);

    osc.connect(oscGain);
    oscGain.connect(this.foleyBus);
    osc.start(now);
    osc.stop(now + 0.023);
    osc.onended = () => {
      try {
        osc.disconnect();
        oscGain.disconnect();
      } catch (_err) {}
    };
  }

  /**
   * Sub-bass curto e aveludado (60 -> 38 Hz em 220 ms) ao travar estação + Blood Ink atrás do título.
   * @param {number | string} stationId
   */
  playStationImpact(stationId) {
    if (this.lastImpactStationId === stationId) return;
    const nowMs = performance.now();
    if (nowMs - this.lastStationImpactMs < 450) return;

    this.lastImpactStationId = stationId;
    this.lastStationImpactMs = nowMs;
    this.foleyStats.stationImpacts += 1;

    if (this.disposed || !this.ctx || !this.foleyBus || !this.isUnlocked || this.isMuted) return;
    if (this.ctx.state !== 'running') return;

    const impactVol = this.volumes.s2StationImpact;
    const now = this.ctx.currentTime;
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(60, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.22);

    const subGain = this.ctx.createGain();
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.linearRampToValueAtTime(impactVol, now + 0.012);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.225);

    sub.connect(subGain);
    subGain.connect(this.foleyBus);
    sub.start(now);
    sub.stop(now + 0.235);
    sub.onended = () => {
      try {
        sub.disconnect();
        subGain.disconnect();
      } catch (_err) {}
    };

    const body = this.ctx.createOscillator();
    body.type = 'triangle';
    body.frequency.setValueAtTime(120, now);
    body.frequency.exponentialRampToValueAtTime(65, now + 0.16);

    const bodyLp = this.ctx.createBiquadFilter();
    bodyLp.type = 'lowpass';
    bodyLp.frequency.setValueAtTime(180, now);

    const bodyGain = this.ctx.createGain();
    bodyGain.gain.setValueAtTime(0.0001, now);
    bodyGain.gain.linearRampToValueAtTime(impactVol * 0.24, now + 0.01);
    bodyGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    body.connect(bodyLp);
    bodyLp.connect(bodyGain);
    bodyGain.connect(this.foleyBus);
    body.start(now);
    body.stop(now + 0.19);
    body.onended = () => {
      try {
        body.disconnect();
        bodyLp.disconnect();
        bodyGain.disconnect();
      } catch (_err) {}
    };
  }

  /**
   * Salto suave pelo botão SKIP PROLOGUE -> Etapa 2 sem cortes bruscos de áudio.
   */
  transitionToStage2() {
    if (this.disposed) return;
    this.stopShot6Dialogue();
    this.stopBreath();
    this.lastImpactStationId = null;

    if (this.ctx && this.masterLowPass && !this.isMuted && this.isUnlocked) {
      const now = this.ctx.currentTime;
      this.masterLowPass.frequency.cancelScheduledValues(now);
      this.masterLowPass.frequency.setValueAtTime(360, now);
      this.lowPassHz = this.eq.masterLowpassOpenHz;
      this.rampFrequency(this.masterLowPass, this.eq.masterLowpassOpenHz, 0.9);
    }

    this.updateTimelineState({
      region: 'stage2',
      stage2Progress: 1.0,
      footerProgress: 0.0,
    });
  }

  /**
   * Atualiza velocidade do scroll -> mapeada APENAS aos SFX ambientais [min .. max].
   * Nunca afeta músicas nem deep-breath / flip-page / voz.
   * @param {number} velocity
   */
  updateScrollVelocity(velocity) {
    const speed = Math.abs(Number(velocity) || 0);
    if (speed > 4) {
      this.lastVelocityTime = performance.now();
    }
    const normalized = clamp01(speed / 2200);
    this.targetAmbientRate = clamp(
      this.minAmbientRate + normalized * (this.maxAmbientRate - this.minAmbientRate),
      this.minAmbientRate,
      this.maxAmbientRate
    );
  }

  /**
   * Suavização exponencial contínua por frame do playbackRate dos ambientes.
   * @param {number} dt
   */
  tick(dt) {
    if (this.disposed) return;
    const safeDt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    const nowMs = performance.now();

    if (nowMs - this.lastVelocityTime > 120) {
      this.targetAmbientRate = this.minAmbientRate;
    }

    const rate = this.targetAmbientRate > this.currentAmbientRate ? 8.0 : 3.2;
    const alpha = 1 - Math.exp(-rate * safeDt);
    this.currentAmbientRate = clamp(
      this.currentAmbientRate + (this.targetAmbientRate - this.currentAmbientRate) * alpha,
      this.minAmbientRate,
      this.maxAmbientRate
    );

    if (!this.ctx || !this.isUnlocked) return;
    const audioNow = this.ctx.currentTime;
    this.windModElapsed += safeDt;

    for (let i = 0; i < AMBIENT_TRACK_NAMES.length; i++) {
      const trackName = AMBIENT_TRACK_NAMES[i];
      const track = this.tracks.get(trackName);
      if (track && track.source) {
        const param = track.source.playbackRate;
        if (Math.abs(param.value - this.currentAmbientRate) > 0.003) {
          param.setTargetAtTime(this.currentAmbientRate, audioNow, 0.04);
        }
      }
      const lp = this.windLowPassFilters[trackName];
      if (lp && track && track.desiredGain > 0.002) {
        // Duas senoides de períodos primos lentos (7.3s e 11.9s) transformam o vento em leito orgânico contínuo
        const mod =
          0.5 +
          0.32 * Math.sin((this.windModElapsed * Math.PI * 2) / 7.3 + (i === 1 ? 1.4 : 0)) +
          0.18 * Math.sin((this.windModElapsed * Math.PI * 2) / 11.9);
        const targetHz = 950 + clamp01(mod) * 1400;
        lp.frequency.setTargetAtTime(targetHz, audioNow, 0.12);
      }
    }
  }

  /**
   * Atualiza estado cinematográfico completo a partir do ScrollDirector.
   * Garante comportamento simétrico no scroll para frente e reverso.
   * @param {{
   *   region: 'act1' | 'trans-cloudDive' | 'act2' | 'trans-flameWipe' | 'act3-shot5' | 'trans-heatShrink' | 'shot6' | 'ink' | 'stage2',
   *   transitionProgress?: number,
   *   burningActive?: boolean,
   *   shot5Active?: boolean,
   *   inkProgress?: number,
   *   stage2Progress?: number,
   * }} state
   */
  updateTimelineState(state) {
    if (this.disposed) return;

    const region = state.region || 'act1';
    const transitionProgress = clamp01(state.transitionProgress ?? 0);
    const burningActive = Boolean(state.burningActive);
    const shot5Active = Boolean(state.shot5Active);
    const inkProgress = clamp01(state.inkProgress ?? 0);
    const stage2Progress = clamp01(state.stage2Progress ?? 0);
    const footerProgress = clamp01(state.footerProgress ?? 0);

    this.region = region;
    this.timelineState = {
      region,
      transitionProgress,
      burningActive,
      shot5Active,
      inkProgress,
      stage2Progress,
      footerProgress,
    };

    // 1. Música (nordic-atmosphere <-> melancholic com crossfade de 1.2s)
    let nordicTarget = 0;
    let melancholicTarget = 0;

    if (
      region === 'act1' ||
      region === 'trans-cloudDive' ||
      region === 'act2' ||
      region === 'trans-flameWipe' ||
      region === 'trans-darkWipe' ||
      region === 'act3-shot5' ||
      region === 'trans-heatShrink'
    ) {
      nordicTarget = this.volumes.nordicAtmosphere;
      melancholicTarget = 0;
    } else if (region === 'shot6') {
      nordicTarget = 0;
      melancholicTarget = this.volumes.melancholic;
    } else if (region === 'ink') {
      nordicTarget = 0;
      melancholicTarget = inkProgress >= 0.7 ? 0 : this.volumes.melancholic;
    } else if (region === 'stage2') {
      melancholicTarget = 0;
      nordicTarget =
        this.stage2MusicEnabled && stage2Progress > 0.1 ? this.volumes.nordicStage2 : 0;
    }

    this.melancholicBaseGain = melancholicTarget;
    const effectiveMelancholic = this.getEffectiveMelancholicGain(melancholicTarget);

    this.setLoopTrackTarget(
      'nordic-atmosphere',
      nordicTarget,
      this.fades.musicCrossfade,
      this.fades.musicCrossfade
    );
    this.setLoopTrackTarget(
      'melancholic',
      effectiveMelancholic,
      this.fades.musicCrossfade,
      this.fades.musicCrossfade
    );

    // 2. SFX Ambientais (corte suave na borda para nunca vazar durante as transições)
    let mountainTarget = 0;
    let smoothTarget = 0;
    let burningTarget = 0;
    let grassTarget = 0;

    if (region === 'act1') {
      mountainTarget = this.volumes.mountainWind;
    } else if (region === 'act2') {
      smoothTarget = this.volumes.smoothWind;
      burningTarget = burningActive ? this.volumes.burning : 0;
    } else if (region === 'act3-shot5') {
      grassTarget = this.volumes.dryGrassRustling;
    } else if (region === 'stage2') {
      // Ao alcançar o footer, recua o ambiente em ~20% com rampa suave (sensação de respiro final sem mutar)
      grassTarget =
        stage2Progress > 0.06
          ? this.volumes.dryGrassRustling * (1 - 0.2 * footerProgress)
          : 0;
    }

    this.setLoopTrackTarget('mountain-wind', mountainTarget, this.fades.ambientIn, this.fades.ambientOut);
    this.setLoopTrackTarget('smooth-wind', smoothTarget, this.fades.ambientIn, this.fades.ambientOut);
    this.setLoopTrackTarget('burning', burningTarget, this.fades.burningIn, this.fades.burningOut);
    this.setLoopTrackTarget(
      'dry-grass-rustling',
      grassTarget,
      this.fades.ambientIn,
      this.fades.ambientOut
    );

    // 3. Ducking + lifecycle da respiração no Shot 5
    if (shot5Active !== this.shot5Active) {
      this.shot5Active = shot5Active;
      this.duckGain = shot5Active ? this.shot5DuckGain : 1.0;

      if (this.ctx && this.musicBus && this.sfxAmbientBus) {
        this.rampGain(this.musicBus, this.duckGain, this.fades.duckRamp);
        this.rampGain(this.sfxAmbientBus, this.duckGain, this.fades.duckRamp);
      }

      if (shot5Active) {
        if (this.breathStopTimer !== null) {
          clearTimeout(this.breathStopTimer);
          this.breathStopTimer = null;
        }
      } else {
        this.stopBreath();
      }
    }

    // 4. Master Low-Pass Dive (CloudDive / FlameWipe) + Submersão Ink VFX -> Retorno Etapa 2
    let targetLowPassHz = this.eq.masterLowpassOpenHz;
    let targetSubmersionGain = 1.0;
    const inkMinGain = this.inkMinMasterGain;

    if (region === 'trans-cloudDive' || region === 'trans-flameWipe' || region === 'trans-darkWipe') {
      const dive = Math.sin(transitionProgress * Math.PI);
      targetLowPassHz =
        this.eq.masterLowpassOpenHz *
        Math.pow(this.eq.transitionDiveMinHz / this.eq.masterLowpassOpenHz, dive);
      targetSubmersionGain = 1.0;
    } else if (region === 'ink') {
      targetLowPassHz =
        this.eq.masterLowpassOpenHz *
        Math.pow(this.eq.inkDiveMinHz / this.eq.masterLowpassOpenHz, inkProgress);
      targetSubmersionGain = 1.0 - (1.0 - inkMinGain) * inkProgress;
    } else if (region === 'stage2') {
      targetLowPassHz =
        this.eq.inkDiveMinHz *
        Math.pow(this.eq.masterLowpassOpenHz / this.eq.inkDiveMinHz, stage2Progress);
      targetSubmersionGain = inkMinGain + (1.0 - inkMinGain) * stage2Progress;
    }

    const lowPassChanged = Math.abs(targetLowPassHz - this.lowPassHz) > 0.5;
    const submersionChanged = Math.abs(targetSubmersionGain - this.submersionGain) > 0.002;
    const inOpeningSweep = performance.now() < this.openingSweepUntil && region === 'act1';

    if (!inOpeningSweep) {
      this.lowPassHz = targetLowPassHz;
      if (this.ctx && this.masterLowPass && lowPassChanged) {
        this.rampFrequency(this.masterLowPass, targetLowPassHz, this.fades.filterRamp);
      }
    }
    this.submersionGain = targetSubmersionGain;

    if (this.ctx && this.masterGain && submersionChanged && !this.isMuted && !document.hidden) {
      this.rampGain(this.masterGain, targetSubmersionGain, this.fades.filterRamp);
    }
  }

  /**
   * Snapshot completo para inspeção/validação em runtime.
   */
  getDebugState() {
    /** @type {Record<string, { desiredGain: number, playing: boolean, playbackRate: number }>} */
    const tracks = {};
    let activeLoopSources = 0;

    for (const [name, t] of this.tracks.entries()) {
      const src =
        name === 'deep-breath'
          ? this.activeBreathSource
          : name === 'flip-page'
            ? this.activeFlipSource
            : name === 'i-have-no-enemies'
              ? this.activeVoiceSource
              : t.source;
      const playing = Boolean(src);
      if (playing && t.spec.loop) activeLoopSources += 1;
      tracks[name] = {
        desiredGain: Number(t.desiredGain.toFixed(3)),
        playing,
        playbackRate: src ? Number(src.playbackRate.value.toFixed(3)) : 1.0,
      };
    }

    return {
      unlocked: this.isUnlocked,
      muted: this.isMuted,
      ctxState: this.ctx ? this.ctx.state : 'uncreated',
      region: this.region,
      lowPassHz: Number(this.lowPassHz.toFixed(1)),
      submersionGain: Number(this.submersionGain.toFixed(3)),
      duckGain: Number(this.duckGain.toFixed(3)),
      voiceDuckActive: this.voiceDuckActive,
      shot5Active: this.shot5Active,
      breathTriggerCount: this.breathTriggerCount,
      flipPlayCount: this.flipPlayCount,
      voicePlayCount: this.voicePlayCount,
      ambientPlaybackRate: Number(this.currentAmbientRate.toFixed(3)),
      stage2MusicEnabled: this.stage2MusicEnabled,
      activeLoopSources,
      foleyStats: { ...this.foleyStats, lastImpactStationId: this.lastImpactStationId },
      tracks,
    };
  }

  /**
   * Limpeza completa para HMR / teardown sem vazamentos de AudioNode ou listeners.
   */
  dispose() {
    if (this.disposed) return;
    this.disposed = true;

    window.removeEventListener('pointerdown', this.boundUnlockHandler);
    window.removeEventListener('keydown', this.boundUnlockHandler);
    window.removeEventListener('touchstart', this.boundUnlockHandler);
    document.removeEventListener('visibilitychange', this.boundVisibilityHandler);

    if (this.visibilitySuspendTimer !== null) {
      clearTimeout(this.visibilitySuspendTimer);
      this.visibilitySuspendTimer = null;
    }
    if (this.visibilityResumeTimer !== null) {
      clearTimeout(this.visibilityResumeTimer);
      this.visibilityResumeTimer = null;
    }
    if (this.breathStopTimer !== null) {
      clearTimeout(this.breathStopTimer);
      this.breathStopTimer = null;
    }
    if (this.flipStopTimer !== null) {
      clearTimeout(this.flipStopTimer);
      this.flipStopTimer = null;
    }
    if (this.voiceStopTimer !== null) {
      clearTimeout(this.voiceStopTimer);
      this.voiceStopTimer = null;
    }

    [
      ['activeBreathSource', this.activeBreathSource],
      ['activeFlipSource', this.activeFlipSource],
      ['activeVoiceSource', this.activeVoiceSource],
    ].forEach(([field, oneShot]) => {
      if (oneShot) {
        try {
          oneShot.onended = null;
          oneShot.stop();
        } catch (_err) {}
        try {
          oneShot.disconnect();
        } catch (_err) {}
        this[field] = null;
      }
    });
    this.voiceDuckActive = false;

    for (const track of this.tracks.values()) {
      if (track.stopTimer !== null) {
        clearTimeout(track.stopTimer);
        track.stopTimer = null;
      }
      if (track.source) {
        try {
          track.source.onended = null;
          track.source.stop();
        } catch (_err) {}
        try {
          track.source.disconnect();
        } catch (_err) {}
        track.source = null;
      }
      if (track.gainNode) {
        try {
          track.gainNode.disconnect();
        } catch (_err) {}
        track.gainNode = null;
      }
      if (track.eqNode) {
        try {
          track.eqNode.disconnect();
        } catch (_err) {}
        track.eqNode = null;
      }
      track.rawBuffer = null;
      track.buffer = null;
    }

    if (this.daggerFoleySource) {
      try {
        this.daggerFoleySource.stop();
      } catch (_err) {}
      try {
        this.daggerFoleySource.disconnect();
      } catch (_err) {}
      this.daggerFoleySource = null;
    }
    [this.daggerFoleyFilter, this.daggerFoleyGain].forEach((node) => {
      if (node) {
        try {
          node.disconnect();
        } catch (_err) {}
      }
    });
    this.daggerFoleyFilter = null;
    this.daggerFoleyGain = null;
    this.foleyNoiseBuffer = null;

    Object.keys(this.windLowPassFilters).forEach((k) => {
      const f = this.windLowPassFilters[k];
      if (f) {
        try {
          f.disconnect();
        } catch (_err) {}
        this.windLowPassFilters[k] = null;
      }
    });

    [
      this.musicBus,
      this.sfxAmbientBus,
      this.sfxSyncBus,
      this.foleyBus,
      this.masterLowPass,
      this.masterGain,
    ].forEach((node) => {
      if (node) {
        try {
          node.disconnect();
        } catch (_err) {}
      }
    });

    this.musicBus = null;
    this.sfxAmbientBus = null;
    this.sfxSyncBus = null;
    this.foleyBus = null;
    this.masterLowPass = null;
    this.masterGain = null;

    if (this.ctx) {
      const ctxToClose = this.ctx;
      this.ctx = null;
      if (ctxToClose.state !== 'closed') {
        ctxToClose.close().catch(() => {});
      }
    }

    this.stateListeners.clear();
    if (singletonInstance === this) {
      singletonInstance = null;
    }
  }
}

/**
 * Acessor singleton para reutilização segura em runtime e HMR.
 * @param {Record<string, any>} [env]
 * @returns {AudioEngine}
 */
export function getAudioEngine(env = DEFAULT_ENV) {
  if (!singletonInstance || singletonInstance.disposed) {
    singletonInstance = new AudioEngine(env);
  }
  return singletonInstance;
}
