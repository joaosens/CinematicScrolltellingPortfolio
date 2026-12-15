import { DEFAULT_ENV } from '../config/envConfig.js?v=20261213-15';

export const SHOT6_DIALOGUE_TIMINGS = Object.freeze({
  delaySec: 1.0,
  boxUnfoldSec: 0.62,
  textSlideDelaySec: 0.1,
  textSlideSec: 0.5,
  i: 0.18,
  have: 0.48,
  no: 1.55,
  enemies: 1.92,
  at: 2.18,
  all: 2.42,
  settle: 2.95,
});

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
 * - Física autônoma dos ciclos de vento (sem depender do scroll para mover)
 * - Gatilho de transição após 3 ciclos naturais + término do ciclo vigente fora do viewport
 * - Destino ao vivo em tempo real nas transições WebGL (CloudDive, FlameWipe, HeatShrink)
 * - Layout dinâmico do Shot-3 no desktop (2/5 cobertos + zero clipping em qualquer janela)
 */
export class ScrollDirector {
  constructor({
    env = DEFAULT_ENV,
    kineticEngine,
    riveController,
    groundDust,
    wheatRivLayer,
    webglTransitions,
    audioEngine,
    stage2Experience,
    ensureStage2,
  }) {
    this.env = env;
    this.kinetic = kineticEngine;
    this.rive = riveController;
    this.dust = groundDust;
    this.wheatRiv = wheatRivLayer;
    this.webgl = webglTransitions;
    this.audio = audioEngine || null;
    this.stage2 = stage2Experience || null;
    this.ensureStage2 = ensureStage2 || null;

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
      wheatMid: document.getElementById('canvas-wheat-mid'),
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
      shot6Balloon: document.getElementById('shot6-balloon'),
      shot6BalloonText: document.querySelector('#shot6-balloon .shot6-balloon__text'),
      prologueChrome: document.getElementById('prologue-chrome'),
      skipVeil: document.getElementById('prologue-skip-veil'),
    };

    const wordList = Array.from(document.querySelectorAll('#shot6-balloon .shot6-balloon__word'));
    this.shot6Words = {
      allList: wordList,
      byKey: Object.fromEntries(wordList.map((el) => [el.dataset.word || '', el])),
    };

    this.shot6Dialogue = {
      triggered: false,
      timeline: null,
      floatTween: null,
      triggerCount: 0,
    };

    this.currentActiveScene = 'scene-act1';
    this.isPreloading = true;
    this.mouseFrozen = false;
    this.isPortrait = false;
    this.rawProgress = 0;
    this.progress = 0;
    this.prevRawProgress = 0;
    this.lastForwardScrollTime = 0;
    this.scrollDirection = 1;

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
    this.seedCycle = {
      active: false,
      completedCycles: 0,
      cycleFrac: 0,
      parkedOut: true,
    };

    this.wheatActive = null;

    this.leafFlutterTweens = [];
    this.leafGroups = [];
    this.leavesActive = null;
    this.leafCycle = {
      active: false,
      completedCycles: 0,
      cycleFrac: 0,
      parkedOut: true,
    };

    this.gates = {
      shot2Released: false,
      shot3Released: false,
      shot5Released: false,
    };
    this.isReplaying = false;
    this.lastRegion = 'act1';
    this.transitionLatch = {
      minP: 0,
      untilMs: 0,
      region: null,
    };

