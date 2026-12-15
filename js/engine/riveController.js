/**
 * RiveController — @rive-app/canvas@2.59.0 com Pré-Rolamento Acelerado & Kinetic Time-Scaling
 * - Nunca chama pause() após o carregamento: todos os 8 .riv permanecem vivos
 *   em seus loops (WindLoop / WindAndHeavyBreath) e aceleram com o scroll (1.0 -> 2.5).
 * - Pré-rola 3.2s virtuais a 8x sob #cinema-curtain antes de exibir a página,
 *   eliminando 100% a watermark inicial "R I V E".
 */

import { DEFAULT_ENV } from '../config/envConfig.js?v=20261213-15';

const SHOT5_BREATH_PERIOD_SEC = 240 / 60; // LinearAnimation WindAndHeavyBreath: 240 frames @ 60fps

export class RiveController {
  constructor(env = DEFAULT_ENV) {
    this.env = env;
    this.entries = [];
    this.monitoredSources = [];
    this.activeSceneIds = new Set(['scene-act1']);
    this.timeScale = 1.0;
    this.isWarmingUp = true;
    this.warmupSpeed = 6.0;
    this.resizeObserver = null;
    this._resizeRaf = 0;
    this._pendingResize = new Set();
    this.shot5Entry = null;
    this.shot5BreathCallback = null;
    this._mountedStages = new WeakSet();
    this._remainingPromise = null;
    this.idleBehindPreloader = false;
  }

  setPreloaderIdle(idle) {
    this.idleBehindPreloader = Boolean(idle);
    this.syncPlaybackStates();
  }

  setShot5BreathCallback(fn) {
    this.shot5BreathCallback = typeof fn === 'function' ? fn : null;
  }

  getShot5BreathPhase() {
    if (!this.shot5Entry) return 0;
    return this.shot5Entry.animClockSec % SHOT5_BREATH_PERIOD_SEC;
  }

  async init(onProgress = null, { selector = '#scene-act1 [data-rive-src]' } = {}) {
    const stages = Array.from(document.querySelectorAll(selector)).filter(
      (s) => !this._mountedStages.has(s)
    );
    if (!stages.length) {
      this.isWarmingUp = false;
      onProgress?.(1);
      return;
    }

    const RiveLib = window.rive;
    if (!RiveLib || !RiveLib.Rive) {
      console.error('[RiveController] Runtime @rive-app/canvas não encontrado.');
      this.isWarmingUp = false;
      onProgress?.(1);
      return;
    }

    this.ensureResizeObserver();
    this.monitoredSources = stages.map((s) => s.dataset.riveSrc).filter(Boolean);
    let loadedCount = 0;
    const total = stages.length;

    await Promise.all(
      stages.map((stage) =>
        this.mountStage(stage, RiveLib).then(() => {
          loadedCount += 1;
          onProgress?.(Math.min(0.75, (loadedCount / total) * 0.75));
        })
      )
    );
    await this.warmupAllScenes();
    onProgress?.(0.92);

    // 2 ciclos extras de requestAnimationFrame pós-warmup garantindo Frame > 0 sem splash watermark
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );

