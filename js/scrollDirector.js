import { DEFAULT_ENV } from './envConfig.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const clamp01 = (v) => clamp(v, 0, 1);
const powerOut = (t, pow = 4) => 1 - Math.pow(1 - clamp01(t), pow);
const quantizeBlur = (px) => (px < 0.2 ? 0 : Math.round(px * 2) / 2);

const SEED_CYCLE_SPECS = [
  { stagger: 0.0, span: 0.62, ampY: 16 },
  { stagger: 0.12, span: 0.62, ampY: 18 },
  { stagger: 0.24, span: 0.64, ampY: 14 },
  { stagger: 0.34, span: 0.6, ampY: 20 },
];

const LEAF_CYCLE_SPECS = [
  { stagger: 0.0, span: 0.62, ampY: 26 },
  { stagger: 0.1, span: 0.64, ampY: 32 },
  { stagger: 0.2, span: 0.64, ampY: 22 },
  { stagger: 0.28, span: 0.62, ampY: 28 },
  { stagger: 0.36, span: 0.6, ampY: 34 },
];

/**
 * Orquestra os 3 atos cinematográficos + clímax:
 * - Pacing com ciclos determinísticos de 3 passagens (shot-2(2).png, shot-3(2).riv, shot-5(3).png)
 *   garantindo todos os assets soltos 100% fora do viewport ao iniciar transições
 * - WebGL CloudDive (I->II), FlameWipe (II->III), HeatShrink (III->IV) + Ink Bleed (IV->Portfólio)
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
    webglTransitions,
  }) {
    this.env = env;
    this.kinetic = kineticEngine;
    this.rive = riveController;
    this.dust = groundDust;
    this.wheatRiv = wheatRivLayer;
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

    this._filterCache = new Map();

    const overscan = Number(this.env.BG_OVERSCAN_SCALE) || 1.22;
    this.bgScroll = {
      'scene-act1': { x: 0, y: 0, scale: overscan },
      'scene-act2': { x: 0, y: 0, scale: overscan },
      'scene-act3': { x: 0, y: 0, scale: overscan },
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

    this.seedWobbleTweens = [];
    this.seedClusters = [];
    this.seedsActive = null;

    this.wheatActive = null;

    this.leafFlutterTweens = [];
    this.leafGroups = [];
    this.leavesActive = null;

    this.segments = this.computeSegments();
  }

  getCycles() {
    return clamp(Math.round(Number(this.env.SHOT_ASSET_CYCLES) || 3), 1, 8);
  }

  computeSegments() {
    const cycles = this.getCycles();
    const weights = [
      ['shot1', 0.07],
      ['shot2', 0.04 * cycles],
      ['cloudDive', 0.07],
      ['shot3', 0.045 * cycles],
      ['shot4', 0.08],
      ['flameWipe', 0.07],
      ['shot5Trunk', 0.08],
      ['shot5Leaves', 0.045 * cycles],
      ['heatShrink', 0.07],
      ['shot6', 0.03],
      ['ink', 0.08],
      ['portfolio', 0.07],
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
      this.applyProgress(this.progress);
      return () => {
        this.isPortrait = false;
        this.wheatRiv?.resize();
        this.applyProgress(this.progress);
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
    // 1) Micro sementes no Shot-2 (travessia determinística por ciclo; wobble reage à velocidade)
    this.seedClusters = Array.from(document.querySelectorAll('#shot2-seeds-layer .seed-cluster'));
    this.seedClusters.forEach((cluster) => {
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
        this.seedWobbleTweens.push(wobble);
        this.kinetic.registerWindTween(wobble);
      });
    });

    // 2) Folhas no Ato III (travessia determinística por ciclo após tronco chegar ao fim; flutter reage à velocidade)
    this.leafGroups = Array.from(document.querySelectorAll('#act3-leaves .leaf-group'));
    this.leafGroups.forEach((group) => {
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
        this.leafFlutterTweens.push(flutter);
        this.kinetic.registerWindTween(flutter);
      });
    });

    this.applyShot2Seeds(0);
    this.setWheatActive(false);
    this.applyAct3Leaves(0);
  }

  applyShot2Seeds(phase) {
    const cycles = this.getCycles();
    const layer = this.els.shot2SeedsLayer;
    const w = layer ? Math.max(240, layer.clientWidth) : 560;
    const p = clamp01(phase);
    const inside = p > 0.002 && p < 0.998;

    if (this.seedsActive !== inside) {
      this.seedsActive = inside;
      if (inside) {
        this.seedWobbleTweens.forEach((t) => t.resume());
      } else {
        this.seedWobbleTweens.forEach((t) => t.pause());
      }
      if (layer) {
        layer.style.opacity = inside ? '1' : '0';
      }
    }

    const cycleFloat = p * cycles;
    const frac = cycleFloat - Math.floor(cycleFloat);

    for (let i = 0; i < this.seedClusters.length; i++) {
      const cluster = this.seedClusters[i];
      if (!inside) {
        const offX = p <= 0.002 ? -180 : w + 180;
        cluster.style.transform = `translate3d(${offX}px, 0px, 0)`;
        continue;
      }

      const spec = SEED_CYCLE_SPECS[i % SEED_CYCLE_SPECS.length];
      const localT = clamp01((frac - spec.stagger) / spec.span);
      const x = -160 + localT * (w + 320);
      const y = -8 + Math.sin(localT * Math.PI * 2 + i * 1.3) * spec.ampY + localT * 20;
      cluster.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }
  }

  applyAct3Leaves(phase) {
    const cycles = this.getCycles();
    const vw = document.documentElement.clientWidth || window.innerWidth || 1440;
    const p = clamp01(phase);
    const inside = p > 0.002 && p < 0.998;

    if (this.leavesActive !== inside) {
      this.leavesActive = inside;
      this.els.act3Leaves?.classList.toggle('is-live', inside);
      if (inside) {
        this.leafFlutterTweens.forEach((t) => t.resume());
      } else {
        this.leafFlutterTweens.forEach((t) => t.pause());
      }
    }

    const cycleFloat = p * cycles;
    const frac = cycleFloat - Math.floor(cycleFloat);

    for (let i = 0; i < this.leafGroups.length; i++) {
      const group = this.leafGroups[i];
      if (!inside) {
        const offX = p <= 0.002 ? vw + 180 : -340;
        group.style.transform = `translate3d(${offX}px, 0px, 0)`;
        continue;
      }

      const spec = LEAF_CYCLE_SPECS[i % LEAF_CYCLE_SPECS.length];
      const localT = clamp01((frac - spec.stagger) / spec.span);
      const x = vw + 160 - localT * (vw + 480);
      const y = -12 + Math.sin(localT * Math.PI * 2 + i * 1.7) * spec.ampY + localT * 28;
      group.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }
  }

  setWheatActive(active) {
    if (this.wheatActive === active) return;
    this.wheatActive = active;

    this.els.wheatBack?.classList.toggle('is-live', active);
    this.els.wheatFront?.classList.toggle('is-live', active);
    this.wheatRiv?.setActive(active);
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

  applyAct1State(p1, impactP, isTransitioning = false, seedCycleP = 0) {
    const overscan = Number(this.env.BG_OVERSCAN_SCALE) || 1.22;
    this.bgScroll['scene-act1'] = {
      x: -2.2 + p1 * 4.4,
      y: 1.0 - p1 * 2.0,
      scale: overscan,
    };

    // Personagem shot-1.riv 100% estático na cena (apenas escala base do .env)
    const charScale = Number(this.env.SHOT1_CHAR_SCALE) || 1.0;
    if (this.els.shot1Char) {
      this.els.shot1Char.style.transform = `translate3d(-50%, 0, 0) scale(${charScale.toFixed(4)})`;
    }

    // Única dandelion (shot-1.png) fora da tela no início, entra em zigue-zague só no scroll
    if (this.els.shot1DandelionWrap) {
      this.els.shot1DandelionWrap.style.opacity = isTransitioning ? '0' : '1';
    }
    if (this.els.shot1Dandelion) {
      const dScale = Number(this.env.SHOT1_DANDELION_SCALE) || 1.0;
      if (p1 <= 0.01) {
        this.els.shot1Dandelion.style.opacity = '0';
        this.els.shot1Dandelion.style.transform = `translate3d(0vw, -10dvh, 0) rotate(-14deg) scale(${dScale.toFixed(3)})`;
      } else {
        const fadeIn = clamp01((p1 - 0.01) / 0.14);
        const zig = Math.sin(p1 * Math.PI * 4.5);
        const baseSway = Number(this.env.SHOT1_DANDELION_SWAY_VW) || 6.5;
        const swayAmp = this.isPortrait ? baseSway * 0.7 : baseSway;
        const dX = 4 - p1 * 20 + zig * swayAmp;
        const dY = p1 * 175;
        const dRot = -10 + Math.cos(p1 * Math.PI * 4.5) * 18 + p1 * 16;
        this.els.shot1Dandelion.style.opacity = fadeIn.toFixed(3);
        this.els.shot1Dandelion.style.transform = `translate3d(${dX.toFixed(2)}vw, ${dY.toFixed(2)}dvh, 0) rotate(${dRot.toFixed(2)}deg) scale(${dScale.toFixed(3)})`;
      }
    }

    const focusRatio = powerOut(clamp01(impactP / 0.35), 2);
    const blur = quantizeBlur(15 * focusRatio);
    const bright = Math.round((1 - 0.7 * focusRatio) * 100) / 100;
    const filterStr = blur > 0 ? `blur(${blur}px) brightness(${bright})` : 'none';
    this.setFilterCached('act1Focus', this.els.act1Focus, filterStr);

    if (impactP > 0.001) {
      const slamT = powerOut(clamp01(impactP / 0.25), 4);
      const scale = 1.3 - 0.3 * slamT;
      const op = clamp01(impactP / 0.08);
      this.els.impactShot2.style.visibility = 'visible';
      this.els.impactShot2.style.opacity = op.toFixed(3);
      this.els.impactShot2.style.transform = `translate3d(-50%, -50%, 0) scale(${scale.toFixed(4)})`;
      this.applyShot2Seeds(isTransitioning ? 1.0 : seedCycleP);
    } else {
      this.els.impactShot2.style.opacity = '0';
      this.els.impactShot2.style.visibility = 'hidden';
      this.applyShot2Seeds(0);
    }
  }

  applyAct2State(p2, impactP, wheatCyclePhase = 0) {
    const overscan = Number(this.env.BG_OVERSCAN_SCALE) || 1.22;
    this.bgScroll['scene-act2'] = {
      x: 2.8 - p2 * 5.6,
      y: -0.8 + p2 * 1.6,
      scale: overscan + 0.02 - p2 * 0.03,
    };

    const charScale = Number(this.env.SHOT3_CHAR_SCALE) || 1.0;
    const charX = 1.6 - p2 * 3.2;
    this.els.shot3Char.style.transform = `translate3d(calc(-50% + ${charX.toFixed(3)}vw), 0, 0) scale(${charScale.toFixed(4)})`;

    const ovScale = Number(this.env.SHOT3_OVERLAY_SCALE) || 1.0;
    const ovX = 2.0 - p2 * 4.0;
    this.els.shot3Overlay.style.transform = `translate3d(${ovX.toFixed(3)}%, 0, 0) scale(${ovScale.toFixed(4)})`;

    this.wheatRiv?.setCycleProgress(wheatCyclePhase, this.getCycles());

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

  applyAct3State(trunkP, leavesP = 0) {
    // Rack Focus Bilateral conclui junto da chegada do tronco (1/3 -> 5/6)
    const backdropBlur = quantizeBlur(20 * (1 - trunkP));
    const trunkBlur = quantizeBlur(14 * trunkP);

    this.setFilterCached(
      'act3Backdrop',
      this.els.act3Backdrop,
      backdropBlur > 0 ? `blur(${backdropBlur}px)` : 'none'
    );

    const startVw = this.isPortrait
      ? 24.0
      : Number(this.env.SHOT5_TRUNK_START_VW) || 33.3333;
    const endVw = this.isPortrait
      ? 82.0
      : Number(this.env.SHOT5_TRUNK_END_VW) || 83.3333;
    const trunkVw = startVw + trunkP * (endVw - startVw);
    const trunkScale = Number(this.env.SHOT5_TRUNK_SCALE) || 1.0;

    this.els.macroTrunk.style.opacity = '1';
    this.els.macroTrunk.style.transform = `translate3d(calc(${trunkVw.toFixed(3)}vw - 65%), 0, 0) scale(${trunkScale.toFixed(4)})`;
    this.setFilterCached(
      'macroTrunk',
      this.els.macroTrunk,
      trunkBlur > 0 ? `blur(${trunkBlur}px)` : 'none'
    );

    const overscan = Number(this.env.BG_OVERSCAN_SCALE) || 1.22;
    const totalPan = trunkP * 0.65 + leavesP * 0.35;
    this.bgScroll['scene-act3'] = {
      x: -1.8 + totalPan * 3.6,
      y: 0,
      scale: overscan,
    };

    const baseCharScale = Number(this.env.SHOT5_CHAR_SCALE) || 1.0;
    const charScale = baseCharScale * (1.0 + totalPan * 0.03);
    this.els.shot5Char.style.transform = `translate3d(-50%, 0, 0) scale(${charScale.toFixed(4)})`;

    const ovScale = Number(this.env.SHOT5_OVERLAY_SCALE) || 1.0;
    const ovX = 1.5 - totalPan * 3.0;
    this.els.shot5Overlay.style.transform = `translate3d(${ovX.toFixed(3)}%, 0, 0) scale(${ovScale.toFixed(4)})`;

    // Folhas só contabilizam 3 ciclos DEPOIS que o tronco chega ao final (trunkP = 1)
    this.applyAct3Leaves(trunkP >= 0.999 ? leavesP : 0);
  }

  applyAct4State(p4) {
    if (this.isPortrait) {
      const offX = Number(this.env.SHOT6_MOBILE_OFFSET_X_PCT);
      const tx = Number.isFinite(offX) ? offX : -54;
      const baseScale = Number(this.env.SHOT6_MOBILE_SCALE) || 1.0;
      const scale = baseScale * (1.0 + p4 * 0.03);
      this.els.shot6Char.style.transform = `translate3d(${tx.toFixed(2)}%, 0, 0) scale(${scale.toFixed(4)})`;
    } else {
      const baseScale = Number(this.env.SHOT6_CHAR_SCALE) || 1.0;
      const scale = baseScale * (1.0 + p4 * 0.03);
      this.els.shot6Char.style.transform = `translate3d(0, 0, 0) scale(${scale.toFixed(4)})`;
    }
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
    const cycles = this.getCycles();

    const wheatLive = p >= S.shot3.start && p < S.flameWipe.start;
    this.setWheatActive(wheatLive);

    if (p < S.cloudDive.start) {
      // Ato I: Shot-1 (estático) + Impact Shot-2 (3 ciclos de micro sementes)
      this.webgl.hide();
      this.setActiveScene('scene-act1');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);

      const p1 = clamp01((p - S.shot1.start) / S.shot1.len);
      const shot2P = clamp01((p - S.shot2.start) / S.shot2.len);
      this.mouseFrozen = shot2P > 0.04;
      this.applyAct1State(p1, shot2P, false, shot2P);
    } else if (p < S.cloudDive.end) {
      // Transição WebGL CloudDive (último frame Ato I sem sementes -> primeiro frame Ato II sem trigo solto)
      this.setActiveScene('scene-act1', ['scene-act2']);
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      this.applyAct1State(1, 1, true, 1.0);
      this.applyAct2State(0, 0, 0);

      const t = (p - S.cloudDive.start) / S.cloudDive.len;
      this.webgl.renderGlTransition(
        'cloudDive',
        'act1-to-act2',
        this.scenes.act1,
        this.scenes.act2,
        t,
        {
          density: Number(this.env.CLOUDDIVE_DENSITY) || 0.88,
          shade: [0.62, 0.68, 0.78, 1.0],
        }
      );
    } else if (p < S.flameWipe.start) {
      // Ato II: Shot-3 (3 ciclos de shot-3(2).riv abaixo dos 3/5) + Impact Shot-4
      this.webgl.hide();
      this.setActiveScene('scene-act2');
      this.applyPortfolioState(0);

      const p3 = clamp01((p - S.shot3.start) / S.shot3.len);
      const impactP = clamp01((p - S.shot4.start) / S.shot4.len);
      const p2 = clamp01((p - S.shot3.start) / (S.shot3.len + S.shot4.len));
      this.mouseFrozen = impactP > 0.04;
      this.applyAct2State(p2, impactP, p3 * cycles);
    } else if (p < S.flameWipe.end) {
      // Transição WebGL FlameWipe (último frame Ato II sem trigo solto -> primeiro frame Ato III sem folhas)
      this.setActiveScene('scene-act2', ['scene-act3']);
      this.setEmberPlaying(true);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      this.applyAct2State(1, 1, cycles);
      this.applyAct3State(0, 0);

      const t = (p - S.flameWipe.start) / S.flameWipe.len;
      this.webgl.renderGlTransition(
        'flameWipe',
        'act2-to-act3',
        this.scenes.act2,
        this.scenes.act3,
        t,
        {
          direction: [0, 1],
          height: Number(this.env.FLAMEWIPE_HEIGHT) || 0.44,
          scorch: Number(this.env.FLAMEWIPE_SCORCH) || 0.75,
          glow: Number(this.env.FLAMEWIPE_GLOW) || 0.72,
          color: [1.0, 0.36, 0.06],
        }
      );
    } else if (p < S.heatShrink.start) {
      // Ato III: primeiro tronco vai 1/3 -> 5/6 (sem contar ciclos de folhas), depois 3 ciclos de folhas
      this.webgl.hide();
      this.setActiveScene('scene-act3');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);

      const trunkP = clamp01((p - S.shot5Trunk.start) / S.shot5Trunk.len);
      const leavesP = clamp01((p - S.shot5Leaves.start) / S.shot5Leaves.len);
      this.applyAct3State(trunkP, leavesP);
    } else if (p < S.heatShrink.end) {
      // Transição WebGL HeatShrink (último frame Ato III sem folhas -> primeiro frame Shot-6)
      this.setActiveScene('scene-act3', ['scene-act4']);
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      this.applyAct3State(1, 1);
      this.applyAct4State(0);

      const t = (p - S.heatShrink.start) / S.heatShrink.len;
      this.webgl.renderGlTransition(
        'heatShrink',
        'act3-to-act4',
        this.scenes.act3,
        this.scenes.act4,
        t,
        {
          bead: Number(this.env.HEATSHRINK_BEAD) || 0.74,
          creases: Number(this.env.HEATSHRINK_CREASES) || 0.76,
          heat: Number(this.env.HEATSHRINK_HEAT) || 0.85,
        }
      );
    } else if (p < S.ink.start) {
      // Clímax Shot-6 sobre branco puro
      this.webgl.hide();
      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);

      const p4 = clamp01((p - S.shot6.start) / S.shot6.len);
      this.applyAct4State(p4);
    } else if (p < S.ink.end) {
      // Ink Bleed Procedural (22 gotinhas naturais variadas espalhando para todos os extremos)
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
