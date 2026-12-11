import { DEFAULT_ENV } from './envConfig.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const clamp01 = (v) => clamp(v, 0, 1);
const powerOut = (t, pow = 4) => 1 - Math.pow(1 - clamp01(t), pow);
const quantizeBlur = (px) => (px < 0.2 ? 0 : Math.round(px * 2) / 2);

/**
 * Orquestra os 3 atos cinematográficos + clímax:
 * - Pacing proporcional ao `.env` (ciclos por shot, exceto Shot-1)
 * - Transições de vídeo (ato1.mp4 / ato2.mp4) + WebGL (HeatShrink + Ink Bleed)
 * - Responsividade Desktop + Mobile Retrato via gsap.matchMedia()
 * - Otimizações para Firefox/Zen (cache de filtros + pausa de cenas inativas)
 */
export class ScrollDirector {
  constructor({
    env = DEFAULT_ENV,
    kineticEngine,
    riveController,
    groundDust,
    wheatRivLayer,
    videoTransitions,
    webglTransitions,
  }) {
    this.env = env;
    this.kinetic = kineticEngine;
    this.rive = riveController;
    this.dust = groundDust;
    this.wheatRiv = wheatRivLayer;
    this.videoTransitions = videoTransitions;
    this.webgl = webglTransitions;

    this.scenes = {
      act1: document.getElementById('scene-act1'),
      act2: document.getElementById('scene-act2'),
      act3: document.getElementById('scene-act3'),
      act4: document.getElementById('scene-act4'),
    };

    this.els = {
      scrollTrack: document.getElementById('scroll-track'),
      act1Focus: document.getElementById('act1-focus-target'),
      shot1Bg: document.querySelector('.shot1-bg'),
      shot1Char: document.querySelector('.shot1-character'),
      shot1DandelionWrap: document.getElementById('shot1-dandelion-wrap'),
      shot1Dandelion: document.getElementById('shot1-dandelion'),
      impactShot2: document.getElementById('impact-shot2'),
      shot2SeedsLayer: document.getElementById('shot2-seeds-layer'),

      act2Focus: document.getElementById('act2-focus-target'),
      shot3Bg: document.querySelector('.shot3-bg'),
      shot3Char: document.querySelector('.shot3-character'),
      shot3Overlay: document.querySelector('.shot3-overlay-rive'),
      wheatBack: document.getElementById('canvas-wheat-back'),
      wheatFront: document.getElementById('canvas-wheat-front'),
      impactShot4: document.getElementById('impact-shot4'),
      emberVideo: document.getElementById('shot4-ember-video'),

      act3Backdrop: document.getElementById('act3-backdrop-group'),
      shot5Bg: document.querySelector('.shot5-bg'),
      shot5Char: document.querySelector('.shot5-character'),
      shot5Overlay: document.querySelector('.shot5-overlay-rive'),
      act3Leaves: document.getElementById('act3-leaves'),
      macroTrunk: document.getElementById('act3-macro-trunk'),

      shot6Char: document.querySelector('.shot6-character'),
      portfolio: document.getElementById('portfolio-section'),
      portfolioHeader: document.querySelector('.portfolio-header'),
      portfolioCards: Array.from(document.querySelectorAll('.portfolio-card')),
    };

    this.currentActiveScene = 'scene-act1';
    this.mouseFrozen = false;
    this.isPortrait = false;
    this.progress = 0;

    // Cache de filtros CSS para reduzir recálculos de blur no Gecko/Firefox
    this._filterCache = new Map();

    // Estado base do scroll nos BGs para compor com o mouse sem descolar bordas
    this.bgScroll = {
      'scene-act1': { x: 0, y: 0, scale: 1.22 },
      'scene-act2': { x: 0, y: 0, scale: 1.22 },
      'scene-act3': { x: 0, y: 0, scale: 1.22 },
    };

    this.bgTargets = Array.from(document.querySelectorAll('.scene [data-bg-parallax]')).map((el) => ({
      el,
      sceneId: el.closest('.scene')?.id || '',
      depth: parseFloat(el.dataset.bgParallax || '1.0'),
    }));

    this.edgeTargets = Array.from(document.querySelectorAll('.scene [data-edge-parallax]')).map((el) => ({
      el,
      sceneId: el.closest('.scene')?.id || '',
      mode: el.dataset.edgeParallax,
      depth: parseFloat(el.dataset.parallaxDepth || '0.5'),
    }));

    this.seedTweens = [];
    this.seedClusters = [];
    this.seedsActive = null;

    this.wheatActive = null;

    this.leafTweens = [];
    this.leafGroups = [];
    this.leavesActive = null;

    this.segments = this.computeSegments();
  }