    this.isWarmingUp = false;
    this.syncPlaybackStates();
    onProgress?.(1);
  }

  ensureResizeObserver() {
    if (this.resizeObserver) return;
    this.resizeObserver = new ResizeObserver((items) => {
      for (const item of items) {
        const entry = this.entries.find((e) => e.canvas === item.target);
        if (!entry || !entry.loaded || !entry.instance) continue;
        this._pendingResize.add(entry);
      }

      if (!this._resizeRaf && this._pendingResize.size > 0) {
        this._resizeRaf = requestAnimationFrame(() => {
          this._resizeRaf = 0;
          this._pendingResize.forEach((entry) => {
            if (!entry.loaded || !entry.instance) return;
            const dpr = window.devicePixelRatio || 1;
            const rect = entry.canvas.getBoundingClientRect();
            const targetW = Math.max(1, Math.round(rect.width * dpr));
            const targetH = Math.max(1, Math.round(rect.height * dpr));
            if (entry.canvas.width !== targetW || entry.canvas.height !== targetH) {
              entry.instance.resizeDrawingSurfaceToCanvas();
            }
          });
          this._pendingResize.clear();
        });
      }
    });
  }

  /**
   * Fase 2 (background pós-ENTER): monta e pré-rola os demais estágios (Atos II, III e Shot-6)
   * sequencialmente sem alternar cenas visíveis e sem watermark Rive.
   */
  async loadRemainingStages() {
    if (this._remainingPromise) return this._remainingPromise;
    const RiveLib = window.rive;
    if (!RiveLib || !RiveLib.Rive) return;

    const remaining = Array.from(document.querySelectorAll('[data-rive-src]')).filter(
      (s) => !this._mountedStages.has(s)
    );
    if (!remaining.length) return;

    this.ensureResizeObserver();
    this._remainingPromise = (async () => {
      const addedEntries = [];
      for (let i = 0; i < remaining.length; i++) {
        const stage = remaining[i];
        const entry = await this.mountStage(stage, RiveLib);
        if (entry) {
          addedEntries.push(entry);
          this.monitoredSources.push(stage.dataset.riveSrc);
        }
        await new Promise((r) => requestAnimationFrame(r));
      }

      if (addedEntries.length) {
        await new Promise((resolve) => {
          const start = performance.now();
          const check = () => {
            const allDone = addedEntries.every(
              (e) => !e.loaded || (e.warmedUp && e.virtualTime >= 3.6 && e.realPlayMs >= 2600)
            );
            if (allDone || performance.now() - start >= 2400) {
              resolve();
              return;
            }
            requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        });
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve))
        );
      }

      this.syncPlaybackStates();
    })();

    return this._remainingPromise;
  }

  resolveFit(RiveLib, fitKey) {
    switch ((fitKey || 'contain').toLowerCase()) {
      case 'cover':
        return RiveLib.Fit.Cover;
      case 'fill':
        return RiveLib.Fit.Fill;
      case 'fitwidth':
        return RiveLib.Fit.FitWidth;
      case 'fitheight':
        return RiveLib.Fit.FitHeight;
      default:
        return RiveLib.Fit.Contain;
    }
  }

  resolveAlignment(RiveLib, alignKey) {
    switch ((alignKey || 'bottomCenter').toLowerCase()) {
      case 'bottomright':
        return RiveLib.Alignment.BottomRight;
      case 'bottomleft':
        return RiveLib.Alignment.BottomLeft;
      case 'center':
        return RiveLib.Alignment.Center;
      default:
        return RiveLib.Alignment.BottomCenter;
    }
  }

  async warmupAllScenes() {
    // Pré-aquece apenas cenas com estágios carregados (zero toggle de Impact Panels)
    const sceneEls = Array.from(document.querySelectorAll('.scene'));
    const order = ['scene-act4', 'scene-act3', 'scene-act2', 'scene-act1'];

    for (let i = 0; i < order.length; i++) {
      const sceneId = order[i];
      const sceneEntries = this.entries.filter((e) => e.loaded && e.sceneId === sceneId);
      if (!sceneEntries.length) continue;
      sceneEls.forEach((el) => el.classList.toggle('is-active', el.id === sceneId));

      await new Promise((resolve) => {
        const start = performance.now();
        const check = () => {
          const allDone = sceneEntries.every((e) => e.virtualTime >= 3.6 && e.realPlayMs >= 2600);
          if (allDone || performance.now() - start >= 5500) {
            resolve();
            return;
          }
          requestAnimationFrame(check);
        };
        requestAnimationFrame(check);
      });
    }

    sceneEls.forEach((el) => el.classList.toggle('is-active', el.id === 'scene-act1'));
  }

  waitForWarmup(entry) {
    return new Promise((resolve) => {
      const start = performance.now();
      const check = () => {
        if ((entry.virtualTime >= 3.6 && entry.realPlayMs >= 2600) || performance.now() - start >= 6000) {
          requestAnimationFrame(() =>
            requestAnimationFrame(() => {
              entry.warmedUp = true;
              if (entry.stage) {
                entry.stage.dataset.riveReady = 'true';
              }
              resolve();
            })
          );
          return;
        }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
  }

  mountStage(stage, RiveLib) {
    if (this._mountedStages.has(stage)) {
      return Promise.resolve(null);
    }
    this._mountedStages.add(stage);
    stage.dataset.riveReady = 'false';

    return new Promise((resolve) => {
      const canvas = stage.querySelector('canvas');
      if (!canvas) {
        resolve(null);
        return;
      }

      const sceneEl = stage.closest('.scene');
      const sceneId = sceneEl ? sceneEl.id : '';
      const src = stage.dataset.riveSrc;
      const artboard = stage.dataset.riveArtboard || undefined;
      const stateMachine = stage.dataset.riveSm || undefined;
      const animations = stage.dataset.riveAnim || undefined;
      const fit = this.resolveFit(RiveLib, stage.dataset.riveFit);
      const alignment = this.resolveAlignment(RiveLib, stage.dataset.riveAlign);

      const isShot5Char = typeof src === 'string' && src.includes('character/shot-5.riv');

      const entry = {
        stage,
        canvas,
        sceneId,
        isShot5Char,
        instance: null,
        loaded: false,
        warmedUp: false,
        virtualTime: 0,
        animClockSec: 0,
        realPlayMs: 0,
      };
      if (isShot5Char) {
        this.shot5Entry = entry;
      }

      try {
        const riveInstance = new RiveLib.Rive({
          src,
          canvas,
          artboard,
          stateMachine,
          autoplay: true,
          enableRiveListeners: false,
          layout: new RiveLib.Layout({
            fit,
            alignment,
          }),
          onLoad: () => {
            entry.loaded = true;
            riveInstance.resizeDrawingSurfaceToCanvas();

            if (typeof riveInstance.advanceAndReportChanges === 'function') {
              const origAdvance = riveInstance.advanceAndReportChanges.bind(riveInstance);
              riveInstance.advanceAndReportChanges = (elapsedTime, time) => {
                const readyToPause =
                  entry.warmedUp === true && entry.virtualTime >= 3.6 && entry.realPlayMs >= 2600;
                // Shot-5 mantém cadência natural 1.0x após warmup para sincronia milimétrica com deep-breath.mp3
                const mult =
                  this.isWarmingUp || !readyToPause
                    ? this.warmupSpeed
                    : entry.isShot5Char
                      ? 1.0
                      : this.timeScale;
                const safeElapsed = Math.min(0.05, Math.max(0, elapsedTime));
                const step = safeElapsed * mult;
                const prevClock = entry.animClockSec;
                const res = origAdvance(step, time);
                entry.animClockSec = prevClock + step;
                entry.virtualTime += Math.min(0.06, step);
                entry.realPlayMs += safeElapsed * 1000;

                if (
                  entry.isShot5Char &&
                  !this.isWarmingUp &&
                  entry.sceneId &&
                  this.activeSceneIds.has(entry.sceneId)
                ) {
                  const prevCycle = Math.floor(prevClock / SHOT5_BREATH_PERIOD_SEC);
                  const nextCycle = Math.floor(entry.animClockSec / SHOT5_BREATH_PERIOD_SEC);
                  if (nextCycle > prevCycle && this.shot5BreathCallback) {
                    this.shot5BreathCallback({
                      cycleIndex: nextCycle,
                      phaseSec: entry.animClockSec % SHOT5_BREATH_PERIOD_SEC,
                    });
                  }
                }
                if (
                  !this.isWarmingUp &&
                  entry.warmedUp === true &&
                  entry.virtualTime >= 3.6 &&
                  entry.realPlayMs >= 2600 &&
                  !entry.isPaused &&
                  (this.idleBehindPreloader || (entry.sceneId && !this.activeSceneIds.has(entry.sceneId)))
                ) {
                  riveInstance.pause();
                  entry.isPaused = true;
                }
                return res;
              };
            }

            if (stateMachine) {
              riveInstance.play(stateMachine);
            } else if (animations) {
              riveInstance.play(animations);
            }

            this.resizeObserver?.observe(canvas);
            this.waitForWarmup(entry).then(() => resolve(entry));
          },
          onLoadError: (err) => {
            console.warn(`[RiveController] Falha ao carregar ${src}:`, err);
            resolve(null);
          },
        });

        entry.instance = riveInstance;
        entry.playTarget = stateMachine || animations || null;
        entry.isPaused = false;
        this.entries.push(entry);
      } catch (err) {
        console.warn(`[RiveController] Erro ao instanciar ${src}:`, err);
        resolve(null);
      }
    });
  }

  syncPlaybackStates() {
    // Nunca pausar antes do pré-aquecimento ou antes de vencer a watermark R I V E
    if (this.isWarmingUp) return;

    for (let i = 0; i < this.entries.length; i++) {
      const entry = this.entries[i];
      if (!entry.loaded || !entry.instance) continue;

      const readyToPause =
        entry.warmedUp === true && entry.virtualTime >= 3.6 && entry.realPlayMs >= 2600;
      const shouldPlay =
        !readyToPause ||
        (!this.idleBehindPreloader && (!entry.sceneId || this.activeSceneIds.has(entry.sceneId)));
      if (shouldPlay && entry.isPaused) {
        entry.instance.play();
        entry.isPaused = false;
      } else if (!shouldPlay && !entry.isPaused) {
        entry.instance.pause();
        entry.isPaused = true;
      }
    }
  }

  setActiveScenes(sceneIds) {
    this.activeSceneIds = new Set(sceneIds);
    this.syncPlaybackStates();
  }

  tick(_rawDt, timeScale = 1.0) {
    this.timeScale = timeScale;
  }

  renderSceneNow(sceneEl) {
    if (!sceneEl) return;
  }

  destroy() {
    if (this.resizeObserver) this.resizeObserver.disconnect();
    for (const entry of this.entries) {
      entry.instance?.cleanup();
    }
    this.entries = [];
  }
}
