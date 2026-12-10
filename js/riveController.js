/**
 * RiveController — @rive-app/canvas@2.59.0 com Pré-Rolamento Acelerado & Kinetic Time-Scaling
 * - Nunca chama pause() após o carregamento: todos os 8 .riv permanecem vivos
 *   em seus loops (WindLoop / WindAndHeavyBreath) e aceleram com o scroll (1.0 -> 2.5).
 * - Pré-rola 3.2s virtuais a 8x sob #cinema-curtain antes de exibir a página,
 *   eliminando 100% a watermark inicial "R I V E".
 */

export class RiveController {
  constructor() {
    this.entries = [];
    this.activeSceneIds = new Set(['scene-act1']);
    this.timeScale = 1.0;
    this.isWarmingUp = true;
    this.warmupSpeed = 8.0;
    this.resizeObserver = null;
  }

  async init() {
    const stages = Array.from(document.querySelectorAll('[data-rive-src]'));
    if (!stages.length) {
      this.isWarmingUp = false;
      return;
    }

    const RiveLib = window.rive;
    if (!RiveLib || !RiveLib.Rive) {
      console.error('[RiveController] Runtime @rive-app/canvas não encontrado.');
      this.isWarmingUp = false;
      return;
    }

    this.resizeObserver = new ResizeObserver((items) => {
      for (const item of items) {
        const entry = this.entries.find((e) => e.canvas === item.target);
        if (!entry || !entry.loaded || !entry.instance) continue;

        const dpr = window.devicePixelRatio || 1;
        const rect = entry.canvas.getBoundingClientRect();
        const targetW = Math.max(1, Math.round(rect.width * dpr));
        const targetH = Math.max(1, Math.round(rect.height * dpr));

        if (entry.canvas.width !== targetW || entry.canvas.height !== targetH) {
          entry.instance.resizeDrawingSurfaceToCanvas();
        }
      }
    });

    await Promise.all(stages.map((stage) => this.mountStage(stage, RiveLib)));
    this.isWarmingUp = false;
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

  waitForWarmup(entry, minVirtualSeconds = 3.2, maxWaitMs = 2500) {
    return new Promise((resolve) => {
      const start = performance.now();
      const check = () => {
        if (entry.virtualTime >= minVirtualSeconds || performance.now() - start >= maxWaitMs) {
          resolve();
          return;
        }
        requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    });
  }

  mountStage(stage, RiveLib) {
    return new Promise((resolve) => {
      const canvas = stage.querySelector('canvas');
      if (!canvas) {
        resolve();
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

      const entry = {
        stage,
        canvas,
        sceneId,
        instance: null,
        loaded: false,
        virtualTime: 0,
      };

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
                const mult = this.isWarmingUp ? this.warmupSpeed : this.timeScale;
                const safeElapsed = Math.min(0.05, Math.max(0, elapsedTime));
                const res = origAdvance(safeElapsed * mult, time);
                entry.virtualTime += safeElapsed * mult;
                return res;
              };
            }

            if (stateMachine) {
              riveInstance.play(stateMachine);
            } else if (animations) {
              riveInstance.play(animations);
            }

            this.resizeObserver?.observe(canvas);
            this.waitForWarmup(entry).then(resolve);
          },
          onLoadError: (err) => {
            console.warn(`[RiveController] Falha ao carregar ${src}:`, err);
            resolve();
          },
        });

        entry.instance = riveInstance;
        this.entries.push(entry);
      } catch (err) {
        console.warn(`[RiveController] Erro ao instanciar ${src}:`, err);
        resolve();
      }
    });
  }

  setActiveScenes(sceneIds) {
    this.activeSceneIds = new Set(sceneIds);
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
