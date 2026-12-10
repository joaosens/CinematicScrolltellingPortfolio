/**
 * Main Bootstrap — Cinemascope Full-Bleed Scrolltelling
 * Loop único requestAnimationFrame sincronizando KineticEngine (1.0 -> 2.5),
 * RiveController, GroundDust, WebGLTransitions e 2.5D Mouse Parallax.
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
  const inkVideo = document.getElementById('ink-source-video');
  if (inkVideo) inkVideo.load();

  const webglTransitions = new WebGLTransitions(webglCanvas, inkVideo);

  const scrollDirector = new ScrollDirector({
    kineticEngine,
    riveController,
    groundDust,
    webglTransitions,
  });

  // Exposição controlada apenas para diagnóstico em runtime
  window.__CINEMA_DEBUG__ = {
    kineticEngine,
    riveController,
    webglTransitions,
    scrollDirector,
  };

  scrollDirector.init();

  // Carrega todos os .riv em paralelo sem travar o setup do ScrollTrigger
  riveController.init().then(() => {
    webglTransitions.invalidateCache();
    scrollDirector.applyProgress(scrollDirector.progress);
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
