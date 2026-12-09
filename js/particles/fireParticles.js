/**
 * Canvas B — Fase 2 (Shot-4): Sistema de Partículas de Fogo
 * Cinzas pretas pequenas + brasas maiores incandescentes
 * (shadowColor: '#FF4500', shadowBlur: 10) com movimento agressivo de baixo para cima.
 */

export class FireParticles {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.particles = [];
    this.rafId = null;
    this.active = true;
    this.intensity = 1;

    this.resize();
    this.seed(72);
    this.bindObservers();
  }

  bindObservers() {
    const ro = new ResizeObserver(() => this.resize());
    ro.observe(this.canvas);

    const io = new IntersectionObserver(
      (entries) => {
        this.active = entries[0]?.isIntersecting ?? true;
      },
      { rootMargin: '180px 0px' }
    );
    io.observe(this.canvas);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  spawn(initial = false) {
    const isEmber = Math.random() < 0.44;

    if (isEmber) {
      // Brasa incandescente maior
      const radius = 2.4 + Math.random() * 3.8;
      return {
        type: 'ember',
        x: Math.random() * this.width,
        y: initial ? Math.random() * this.height : this.height + 12 + Math.random() * 55,
        vx: (Math.random() - 0.35) * 2.2,
        vy: -(3.6 + Math.random() * 4.8),
        radius,
        stretch: 1.4 + Math.random() * 1.4,
        alpha: 0.78 + Math.random() * 0.22,
        flickerPhase: Math.random() * Math.PI * 2,
        flickerSpeed: 0.16 + Math.random() * 0.18,
        turbulence: 0.8 + Math.random() * 1.4,
        coreColor: Math.random() > 0.4 ? '#FFD166' : '#FF7B1C',
      };
    }

    // Cinza preta pequena e irregular
    const size = 1.6 + Math.random() * 3.1;
    return {
      type: 'ash',
      x: Math.random() * this.width,
      y: initial ? Math.random() * this.height : this.height + 10 + Math.random() * 70,
      vx: (Math.random() - 0.4) * 2.6,
      vy: -(2.6 + Math.random() * 4.2),
      size,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.18,
      alpha: 0.6 + Math.random() * 0.35,
      turbulencePhase: Math.random() * Math.PI * 2,
      color: Math.random() > 0.35 ? '#0B0A0C' : '#1E1817',
    };
  }

  seed(count) {
    this.particles = Array.from({ length: count }, () => this.spawn(true));
  }

  burst() {
    this.intensity = 2.1;
  }

  update() {
    this.intensity += (1 - this.intensity) * 0.06;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];

      if (p.type === 'ember') {
        p.flickerPhase += p.flickerSpeed;
        p.x += (p.vx + Math.sin(p.flickerPhase) * p.turbulence) * this.intensity;
        p.y += p.vy * this.intensity;
      } else {
        p.turbulencePhase += 0.12;
        p.x += (p.vx + Math.cos(p.turbulencePhase) * 1.25) * this.intensity;
        p.y += p.vy * this.intensity;
        p.rotation += p.vRot;
      }

      if (p.y < -28 || p.x < -36 || p.x > this.width + 36) {
        this.particles[i] = this.spawn(false);
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    // 1) Cinzas pretas pequenas
    ctx.save();
    ctx.shadowBlur = 0;
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.type !== 'ash') continue;

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;

      ctx.beginPath();
      ctx.moveTo(-p.size, -p.size * 0.4);
      ctx.lineTo(p.size * 0.7, -p.size * 0.8);
      ctx.lineTo(p.size, p.size * 0.5);
      ctx.lineTo(-p.size * 0.5, p.size * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    // 2) Brasas maiores incandescentes com shadowColor: '#FF4500' e shadowBlur: 10
    ctx.save();
    ctx.shadowColor = '#FF4500';
    ctx.shadowBlur = 10;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (p.type !== 'ember') continue;

      const flicker = 0.72 + Math.sin(p.flickerPhase) * 0.28;
      const angle = Math.atan2(p.vy, p.vx);

      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(angle);
      ctx.globalAlpha = Math.max(0.2, p.alpha * flicker);

      ctx.fillStyle = p.coreColor;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius * p.stretch, p.radius * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  start() {
    const loop = () => {
      if (this.active) {
        this.update();
        this.draw();
      }
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  stop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
