import { loadEnvConfig, applyEnvToCssVariables } from './config/envConfig.js?v=20261213-16';
import { resolveSiteConfig } from './config/siteConfig.js?v=20261213-16';
import { PROJECTS } from './config/projects.js?v=20261213-16';
import { KineticEngine } from './engine/kineticEngine.js?v=20261213-16';
import { RiveController } from './engine/riveController.js?v=20261213-16';
import { GroundDust } from './particles/groundDust.js?v=20261213-16';
import { WheatRivLayer } from './particles/wheatRivLayer.js?v=20261213-16';
import { WebGLTransitions } from './engine/webglTransitions.js?v=20261213-16';
import { ScrollDirector } from './engine/scrollDirector.js?v=20261213-16';
import { getAudioEngine } from './engine/audioEngine.js?v=20261213-16';
import { PreloaderManager } from './engine/preloaderManager.js?v=20261213-16';
import { DrawersController } from './ui/drawers.js?v=20261213-16';

/**
 * Ponto de entrada — carrega .env, injeta variáveis CSS/JS, pré-rola Rive sob a cortina
 * e conduz o loop principal otimizado com ciclos autônomos e destino ao vivo nas transições.
 */
async function bootstrap() {
  const env = await loadEnvConfig();
  const siteConfig = resolveSiteConfig(env);
  applyEnvToCssVariables(env);

  const kineticEngine = new KineticEngine(env);
  const riveController = new RiveController(env);

  const dustCanvas = document.getElementById('canvas-dust');
  let groundDust = null;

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
  let stage2Experience = null;
  let stage2Promise = null;
  const drawersController = new DrawersController({ audioEngine, siteConfig });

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

  const ensureStage2Loaded = () => {
    if (stage2Experience) return Promise.resolve(stage2Experience);
    if (stage2Promise) return stage2Promise;
    stage2Promise = import('./scenes/stage2Experience.js?v=20261213-16')
      .then(async ({ Stage2Experience }) => {
        const inst = new Stage2Experience({ env, audioEngine });
        await inst.init();
        stage2Experience = inst;
        scrollDirector.stage2 = inst;
        if (window.__CINEMA_DEBUG__) {
          window.__CINEMA_DEBUG__.stage2Experience = inst;
        }
        return inst;
      })
      .catch((err) => {
        console.warn('[Stage2] Falha ao carregar módulo Stage2:', err);
        stage2Promise = null;
        return null;
      });
    return stage2Promise;
  };

  const scrollDirector = new ScrollDirector({
    env,
    kineticEngine,
    riveController,
    groundDust,
    wheatRivLayer,
    webglTransitions,
    audioEngine,
    stage2Experience,
    ensureStage2: ensureStage2Loaded,
  });

  const startPhase2BackgroundLoad = () => {
    document.querySelectorAll('img[data-deferred-img="1"]').forEach((img) => {
      img.setAttribute('loading', 'eager');
    });
    riveController.loadRemainingStages?.();
    audioEngine.preloadRemainingTracks?.();
    webglTransitions.loadGlTransitions?.();
    ensureStage2Loaded();
  };

  const preloaderManager = new PreloaderManager({
    riveController,
    audioEngine,
    onLoadSettled: () => {
      webglTransitions.invalidateCache();
      scrollDirector.updateShot3Layout();
      riveController.setPreloaderIdle(true);
      riveController.loadRemainingStages?.();
    },
    onEnterStart: () => {
      riveController.setPreloaderIdle(false);
      riveController.loadRemainingStages?.();
      if (!groundDust && dustCanvas) {
        groundDust = new GroundDust(dustCanvas, env);
        scrollDirector.dust = groundDust;
        if (window.__CINEMA_DEBUG__) {
          window.__CINEMA_DEBUG__.groundDust = groundDust;
        }
      }
    },
    onEnterComplete: () => {
      scrollDirector.setPreloading(false);
      webglTransitions.invalidateCache();
      startPhase2BackgroundLoad();
    },
  });

  window.__CINEMA_DEBUG__ = {
    env,
    projects: PROJECTS,
    siteConfig,
    kineticEngine,
    riveController,
    groundDust,
    wheatRivLayer,
    webglTransitions,
    scrollDirector,
    audioEngine,
    preloaderManager,
    ensureStage2Loaded,
    stage2Experience,
    drawersController,
  };

  scrollDirector.init();

  // Hidrata Footer parametrizado via .env / siteConfig (sem X/Twitter)
  const footerEyebrowEl = document.getElementById('footer-eyebrow');
  const footerHeadlineEl = document.getElementById('footer-headline');
  const footerDescEl = document.getElementById('footer-desc');
  const footerBriefLabelEl = document.getElementById('footer-brief-label');
  const emailTextEl = document.getElementById('footer-email-text');
  const mailtoEl = document.getElementById('footer-mailto');
  const ghEl = document.getElementById('footer-link-github');
  const liEl = document.getElementById('footer-link-linkedin');
  const brandingEl = document.getElementById('footer-branding');
  const copyrightEl = document.getElementById('footer-copyright');

  if (footerEyebrowEl) footerEyebrowEl.textContent = siteConfig.footerEyebrow;
  if (footerHeadlineEl && Array.isArray(siteConfig.footerHeadlineLines)) {
    footerHeadlineEl.replaceChildren();
    siteConfig.footerHeadlineLines.forEach((line, idx) => {
      if (idx > 0) footerHeadlineEl.appendChild(document.createElement('br'));
      footerHeadlineEl.appendChild(document.createTextNode(line));
    });
  }
  if (footerDescEl) footerDescEl.textContent = siteConfig.footerDescription;
  if (footerBriefLabelEl) footerBriefLabelEl.textContent = siteConfig.footerPrimaryCta;
  if (emailTextEl) emailTextEl.textContent = siteConfig.email.toUpperCase();
  if (mailtoEl) mailtoEl.setAttribute('href', `mailto:${siteConfig.email}`);
  if (ghEl) ghEl.setAttribute('href', siteConfig.githubUrl);
  if (liEl) liEl.setAttribute('href', siteConfig.linkedinUrl);
  if (brandingEl) brandingEl.textContent = siteConfig.footerBranding;
  if (copyrightEl) copyrightEl.textContent = siteConfig.footerCopyright;

  const copyBtn = document.getElementById('footer-copy-email');
  const copyBadge = document.getElementById('footer-copy-badge');
  let copyTimer = null;
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      copyBtn.classList.add('is-copied');
      if (copyBadge) copyBadge.textContent = 'COPIED';
      if (copyTimer !== null) clearTimeout(copyTimer);
      copyTimer = window.setTimeout(() => {
        copyBtn.classList.remove('is-copied');
        if (copyBadge) copyBadge.textContent = 'COPY';
        copyTimer = null;
      }, 2200);

      if (navigator.clipboard?.writeText) {
        navigator.clipboard.writeText(siteConfig.email).catch(() => {});
      } else {
        const tmp = document.createElement('textarea');
        tmp.value = siteConfig.email;
        tmp.setAttribute('readonly', '');
        tmp.style.position = 'fixed';
        tmp.style.opacity = '0';
        document.body.appendChild(tmp);
        tmp.select();
        document.execCommand('copy');
        tmp.remove();
      }
    });
  }

  const skipBtn = document.getElementById('skip-prologue-btn');
  skipBtn?.addEventListener('click', () => {
    audioEngine.playOpticalHoverTick();
    scrollDirector.skipPrologueToStage2();
  });

  document.querySelectorAll('[data-s2-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetStage2P = parseFloat(btn.getAttribute('data-s2-nav') || '0');
      audioEngine.playOpticalHoverTick();
      scrollDirector.scrollToStage2Progress(targetStage2P);
    });
  });

  // Portais circulares clicáveis (01–05) abrem o respectivo Case Study
  document.querySelectorAll('.rotary-showcase[data-project-id]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.getAttribute('data-project-id');
      audioEngine.playOpticalHoverTick();
      if (id) {
        drawersController.openCaseStudy(id);
      }
    });
  });

  // Foley óptico de hover (20–25ms) em links, botões, portais e capítulos
  document
    .querySelectorAll(
      '.stage2-btn, .stage2-nav__link, .stage2-chapter__btn, .rotary-showcase, #skip-prologue-btn, .stage2-footer__email-btn, .stage2-footer__social-link, #footer-replay-btn'
    )
    .forEach((el) => {
      el.addEventListener('mouseenter', () => {
        audioEngine.playOpticalHoverTick();
      });
    });

  document.querySelectorAll('[data-s2-action="contact"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      audioEngine.playOpticalHoverTick();
      scrollDirector.scrollToStage2Footer();
    });
  });

  const replayBtn = document.getElementById('footer-replay-btn');
  replayBtn?.addEventListener('click', () => {
    audioEngine.playOpticalHoverTick();
    scrollDirector.replayToTop();
  });

  // Inicia pré-carregamento real (Fontes + Rive + 2 rAFs + Áudio + GLBs 3D) atrás de #preloader
  preloaderManager.start();

  let lastTime = performance.now();

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const timeScale = kineticEngine.tick(dt);
    if (!preloaderManager.loadSettled || !scrollDirector.isPreloading) {
      riveController.tick(dt, timeScale);
    }
    if (!scrollDirector.isPreloading) {
      groundDust?.tick(dt, timeScale);
      scrollDirector.tick(dt, timeScale);
      audioEngine.tick(dt);
      scrollDirector.updateMouseParallax(kineticEngine.mouseX, kineticEngine.mouseY);
      stage2Experience?.tick(dt, kineticEngine.mouseX, kineticEngine.mouseY);
    }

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
    drawersController.dispose();
    audioEngine.dispose();
    stage2Experience?.dispose();
    riveController.destroy();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