  computeSegments() {
    const cycles = clamp(Math.round(Number(this.env.SHOT_ASSET_CYCLES) || 3), 1, 8);
    // Shot-1 é exceção (entrada rápida); Shots 2..5 escalam com ciclos configurados no .env
    const weights = [
      ['shot1', 0.08],
      ['shot2', 0.03 * cycles],
      ['ato1', 0.07],
      ['shot3', 0.04 * cycles],
      ['shot4', 0.03 * cycles],
      ['ato2', 0.07],
      ['shot5', 0.04 * cycles],
      ['heatShrink', 0.07],
      ['shot6', 0.03],
      ['ink', 0.08],
      ['portfolio', 0.08],
    ];

    const total = weights.reduce((acc, [, w]) => acc + w, 0);
    const out = {};
    let cursor = 0;

    for (let i = 0; i < weights.length; i++) {
      const [name, w] = weights[i];
      const len = w / total;
      const start = cursor;
      const end = i === weights.length - 1 ? 1.0 : cursor + len;
      out[name] = { start, end, len: end - start };
      cursor = end;
    }

    return out;
  }

  setFilterCached(key, el, nextFilter) {
    if (!el) return;
    if (this._filterCache.get(key) === nextFilter) return;
    this._filterCache.set(key, nextFilter);
    el.style.filter = nextFilter;
  }

  init() {
    const { gsap, ScrollTrigger } = window;
    if (!gsap || !ScrollTrigger) {
      console.error('[ScrollDirector] GSAP ou ScrollTrigger ausente.');
      return;
    }

    gsap.registerPlugin(ScrollTrigger);

    if (this.els.scrollTrack) {
      const trackVh = clamp(Number(this.env.SCROLL_TRACK_VH) || 1800, 600, 6000);
      this.els.scrollTrack.style.height = `${trackVh}vh`;
    }

    gsap.set([this.els.impactShot2, this.els.impactShot4], {
      xPercent: -50,
      yPercent: -50,
      scale: 1.3,
      opacity: 0,
      visibility: 'hidden',
    });

    this.initWindLoops(gsap);

    if (this.els.emberVideo) {
      this.kinetic.registerVideo(this.els.emberVideo);
    }

    const mm = gsap.matchMedia();
    mm.add('(max-width: 768px), (orientation: portrait)', () => {
      this.isPortrait = true;
      this.wheatRiv?.resize();
      return () => {
        this.isPortrait = false;
        this.wheatRiv?.resize();
      };
    });

    ScrollTrigger.create({
      trigger: '#scroll-track',
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        this.kinetic.updateFromScrollVelocity(self.getVelocity());
        this.applyProgress(self.progress);
      },
    });

