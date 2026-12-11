import { DEFAULT_ENV, getEffectiveDpr } from '../envConfig.js';

const clamp01 = (v) => Math.min(1, Math.max(0, v));

/**
 * Renderiza 5 grupos (3 fundo + 2 frente) do `overlay/shot-3(2).riv` em 2D Canvas
 * usando UMA única instância Rive fonte.
 *
 * REGRAS ESTRITAS:
 * 1) Todos os grupos permanecem abaixo dos 3/5 do cenário (medidos de baixo para cima: y >= 0.40*H).
 * 2) Ciclos determinísticos (`cycleProgress` em [0..cycles]): ao concluir os 3 ciclos
 *    (e antes do ciclo 0), 100% dos grupos ficam fora do viewport.
 */
export class WheatRivLayer {
  constructor({ sourceCanvas, backCanvas, frontCanvas, overlayEl, env = DEFAULT_ENV }) {
    this.sourceCanvas = sourceCanvas;
    this.backCanvas = backCanvas;
    this.frontCanvas = frontCanvas;
    this.overlayEl = overlayEl;
    this.env = env;

    this.backCtx = backCanvas ? backCanvas.getContext('2d', { alpha: true }) : null;
    this.frontCtx = frontCanvas ? frontCanvas.getContext('2d', { alpha: true }) : null;

    this.width = 0;
    this.height = 0;
    this.dpr = 1;
    this.horizonY = 300;
    this.active = false;
    this.elapsed = 0;

    this.cycleProgress = 0;
    this.totalCycles = Math.max(1, Math.round(Number(env.SHOT_ASSET_CYCLES) || 3));

    this.onResize = this.resize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.resize();
    this.groups = this.createGroups();
  }

  createGroups() {
    // 5 grupos (diminuídos em 2 em relação aos 7 anteriores): 3 no fundo + 2 na frente
    return [
      {
        layer: 'back',
        stagger: 0.0,
        span: 0.62,
        yNorm: 0.14,
        swayFreq: 2.1,
        stalks: [
          { dx: 0, dy: 0, len: 86, angleDeg: 85, alpha: 0.80 },
          { dx: -24, dy: 12, len: 68, angleDeg: 90, alpha: 0.72 },
        ],
      },
      {
        layer: 'back',
        stagger: 0.14,
        span: 0.64,
        yNorm: 0.56,
        swayFreq: 1.8,
        stalks: [
          { dx: 0, dy: 0, len: 70, angleDeg: 87, alpha: 0.75 },
          { dx: -18, dy: 10, len: 56, angleDeg: 82, alpha: 0.68 },
        ],
      },
      {
        layer: 'back',
        stagger: 0.28,
        span: 0.64,
        yNorm: 0.88,
        swayFreq: 2.3,
        stalks: [
          { dx: 0, dy: 0, len: 80, angleDeg: 89, alpha: 0.78 },
        ],
      },
      {
        layer: 'front',
        stagger: 0.06,
        span: 0.62,
        yNorm: 0.34,
        swayFreq: 2.5,
        stalks: [
          { dx: 0, dy: 0, len: 106, angleDeg: 84, alpha: 0.94 },
          { dx: -28, dy: 14, len: 82, angleDeg: 92, alpha: 0.88 },
        ],
      },
      {
        layer: 'front',
        stagger: 0.22,
        span: 0.66,
        yNorm: 0.74,
        swayFreq: 2.8,
        stalks: [
          { dx: 0, dy: 0, len: 94, angleDeg: 83, alpha: 0.92 },
          { dx: -20, dy: 12, len: 74, angleDeg: 91, alpha: 0.86 },
        ],
      },
    ].map((g) => ({ ...g, x: -200 }));
  }

  resize() {
    this.dpr = getEffectiveDpr(this.env);
    this.width = Math.max(320, document.documentElement.clientWidth || window.innerWidth);
    this.height = Math.max(320, window.innerHeight);

    const targets = [
      [this.backCanvas, this.backCtx],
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
        const visibleTop = rect.top + rect.height * 0.28;
        floorByRatio = Math.min(floorByRatio, visibleTop);
      }
    }
    this.horizonY = Math.max(this.height * 0.48, floorByRatio - 18);
  }

  setCycleProgress(phase, totalCycles = this.totalCycles) {
    this.totalCycles = Math.max(1, Math.round(totalCycles));
    this.cycleProgress = Math.max(0, Math.min(this.totalCycles, phase));
  }

  setActive(active) {
    const next = Boolean(active);
    if (this.active === next) return;
    this.active = next;
    if (!next) {
      this.clearAll();
    } else {
      this.computeHorizon();
    }
  }

  clearAll() {
    if (this.backCtx) this.backCtx.clearRect(0, 0, this.width, this.height);
    if (this.frontCtx) this.frontCtx.clearRect(0, 0, this.width, this.height);
  }

  getViewportScale() {
    const minDim = Math.min(this.width / 1440, this.height / 900);
    const base = Math.max(0.55, Math.min(1.12, minDim));
    return base * (Number(this.env.SHOT3_WHEAT_SCALE) || 1.0);
  }

  tick(dt, timeScale = 1.0) {
    if (!this.active) return;
    if (!this.sourceCanvas || this.sourceCanvas.width === 0 || this.sourceCanvas.height === 0) return;

    this.elapsed += dt * timeScale;
    this.clearAll();

    // Antes do ciclo 0 ou após concluir todos os ciclos: todos os grupos estão FORA do viewport
    if (this.cycleProgress <= 0.001 || this.cycleProgress >= this.totalCycles - 0.001) {
      return;
    }

    const vpScale = this.getViewportScale();
    const pad = 170 * vpScale;
    const srcAspect = this.sourceCanvas.width / this.sourceCanvas.height;

    const maxBottomRatio = Number(this.env.SHOT3_WHEAT_MAX_BOTTOM_RATIO) || 0.6;
    const maxVerticalHalf = 36 * vpScale;
    // Garantia geométrica: NUNCA acima dos 3/5 (60%) medidos da base para cima -> top >= 0.40 * height
    const ceilingY = this.height * (1 - maxBottomRatio) + maxVerticalHalf;
    const floorY = Math.max(ceilingY + 24, this.horizonY);

    const cycleFloat = this.cycleProgress;
    const cycleFrac = cycleFloat - Math.floor(cycleFloat);

    for (let i = 0; i < this.groups.length; i++) {
      const g = this.groups[i];
      const ctx = g.layer === 'back' ? this.backCtx : this.frontCtx;

      const localT = clamp01((cycleFrac - g.stagger) / g.span);
      g.x = -pad + localT * (this.width + pad * 2);

      // Fora do viewport -> nada para desenhar
      if (!ctx || localT <= 0.001 || localT >= 0.999) continue;

      const baseY = ceilingY + (floorY - ceilingY) * g.yNorm;
      const flutter = Math.sin(this.elapsed * g.swayFreq + i * 2.1) * (8 * vpScale);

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

  destroy() {
    window.removeEventListener('resize', this.onResize);
  }
}
