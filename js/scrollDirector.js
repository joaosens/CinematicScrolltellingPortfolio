/**
 * ScrollDirector — Direção Cinematográfica Master (GSAP ScrollTrigger)
 * Orquestra os 3 Atos, Impact Panels (Focus Pull + Slam + Frame Break),
 * Transições WebGL (Sandblast, HeatShrink, Ink Bleed), Rack Focus Bilateral
 * e a emergência dos Cards do Portfólio.
 */

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const powerOut = (t, pow = 4) => 1 - Math.pow(1 - clamp01(t), pow);

export class ScrollDirector {
  constructor({ kineticEngine, riveController, groundDust, webglTransitions }) {
    this.kinetic = kineticEngine;
    this.rive = riveController;
    this.dust = groundDust;
    this.webgl = webglTransitions;

    this.scenes = {
      act1: document.getElementById('scene-act1'),
      act2: document.getElementById('scene-act2'),
      act3: document.getElementById('scene-act3'),
      act4: document.getElementById('scene-act4'),
    };

    this.els = {
      act1Focus: document.getElementById('act1-focus-target'),
      shot1Bg: document.querySelector('.shot1-bg'),
      shot1Char: document.querySelector('.shot1-character'),
      shot1Dandelion: document.getElementById('shot1-dandelion'),
      impactShot2: document.getElementById('impact-shot2'),

      act2Focus: document.getElementById('act2-focus-target'),
      shot3Bg: document.querySelector('.shot3-bg'),
      shot3Char: document.querySelector('.shot3-character'),
      shot3Overlay: document.querySelector('.shot3-overlay-rive'),
      impactShot4: document.getElementById('impact-shot4'),
      emberVideo: document.getElementById('shot4-ember-video'),

      act3Backdrop: document.getElementById('act3-backdrop-group'),
      shot5Bg: document.querySelector('.shot5-bg'),
      shot5Char: document.querySelector('.shot5-character'),
      shot5Overlay: document.querySelector('.shot5-overlay-rive'),
      macroTrunk: document.getElementById('act3-macro-trunk'),

      shot6Char: document.querySelector('.shot6-character'),
      portfolio: document.getElementById('portfolio-section'),
      portfolioCards: Array.from(document.querySelectorAll('.portfolio-card')),
    };

    this.currentActiveScene = 'scene-act1';
    this.mouseFrozen = false;
    this.progress = 0;

    this.parallaxLayers = [];
    this.collectParallaxLayers();
  }

  collectParallaxLayers() {
    document.querySelectorAll('.scene [data-parallax-depth]').forEach((el) => {
      const scene = el.closest('.scene');
      this.parallaxLayers.push({
        el,
        sceneId: scene ? scene.id : '',
        depth: parseFloat(el.dataset.parallaxDepth || '0.5'),
      });
    });
  }

  init() {
    const { gsap, ScrollTrigger } = window;
    if (!gsap || !ScrollTrigger) {
      console.error('[ScrollDirector] GSAP ou ScrollTrigger ausente.');
      return;
    }

    gsap.registerPlugin(ScrollTrigger);

    // Centraliza os Impact Panels via GSAP para combinar com left: 33.33% / 66.66% e scale Slam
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

    ScrollTrigger.create({
      trigger: '#scroll-track',
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        this.kinetic.updateFromScrollVelocity(self.getVelocity());
        this.applyProgress(self.progress);
      },
    });

