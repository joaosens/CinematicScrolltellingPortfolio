import { loadEnvConfig, applyEnvToCssVariables } from './envConfig.js?v=20261213-7';
import { KineticEngine } from './kineticEngine.js?v=20261213-7';
import { RiveController } from './riveController.js?v=20261213-7';
import { GroundDust } from './particles/groundDust.js?v=20261213-7';
import { WheatRivLayer } from './particles/wheatRivLayer.js?v=20261213-7';
import { WebGLTransitions } from './webglTransitions.js?v=20261213-7';
import { ScrollDirector } from './scrollDirector.js?v=20261213-7';
import { getAudioEngine } from './audioEngine.js?v=20261213-7';
import { PreloaderManager } from './preloaderManager.js?v=20261213-7';
import { Stage2Experience } from './stage2Experience.js?v=20261213-7';

/**
 * Ponto de entrada — carrega .env, injeta variáveis CSS/JS, pré-rola Rive sob a cortina
 * e conduz o loop principal otimizado com ciclos autônomos e destino ao vivo nas transições.
 */
async function bootstrap() {
  const env = await loadEnvConfig();
  applyEnvToCssVariables(env);

  const kineticEngine = new KineticEngine(env);
  const riveController = new RiveController(env);

  const dustCanvas = document.getElementById('canvas-dust');
  const groundDust = dustCanvas ? new GroundDust(dustCanvas, env) : null;

  const stalkSourceCanvas = document.querySelector('#shot3-stalk-source canvas');
  const wheatBackCanvas = document.getElementById('canvas-wheat-back');
  const wheatMidCanvas = document.getElementById('canvas-wheat-mid');
  const wheatFrontCanvas = document.getElementById('canvas-wheat-front');
  const shot3OverlayEl = document.querySelector('.shot3-overlay-rive');
  const wheatRivLayer =
    stalkSourceCanvas && (wheatBackCanvas || wheatMidCanvas || wheatFrontCanvas)
      ? new WheatRivLayer({
          sourceCanvas: stalkSourceCanvas,
          backCanvas: wheatBackCanvas,
          midCanvas: wheatMidCanvas,
          frontCanvas: wheatFrontCanvas,
          overlayEl: shot3OverlayEl,
          env,
        })
      : null;

  const webglCanvas = document.getElementById('webgl-transition');
  const webglTransitions = new WebGLTransitions(webglCanvas, env);
  const audioEngine = getAudioEngine(env);
  audioEngine.init();
  const stage2Experience = new Stage2Experience({ env });

  riveController.setShot5BreathCallback?.(() => {
    audioEngine.triggerBreath(0);
  });

  const audioBtn = document.getElementById('audio-toggle');
  if (audioBtn) {
    const labelEl = audioBtn.querySelector('.audio-toggle__label');
    audioEngine.onStateChange(({ unlocked, muted }) => {
      const isOn = unlocked && !muted;
      audioBtn.classList.toggle('is-active', isOn);
      audioBtn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
      if (labelEl) {
        labelEl.textContent = isOn ? 'AUDIO ON' : 'AUDIO OFF';
      }
    });
    audioBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      audioEngine.toggleMute();
    });
  }

  const scrollDirector = new ScrollDirector({
    env,
    kineticEngine,
    riveController,
    groundDust,
    wheatRivLayer,
    webglTransitions,
    audioEngine,
    stage2Experience,
  });

  const preloaderManager = new PreloaderManager({
    riveController,
    audioEngine,
    onLoadSettled: () => {
      webglTransitions.invalidateCache();
      scrollDirector.updateShot3Layout();
      stage2Experience.init();
    },
    onEnterComplete: () => {
      scrollDirector.setPreloading(false);
      webglTransitions.invalidateCache();
    },
  });

  window.__CINEMA_DEBUG__ = {
    env,
    kineticEngine,
    riveController,
    wheatRivLayer,
    webglTransitions,
    scrollDirector,
    audioEngine,
    preloaderManager,
    stage2Experience,
  };

  scrollDirector.init();

  // Inicia pré-carregamento real (Fontes + Rive + 2 rAFs + Áudio + GLBs 3D) atrás de #preloader
  preloaderManager.start();

  let lastTime = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const timeScale = kineticEngine.tick(dt);
    riveController.tick(dt, timeScale);
    groundDust?.tick(dt, timeScale);
    scrollDirector.tick(dt, timeScale);
    audioEngine.tick(dt);
    scrollDirector.updateMouseParallax(kineticEngine.mouseX, kineticEngine.mouseY);
    stage2Experience.tick(dt, kineticEngine.mouseX, kineticEngine.mouseY);

    if (webglTransitions.isTransitionActive()) {
      webglTransitions.redrawLiveDestination();
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);

  window.addEventListener('load', () => {
    webglTransitions.resize();
    wheatRivLayer?.resize();
    scrollDirector.updateShot3Layout();
    if (window.ScrollTrigger) {
      window.ScrollTrigger.refresh();
    }
  });

  window.addEventListener('beforeunload', () => {
    audioEngine.dispose();
    stage2Experience.dispose();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
