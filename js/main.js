/**
 * Main Bootstrap — Cinemascope Full-Bleed Scrolltelling
 * Aguarda o pré-rolamento acelerado dos 8 .riv sob a cortina #cinema-curtain
 * e dirige o loop único requestAnimationFrame (KineticEngine, Rive, Dust, Mouse 2.5D).
 */

import { KineticEngine } from './kineticEngine.js';
import { RiveController } from './riveController.js';
import { GroundDust } from './particles/groundDust.js';
import { WebGLTransitions } from './webglTransitions.js';
import { ScrollDirector } from './scrollDirector.js';

async function bootstrap() {
  const kineticEngine = new KineticEngine();
  const riveController = new RiveController();

  const dustCanvas = document.getElementById('canvas-dust');
  const groundDust = dustCanvas ? new GroundDust(dustCanvas) : null;

  const webglCanvas = document.getElementById('webgl-transition');
  const webglTransitions = new WebGLTransitions(webglCanvas);

  const scrollDirector = new ScrollDirector({
    kineticEngine,
    riveController,
    groundDust,
    webglTransitions,
  });

  window.__CINEMA_DEBUG__ = {
    kineticEngine,
    riveController,
    webglTransitions,
    scrollDirector,
  };

  scrollDirector.init();

  const curtain = document.getElementById('cinema-curtain');

  // Pré-rola os 8 .riv a 8x sob a cortina para remover qualquer watermark "R I V E"
  riveController.init().then(() => {
    webglTransitions.invalidateCache();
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
    scrollDirector.updateMouseParallax(kineticEngine.mouseX, kineticEngine.mouseY);

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  window.addEventListener('load', () => {
    webglTransitions.resize();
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
