/**
 * RiveController — @rive-app/canvas@2.59.0 com Kinetic Time-Scaling
 * - Mantém cenas com opacity: 1 atrás da cena ativa durante o aquecimento
 *   para o worker Rive pintar a arte real (sem placeholder "RIVE"), pausando
 *   cenas inativas sem usar getImageData (0 warnings).
 * - Envolve advanceAndReportChanges para multiplicar elapsedTime pelo timeScale [1.0, 2.5].
 */

export class RiveController {
  constructor() {
    this.entries = [];
    this.activeSceneIds = new Set(['scene-act1']);
    this.timeScale = 1.0;
    this.resizeObserver = null;
  }

  async init() {
    const stages = Array.from(document.querySelectorAll('[data-rive-src]'));
    if (!stages.length) return;

    const RiveLib = window.rive;
    if (!RiveLib || !RiveLib.Rive) {
      console.error('[RiveController] Runtime @rive-app/canvas não encontrado.');
      stages.forEach((stage) => stage.classList.add('is-fallback'));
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
          if (!this.activeSceneIds.has(entry.sceneId)) {
            entry.instance.play();
            setTimeout(() => {
              if (!this.activeSceneIds.has(entry.sceneId)) {
                entry.instance.pause();
              }
            }, 350);
          }
        }
      }
    });

    await Promise.all(stages.map((stage) => this.mountStage(stage, RiveLib)));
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

      const entry = {
        stage,
        canvas,
        sceneId,
        instance: null,
        loaded: false,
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
            alignment: RiveLib.Alignment.BottomCenter,
          }),
          onLoad: () => {
            entry.loaded = true;
            stage.classList.remove('is-fallback');
            riveInstance.resizeDrawingSurfaceToCanvas();

            if (typeof riveInstance.advanceAndReportChanges === 'function') {
              const origAdvance = riveInstance.advanceAndReportChanges.bind(riveInstance);
              riveInstance.advanceAndReportChanges = (elapsedTime, time) => {
                return origAdvance(elapsedTime * this.timeScale, time);
              };
            }

            if (!stateMachine && animations) {
              riveInstance.play(animations);
            }

            this.resizeObserver?.observe(canvas);
            resolve();
          },
          onLoadError: (err) => {
            console.warn(`[RiveController] Falha ao carregar ${src}:`, err);
            stage.classList.add('is-fallback');
            resolve();
          },
        });

        entry.instance = riveInstance;
        this.entries.push(entry);
      } catch (err) {
        console.warn(`[RiveController] Erro ao instanciar ${src}:`, err);
        stage.classList.add('is-fallback');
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

  getFallbackCount() {
    return document.querySelectorAll('.rive-stage.is-fallback').length;
  }

  destroy() {
    if (this.resizeObserver) this.resizeObserver.disconnect();
    for (const entry of this.entries) {
      entry.instance?.cleanup();
    }
    this.entries = [];
  }
}
