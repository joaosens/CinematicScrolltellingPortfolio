/**
 * Canvas A — Fase 1 (Shot-1): Sistema de Partículas de Terra e Pedras
 * Polígonos rústicos irregulares em tons de marrom/cinza,
 * subindo levemente e arrastados da esquerda para a direita.
 */

export class EarthParticles {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.particles = [];
    this.rafId = null;
    this.active = true;
    this.scrollBoost = 0;

    this.palette = [
      '#5B4636',
      '#7A614B',
      '#473C35',
      '#8D8277',
      '#6E665E',
      '#9E8B76',
    ];

    this.resize();
    this.seed(58);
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

  createPolygonVertices(sides, radius) {
    const vertices = [];
    for (let i = 0; i < sides; i++) {
      const angle = (Math.PI * 2 * i) / sides + (Math.random() - 0.5) * 0.42;
      const jitter = radius * (0.58 + Math.random() * 0.52);
      vertices.push({
        x: Math.cos(angle) * jitter,
        y: Math.sin(angle) * jitter,
      });
    }
    return vertices;
  }

  spawn(initial = false) {
    const depth = 0.4 + Math.random() * 0.9;
    const radius = (2.2 + Math.random() * 5.2) * depth;
    const sides = 5 + Math.floor(Math.random() * 4);

    return {
      x: initial ? Math.random() * this.width : -24 - Math.random() * this.width * 0.2,
      y: initial
        ? this.height * (0.35 + Math.random() * 0.65)
        : this.height * (0.55 + Math.random() * 0.48),
      vx: (0.75 + Math.random() * 1.65) * depth,
      vy: -(0.22 + Math.random() * 0.68) * depth,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.055,
      alpha: 0.35 + Math.random() * 0.52,
      color: this.palette[Math.floor(Math.random() * this.palette.length)],
      highlight: 'rgba(255, 241, 214, 0.22)',
      vertices: this.createPolygonVertices(sides, radius),
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleSpeed: 0.015 + Math.random() * 0.02,
      depth,
    };
  }

  seed(count) {
    this.particles = Array.from({ length: count }, () => this.spawn(true));
  }

  setScrollVelocity(velocity) {
    // Leve aceleração orgânica sincronizada à rolagem suave da Fase 1
    this.scrollBoost = Math.min(2.4, Math.abs(velocity) * 0.0007);
  }

  update() {
    this.scrollBoost *= 0.92;
    const boost = 1 + this.scrollBoost;

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      p.wobblePhase += p.wobbleSpeed;

      p.x += p.vx * boost;
      p.y += (p.vy + Math.sin(p.wobblePhase) * 0.16) * boost;
      p.rotation += p.vRot;

      if (p.x > this.width + 32 || p.y < -32) {
        this.particles[i] = this.spawn(false);
      }
    }
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.width, this.height);

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.globalAlpha = p.alpha;

      ctx.beginPath();
      const verts = p.vertices;
      ctx.moveTo(verts[0].x, verts[0].y);
      for (let j = 1; j < verts.length; j++) {
        ctx.lineTo(verts[j].x, verts[j].y);
      }
      ctx.closePath();

      ctx.fillStyle = p.color;
      ctx.fill();

      // Borda iluminada de amanhecer para leitura rústica de HQ
      ctx.strokeStyle = p.highlight;
      ctx.lineWidth = 0.7;
      ctx.stroke();

      ctx.restore();
    }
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