    this.segments = this.computeSegments();
    this.onResizeHandler = () => {
      this.updateShot3Layout();
      if (window.ScrollTrigger) {
        window.ScrollTrigger.refresh();
      }
    };
  }

  getCycles() {
    return clamp(Math.round(Number(this.env.SHOT_ASSET_CYCLES) || 3), 1, 8);
  }

  computeSegments() {
    const cycles = this.getCycles();
    const shot6Weight = clamp(Number(this.env.SHOT6_SCROLL_WEIGHT) || 0.24, 0.03, 0.6);
    const inkWeight = clamp(Number(this.env.INK_SCROLL_WEIGHT) || 0.052, 0.02, 0.2);
    const stage2Weight = clamp(Number(this.env.STAGE2_SCROLL_WEIGHT) || 0.52, 0.2, 2.0);
    const weights = [
      ['shot1', 0.055],
      ['shot2', 0.032 * cycles],
      ['cloudDive', 0.055],
      ['shot3', 0.036 * cycles],
      ['shot4', 0.065],
      ['flameWipe', 0.055],
      ['shot5Trunk', 0.065],
      ['shot5Leaves', 0.036 * cycles],
      ['heatShrink', 0.055],
      ['shot6', shot6Weight],
      ['ink', inkWeight],
      ['portfolio', stage2Weight],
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

    window.addEventListener('resize', this.onResizeHandler, { passive: true });
    window.addEventListener(
      'wheel',
      (e) => {
        if (e.deltaY > 0) {
          this.lastForwardScrollTime = performance.now();
        }
      },
      { passive: true }
    );

    const mm = gsap.matchMedia();
    mm.add('(max-width: 768px), (orientation: portrait)', () => {
      this.isPortrait = true;
      this.updateShot3Layout();
      this.wheatRiv?.resize();
      this.applyProgress(this.rawProgress);
      return () => {
        this.isPortrait = false;
        this.updateShot3Layout();
        this.wheatRiv?.resize();
        this.applyProgress(this.rawProgress);
      };
    });

    this.updateShot3Layout();

    ScrollTrigger.create({
      trigger: '#scroll-track',
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        const vel = self.getVelocity();
        this.kinetic.updateFromScrollVelocity(vel);
        this.audio?.updateScrollVelocity(vel);
        if (self.progress > this.prevRawProgress + 0.0002 || vel > 4) {
          this.scrollDirection = 1;
          this.lastForwardScrollTime = performance.now();
        } else if (self.progress < this.prevRawProgress - 0.0002 || vel < -4) {
          this.scrollDirection = -1;
        }
        this.prevRawProgress = self.progress;
        this.applyProgress(self.progress);
      },
    });

    ScrollTrigger.refresh();
    this.applyProgress(0);
  }

  updateShot3Layout() {
    const ov = this.els.shot3Overlay;
    const ch = this.els.shot3Char;
    if (!ov || !ch) return;

    if (this.isPortrait) {
      ov.style.width = '';
      ov.style.height = '';
      ov.style.bottom = '';
      ov.style.left = '';
      this.wheatRiv?.computeHorizon();
      return;
    }

    const vw = document.documentElement.clientWidth || window.innerWidth || 1920;
    const vh = window.innerHeight || 1050;
    const widthPct = (Number(this.env.SHOT3_OVERLAY_WIDTH_PCT) || 116) / 100;
    // Mantém proporção exata 2:1 do artboard 1774x887 em qualquer janela desktop (zero clipping)
    const ovW = Math.round(Math.max(vw * widthPct, vh * 1.36));
    const ovH = Math.round(ovW / 2);

    const chRect = ch.getBoundingClientRect();
    const charH = chRect.height > 40 ? chRect.height : (vh * (Number(this.env.SHOT3_CHAR_HEIGHT_DVH) || 74)) / 100;
    const bottomDvh = Number(this.env.SHOT3_CHAR_BOTTOM_DVH) ?? -2;
    const bottomOffsetPx = (bottomDvh / 100) * vh;
    const visibleCharH = Math.max(120, charH + Math.min(0, bottomOffsetPx));

    // Cobertura exata de 2/5 (0.40) da altura visível do personagem no desktop
    const coverRatio = clamp(Number(this.env.SHOT3_OVERLAY_COVER_RATIO) || 0.4, 0.25, 0.7);
    const targetWheatTopFromBottom = visibleCharH * coverRatio;
    const wheatContentRatioFromBottom = 0.425; // Denso começa ~57.5% de cima = 42.5% de baixo
    const overlayBottomPx = Math.round(targetWheatTopFromBottom - ovH * wheatContentRatioFromBottom);

    ov.style.left = '50%';
    ov.style.width = `${ovW}px`;
    ov.style.height = `${ovH}px`;
    ov.style.bottom = `${overlayBottomPx}px`;

    this.wheatRiv?.computeHorizon();
  }

  initWindLoops(gsap) {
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

    this.renderSeedPositions(0, true);
    this.setWheatActive(false);
    this.renderLeafPositions(0, true);
  }

  isScrollEngaged(gateProgress) {
    const recentForward = performance.now() - this.lastForwardScrollTime < 900;
    return this.rawProgress >= gateProgress - 0.008 || (recentForward && this.scrollDirection > 0);
  }

  resetSeedCycle() {
    this.seedCycle.completedCycles = 0;
    this.seedCycle.cycleFrac = 0;
    this.seedCycle.parkedOut = true;
    this.renderSeedPositions(0, true);
  }

  resetLeafCycle() {
    this.leafCycle.completedCycles = 0;
    this.leafCycle.cycleFrac = 0;
    this.leafCycle.parkedOut = true;
    this.renderLeafPositions(0, true);
  }

  renderSeedPositions(cycleFrac, parkedOut) {
    const layer = this.els.shot2SeedsLayer;
    const w = layer ? Math.max(240, layer.clientWidth) : 560;
    const visible = !parkedOut;

    if (this.seedsActive !== visible) {
      this.seedsActive = visible;
      if (visible) {
        this.seedWobbleTweens.forEach((t) => t.resume());
      } else {
        this.seedWobbleTweens.forEach((t) => t.pause());
      }
      if (layer) {
        layer.style.opacity = visible ? '1' : '0';
      }
    }

    for (let i = 0; i < this.seedClusters.length; i++) {
      const cluster = this.seedClusters[i];
      if (parkedOut) {
        cluster.style.transform = `translate3d(${w + 180}px, 0px, 0)`;
        continue;
      }

      const spec = SEED_CYCLE_SPECS[i % SEED_CYCLE_SPECS.length];
      const localT = clamp01((cycleFrac - spec.stagger) / spec.span);
      const x = -160 + localT * (w + 340);
      const y = -8 + Math.sin(localT * Math.PI * 2 + i * 1.3) * spec.ampY + localT * 20;
      cluster.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }
  }

  renderLeafPositions(cycleFrac, parkedOut) {
    const vw = document.documentElement.clientWidth || window.innerWidth || 1440;
    const visible = !parkedOut;

    if (this.leavesActive !== visible) {
      this.leavesActive = visible;
      this.els.act3Leaves?.classList.toggle('is-live', visible);
      if (visible) {
        this.leafFlutterTweens.forEach((t) => t.resume());
      } else {
        this.leafFlutterTweens.forEach((t) => t.pause());
      }
    }

    for (let i = 0; i < this.leafGroups.length; i++) {
      const group = this.leafGroups[i];
      if (parkedOut) {
        group.style.transform = 'translate3d(-340px, 0px, 0)';
        continue;
      }

      const spec = LEAF_CYCLE_SPECS[i % LEAF_CYCLE_SPECS.length];
      const localT = clamp01((cycleFrac - spec.stagger) / spec.span);
      const x = vw + 160 - localT * (vw + 500);
      const y = -12 + Math.sin(localT * Math.PI * 2 + i * 1.7) * spec.ampY + localT * 28;
      group.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0)`;
    }
  }

  setWheatActive(active) {
    if (this.wheatActive === active) return;
    this.wheatActive = active;

    this.els.wheatBack?.classList.toggle('is-live', active);
    this.els.wheatMid?.classList.toggle('is-live', active);
    this.els.wheatFront?.classList.toggle('is-live', active);
    this.wheatRiv?.setActive(active);
  }

  setActiveScene(sceneId, extraActiveScenes = []) {
    if (this.currentActiveScene !== sceneId) {
      this.currentActiveScene = sceneId;
      Object.values(this.scenes).forEach((el) => {
        el.classList.toggle('is-active', Boolean(sceneId) && el.id === sceneId);
      });
    }
    const activeIds = sceneId ? [sceneId, ...extraActiveScenes] : extraActiveScenes;
    this.rive.setActiveScenes(activeIds);
    this.dust?.setActive(sceneId === 'scene-act1');
  }

  /**
   * Rolagem suave até o topo (Ato I) para replay completo sem estalos de áudio nem travamento do ScrollTrigger.
   */
  replayToTop() {
    this.isReplaying = true;
    this.transitionLatch = { minP: 0, untilMs: 0, region: null };
    this.resetShot6Dialogue();
    this.webgl?.hide();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /**
   * Rolagem suave para qualquer progresso normalizado dentro da Etapa 2 (0..1).
   * @param {number} pStage2Target
   */
  scrollToStage2Progress(pStage2Target) {
    this.gates.shot2Released = true;
    this.gates.shot3Released = true;
    this.gates.shot5Released = true;
    this.transitionLatch = { minP: 0, untilMs: 0, region: null };
    const S = this.segments;
    const p = S.portfolio.start + S.portfolio.len * clamp01(pStage2Target);
    const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: Math.round(maxY * clamp01(p)), behavior: 'smooth' });
  }

  scrollToStage2Footer() {
    this.scrollToStage2Progress(0.995);
  }

  /**
   * Escape Hatch do Prólogo -> Etapa 2 Frame 1 sem quebrar ScrollTrigger nem áudio.
   */
  async skipPrologueToStage2() {
    await this.ensureStage2?.();
    const S = this.segments;
    const targetP = S.portfolio.start + S.portfolio.len * 0.06;
    const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const targetY = Math.ceil(maxY * clamp01(targetP));

    this.audio?.transitionToStage2?.();
    const veil = this.els.skipVeil;
    const { gsap } = window;

    const performJump = () => {
      this.gates.shot2Released = true;
      this.gates.shot3Released = true;
      this.gates.shot5Released = true;
      this.transitionLatch = {
        minP: S.portfolio.start,
        untilMs: performance.now() + 900,
        region: 'stage2',
      };
      this.resetShot6Dialogue();
      this.webgl?.hide();
      this.setEmberPlaying(false);
      this.setWheatActive(false);
      this.prevRawProgress = targetP;
      this.rawProgress = targetP;
      window.scrollTo({ top: targetY, behavior: 'instant' });
      this.applyProgress(targetP);
      if (window.ScrollTrigger) {
        window.ScrollTrigger.update();
      }
    };

    if (gsap && veil) {
      gsap.killTweensOf(veil);
      gsap.to(veil, {
        opacity: 1,
        duration: 0.24,
        ease: 'power2.inOut',
        onComplete: () => {
          performJump();
          gsap.to(veil, {
            opacity: 0,
            duration: 0.44,
            delay: 0.05,
            ease: 'power2.out',
          });
        },
      });
    } else {
      performJump();
    }
  }

  setEmberPlaying(shouldPlay) {
    const vid = this.els.emberVideo;
    if (!vid) return;
    if (shouldPlay) {
      if (vid.readyState === 0) {
        vid.load();
      }
      if (vid.paused) {
        vid.play().catch(() => {});
      }
    } else if (!vid.paused) {
      vid.pause();
    }
  }

  nudgeScrollTo(targetProgress) {
    const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const targetY = Math.ceil(maxY * clamp01(targetProgress)) + 2;
    if (window.scrollY < targetY) {
      window.scrollTo({ top: targetY, behavior: 'auto' });
    }
  }

  tick(dt, timeScale = 1.0) {
    const S = this.segments;
    const cycles = this.getCycles();

    // 1) Sementes do Shot-2: física autônoma contínua sem depender do scroll
    if (this.seedCycle.active && !this.seedCycle.parkedOut) {
      const dur2 = Math.max(1.2, Number(this.env.CYCLE_DURATION_SHOT2_SEC) || 3.4);
      this.seedCycle.cycleFrac += (dt * timeScale) / dur2;
      if (this.seedCycle.cycleFrac >= 1.0) {
        const done = Math.floor(this.seedCycle.cycleFrac);
        this.seedCycle.completedCycles += done;
        this.seedCycle.cycleFrac -= done;

        const readyGate = this.isScrollEngaged(S.cloudDive.start);
        if (readyGate && this.seedCycle.completedCycles >= cycles) {
          const targetP = S.cloudDive.start + 0.01;
          this.seedCycle.parkedOut = true;
          this.seedCycle.cycleFrac = 0;
          this.gates.shot2Released = true;
          this.transitionLatch = {
            minP: targetP,
            untilMs: performance.now() + 650,
            region: 'trans-cloudDive',
          };
          this.renderSeedPositions(0, true);
          this.nudgeScrollTo(targetP);
          this.applyProgress(Math.max(this.rawProgress, targetP));
        }
      }
      if (!this.seedCycle.parkedOut) {
        this.renderSeedPositions(this.seedCycle.cycleFrac, false);
      }
    }

    // 2) Trigos overlay/shot-3(2).riv: física autônoma em 3 planos de profundidade
    if (this.wheatRiv && this.wheatActive) {
      const wantsS3 = !this.gates.shot3Released && this.isScrollEngaged(S.shot4.start);
      this.wheatRiv.setWantsTransition(wantsS3, () => {
        if (!this.gates.shot3Released) {
          const targetP = S.shot4.start + 0.008;
          this.gates.shot3Released = true;
          this.transitionLatch = {
            minP: targetP,
            untilMs: performance.now() + 550,
            region: 'act2',
          };
          this.nudgeScrollTo(targetP);
          this.applyProgress(Math.max(this.rawProgress, targetP));
        }
      });
      this.wheatRiv.tick(dt, timeScale);
    }

    // 3) Folhas shot-5(3).png: física autônoma após tronco chegar ao fim (5/6)
    if (this.leafCycle.active && !this.leafCycle.parkedOut) {
      const dur5 = Math.max(1.2, Number(this.env.CYCLE_DURATION_SHOT5_SEC) || 4.2);
      this.leafCycle.cycleFrac += (dt * timeScale) / dur5;
      if (this.leafCycle.cycleFrac >= 1.0) {
        const done = Math.floor(this.leafCycle.cycleFrac);
        this.leafCycle.completedCycles += done;
        this.leafCycle.cycleFrac -= done;

        const readyGate = this.isScrollEngaged(S.heatShrink.start);
        if (readyGate && this.leafCycle.completedCycles >= cycles) {
          const targetP = S.heatShrink.start + 0.01;
          this.leafCycle.parkedOut = true;
          this.leafCycle.cycleFrac = 0;
          this.gates.shot5Released = true;
          this.transitionLatch = {
            minP: targetP,
            untilMs: performance.now() + 600,
            region: 'trans-heatShrink',
          };
          this.renderLeafPositions(0, true);
          this.nudgeScrollTo(targetP);
          this.applyProgress(Math.max(this.rawProgress, targetP));
        }
      }
      if (!this.leafCycle.parkedOut) {
        this.renderLeafPositions(this.leafCycle.cycleFrac, false);
      }
    }
  }

  applyAct1State(p1, impactP, isTransitioning = false) {
    const overscan = Number(this.env.BG_OVERSCAN_SCALE) || 1.22;
    // Cenário verticalmente ancorado no Shot-1 para não descolar da criança estática
    this.bgScroll['scene-act1'] = {
      x: -2.2 + p1 * 4.4,
      y: 0,
      scale: overscan,
    };

    const charScale = Number(this.env.SHOT1_CHAR_SCALE) || 1.0;
    if (this.els.shot1Char) {
      this.els.shot1Char.style.transform = `translate3d(-50%, 0, 0) scale(${charScale.toFixed(4)})`;
    }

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

      if (!isTransitioning && !this.gates.shot2Released) {
        if (!this.seedCycle.active) {
          this.seedCycle.active = true;
          this.seedCycle.parkedOut = false;
        }
      } else {
        this.seedCycle.active = false;
        this.seedCycle.parkedOut = true;
        this.renderSeedPositions(0, true);
      }
    } else {
      this.els.impactShot2.style.opacity = '0';
      this.els.impactShot2.style.visibility = 'hidden';
      this.seedCycle.active = false;
      this.renderSeedPositions(0, true);
    }
  }

  applyAct2State(p2, impactP, isTransitioning = false) {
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
    if (this.isPortrait) {
      this.els.shot3Overlay.style.transform = `translate3d(${ovX.toFixed(3)}%, 0, 0) scale(${ovScale.toFixed(4)})`;
    } else {
      this.els.shot3Overlay.style.transform = `translate3d(calc(-50% + ${ovX.toFixed(3)}%), 0, 0) scale(${ovScale.toFixed(4)})`;
    }

    if (isTransitioning) {
      this.wheatRiv?.parkOutside();
    }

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

  applyAct3State(trunkP, leavesScrollP = 0, isTransitioning = false) {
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
    const totalPan = trunkP * 0.65 + leavesScrollP * 0.35;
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

    // Folhas só ativam seus ciclos autônomos APÓS o tronco chegar ao fim (5/6)
    if (!isTransitioning && trunkP >= 0.999 && !this.gates.shot5Released) {
      if (!this.leafCycle.active) {
        this.leafCycle.active = true;
        this.leafCycle.parkedOut = false;
      }
    } else {
      this.leafCycle.active = false;
      if (isTransitioning || trunkP < 0.999 || this.gates.shot5Released) {
        this.leafCycle.parkedOut = true;
        this.renderLeafPositions(0, true);
      }
    }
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

  applyPortfolioState(pPort, visible = false) {
    if (!this.stage2) return;
    if (!visible) {
      this.stage2.setVisible(false);
      return;
    }
    this.stage2.setVisible(true);
    this.stage2.updateProgress(pPort);
  }

  setPreloading(active) {
    this.isPreloading = Boolean(active);
    if (this.els.prologueChrome) {
      this.els.prologueChrome.classList.toggle('is-visible', !this.isPreloading && this.progress < this.segments.ink.start);
    }
    if (!this.isPreloading) {
      window.ScrollTrigger?.refresh(true);
      this.applyProgress(this.rawProgress);
    }
  }

  resolveEffectiveProgress(rawP) {
    const S = this.segments;
    // Se usuário voltar o scroll para antes do início de cada ato, reseta o gate e ciclos
    if (rawP < S.shot2.start - 0.01) {
      if (this.gates.shot2Released || this.seedCycle.completedCycles > 0) {
        this.gates.shot2Released = false;
        this.resetSeedCycle();
      }
    }
    if (rawP < S.shot3.start - 0.01) {
      if (this.gates.shot3Released || (this.wheatRiv && this.wheatRiv.completedCycles > 0)) {
        this.gates.shot3Released = false;
        this.wheatRiv?.resetCycles();
      }
    }
    if (rawP < S.shot5Trunk.start - 0.01) {
      if (this.gates.shot5Released || this.leafCycle.completedCycles > 0) {
        this.gates.shot5Released = false;
        this.resetLeafCycle();
      }
    }

    if (this.isReplaying && rawP <= 0.015) {
      this.isReplaying = false;
      this.gates.shot2Released = false;
      this.gates.shot3Released = false;
      this.gates.shot5Released = false;
      this.resetSeedCycle();
      this.wheatRiv?.resetCycles();
      this.resetLeafCycle();
    }

    let p = rawP;
    if (!this.isReplaying) {
      if (performance.now() < this.transitionLatch.untilMs && this.scrollDirection >= 0) {
        p = Math.max(p, this.transitionLatch.minP);
      }

      // Histerese monotônica na transição CloudDive (elimina flash/snap-back ao quadro do Shot-2)
      if (
        this.lastRegion === 'trans-cloudDive' &&
        this.gates.shot2Released &&
        p < S.cloudDive.start &&
        !(this.scrollDirection < 0 && rawP < S.cloudDive.start - 0.009)
      ) {
        p = S.cloudDive.start + 0.002;
      }

      if (!this.gates.shot2Released && p > S.cloudDive.start - 0.0005) {
        p = S.cloudDive.start - 0.0005;
      } else if (!this.gates.shot3Released && p > S.shot4.start - 0.0005) {
        p = S.shot4.start - 0.0005;
      } else if (!this.gates.shot5Released && p > S.heatShrink.start - 0.0005) {
        p = S.heatShrink.start - 0.0005;
      }
    }

    return p;
  }

  applyProgress(rawP) {
    if (this.isPreloading) {
      this.rawProgress = 0;
      this.progress = 0;
      this.mouseFrozen = true;
      return;
    }
    const safeRawP = Number.isFinite(rawP) ? rawP : 0;
    this.rawProgress = clamp01(safeRawP);
    const p = this.resolveEffectiveProgress(this.rawProgress);
    this.progress = p;
    this.mouseFrozen = false;
    const S = this.segments;

    if (this.els.prologueChrome) {
      this.els.prologueChrome.classList.toggle('is-visible', p < S.ink.start);
    }

    const wheatLive = p >= S.shot3.start && p < S.shot4.start && !this.gates.shot3Released;
    this.setWheatActive(wheatLive);

    if (p < S.shot6.start - 0.002) {
      this.resetShot6Dialogue();
    }

    if (p < S.cloudDive.start) {
      // Ato I: Shot-1 (estático + ancorado) + Impact Shot-2 (ciclos autônomos de sementes)
      this.lastRegion = 'act1';
      this.webgl.hide();
      this.setActiveScene('scene-act1');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0, false);

      const p1 = clamp01((p - S.shot1.start) / S.shot1.len);
      const shot2P = clamp01((p - S.shot2.start) / S.shot2.len);
      this.mouseFrozen = shot2P > 0.04;
      this.applyAct1State(p1, shot2P, false);
      this.audio?.updateTimelineState({ region: 'act1' });
    } else if (p < S.cloudDive.end) {
      // Transição WebGL CloudDive: captura segura antes de desativar Ato I + destino AO VIVO do Ato II
      this.lastRegion = 'trans-cloudDive';
      this.mouseFrozen = true;
      this.applyAct1State(1, 1, true);
      this.setActiveScene('scene-act1', ['scene-act2']);
      this.webgl.ensureFromCaptured('act1-to-act2', this.scenes.act1);

      this.setActiveScene('scene-act2');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0, false);
      this.applyAct2State(0, 0, true);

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
      this.audio?.updateTimelineState({ region: 'trans-cloudDive', transitionProgress: t });
    } else if (p < S.flameWipe.start) {
      // Ato II: Shot-3 (3 planos autônomos de shot-3(2).riv) + Impact Shot-4
      this.lastRegion = 'act2';
      this.webgl.hide();
      this.setActiveScene('scene-act2');
      this.applyPortfolioState(0, false);

      // Pré-carrega o vídeo ember apenas ao entrar no Ato II (preload="none" no HTML para otimizar First Load)
      if (this.els.emberVideo && this.els.emberVideo.readyState === 0) {
        this.els.emberVideo.load();
      }

      const impactP = clamp01((p - S.shot4.start) / S.shot4.len);
      const p2 = clamp01((p - S.shot3.start) / (S.shot3.len + S.shot4.len));
      const burningActive = p >= S.shot4.start;
      this.mouseFrozen = impactP > 0.04;
      this.applyAct2State(p2, impactP, burningActive);
      this.audio?.updateTimelineState({ region: 'act2', burningActive });
    } else if (p < S.flameWipe.end) {
      // Transição WebGL FlameWipe original (Ato II -> Ato III): origem congelada + destino AO VIVO
      this.lastRegion = 'trans-flameWipe';
      this.mouseFrozen = true;
      this.applyAct2State(1, 1, true);
      this.setActiveScene('scene-act2', ['scene-act3']);
      this.webgl.ensureFromCaptured('act2-to-act3', this.scenes.act2);

      this.setActiveScene('scene-act3');
      this.setEmberPlaying(true);
      this.applyPortfolioState(0, false);
      this.applyAct3State(0, 0, true);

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
      this.audio?.updateTimelineState({ region: 'trans-flameWipe', transitionProgress: t });
    } else if (p < S.heatShrink.start) {
      // Ato III: tronco 1/3 -> 5/6 e depois ciclos autônomos de folhas
      this.lastRegion = 'act3-shot5';
      this.webgl.hide();
      this.setActiveScene('scene-act3');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0, false);

      const trunkP = clamp01((p - S.shot5Trunk.start) / S.shot5Trunk.len);
      const leavesP = clamp01((p - S.shot5Leaves.start) / S.shot5Leaves.len);
      this.applyAct3State(trunkP, leavesP, false);

      const wasShot5 = Boolean(this.audio?.shot5Active);
      this.audio?.updateTimelineState({ region: 'act3-shot5', shot5Active: true });
      if (!wasShot5 && this.audio && typeof this.rive?.getShot5BreathPhase === 'function') {
        const phase = this.rive.getShot5BreathPhase();
        if (phase >= 0 && phase < 3.45) {
          this.audio.triggerBreath(phase);
        }
      }
    } else if (p < S.heatShrink.end) {
      // Transição WebGL HeatShrink: origem congelada do Ato III + destino AO VIVO do Shot-6
      this.lastRegion = 'trans-heatShrink';
      this.mouseFrozen = true;
      this.applyAct3State(1, 1, true);
      this.setActiveScene('scene-act3', ['scene-act4']);
      this.webgl.ensureFromCaptured('act3-to-act4', this.scenes.act3);

      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0, false);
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
      this.audio?.updateTimelineState({ region: 'trans-heatShrink', transitionProgress: t });
    } else if (p < S.ink.start) {
      // Clímax Shot-6 sobre branco puro
      this.lastRegion = 'shot6';
      this.webgl.hide();
      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0, false);

      const p4 = clamp01((p - S.shot6.start) / S.shot6.len);
      this.applyAct4State(p4);
      this.triggerShot6Dialogue();
      if (this.shot6Dialogue.floatTween?.paused()) {
        this.shot6Dialogue.floatTween.resume();
      }
      this.audio?.updateTimelineState({ region: 'shot6' });
    } else if (p < S.ink.end) {
      // Ink Bleed Orgânico + pré-aquecimento da Etapa 2 atrás do canvas (zero blackout no handoff)
      this.lastRegion = 'ink';
      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);
      this.mouseFrozen = true;
      this.shot6Dialogue.floatTween?.pause();

      this.applyAct4State(1);
      const tInk = (p - S.ink.start) / S.ink.len;
      if (tInk >= 0.35) {
        this.ensureStage2?.();
      }
      this.applyPortfolioState(0, tInk >= 0.90);
      this.webgl.renderInkBleed(this.scenes.act4, tInk);
      this.audio?.updateTimelineState({ region: 'ink', inkProgress: tInk });
    } else {
      // Etapa 2 dimensional em Three.js + Footer + retorno sonoro progressivo ao longo do Frame 1
      this.lastRegion = 'stage2';
      this.webgl.hide();
      this.setEmberPlaying(false);
      if (!this.stage2) {
        this.ensureStage2?.();
      }

      const pPort = clamp01((p - S.portfolio.start) / S.portfolio.len);
      // Pausa todas as instâncias Rive quando a Etapa 2 está em tela para zero consumo de CPU
      this.setActiveScene(pPort > 0.02 ? null : 'scene-act4');
      this.applyPortfolioState(pPort, true);
      const audioRecovery = clamp01(pPort / 0.14);
      const footerProgress = clamp01((pPort - 0.922) / 0.056);
      this.audio?.updateTimelineState({
        region: 'stage2',
        stage2Progress: audioRecovery,
        footerProgress,
      });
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
      const yFactor = activeId === 'scene-act1' ? 0.55 : 2.0;
      const ty = clamp(base.y + -my * yFactor * item.depth, -4.4, 4.4);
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

  /**
   * Dispara uma única vez (sem scrub) a sequência fluida estilo Notturno no Shot 6:
   * delay configurável -> flip-page.mp3 + abertura fluida da caixa + slide interno do texto + voz ecoada + carmesim.
   */
  triggerShot6Dialogue() {
    if (this.shot6Dialogue.triggered) return;
    const balloon = this.els.shot6Balloon;
    const balloonText = this.els.shot6BalloonText;
    const { gsap } = window;
    if (!balloon || !gsap) return;

    this.shot6Dialogue.triggered = true;
    this.shot6Dialogue.triggerCount += 1;

    if (this.shot6Dialogue.floatTween) {
      this.shot6Dialogue.floatTween.kill();
      this.shot6Dialogue.floatTween = null;
    }

    const words = this.shot6Words.byKey;
    const setWordsCrimson = (keys, active) => {
      for (let i = 0; i < keys.length; i++) {
        const el = words[keys[i]];
        if (el) el.classList.toggle('is-crimson', active);
      }
    };

    const T = SHOT6_DIALOGUE_TIMINGS;
    const envDelay = Number(this.env.AUDIO_SHOT6_DELAY_SEC);
    const delaySec = Number.isFinite(envDelay) ? clamp(envDelay, 0, 5) : T.delaySec;

    if (balloonText) {
      gsap.set(balloonText, { x: -22, opacity: 0 });
    }

    const tl = gsap.timeline({ delay: delaySec });

    tl.set(balloon, { visibility: 'visible' })
      .call(() => {
        this.audio?.playFlipPage();
        this.audio?.playShot6Voice();
      })
      .fromTo(
        balloon,
        {
          x: -44,
          y: 14,
          scaleX: 0.56,
          scaleY: 0.78,
          opacity: 0,
        },
        {
          x: 0,
          y: 0,
          scaleX: 1,
          scaleY: 1,
          opacity: 1,
          duration: T.boxUnfoldSec,
          ease: 'expo.out',
        },
        0
      );

    if (balloonText) {
      tl.fromTo(
        balloonText,
        { x: -22, opacity: 0 },
        { x: 0, opacity: 1, duration: T.textSlideSec, ease: 'power3.out' },
        T.textSlideDelaySec
      );
    }

    tl.call(
      () => {
        if (!this.shot6Dialogue.triggered) return;
        this.shot6Dialogue.floatTween = gsap.to(balloon, {
          y: -3,
          duration: 2.8,
          ease: 'sine.inOut',
          repeat: -1,
          yoyo: true,
        });
      },
      null,
      T.boxUnfoldSec + 0.02
    )
      .call(() => setWordsCrimson(['i'], true), null, T.i)
      .call(() => setWordsCrimson(['have'], true), null, T.have)
      .call(
        () => {
          setWordsCrimson(['i', 'have'], false);
          setWordsCrimson(['no'], true);
        },
        null,
        T.no
      )
      .call(() => setWordsCrimson(['enemies'], true), null, T.enemies)
      .call(() => setWordsCrimson(['at'], true), null, T.at)
      .call(() => setWordsCrimson(['all'], true), null, T.all)
      .call(() => setWordsCrimson(['at', 'all'], false), null, T.settle);

    this.shot6Dialogue.timeline = tl;
  }

  /**
   * Reseta balão, movimento contínuo, timeline pendente e áudio do Shot 6 no scroll reverso sem vazar timers.
   */
  resetShot6Dialogue() {
    if (!this.shot6Dialogue.triggered && !this.shot6Dialogue.timeline && !this.shot6Dialogue.floatTween) {
      return;
    }

    if (this.shot6Dialogue.timeline) {
      this.shot6Dialogue.timeline.kill();
      this.shot6Dialogue.timeline = null;
    }
    if (this.shot6Dialogue.floatTween) {
      this.shot6Dialogue.floatTween.kill();
      this.shot6Dialogue.floatTween = null;
    }
    this.shot6Dialogue.triggered = false;

    const balloon = this.els.shot6Balloon;
    const balloonText = this.els.shot6BalloonText;
    const { gsap } = window;
    if (balloon && gsap) {
      gsap.set(balloon, {
        x: -44,
        y: 14,
        scaleX: 0.56,
        scaleY: 0.78,
        opacity: 0,
        visibility: 'hidden',
      });
    }
    if (balloonText && gsap) {
      gsap.set(balloonText, {
        x: -22,
        opacity: 0,
      });
    }

    for (let i = 0; i < this.shot6Words.allList.length; i++) {
      this.shot6Words.allList[i].classList.remove('is-crimson');
    }

    this.audio?.stopShot6Dialogue();
  }
}