    ScrollTrigger.refresh();
    this.applyProgress(0);
  }

  initWindLoops(gsap) {
    // 1) Micro sementes dentro do Shot-2: atravessam 100% da largura da box em pixels (nunca somem no meio)
    const seedsLayer = this.els.shot2SeedsLayer;
    document.querySelectorAll('#shot2-seeds-layer .seed-cluster').forEach((cluster, idx) => {
      this.seedClusters.push(cluster);
      const duration = parseFloat(cluster.dataset.windDuration || '3.8');
      const delay = parseFloat(cluster.dataset.windDelay || '0');
      const tween = gsap.fromTo(
        cluster,
        { x: -160, y: -10 },
        {
          x: () => (seedsLayer ? seedsLayer.clientWidth + 160 : 640),
          y: 22 + (idx % 2) * 16,
          duration,
          delay,
          ease: 'none',
          repeat: -1,
          paused: true,
          repeatRefresh: true,
        }
      );
      this.seedTweens.push(tween);
      this.kinetic.registerWindTween(tween);

      cluster.querySelectorAll('.seed-sprite').forEach((sp, sIdx) => {
        const wobble = gsap.to(sp, {
          y: `+=${10 + sIdx * 4}`,
          rotation: `+=${sIdx % 2 === 0 ? 32 : -26}`,
          duration: 1.35 + sIdx * 0.28,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
          paused: true,
        });
        this.seedTweens.push(wobble);
        this.kinetic.registerWindTween(wobble);
      });
    });

    // 2) Folhas estáticas no Ato III (começam fora da box à direita e só correm no Ato III)
    document.querySelectorAll('#act3-leaves .leaf-group').forEach((group, idx) => {
      this.leafGroups.push(group);
      const duration = parseFloat(group.dataset.windDuration || '6.2');
      const delay = parseFloat(group.dataset.windDelay || '0');

      const tween = gsap.fromTo(
        group,
        { x: () => (window.innerWidth || 1440) + 120, y: -16 },
        {
          x: -280,
          y: 34 + (idx % 3) * 22,
          duration,
          delay,
          ease: 'none',
          repeat: -1,
          paused: true,
          repeatRefresh: true,
        }
      );
      this.leafTweens.push(tween);
      this.kinetic.registerWindTween(tween);

      group.querySelectorAll('.leaf-item').forEach((leaf, lIdx) => {
        const flutter = gsap.to(leaf, {
          y: `+=${12 + lIdx * 6}`,
          rotation: `+=${lIdx % 2 === 0 ? -42 : 34}`,
          duration: 1.7 + lIdx * 0.35,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
          paused: true,
        });
        this.leafTweens.push(flutter);
        this.kinetic.registerWindTween(flutter);
      });
    });

    this.setSeedsActive(false);
    this.setWheatActive(false);
    this.setLeavesActive(false);
  }

  setSeedsActive(active) {
    if (this.seedsActive === active) return;
    this.seedsActive = active;

    if (active) {
      this.seedTweens.forEach((t) => t.resume());
    } else {
      this.seedTweens.forEach((t) => t.pause());
    }
  }

  setWheatActive(active) {
    if (this.wheatActive === active) return;
    this.wheatActive = active;

    this.els.wheatBack?.classList.toggle('is-live', active);
    this.els.wheatFront?.classList.toggle('is-live', active);
    this.wheatRiv?.setActive(active);
  }

  setLeavesActive(active) {
    if (this.leavesActive === active) return;
    this.leavesActive = active;

    this.els.act3Leaves?.classList.toggle('is-live', active);

    if (active) {
      this.leafTweens.forEach((t) => t.resume());
    } else {
      this.leafTweens.forEach((t) => t.pause());
      if (window.gsap && this.leafGroups.length) {
        window.gsap.set(this.leafGroups, { x: (window.innerWidth || 1440) + 120 });
      }
    }
  }

  setActiveScene(sceneId, extraActiveScenes = []) {
    if (this.currentActiveScene !== sceneId) {
      this.currentActiveScene = sceneId;
      Object.values(this.scenes).forEach((el) => {
        el.classList.toggle('is-active', el.id === sceneId);
      });
    }
    this.rive.setActiveScenes([sceneId, ...extraActiveScenes]);
    this.dust?.setActive(sceneId === 'scene-act1');
  }

  setEmberPlaying(shouldPlay) {
    const vid = this.els.emberVideo;
    if (!vid) return;
    if (shouldPlay && vid.paused) {
      vid.play().catch(() => {});
    } else if (!shouldPlay && !vid.paused) {
      vid.pause();
    }
  }

  applyAct1State(p1, impactP, isTransitioning = false) {
    // Parallax apenas no cenário de fundo (personagem shot-1.riv permanece 100% estático)
    this.bgScroll['scene-act1'] = {
      x: -2.2 + p1 * 4.4,
      y: 1.0 - p1 * 2.0,
      scale: 1.22,
    };

    if (this.els.shot1Char) {
      this.els.shot1Char.style.transform = 'translate3d(-50%, 0, 0)';
    }

    // Dandelion (shot-1.png) começa totalmente fora da tela e entra em zigue-zague orgânico com scroll
    if (this.els.shot1DandelionWrap) {
      this.els.shot1DandelionWrap.style.opacity = isTransitioning ? '0' : '1';
    }
    if (this.els.shot1Dandelion) {
      if (p1 <= 0.01) {
        this.els.shot1Dandelion.style.opacity = '0';
        this.els.shot1Dandelion.style.transform = 'translate3d(0vw, -10dvh, 0) rotate(-14deg)';
      } else {
        const fadeIn = clamp01((p1 - 0.01) / 0.14);
        const zig = Math.sin(p1 * Math.PI * 4.5);
        const swayAmp = this.isPortrait ? 4.5 : 6.5;
        const dX = 4 - p1 * 20 + zig * swayAmp;
        const dY = p1 * 175;
        const dRot = -10 + Math.cos(p1 * Math.PI * 4.5) * 18 + p1 * 16;
        this.els.shot1Dandelion.style.opacity = fadeIn.toFixed(3);
        this.els.shot1Dandelion.style.transform = `translate3d(${dX.toFixed(2)}vw, ${dY.toFixed(2)}dvh, 0) rotate(${dRot.toFixed(2)}deg)`;
      }
    }

    const focusRatio = powerOut(clamp01(impactP / 0.45), 2);
    const blur = quantizeBlur(15 * focusRatio);
    const bright = Math.round((1 - 0.7 * focusRatio) * 100) / 100;
    const filterStr = blur > 0 ? `blur(${blur}px) brightness(${bright})` : 'none';
    this.setFilterCached('act1Focus', this.els.act1Focus, filterStr);

    if (impactP > 0.001) {
      const slamT = powerOut(clamp01(impactP / 0.55), 4);
      const scale = 1.3 - 0.3 * slamT;
      const op = clamp01(impactP / 0.18);
      this.els.impactShot2.style.visibility = 'visible';
      this.els.impactShot2.style.opacity = op.toFixed(3);
      this.els.impactShot2.style.transform = `translate3d(-50%, -50%, 0) scale(${scale.toFixed(4)})`;
      this.setSeedsActive(true);
    } else {
      this.els.impactShot2.style.opacity = '0';
      this.els.impactShot2.style.visibility = 'hidden';
      this.setSeedsActive(false);
    }
  }

  applyAct2State(p2, impactP) {
    this.bgScroll['scene-act2'] = {
      x: 2.8 - p2 * 5.6,
      y: -0.8 + p2 * 1.6,
      scale: 1.24 - p2 * 0.03,
    };

    const charX = 1.6 - p2 * 3.2;
    this.els.shot3Char.style.transform = `translate3d(calc(-50% + ${charX.toFixed(3)}vw), 0, 0)`;

    const ovX = 2.0 - p2 * 4.0;
    this.els.shot3Overlay.style.transform = `translate3d(${ovX.toFixed(3)}%, 0, 0)`;

    const focusRatio = powerOut(clamp01(impactP / 0.45), 2);
    const blur = quantizeBlur(15 * focusRatio);
    const bright = Math.round((1 - 0.7 * focusRatio) * 100) / 100;
    const filterStr = blur > 0 ? `blur(${blur}px) brightness(${bright})` : 'none';
    this.setFilterCached('act2Focus', this.els.act2Focus, filterStr);

    if (impactP > 0.001) {
      const slamT = powerOut(clamp01(impactP / 0.55), 4);
      const scale = 1.3 - 0.3 * slamT;
      const op = clamp01(impactP / 0.18);
      this.els.impactShot4.style.visibility = 'visible';
      this.els.impactShot4.style.opacity = op.toFixed(3);
      this.els.impactShot4.style.transform = `translate3d(-50%, -50%, 0) scale(${scale.toFixed(4)})`;
      this.setEmberPlaying(true);
    } else {
      this.els.impactShot4.style.opacity = '0';
      this.els.impactShot4.style.visibility = 'hidden';
      this.setEmberPlaying(false);
    }
  }

  applyAct3State(p3) {
    // Rack Focus Bilateral quantizado em passos de 0.5px para fluidez no Gecko/Firefox
    const backdropBlur = quantizeBlur(20 * (1 - p3));
    const trunkBlur = quantizeBlur(14 * p3);

    this.setFilterCached(
      'act3Backdrop',
      this.els.act3Backdrop,
      backdropBlur > 0 ? `blur(${backdropBlur}px)` : 'none'
    );

    const startVw = this.isPortrait ? 24.0 : 33.3333;
    const spanVw = this.isPortrait ? 58.0 : 50.0;
    const trunkVw = startVw + p3 * spanVw;
    this.els.macroTrunk.style.opacity = '1';
    this.els.macroTrunk.style.transform = `translate3d(calc(${trunkVw.toFixed(3)}vw - 65%), 0, 0)`;
    this.setFilterCached(
      'macroTrunk',
      this.els.macroTrunk,
      trunkBlur > 0 ? `blur(${trunkBlur}px)` : 'none'
    );

    this.bgScroll['scene-act3'] = {
      x: -1.8 + p3 * 3.6,
      y: 0,
      scale: 1.22,
    };

    const charScale = 1.0 + p3 * 0.03;
    this.els.shot5Char.style.transform = `translate3d(-50%, 0, 0) scale(${charScale.toFixed(4)})`;

    const ovX = 1.5 - p3 * 3.0;
    this.els.shot5Overlay.style.transform = `translate3d(${ovX.toFixed(3)}%, 0, 0)`;
  }

  applyAct4State(p4) {
    const scale = 1.0 + p4 * 0.03;
    this.els.shot6Char.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(4)})`;
  }

  applyPortfolioState(pPort) {
    if (pPort <= 0.001) {
      this.els.portfolio.style.opacity = '0';
      this.els.portfolio.style.visibility = 'hidden';
      this.els.portfolio.classList.remove('is-visible');
      return;
    }

    this.els.portfolio.style.visibility = 'visible';
    this.els.portfolio.style.opacity = '1';
    this.els.portfolio.classList.add('is-visible');

    if (this.els.portfolioHeader) {
      const hEased = powerOut(clamp01(pPort / 0.45), 3);
      const hy = (1 - hEased) * 40;
      const hBlur = quantizeBlur((1 - hEased) * 10);
      this.els.portfolioHeader.style.opacity = hEased.toFixed(3);
      this.els.portfolioHeader.style.transform = `translate3d(0, ${hy.toFixed(2)}px, 0)`;
      this.setFilterCached(
        'portHeader',
        this.els.portfolioHeader,
        hBlur > 0 ? `blur(${hBlur}px)` : 'none'
      );
    }

    this.els.portfolioCards.forEach((card, idx) => {
      const start = 0.08 + idx * 0.11;
      const local = clamp01((pPort - start) / 0.52);
      const eased = powerOut(local, 3);
      const y = (1 - eased) * 70;
      const blur = quantizeBlur((1 - eased) * 14);
      card.style.opacity = eased.toFixed(3);
      card.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      this.setFilterCached(`portCard${idx}`, card, blur > 0 ? `blur(${blur}px)` : 'none');
    });
  }

  applyProgress(p) {
    this.progress = p;
    this.mouseFrozen = false;
    const S = this.segments;

    const wheatLive = p >= S.ato1.start + S.ato1.len * 0.48 && p < S.ato2.end;
    const leavesLive = p >= S.ato2.start + S.ato2.len * 0.42 && p < S.heatShrink.start;
    this.setWheatActive(wheatLive);
    this.setLeavesActive(leavesLive);

    if (p < S.ato1.start) {
      // Ato I + Impact Shot-2
      this.webgl.hide();
      this.videoTransitions.hideAll();
      this.setActiveScene('scene-act1');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);

      const p1 = clamp01((p - S.shot1.start) / S.shot1.len);
      const impactP = clamp01((p - S.shot2.start) / S.shot2.len);
      this.mouseFrozen = impactP > 0.05;
      this.applyAct1State(p1, impactP, false);
    } else if (p < S.ato1.end) {
      // Transição Vídeo ato1.mp4 (mix-blend-mode: screen, 3x velocidade, áudio, push final 300ms)
      this.webgl.hide();
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      const t = (p - S.ato1.start) / S.ato1.len;
      const swapped = t >= 0.48;
      this.setActiveScene(swapped ? 'scene-act2' : 'scene-act1', [swapped ? 'scene-act1' : 'scene-act2']);
      this.applyAct1State(1, 1, true);
      this.applyAct2State(0, 0);
      this.videoTransitions.update('ato1', t, this.kinetic.timeScale);
    } else if (p < S.ato2.start) {
      // Ato II + Impact Shot-4
      this.webgl.hide();
      this.videoTransitions.hideAll();
      this.setActiveScene('scene-act2');
      this.applyPortfolioState(0);

      const p2 = clamp01((p - S.shot3.start) / S.shot3.len);
      const impactP = clamp01((p - S.shot4.start) / S.shot4.len);
      this.mouseFrozen = impactP > 0.05;
      this.applyAct2State(p2, impactP);
    } else if (p < S.ato2.end) {
      // Transição Vídeo ato2.mp4 (mix-blend-mode: screen, 3x velocidade, áudio)
      this.webgl.hide();
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      const t = (p - S.ato2.start) / S.ato2.len;
      const swapped = t >= 0.42;
      this.setActiveScene(swapped ? 'scene-act3' : 'scene-act2', [swapped ? 'scene-act2' : 'scene-act3']);
      this.applyAct2State(1, 1);
      this.applyAct3State(0);
      this.videoTransitions.update('ato2', t, this.kinetic.timeScale);
    } else if (p < S.heatShrink.start) {
      // Ato III: Rack Focus Bilateral
      this.webgl.hide();
      this.videoTransitions.hideAll();
      this.setActiveScene('scene-act3');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);

      const p3 = clamp01((p - S.shot5.start) / S.shot5.len);
      this.applyAct3State(p3);
    } else if (p < S.heatShrink.end) {
      // HeatShrink WebGL: Ato III -> Clímax Shot-6
      this.videoTransitions.hideAll();
      this.setActiveScene('scene-act3', ['scene-act4']);
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      this.applyAct3State(1);
      this.applyAct4State(0);

      const t = (p - S.heatShrink.start) / S.heatShrink.len;
      this.webgl.renderGlTransition(
        'heatShrink',
        'act3-to-act4',
        this.scenes.act3,
        this.scenes.act4,
        t,
        {
          bead: 0.74,
          creases: 0.76,
          heat: 0.85,
        }
      );
    } else if (p < S.ink.start) {
      // Clímax Shot-6 sobre branco puro
      this.webgl.hide();
      this.videoTransitions.hideAll();
      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);

      const p4 = clamp01((p - S.shot6.start) / S.shot6.len);
      this.applyAct4State(p4);
    } else if (p < S.ink.end) {
      // Ink Bleed Procedural (gotinhas naturais variadas espalhando para todos os extremos)
      this.videoTransitions.hideAll();
      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      this.applyAct4State(1);
      const tInk = (p - S.ink.start) / S.ink.len;
      this.webgl.renderInkBleed(this.scenes.act4, tInk);
    } else {
      // Portfólio emergente em #0A0B0E
      this.webgl.hide();
      this.videoTransitions.hideAll();
      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);

      const pPort = clamp01((p - S.portfolio.start) / S.portfolio.len);
      this.applyPortfolioState(pPort);
    }

    this.updateMouseParallax(this.kinetic.mouseX, this.kinetic.mouseY);
  }

  updateMouseParallax(mouseX, mouseY) {
    const activeId = this.currentActiveScene;
    const mx = this.mouseFrozen ? 0 : mouseX;
    const my = this.mouseFrozen ? 0 : mouseY;

    for (let i = 0; i < this.bgTargets.length; i++) {
      const item = this.bgTargets[i];
      if (item.sceneId !== activeId) continue;

      const base = this.bgScroll[activeId] || { x: 0, y: 0, scale: 1.22 };
      const tx = clamp(base.x + -mx * 2.4 * item.depth, -5.2, 5.2);
      const ty = clamp(base.y + -my * 2.0 * item.depth, -4.4, 4.4);
      const sx = base.scale + Math.abs(mx) * 0.018;
      const sy = base.scale + Math.abs(my) * 0.018;

      item.el.style.transform = `translate3d(${tx.toFixed(3)}%, ${ty.toFixed(3)}%, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
    }

    for (let i = 0; i < this.edgeTargets.length; i++) {
      const item = this.edgeTargets[i];
      if (item.sceneId !== activeId) continue;

      if (item.mode === 'bottom-right') {
        const stretch = 1.0 + Math.abs(mx) * 0.014 + Math.max(0, -my) * 0.012;
        item.el.style.transform = `translate3d(0px, 0px, 0px) scale(${stretch.toFixed(4)})`;
      } else {
        const tx = (-mx * 14 * item.depth).toFixed(2);
        const sx = (1.0 + Math.abs(mx) * 0.01).toFixed(4);
        const sy = (1.0 + Math.max(0, -my) * 0.016 * item.depth).toFixed(4);
        item.el.style.transform = `translate3d(${tx}px, 0px, 0px) scale(${sx}, ${sy})`;
      }
    }
  }
}
