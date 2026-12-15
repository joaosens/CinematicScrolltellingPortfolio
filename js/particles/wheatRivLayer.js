import { DEFAULT_ENV, getEffectiveDpr } from '../config/envConfig.js?v=20261213-15';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * Renderiza 6 grupos do `overlay/shot-3(2).riv` em 3 planos de profundidade Z-Index
 * (trigo dobrando organicamente em Rive a partir de UMA única instância fonte):
 *  - back  (z:2, atrás de character/shot-3.riv): instâncias pequenas
 *  - mid   (z:4, próximo ao plano do personagem, atrás de overlay/shot-3.riv): instâncias médias
 *  - front (z:6, mais próximo da câmera, à frente de tudo): instâncias maiores
 *
 * FÍSICA AUTÔNOMA: avança continuamente pelo vento (dt * timeScale) sem depender do scroll,
 * rastreia completedCycles e estaciona 100% fora do viewport ao término do ciclo pós-gatilho.
 */
export class WheatRivLayer {
  constructor({ sourceCanvas, backCanvas, midCanvas, frontCanvas, overlayEl, env = DEFAULT_ENV }) {
    this.sourceCanvas = sourceCanvas;
    this.backCanvas = backCanvas;
    this.midCanvas = midCanvas;
    this.frontCanvas = frontCanvas;
    this.overlayEl = overlayEl;
    this.env = env;

    this.backCtx = backCanvas ? backCanvas.getContext('2d', { alpha: true }) : null;
    this.midCtx = midCanvas ? midCanvas.getContext('2d', { alpha: true }) : null;
    this.frontCtx = frontCanvas ? frontCanvas.getContext('2d', { alpha: true }) : null;

    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.horizonY = 300;
    this.active = false;
    this.elapsed = 0;

    this.targetCycles = Math.max(1, Math.round(Number(env.SHOT_ASSET_CYCLES) || 3));
    this.completedCycles = 0;
    this.cycleFrac = 0;
    this.shouldStopAtCycleEnd = false;
    this.parkedOut = true;
    this.onReadyToTransition = null;

    this.onResize = this.resize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.resize();
    this.groups = this.createGroups();
  }

  createGroups() {
    // 6 grupos distribuídos nos 3 planos para profundidade espacial real:
    // Pequenos atrás (back), médios no plano do personagem (mid), maiores perto da câmera (front)
    return [
      {
        layer: 'back',
        stagger: 0.02,
        span: 0.68,
        yNorm: 0.22,
        swayFreq: 1.9,
        stalks: [
          { dx: 0, dy: 0, len: 108, angleDeg: 85, alpha: 0.78 },
          { dx: -30, dy: 14, len: 86, angleDeg: 90, alpha: 0.72 },
        ],
      },
      {
        layer: 'back',
        stagger: 0.24,
        span: 0.68,
        yNorm: 0.68,
        swayFreq: 1.7,
        stalks: [
          { dx: 0, dy: 0, len: 94, angleDeg: 88, alpha: 0.76 },
          { dx: -22, dy: 12, len: 82, angleDeg: 83, alpha: 0.70 },
        ],
      },
      {
        layer: 'mid',
        stagger: 0.08,
        span: 0.64,
        yNorm: 0.42,
        swayFreq: 2.2,
        stalks: [
          { dx: 0, dy: 0, len: 158, angleDeg: 84, alpha: 0.90 },
          { dx: -36, dy: 18, len: 132, angleDeg: 91, alpha: 0.86 },
        ],
      },
      {
        layer: 'mid',
        stagger: 0.30,
        span: 0.62,
        yNorm: 0.80,
        swayFreq: 2.4,
        stalks: [
          { dx: 0, dy: 0, len: 146, angleDeg: 87, alpha: 0.90 },
        ],
      },
      {
        layer: 'front',
        stagger: 0.04,
        span: 0.60,
        yNorm: 0.36,
        swayFreq: 2.6,
        stalks: [
          { dx: 0, dy: 0, len: 238, angleDeg: 83, alpha: 0.98 },
          { dx: -44, dy: 22, len: 192, angleDeg: 92, alpha: 0.95 },
        ],
      },
      {
        layer: 'front',
        stagger: 0.28,
        span: 0.62,
        yNorm: 0.74,
        swayFreq: 2.8,
        stalks: [
          { dx: 0, dy: 0, len: 214, angleDeg: 86, alpha: 0.96 },
          { dx: -34, dy: 18, len: 188, angleDeg: 81, alpha: 0.94 },
        ],
      },
    ].map((g) => ({ ...g, x: -300 }));
  }

