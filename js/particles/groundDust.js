import { DEFAULT_ENV, getEffectiveDpr } from '../config/envConfig.js?v=20261213-16';

/**
 * Canvas A — Ato I (#canvas-dust): Poeira sutil nos últimos 20% inferiores (chão)
 * Opacidade muito baixa, arrastada pelo vento da esquerda para a direita
 * e acelerada pelo timeScale do KineticEngine.
 */

export class GroundDust {
  constructor(canvas, env = DEFAULT_ENV) {
    this.canvas = canvas;
    this.env = env;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = getEffectiveDpr(env);
    this.particles = [];
    this.active = true;

    this.palette = [
      'rgba(255, 244, 224, 0.24)',
      'rgba(222, 202, 174, 0.20)',
      'rgba(196, 178, 152, 0.16)',
      'rgba(255, 250, 238, 0.22)',
    ];

    this.resize();
    this.seed(42);

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
  }

  resize() {
    this.dpr = getEffectiveDpr(this.env);
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  spawn(initial = false) {
    const depth = 0.45 + Math.random() * 0.9;
    return {
      x: initial ? Math.random() * this.width : -16 - Math.random() * 80,
      y: this.height * (0.12 + Math.random() * 0.84),
      vx: (26 + Math.random() * 44) * depth,
      vy: -(2 + Math.random() * 8) * depth,
      radius: (1.0 + Math.random() * 2.2) * depth,
      alpha: 0.25 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
      phaseSpeed: 1.5 + Math.random() * 2.0,
      color: this.palette[Math.floor(Math.random() * this.palette.length)],
    };
  }

  seed(count) {
    this.particles = Array.from({ length: count }, () => this.spawn(true));
  }

  setActive(isActive) {
    this.active = isActive;
  }

  tick(dt, timeScale = 1.0) {
    if (!this.active) return;

    const scaledDt = Math.min(0.05, Math.max(0.001, dt)) * timeScale;
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.phase += p.phaseSpeed * scaledDt;
      p.x += p.vx * scaledDt;
      p.y += (p.vy + Math.sin(p.phase) * 5.5) * scaledDt;

      if (p.x > this.width + 20 || p.y < -12) {
        this.particles[i] = this.spawn(false);
        continue;
      }

      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.radius * 1.45, p.radius * 0.75, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.globalAlpha = 1;
  }
}