    this.applyProgress(0);
  }

  initWindLoops(gsap) {
    // 1) Micro sementes dentro do Shot-2 (apenas atrás do personagem)
    document.querySelectorAll('#shot2-seeds-layer .seed-cluster').forEach((cluster, idx) => {
      const duration = parseFloat(cluster.dataset.windDuration || '5');
      const delay = parseFloat(cluster.dataset.windDelay || '0');
      const tween = gsap.fromTo(
        cluster,
        { x: '-30%', y: -12 },
        {
          x: '520%',
          y: 24 + (idx % 2) * 18,
          duration,
          delay,
          ease: 'none',
          repeat: -1,
        }
      );
      this.kinetic.registerWindTween(tween);

      cluster.querySelectorAll('.seed-sprite').forEach((sp, sIdx) => {
        const wobble = gsap.to(sp, {
          y: `+=${10 + sIdx * 4}`,
          rotation: `+=${sIdx % 2 === 0 ? 32 : -26}`,
          duration: 1.4 + sIdx * 0.3,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
        });
        this.kinetic.registerWindTween(wobble);
      });
    });

    // 2) Grupos traseiros e frontais de shot-3(2).png no Ato II (movidos pela física do vento)
    document.querySelectorAll('#scene-act2 .wheat-drift-group').forEach((group, idx) => {
      const duration = parseFloat(group.dataset.windDuration || '4.4');
      const delay = parseFloat(group.dataset.windDelay || '0');
      const isBack = Boolean(group.closest('.wheat-wind-layer--back'));
      const tween = gsap.fromTo(
        group,
        { x: '-22vw', y: 12 },
        {
          x: '115vw',
          y: isBack ? -10 - (idx % 2) * 8 : -22 - (idx % 2) * 14,
          duration,
          delay,
          ease: 'none',
          repeat: -1,
        }
      );
      this.kinetic.registerWindTween(tween);

      group.querySelectorAll('.wheat-drift-stalk').forEach((stalk, sIdx) => {
        const tilt = gsap.to(stalk, {
          rotation: `+=${sIdx % 2 === 0 ? 14 : -11}`,
          y: `+=${8 + sIdx * 5}`,
          duration: 1.2 + sIdx * 0.25,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
        });
        this.kinetic.registerWindTween(tilt);
      });
    });

    // 3) Folhas estáticas no Ato III (varrendo da direita para a esquerda)
    document.querySelectorAll('#act3-leaves .leaf-group').forEach((group, idx) => {
      const duration = parseFloat(group.dataset.windDuration || '7');
      const delay = parseFloat(group.dataset.windDelay || '0');
      const tween = gsap.fromTo(
        group,
        { x: '112vw', y: -16 },
        {
          x: '-24vw',
          y: 36 + (idx % 3) * 24,
          duration,
          delay,
          ease: 'none',
          repeat: -1,
        }
      );
      this.kinetic.registerWindTween(tween);

      group.querySelectorAll('.leaf-item').forEach((leaf, lIdx) => {
        const flutter = gsap.to(leaf, {
          y: `+=${12 + lIdx * 6}`,
          rotation: `+=${lIdx % 2 === 0 ? -42 : 34}`,
          duration: 1.8 + lIdx * 0.4,
          ease: 'sine.inOut',
          yoyo: true,
          repeat: -1,
        });
        this.kinetic.registerWindTween(flutter);
      });
    });
  }

  setActiveScene(sceneId, extraScenes = []) {
    if (this.currentActiveScene !== sceneId) {
      this.currentActiveScene = sceneId;
      Object.values(this.scenes).forEach((el) => {
        el.classList.toggle('is-active', el.id === sceneId);
      });
    }

    this.rive.setActiveScenes([sceneId, ...extraScenes]);
    this.dust?.setActive(sceneId === 'scene-act1');
  }

  setEmberPlaying(shouldPlay) {
    const vid = this.els.emberVideo;
    if (!vid) return;
    if (shouldPlay) {
      if (vid.paused) vid.play().catch(() => {});
    } else if (!vid.paused) {
      vid.pause();
    }
  }

  applyAct1State(p1, impactP) {
    const bgX = -2.2 + p1 * 4.4;
    const bgY = 1.0 - p1 * 2.0;
    this.els.shot1Bg.style.transform = `translate3d(${bgX}%, ${bgY}%, 0) scale(1.18)`;

    // Character centralizado sem mover pixels por si, acompanhando suavemente o parallax da câmera
    const charX = -1.2 + p1 * 2.4;
    this.els.shot1Char.style.transform = `translate3d(calc(-50% + ${charX}vw), 0, 0)`;

    // Única dandelion (shot-2.png) nítida caindo e cruzando o lado direito
    const dX = 8 - p1 * 24;
    const dY = p1 * 140;
    const dRot = -12 + p1 * 44;
    this.els.shot1Dandelion.style.transform = `translate3d(${dX}vw, ${dY}vh, 0) rotate(${dRot}deg)`;

    // Focus Pull no Impacto 1 (congela fundo com blur 15px e brightness 0.3)
    const focusRatio = powerOut(clamp01(impactP / 0.45), 2);
    const blur = 15 * focusRatio;
    const bright = 1 - 0.7 * focusRatio;
    this.els.act1Focus.style.filter =
      focusRatio > 0.005 ? `blur(${blur.toFixed(2)}px) brightness(${bright.toFixed(3)})` : 'none';

    // The Slam (Shot-2): 1/3 esquerda, scale 1.3 -> 1.0, ease power4.out
    if (impactP > 0.001) {
      const slamT = powerOut(clamp01(impactP / 0.55), 4);
      const scale = 1.3 - 0.3 * slamT;
      const op = clamp01(impactP / 0.18);
      this.els.impactShot2.style.visibility = 'visible';
      this.els.impactShot2.style.opacity = op.toFixed(3);
      this.els.impactShot2.style.transform = `translate3d(-50%, -50%, 0) scale(${scale.toFixed(4)})`;
    } else {
      this.els.impactShot2.style.opacity = '0';
      this.els.impactShot2.style.visibility = 'hidden';
    }
  }

  applyAct2State(p2, impactP) {
    const bgX = 2.8 - p2 * 5.6;
    const bgY = -0.8 + p2 * 1.6;
    const bgScale = 1.2 - p2 * 0.03;
    this.els.shot3Bg.style.transform = `translate3d(${bgX}%, ${bgY}%, 0) scale(${bgScale.toFixed(4)})`;

    const charX = 1.6 - p2 * 3.2;
    this.els.shot3Char.style.transform = `translate3d(calc(-50% + ${charX}vw), 0, 0)`;

    const ovX = 2.0 - p2 * 4.0;
    this.els.shot3Overlay.style.transform = `translate3d(${ovX}%, 0, 0)`;

    // Focus Pull no Impacto 2
    const focusRatio = powerOut(clamp01(impactP / 0.45), 2);
    const blur = 15 * focusRatio;
    const bright = 1 - 0.7 * focusRatio;
    this.els.act2Focus.style.filter =
      focusRatio > 0.005 ? `blur(${blur.toFixed(2)}px) brightness(${bright.toFixed(3)})` : 'none';

    // The Slam (Shot-4): 2/3 superior direito, scale 1.3 -> 1.0, ease power4.out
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
    // Rack Focus Bilateral:
    // - Fundo + Personagem + Grama + Folhas começam em blur(20px) e vão para blur(0px)
    // - Tronco em primeiro plano começa em blur(0px) e converte o blur para si (0px -> 14px), SEMPRE com 0 transparência
    const backdropBlur = 20 * (1 - p3);
    const trunkBlur = 14 * p3;

    this.els.act3Backdrop.style.filter = `blur(${backdropBlur.toFixed(2)}px)`;

    const trunkX = -14 + p3 * 68; // cruza o quadro em primeiro plano
    this.els.macroTrunk.style.opacity = '1';
    this.els.macroTrunk.style.transform = `translate3d(${trunkX.toFixed(2)}vw, 0, 0)`;
    this.els.macroTrunk.style.filter = `blur(${trunkBlur.toFixed(2)}px)`;

    const bgX = -1.8 + p3 * 3.6;
    this.els.shot5Bg.style.transform = `translate3d(${bgX}%, 0, 0) scale(1.18)`;

    const charScale = 1.0 + p3 * 0.03;
    this.els.shot5Char.style.transform = `translate3d(-50%, 0, 0) scale(${charScale.toFixed(4)})`;

    const ovX = 1.5 - p3 * 3.0;
    this.els.shot5Overlay.style.transform = `translate3d(${ovX}%, 0, 0)`;
  }

  applyAct4State(p4) {
    const scale = 1.0 + p4 * 0.04;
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
    this.els.portfolio.style.opacity = clamp01(pPort / 0.2).toFixed(3);
    this.els.portfolio.classList.add('is-visible');

    const total = this.els.portfolioCards.length;
    this.els.portfolioCards.forEach((card, idx) => {
      const start = idx * 0.12;
      const local = clamp01((pPort - start) / 0.55);
      const eased = powerOut(local, 3);
      const y = (1 - eased) * 70;
      const blur = (1 - eased) * 14;
      card.style.opacity = eased.toFixed(3);
      card.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      card.style.filter = `blur(${blur.toFixed(2)}px)`;
    });
  }

  applyProgress(p) {
    this.progress = p;
    this.mouseFrozen = false;

    if (p < 0.21) {
      // Ato I + Impact Shot-2
      this.webgl.hide();
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);

      const p1 = clamp01(p / 0.14);
      const impactP = clamp01((p - 0.14) / 0.07);
      this.setActiveScene('scene-act1', impactP > 0.05 ? ['scene-act2'] : []);
      this.mouseFrozen = impactP > 0.05;
      this.applyAct1State(p1, impactP);
    } else if (p < 0.30) {
      // Transição WebGL Sandblast: Ato I -> Ato II (Areia dourada/terra)
      this.setActiveScene('scene-act1');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      this.applyAct1State(1, 1);
      this.applyAct2State(0, 0);

      const t = (p - 0.21) / 0.09;
      this.webgl.renderGlTransition(
        'sandblast',
        'act1-to-act2',
        this.scenes.act1,
        this.scenes.act2,
        t,
        {
          sand: 0.78,
          frost: 0.72,
          pits: 14,
          sandColor: [0.9, 0.76, 0.54, 1.0],
        },
        this.rive
      );
    } else if (p < 0.51) {
      // Ato II + Impact Shot-4
      this.webgl.hide();
      this.applyPortfolioState(0);

      const p2 = clamp01((p - 0.30) / 0.14);
      const impactP = clamp01((p - 0.44) / 0.07);
      this.setActiveScene('scene-act2', impactP > 0.05 ? ['scene-act3'] : []);
      this.mouseFrozen = impactP > 0.05;
      this.applyAct2State(p2, impactP);
    } else if (p < 0.60) {
      // Transição WebGL Sandblast: Ato II -> Ato III (Areia cinza/fria)
      this.setActiveScene('scene-act2');
      this.setEmberPlaying(true);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      this.applyAct2State(1, 1);
      this.applyAct3State(0);

      const t = (p - 0.51) / 0.09;
      this.webgl.renderGlTransition(
        'sandblast',
        'act2-to-act3',
        this.scenes.act2,
        this.scenes.act3,
        t,
        {
          sand: 0.75,
          frost: 0.8,
          pits: 16,
          sandColor: [0.6, 0.6, 0.6, 1.0],
        },
        this.rive
      );
    } else if (p < 0.75) {
      // Ato III: Rack Focus Bilateral
      this.webgl.hide();
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);

      const p3 = clamp01((p - 0.60) / 0.15);
      this.setActiveScene('scene-act3', p3 > 0.45 ? ['scene-act4'] : []);
      this.applyAct3State(p3);
    } else if (p < 0.83) {
      // Transição WebGL HeatShrink: Ato III -> Clímax (Shot-6 em fundo branco)
      this.setActiveScene('scene-act3');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      this.applyAct3State(1);
      this.applyAct4State(0);

      const t = (p - 0.75) / 0.08;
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
        },
        this.rive
      );
    } else if (p < 0.86) {
      // Clímax Shot-6 em repouso sobre o fundo 100% branco
      this.webgl.hide();
      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);

      const p4 = clamp01((p - 0.83) / 0.03);
      this.applyAct4State(p4);
    } else if (p < 0.93) {
      // Ink Bleed Transition (refs/texture/ink.mp4): contamina o branco até #0A0B0E
      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);
      this.applyPortfolioState(0);
      this.mouseFrozen = true;

      this.applyAct4State(1);
      const tInk = (p - 0.86) / 0.07;
      this.webgl.renderInkBleed(this.scenes.act4, tInk, this.rive);
    } else {
      // Portfólio emergindo das sombras no #0A0B0E
      this.webgl.hide();
      this.setActiveScene('scene-act4');
      this.setEmberPlaying(false);

      const pPort = clamp01((p - 0.93) / 0.07);
      this.applyPortfolioState(pPort);
    }
  }

  updateMouseParallax(mouseX, mouseY) {
    const activeId = this.currentActiveScene;
    for (let i = 0; i < this.parallaxLayers.length; i++) {
      const layer = this.parallaxLayers[i];
      if (layer.sceneId !== activeId) continue;

      if (this.mouseFrozen) {
        layer.el.style.transform = 'translate3d(0px, 0px, 0px)';
      } else {
        const tx = (-mouseX * 18 * layer.depth).toFixed(2);
        const ty = (-mouseY * 11 * layer.depth).toFixed(2);
        layer.el.style.transform = `translate3d(${tx}px, ${ty}px, 0px)`;
      }
    }
  }
}
