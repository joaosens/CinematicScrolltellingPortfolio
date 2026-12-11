import { loadEnvConfig } from './envConfig.js';
import { KineticEngine } from './kineticEngine.js';
import { RiveController } from './riveController.js';
import { GroundDust } from './particles/groundDust.js';
import { WheatRivLayer } from './particles/wheatRivLayer.js';
import { VideoTransitions } from './videoTransitions.js';
import { WebGLTransitions } from './webglTransitions.js';
import { ScrollDirector } from './scrollDirector.js';

/**
 * Ponto de entrada — carrega .env, instancia subsistemas, pré-rola Rive a 8x sob a cortina
 * e conduz o loop principal otimizado para Chromium e Firefox/Zen.
 */
async function bootstrap() {
  const env = await loadEnvConfig();

  const kineticEngine = new KineticEngine(env);
  const riveController = new RiveController(env);

  const dustCanvas = document.getElementById('canvas-dust');
  const groundDust = dustCanvas ? new GroundDust(dustCanvas, env) : null;

  const stalkSourceCanvas = document.querySelector('#shot3-stalk-source canvas');
  const wheatBackCanvas = document.getElementById('canvas-wheat-back');
  const wheatFrontCanvas = document.getElementById('canvas-wheat-front');
  const shot3OverlayEl = document.querySelector('.shot3-overlay-rive');
  const wheatRivLayer =
    stalkSourceCanvas && (wheatBackCanvas || wheatFrontCanvas)
      ? new WheatRivLayer({
          sourceCanvas: stalkSourceCanvas,
          backCanvas: wheatBackCanvas,
          frontCanvas: wheatFrontCanvas,
          overlayEl: shot3OverlayEl,
          env,
        })
      : null;

  const videoTransitions = new VideoTransitions(env);
  const webglCanvas = document.getElementById('webgl-transition');
  const webglTransitions = new WebGLTransitions(webglCanvas, env);

  const scrollDirector = new ScrollDirector({
    env,
    kineticEngine,
    riveController,
    groundDust,
    wheatRivLayer,
    videoTransitions,
    webglTransitions,
  });

  window.__CINEMA_DEBUG__ = {
    env,
    kineticEngine,
    riveController,
    wheatRivLayer,
    videoTransitions,
    webglTransitions,
    scrollDirector,
  };

  scrollDirector.init();

  const curtain = document.getElementById('cinema-curtain');

  // Pré-rola todos os .riv a 8x sob a cortina para remover qualquer watermark "R I V E",
  // e em seguida pausa cenas inativas para economizar ~75% CPU no Firefox/Zen.
  riveController.init().then(() => {
    webglTransitions.invalidateCache();
    wheatRivLayer?.computeHorizon();
    scrollDirector.applyProgress(scrollDirector.progress);
    if (curtain) {
      curtain.classList.add('is-hidden');
    }
  });

  let lastTime = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const timeScale = kineticEngine.tick(dt);
    riveController.tick(dt, timeScale);
    groundDust?.tick(dt, timeScale);
    wheatRivLayer?.tick(dt, timeScale);
    scrollDirector.updateMouseParallax(kineticEngine.mouseX, kineticEngine.mouseY);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  window.addEventListener('load', () => {
    webglTransitions.resize();
    wheatRivLayer?.resize();
    if (window.ScrollTrigger) {
      window.ScrollTrigger.refresh();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
