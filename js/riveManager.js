/**
 * Gerenciador de instâncias Rive (.riv) com resize HiDPI,
 * controle de visibilidade (IntersectionObserver) e fallback seguro.
 */

export class RiveManager {
  constructor() {
    this.entries = [];
    this.observer = null;
  }

  init() {
    const stages = document.querySelectorAll('[data-rive-src]');
    if (!stages.length) return;

    const RiveLib = window.rive;
    if (!RiveLib || !RiveLib.Rive) {
      console.warn('[RiveManager] Runtime @rive-app/canvas não encontrado. Ativando fallback estático.');
      stages.forEach((stage) => stage.classList.add('is-fallback'));
      return;
    }

    this.observer = new IntersectionObserver(
      (observations) => {
        observations.forEach((obs) => {
          const entry = this.entries.find((item) => item.stage === obs.target);
          if (!entry || !entry.instance || !entry.loaded) return;
          if (obs.isIntersecting) {
            entry.instance.play();
          } else {
            entry.instance.pause();
          }
        });
      },
      { rootMargin: '250px 0px' }
    );

    stages.forEach((stage) => this.mountStage(stage, RiveLib));

    window.addEventListener('resize', () => this.resizeAll(), { passive: true });
  }

  mountStage(stage, RiveLib) {
    const canvas = stage.querySelector('canvas');
    if (!canvas) return;

    const src = stage.dataset.riveSrc;
    const artboard = stage.dataset.riveArtboard || undefined;
    const stateMachine = stage.dataset.riveSm || undefined;
    const animations = stage.dataset.riveAnim || undefined;
    const fitKey = (stage.dataset.riveFit || 'contain').toLowerCase();

    const fitMap = {
      contain: RiveLib.Fit.Contain,
      cover: RiveLib.Fit.Cover,
      fill: RiveLib.Fit.Fill,
      fitwidth: RiveLib.Fit.FitWidth,
      fitheight: RiveLib.Fit.FitHeight,
    };

    const entry = {
      stage,
      canvas,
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
        layout: new RiveLib.Layout({
          fit: fitMap[fitKey] ?? RiveLib.Fit.Contain,
          alignment: RiveLib.Alignment.BottomCenter,
        }),
        onLoad: () => {
          entry.loaded = true;
          stage.classList.remove('is-fallback');
          riveInstance.resizeDrawingSurfaceToCanvas();
          // Garante disparo explícito da animação linear caso o stateMachine não auto-inicie
          if (!stateMachine && animations) {
            riveInstance.play(animations);
          }
        },
        onLoadError: (err) => {
          console.warn(`[RiveManager] Falha ao carregar ${src}:`, err);
          stage.classList.add('is-fallback');
        },
      });

      entry.instance = riveInstance;
      this.entries.push(entry);
      this.observer.observe(stage);
    } catch (err) {
      console.warn(`[RiveManager] Erro ao instanciar ${src}:`, err);
      stage.classList.add('is-fallback');
    }
  }

  resizeAll() {
    this.entries.forEach((entry) => {
      if (entry.loaded && entry.instance) {
        entry.instance.resizeDrawingSurfaceToCanvas();
      }
    });
  }

  destroy() {
    if (this.observer) this.observer.disconnect();
    this.entries.forEach((entry) => {
      if (entry.instance) entry.instance.cleanup();
    });
    this.entries = [];
  }
}
