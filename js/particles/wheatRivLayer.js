import { DEFAULT_ENV, getEffectiveDpr } from '../envConfig.js';

/**
 * Renderiza grupos menores e de tamanhos variados do `overlay/shot-3(2).riv`
 * (trigo dobrando organicamente em Rive) usando UMA única instância Rive fonte
 * replicada em 2 canvas 2D leves (fundo e frente), garantindo 60fps no Firefox/Zen.
 *
 * REGRA CRÍTICA: Todos os grupos trafegam estritamente ACIMA (em pixel Y)
 * do horizonte superior visível do `overlay/shot-3.riv`.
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
    this.completedCycles = 0;

    this.onResize = this.resize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.resize();
    this.groups = this.createGroups();
  }

  createGroups() {
    // Tamanhos variados e menores que os antigos PNGs, voando horizontalmente (caule esq -> espiga dir)
    return [
      // Fundo (atrás do character, z:2)
      {
        layer: 'back',
        phase: 0.05,
        yNorm: 0.24,
        speed: 195,
        swayFreq: 2.1,
        stalks: [
          { dx: 0, dy: 0, len: 92, angleDeg: 84, alpha: 0.78 },
          { dx: -26, dy: 14, len: 74, angleDeg: 89, alpha: 0.70 },
        ],
      },
      {
        layer: 'back',
        phase: 0.42,
        yNorm: 0.56,
        speed: 165,
        swayFreq: 1.8,
        stalks: [
          { dx: 0, dy: 0, len: 68, angleDeg: 86, alpha: 0.72 },
          { dx: -18, dy: 12, len: 56, angleDeg: 81, alpha: 0.66 },
        ],
      },
      {
        layer: 'back',
        phase: 0.74,
        yNorm: 0.78,
        speed: 220,
        swayFreq: 2.4,
        stalks: [
          { dx: 0, dy: 0, len: 84, angleDeg: 88, alpha: 0.76 },
        ],
      },
      {
        layer: 'back',
        phase: 0.22,
        yNorm: 0.38,
        speed: 180,
        swayFreq: 1.9,
        stalks: [
          { dx: 0, dy: 0, len: 64, angleDeg: 83, alpha: 0.68 },
          { dx: -20, dy: -10, len: 78, angleDeg: 91, alpha: 0.74 },
          { dx: -38, dy: 12, len: 52, angleDeg: 80, alpha: 0.62 },
        ],
      },
      // Frente (à frente do character, z:5 — ainda assim estritamente acima do overlay/shot-3.riv!)
      {
        layer: 'front',
        phase: 0.16,
        yNorm: 0.32,
        speed: 255,
        swayFreq: 2.6,
        stalks: [
          { dx: 0, dy: 0, len: 118, angleDeg: 85, alpha: 0.94 },
          { dx: -32, dy: 16, len: 90, angleDeg: 92, alpha: 0.88 },
        ],
      },
      {
        layer: 'front',
        phase: 0.58,
        yNorm: 0.68,
        speed: 285,
        swayFreq: 2.9,
        stalks: [
          { dx: 0, dy: 0, len: 102, angleDeg: 82, alpha: 0.92 },
        ],
      },
      {
        layer: 'front',
        phase: 0.85,
        yNorm: 0.48,
        speed: 240,
        swayFreq: 2.3,
        stalks: [
          { dx: 0, dy: 0, len: 76, angleDeg: 87, alpha: 0.90 },
          { dx: -22, dy: 14, len: 110, angleDeg: 80, alpha: 0.94 },
        ],
      },
    ].map((g) => ({
      ...g,
      x: 0,
      cycles: 0,
      initialized: false,
    }));
  }

  resize() {
    this.dpr = getEffectiveDpr(this.env);
    this.width = Math.max(320, window.innerWidth);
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
    // O overlay/shot-3.riv desenha o trigo na parte inferior (caule até espiga no terço inferior/médio).
    // Garantimos um limite Y estrito acima do topo visual do campo de trigo.
    let topEdge = this.height * 0.56;
    if (this.overlayEl) {
      const rect = this.overlayEl.getBoundingClientRect();
      if (rect.height > 40) {
        // Artboard 1774x887: pontas mais altas do trigo ficam ~28% abaixo do topo da caixa ampliada
        const visibleTop = rect.top + rect.height * 0.28;
        topEdge = Math.min(topEdge, visibleTop);
      }
    }
    this.horizonY = Math.max(this.height * 0.28, topEdge - 36);
  }

  setActive(active) {
    const next = Boolean(active);
    if (this.active === next) return;
    this.active = next;

    if (!next) {
      this.clearAll();
      return;
    }

    this.computeHorizon();
    const scaleFactor = this.getViewportScale();
    const pad = 160 * scaleFactor;
    const span = this.width + pad * 2;

    for (let i = 0; i < this.groups.length; i++) {
      const g = this.groups[i];
      if (!g.initialized) {
        // Inicia fora da borda esquerda com defasagem natural para já entrar voando
        g.x = -pad - g.phase * (this.width * 0.55);
        g.initialized = true;
      } else if (g.x > this.width + pad) {
        g.x = -pad;
      }
    }
    void span;
  }

  resetProgress() {
    this.completedCycles = 0;
    const pad = 160 * this.getViewportScale();
    for (let i = 0; i < this.groups.length; i++) {
      const g = this.groups[i];
      g.cycles = 0;
      g.x = -pad - g.phase * (this.width * 0.45);
      g.initialized = true;
    }
  }

  clearAll() {
    if (this.backCtx) this.backCtx.clearRect(0, 0, this.width, this.height);
    if (this.frontCtx) this.frontCtx.clearRect(0, 0, this.width, this.height);
  }

  getViewportScale() {
    const minDim = Math.min(this.width / 1440, this.height / 900);
    return Math.max(0.55, Math.min(1.12, minDim));
  }

  tick(dt, timeScale = 1.0) {
    if (!this.active) return;
    if (!this.sourceCanvas || this.sourceCanvas.width === 0 || this.sourceCanvas.height === 0) return;

    this.elapsed += dt * timeScale;
    const vpScale = this.getViewportScale();
    const speedScale = Math.max(0.65, this.width / 1440);
    const pad = 160 * vpScale;

    if (this.backCtx) this.backCtx.clearRect(0, 0, this.width, this.height);
    if (this.frontCtx) this.frontCtx.clearRect(0, 0, this.width, this.height);

    const srcAspect = this.sourceCanvas.width / this.sourceCanvas.height;
    const ceilingY = Math.max(46, this.height * 0.08);
    const floorY = Math.max(ceilingY + 48, this.horizonY);

    let minGroupCycles = Infinity;

    for (let i = 0; i < this.groups.length; i++) {
      const g = this.groups[i];
      const ctx = g.layer === 'back' ? this.backCtx : this.frontCtx;

      g.x += g.speed * speedScale * dt * timeScale;
      if (g.x > this.width + pad) {
        g.x = -pad;
        g.cycles += 1;
      }
      if (g.cycles < minGroupCycles) minGroupCycles = g.cycles;

      if (!ctx) continue;

      const baseY = ceilingY + (floorY - ceilingY) * g.yNorm;
      const flutter = Math.sin(this.elapsed * g.swayFreq + g.phase * 12) * (10 * vpScale);

      for (let s = 0; s < g.stalks.length; s++) {
        const st = g.stalks[s];
        const drawH = st.len * vpScale;
        const drawW = drawH * srcAspect;

        const sx = g.x + st.dx * vpScale;
        const sy = Math.min(floorY - drawH * 0.25, baseY + st.dy * vpScale + flutter);
        const rad =
          ((st.angleDeg + Math.sin(this.elapsed * (g.swayFreq + 0.5) + s * 1.4) * 5.0) * Math.PI) /
          180;

        ctx.save();
        ctx.globalAlpha = st.alpha;
        ctx.translate(sx, sy);
        ctx.rotate(rad);
        ctx.drawImage(this.sourceCanvas, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
        ctx.restore();
      }
    }

    if (Number.isFinite(minGroupCycles)) {
      this.completedCycles = minGroupCycles;
    }
  }

  destroy() {
    window.removeEventListener('resize', this.onResize);
  }
}