  resize() {
    this.dpr = getEffectiveDpr(this.env);
    this.width = Math.max(320, document.documentElement.clientWidth || window.innerWidth);
    this.height = Math.max(320, window.innerHeight);

    const targets = [
      [this.backCanvas, this.backCtx],
      [this.midCanvas, this.midCtx],
      [this.frontCanvas, this.frontCtx],
    ];
    for (let i = 0; i < targets.length; i++) {
      const [canvas, ctx] = targets[i];
      if (!canvas || !ctx) continue;
      canvas.width = Math.round(this.width * this.dpr);
      canvas.height = Math.round(this.height * this.dpr);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    this.computeHorizon();
  }

  computeHorizon() {
    const minBottomRatio = Number(this.env.SHOT3_WHEAT_MIN_BOTTOM_RATIO) || 0.38;
    let floorByRatio = this.height * (1 - minBottomRatio);
    if (this.overlayEl) {
      const rect = this.overlayEl.getBoundingClientRect();
      if (rect.height > 40) {
        // Borda visível aproximada do trigo denso (y ~ 55% do artboard 2:1)
        const visibleTop = rect.top + rect.height * 0.52;
        floorByRatio = Math.min(floorByRatio, visibleTop);
      }
    }
    this.horizonY = Math.max(this.height * 0.48, floorByRatio);
  }

  setWantsTransition(wants, onReady = null) {
    this.shouldStopAtCycleEnd = Boolean(wants);
    this.onReadyToTransition = onReady;
    if (wants && this.completedCycles >= this.targetCycles && this.cycleFrac < 0.02) {
      this.parkOutside();
      this.onReadyToTransition?.();
    }
  }

  resetCycles() {
    this.completedCycles = 0;
    this.cycleFrac = 0;
    this.shouldStopAtCycleEnd = false;
    this.parkedOut = false;
    this.onReadyToTransition = null;
  }

  parkOutside() {
    this.parkedOut = true;
    this.cycleFrac = 0;
    this.clearAll();
  }

  setActive(active) {
    const next = Boolean(active);
    if (this.active === next) return;
    this.active = next;
    if (!next) {
      this.clearAll();
    } else {
      if (this.completedCycles < this.targetCycles) {
        this.parkedOut = false;
      }
      this.computeHorizon();
    }
  }

  clearAll() {
    if (this.backCtx) this.backCtx.clearRect(0, 0, this.width, this.height);
    if (this.midCtx) this.midCtx.clearRect(0, 0, this.width, this.height);
    if (this.frontCtx) this.frontCtx.clearRect(0, 0, this.width, this.height);
  }

  getViewportScale() {
    const minDim = Math.min(this.width / 1440, this.height / 900);
    const base = Math.max(0.58, Math.min(1.16, minDim));
    return base * (Number(this.env.SHOT3_WHEAT_SCALE) || 1.35);
  }

  tick(dt, timeScale = 1.0) {
    if (!this.active || this.parkedOut) return;
    if (!this.sourceCanvas || this.sourceCanvas.width === 0 || this.sourceCanvas.height === 0) return;

    const cycleSec = Math.max(1.2, Number(this.env.CYCLE_DURATION_SHOT3_SEC) || 3.8);
    this.elapsed += dt * timeScale;
    this.cycleFrac += (dt * timeScale) / cycleSec;

    if (this.cycleFrac >= 1.0) {
      const finished = Math.floor(this.cycleFrac);
      this.completedCycles += finished;
      this.cycleFrac -= finished;

      if (this.shouldStopAtCycleEnd && this.completedCycles >= this.targetCycles) {
        this.parkOutside();
        this.onReadyToTransition?.();
        return;
      }
    }

    this.clearAll();

    const vpScale = this.getViewportScale();
    const pad = 260 * vpScale;
    const srcAspect = this.sourceCanvas.width / this.sourceCanvas.height;

    const maxBottomRatio = Number(this.env.SHOT3_WHEAT_MAX_BOTTOM_RATIO) || 0.6;
    const maxVerticalHalf = 42 * vpScale;
    const ceilingY = this.height * (1 - maxBottomRatio) + maxVerticalHalf;
    const floorY = Math.max(ceilingY + 28, Math.min(this.height * 0.82, this.horizonY + 42));

    for (let i = 0; i < this.groups.length; i++) {
      const g = this.groups[i];
      const ctx =
        g.layer === 'back' ? this.backCtx : g.layer === 'mid' ? this.midCtx : this.frontCtx;

      const localT = clamp01((this.cycleFrac - g.stagger) / g.span);
      g.x = -pad + localT * (this.width + pad * 2);

      if (!ctx || localT <= 0.001 || localT >= 0.999) continue;

      const baseY = ceilingY + (floorY - ceilingY) * g.yNorm;
      const flutter = Math.sin(this.elapsed * g.swayFreq + i * 2.1) * (10 * vpScale);

      for (let s = 0; s < g.stalks.length; s++) {
        const st = g.stalks[s];
        const drawH = st.len * vpScale;
        const drawW = drawH * srcAspect;

        const sx = g.x + st.dx * vpScale;
        const sy = Math.max(ceilingY, Math.min(floorY, baseY + st.dy * vpScale + flutter));
        const rad =
          ((st.angleDeg + Math.sin(this.elapsed * (g.swayFreq + 0.5) + s * 1.4) * 4.5) * Math.PI) /
          180;

        ctx.save();
        ctx.globalAlpha = st.alpha;
        ctx.translate(sx, sy);
        ctx.rotate(rad);
        ctx.drawImage(this.sourceCanvas, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
        ctx.restore();
      }
    }
  }

  getState() {
    return {
      active: this.active,
      completedCycles: this.completedCycles,
      cycleFrac: Number(this.cycleFrac.toFixed(3)),
      parkedOut: this.parkedOut,
    };
  }

  destroy() {
    window.removeEventListener('resize', this.onResize);
  }
}
